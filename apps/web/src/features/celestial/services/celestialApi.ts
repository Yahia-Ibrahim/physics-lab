import type { BodyInput } from '../types'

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
  return url
}
