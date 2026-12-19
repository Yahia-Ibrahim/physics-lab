import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Playback, historySize, maxAhead } from '../src/features/celestial/services/playback.ts'
import { firstContact } from '../src/features/celestial/services/collision.ts'
import { decodeFrame } from '../src/features/celestial/services/celestialApi.ts'
import { OrbitPath } from '../src/features/celestial/components/orbitPath.ts'

const body = (name, x, y = 0, z = 0) => ({
  name, position: [x, y, z], velocity: [0, 0, 0], mass: 1, radius: 1,
})
const batch = (index, at, step = 0.5) => ({
  type: 'batch', index,
  states: Array.from({ length: 32 }, (_, i) => at((index * 32 + i + 1) * step)),
})

function setup(at) {
  const requests = []
  const player = new Playback(at(0).bodies, index => requests.push(index), () => 0)
  player.speed = 100
  player.receive({ type: 'initialized', state: at(0) })
  return { player, requests }
}

test('binary frames retain both vectors for every body and JSON remains compatible', () => {
  const frame = batch(3, time => ({
    time, bodies: [
      { name: 'A', position: [time, -1, Math.PI], velocity: [4, 5, 6] },
      { name: 'B', position: [1e10 + time, 8, 9], velocity: [10, -11, 1e-12] },
    ],
  }))
  const bodies = frame.states[0].bodies
  const bytes = Buffer.alloc(4 + 32 * 13 * 8)
  let offset = bytes.writeUInt32LE(3)
  for (const { time, bodies: [a, b] } of frame.states) {
    for (const n of [time, ...a.position, ...b.position, ...a.velocity, ...b.velocity]) {
      offset = bytes.writeDoubleLE(n, offset)
    }
  }
  assert.deepEqual(decodeFrame(bytes.buffer, bodies), frame)
  assert.deepEqual(decodeFrame(JSON.stringify(frame), bodies), frame)
  assert.throws(() => decodeFrame(bytes.buffer.slice(0, -1), bodies), /batch size/)
})

test('touching and overlapping at startup pause without requesting data', () => {
  for (const distance of [2, 1, 0]) {
    const { player, requests } = setup(time => ({ time, bodies: [body('a', 0), body('b', distance)] }))
    assert.equal(player.collision.time, 0)
    assert.equal(player.paused, true)
    assert.deepEqual(requests, [])
  }
})

test('tangency, near miss, and earliest of multiple moving pairs in 3D', () => {
  const at = (t, y) => ({ time: t, bodies: [body('A', t), body('B', t, y, 10 - 20*t)] })
  assert.equal(firstContact(at(0, 2), at(1, 2), [1, 1]).time, 0.5)
  assert.equal(firstContact(at(0, 2.00001), at(1, 2.00001), [1, 1]), null)
  const moving = t => ({ time: t, bodies: [body('A', t), body('B', 10 - 9*t), body('C', t, 6 - 12*t)] })
  assert.deepEqual(firstContact(moving(0), moving(1), [1, 1, 2]), { time: 0.25, first: 0, second: 2 })
})

test('fast crossing between batches pauses at first contact on every replay', () => {
  const at = time => ({ time, bodies: [body('A', 0), body('B', 325 - 20*time)] })
  const { player, requests } = setup(at)
  player.receive(batch(0, at))
  player.advance(0.1)
  player.receive(batch(1, at))
  assert.equal(player.collision, null)
  for (let i = 0; i < 2; i++) {
    player.advance(0.1)
    assert.equal(player.time, 16.15)
    assert.equal(player.paused, true)
    player.position(1, { set: x => assert(Math.abs(x - 2) < 1e-10) })
    player.seek(10)
    assert.equal(player.collision, null)
    player.togglePause()
  }
  assert.deepEqual(requests, [0, 1])
})

test('rewind clamps to the oldest sample after wrap and replay needs no extra pulls', () => {
  const at = time => ({ time, bodies: [body('A', 3*time)] })
  const { player, requests } = setup(at)
  let sent = 0
  while (player.time < 1100) {
    if (requests.length > sent) player.receive(batch(sent++, at))
    const previous = player.time
    player.advance(0.1)
    assert(player.time > previous)
  }
  const latest = player.time
  player.seek(0)
  assert.equal(player.time, latest - (historySize - 1) / 2)
  assert.equal(player.current.bodies[0].position[0], player.time * 3)
  const before = requests.length
  player.togglePause()
  for (let i = 0; i < 102; i++) player.advance(0.1)
  assert.equal(requests.length, before)
  player.advance(0.1)
  assert(player.time >= latest)
  assert.equal(player.current.bodies[0].position[0], player.current.time * 3)
})

test('a tracked path survives history wrap, rewind and replay without losing its beginning', () => {
  const at = time => ({ time, bodies: [body('A', time, -time, 5)] })
  const { player, requests } = setup(at)
  const path = new OrbitPath('orange', player.cursor)
  path.update(player, 0)
  let sent = 0
  for (let i = 0; i < 240; i++) {
    if (requests.length > sent) player.receive(batch(sent++, at))
    player.advance(0.1)
    path.update(player, 0)
  }
  assert(player.oldest > historySize)
  const points = path.geometry.getAttribute('position')
  const length = path.geometry.drawRange.count
  assert.equal(length, player.cursor + 2)
  assert.equal(points.getX(0), 0)
  assert.equal(points.getX(1), 0.5)
  assert.equal(points.getY(2048), -1024)
  assert.equal(points.getX(length - 1), player.time)

  player.seek(player.earliest + 0.25)
  path.update(player, 0)
  assert.equal(path.geometry.drawRange.count, player.oldest + 2)
  assert.equal(points.getX(player.cursor + 1), player.time)
  player.seek(player.latest)
  path.update(player, 0)
  assert.equal(path.geometry.drawRange.count, length)
  assert.equal(points.getX(player.oldest + 1), player.earliest + 0.5)
  assert.equal(points.getX(1), 0.5)
  path.dispose()
})

test('retry starts at the buffered endpoint and preserves the original clock', () => {
  const at = time => ({ time, bodies: [body('A', 0), body('B', 38 - 2*time)] })
  const { player } = setup(at)
  player.receive(batch(0, at))
  player.advance(0.1)
  assert.equal(player.restartStream().time, 16)
  const retry = time => ({ time, bodies: at(16 + time).bodies })
  player.receive({ type: 'initialized', state: retry(0) })
  player.receive(batch(0, retry, 0.125))
  player.advance(0.1)
  assert.equal(player.collision.time, 18)
  player.seek(0)
  assert.equal(player.current.bodies[1].position[0], 38)
})

function delayedSolar(speed, delayMs) {
  const at = time => ({ time, bodies: [body('Sun', time)] })
  let now = 0
  const pending = []
  const player = new Playback(at(0).bodies, index => pending.push({ index, due: now + delayMs }), () => now)
  player.speed = speed
  player.prepareStream(1 / 16, delayMs)
  player.receive({ type: 'initialized', state: at(0) })
  function tick() {
    now += 20
    while (pending.length && pending[0].due <= now) {
      player.receive(batch(pending.shift().index, at, 1 / 16))
    }
    player.advance(0.02)
  }
  return { player, pending, tick }
}

test('solar playback sustains the selected speed over a 500 ms round trip', () => {
  for (const speed of [10, 40]) {
    const { player, pending, tick } = delayedSolar(speed, 500)
    assert(pending.length > 1)
    for (let i = 0; i < 24; i++) tick()
    assert.equal(player.time, 0)
    for (let i = 0; i < 250; i++) {
      tick()
      assert(Math.abs(player.time - speed * (i + 1) * 0.02) < 1e-8)
    }
  }
})

test('queued and outstanding samples stay bounded when paused or slowed down', () => {
  const { player, pending, tick } = delayedSolar(40, 1500)
  const requested = pending.length
  assert.equal(requested * 32, maxAhead)
  player.togglePause()
  for (let i = 0; i < 100; i++) tick()
  assert.equal(player.time, 0)
  assert.equal(pending.length, 0)
  player.speed = 0.25
  player.togglePause()
  for (let i = 0; i < 100; i++) tick()
  assert.equal(pending.length, 0)
  assert(Math.abs(player.time - 0.5) < 1e-8)
  assert.equal(player.restartStream().time, maxAhead / 16)
  const slow = delayedSolar(0.25, 500)
  assert.equal(slow.pending.length, 1)
})

test('a collision stops outstanding batches from advancing beyond contact', () => {
  const at = time => ({ time, bodies: [body('A', 0), body('B', 3 - time)] })
  const requests = []
  const player = new Playback(at(0).bodies, index => requests.push(index))
  player.prepareStream(1 / 16, 500)
  player.receive({ type: 'initialized', state: at(0) })
  const count = requests.length
  assert(count > 1)
  for (const index of [...requests]) player.receive(batch(index, at, 1 / 16))
  assert.equal(player.hasContact, true)
  assert.equal(player.collision, null)
  player.advance(0.1)
  assert.equal(player.collision.time, 1)
  assert.equal(requests.length, count)
  assert.equal(player.restartStream().time, 1)
})

test('a stream retry forgets outstanding indexes and updates the sample interval', () => {
  const { player, pending, tick } = delayedSolar(40, 500)
  assert(pending.length > 1)
  assert.equal(player.restartStream().time, 0)
  pending.length = 0
  player.prepareStream(1 / 64, 500)
  const at = time => ({ time, bodies: [body('Sun', time)] })
  player.receive({ type: 'initialized', state: at(0) })
  assert.equal(pending[0].index, 0)
  assert.throws(() => player.receive(batch(1, at, 1 / 64)), /Unexpected/)
  player.receive(batch(0, at, 1 / 64))
  tick()
  assert.equal(player.time, 0.5)
})
