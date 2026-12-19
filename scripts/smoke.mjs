import assert from 'node:assert/strict'
import { once } from 'node:events'

// Exercise the browser-facing port, including Caddy's WebSocket upgrade.
const base = new URL(process.argv[2] || 'http://127.0.0.1:8181')
const signal = AbortSignal.timeout(15000)
const page = await fetch(base, { signal })
assert.equal(page.status, 200)
assert.match(await page.text(), /id="root"/)

const response = await fetch(new URL('/api/v1/celestial/simulations', base), {
  method: 'POST',
  signal,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    units: 'km-kg-s', flow: 'pull', time_step: 0.5, batch_steps: 2, max_batches: 1,
    bodies: [
      { name: 'A', mass: 3e25, radius: 180, position: [0, 0, 0], velocity: [10, 20, 30] },
      { name: 'B', mass: 3e25, radius: 120, position: [3000, 0, 0], velocity: [0, 40, 0] },
    ],
  }),
})
assert.equal(response.status, 201)
const url = new URL((await response.json()).stream_url, base)
url.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
const socket = new WebSocket(url)
const frames = []
socket.addEventListener('message', ({ data }) => {
  const frame = JSON.parse(data)
  frames.push(frame)
  if (frame.type === 'initialized') socket.send(JSON.stringify({ type: 'next', index: 0 }))
})
try {
  await once(socket, 'close', { signal })
  assert.deepEqual(frames.map(frame => frame.type), ['initialized', 'batch', 'completed'])
  assert.equal(frames[1].states.length, 2)
  assert.equal(frames[1].states[1].time, 1)
  assert.ok(frames[1].states[1].bodies[0].position[0] > 0)
  console.log('Web app, simulation creation and WebSocket playback passed.')
} finally {
  socket.close()
}
