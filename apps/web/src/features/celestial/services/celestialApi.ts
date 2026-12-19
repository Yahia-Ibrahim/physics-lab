import type { BodyInput, StreamFrame, Vec3 } from '../types'

export const batchSize = 32

export async function createSimulation(bodies: BodyInput[], signal: AbortSignal, timeStep: number, units: 'normalized' | 'km-kg-s') {
  const response = await fetch('/api/v1/celestial/simulations', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bodies: bodies.map(({ name, mass, radius, position, velocity }) =>
        ({ name, mass, radius, position, velocity })),
      time_step: timeStep, batch_steps: batchSize, max_batches: null,
      flow: 'pull', units,
    }),
  })
  if (!response.ok) {
    throw new Error(response.status === 422 ? 'Check the body values and try again.' : 'Could not reach the simulation server.')
  }
  const { stream_url } = await response.json()
  const url = new URL(stream_url, location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('batch_format', 'f64')
  return url
}

// Control messages and batches from older servers still use JSON.
export function decodeFrame(data: string | ArrayBuffer, bodies: BodyInput[]): StreamFrame {
  if (typeof data === 'string') return JSON.parse(data)
  const view = new DataView(data)
  const vectorBytes = 3 * 8
  const velocityOffset = bodies.length * vectorBytes
  const rowBytes = 8 + 2 * velocityOffset
  if (view.byteLength !== 4 + batchSize * rowBytes) throw new Error('Invalid simulation batch size.')
  const vector = (offset: number): Vec3 => [
    view.getFloat64(offset, true), view.getFloat64(offset + 8, true), view.getFloat64(offset + 16, true),
  ]
  const states = Array.from({ length: batchSize }, (_, step) => {
    const row = 4 + step * rowBytes
    return {
      time: view.getFloat64(row, true),
      bodies: bodies.map(({ name }, i) => {
        const position = row + 8 + i * vectorBytes
        return { name, position: vector(position), velocity: vector(position + velocityOffset) }
      }),
    }
  })
  return { type: 'batch', index: view.getUint32(0, true), states }
}
