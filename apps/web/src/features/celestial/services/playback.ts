import type { BodyInput, SimulationState, StreamFrame } from '../types'
import { batchSize } from './celestialApi.ts'
import { firstContact, type Collision } from './collision.ts'

export const historySize = 2048
export const maxAhead = 16 * batchSize

// Sequence numbers keep their meaning when the history ring wraps. Only the
// live edge consumes the network queue. Replaying old samples moves the cursor.
export class Playback {
  private history = new Array<SimulationState>(historySize)
  private queue: SimulationState[] = []
  // Replies arrive in request order. Reserve space for every unanswered pull.
  private sentAt: number[] = []
  private now: () => number
  private turnaround = 0
  private step = 0
  private index = 0
  private ready = false
  private radii: number[]
  private contact: Collision | null
  private request: (index: number) => void
  private last = 0
  private streamStart = 0
  cursor = 0
  paused = false
  time = 0
  latest = 0
  speed = 10
  wake = () => {}
  onCollision = (_hit: Collision) => {}
  onTime = () => {}

  constructor(bodies: BodyInput[], request: (index: number) => void, now = () => performance.now()) {
    this.request = request
    this.now = now
    this.radii = bodies.map(body => body.radius)
    this.history[0] = { bodies, time: 0 }
    this.contact = firstContact(this.current, this.current, this.radii)
    this.paused = !!this.contact
  }

  get oldest() { return Math.max(0, this.last - historySize + 1) }
  get earliest() { return this.sample(this.oldest).time }
  sample(sequence: number) { return this.history[sequence % historySize] }
  get current() { return this.sample(this.cursor) }
  get collision() { return this.contact && this.time >= this.contact.time ? this.contact : null }
  get hasContact() { return this.contact !== null }
  private get next() { return this.cursor < this.last ? this.sample(this.cursor + 1) : this.queue[0] }

  // The creation request gives us a first estimate before any batches arrive.
  // Limit the effect of a cold start and refine it with actual batch timings.
  prepareStream(step: number, setupMs: number) {
    this.step = step
    this.turnaround = Math.min(setupMs / 1000, 0.5)
  }

  // A failed integration discards the whole server batch. Restart from the last
  // received state, which may be ahead of the viewer or a rewound playhead.
  restartStream() {
    const endpoint = this.queue.at(-1) ?? this.sample(this.last)
    this.streamStart = endpoint.time
    this.index = 0
    this.sentAt.length = 0
    this.step = 0
    this.ready = false
    return endpoint
  }

  private refill() {
    if (!this.ready || this.paused || this.contact || this.time < this.latest) return
    // Cover two measured round trips plus a frame margin at the current
    // playback speed. Keep the original half-batch threshold for slow runs.
    const lead = this.step ? Math.ceil(this.speed * (2 * this.turnaround + 0.03) / this.step) : 0
    const threshold = Math.min(maxAhead - batchSize, Math.max(batchSize / 2, lead))
    while (this.queue.length + this.sentAt.length * batchSize <= threshold) {
      const index = this.index + this.sentAt.length
      this.sentAt.push(this.now())
      this.request(index)
    }
  }

  receive(frame: StreamFrame) {
    // Additional pulls can already be in transit when we discover a collision.
    if (this.contact) return
    if (frame.type === 'error') throw new Error(frame.message)
    if (frame.type === 'completed') throw new Error('The server ended this run.')
    if (frame.type === 'initialized' && !this.ready) {
      if (this.streamStart === 0) this.history[0] = frame.state
      this.ready = true
      this.refill()
    } else if (frame.type === 'batch' && this.sentAt.length && frame.index === this.index &&
               frame.states.length === batchSize) {
      const elapsed = (this.now() - this.sentAt.shift()!) / 1000
      this.turnaround = this.turnaround ? 0.8 * this.turnaround + 0.2 * elapsed : elapsed
      this.step = frame.states[1].time - frame.states[0].time
      // Scan each segment once, including the one across the batch boundary.
      // Keep the bracketing endpoint for interpolation but never render past contact.
      let previous = this.queue.at(-1) ?? this.sample(this.last)
      for (const sample of frame.states) {
        const state = this.streamStart ? { ...sample, time: this.streamStart + sample.time } : sample
        this.queue.push(state)
        this.contact = firstContact(previous, state, this.radii)
        if (this.contact) break
        previous = state
      }
      this.index++
      this.refill()
    } else {
      throw new Error('Unexpected simulation data. Reset and try again.')
    }
    if (!this.paused) this.wake()
  }

  togglePause() {
    if (this.collision) return
    this.paused = !this.paused
    if (!this.paused) {
      this.refill()
      this.wake()
    }
    this.onTime()
  }

  seek(time: number) {
    this.paused = true
    this.time = Math.min(this.latest, Math.max(this.earliest, time))
    while (this.cursor > this.oldest && this.current.time > this.time) this.cursor--
    while (this.cursor < this.last && this.sample(this.cursor + 1).time <= this.time) this.cursor++
    this.onTime()
    this.wake()
  }

  advance(seconds: number) {
    if (this.paused || !this.next) return
    const available = this.queue.at(-1) ?? this.sample(this.last)
    this.time = Math.min(this.time + Math.min(seconds, 0.1) * this.speed,
      available.time, this.contact?.time ?? Infinity)
    this.latest = Math.max(this.latest, this.time)
    while (this.next && this.next.time <= this.time) {
      if (this.cursor === this.last) {
        this.last++
        this.history[this.last % historySize] = this.queue.shift()!
      }
      this.cursor++
    }
    if (this.collision) {
      this.paused = true
      this.onCollision(this.collision)
    }
    this.onTime()
    this.refill()
    if (!this.paused && this.next) this.wake()
  }

  position(i: number, target: { set(x: number, y: number, z: number): unknown }) {
    const a = this.current.bodies[i].position
    const next = this.next
    if (!next) return target.set(...a)
    const b = next.bodies[i].position
    const t = (this.time - this.current.time) / (next.time - this.current.time)
    target.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
  }
}
