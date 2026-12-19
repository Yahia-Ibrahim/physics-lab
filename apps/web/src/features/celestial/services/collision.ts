import type { SimulationState, Vec3 } from '../types'

// Body order is fixed throughout a run, even if the user edits the labels.
export type Collision = { time: number; first: number; second: number }

// In relative coordinates one body is stationary. Intersect the other body's
// linear path with a sphere whose radius is the sum of their radii.
function entry(a: Vec3, b: Vec3, nextA: Vec3, nextB: Vec3, radius: number) {
  const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]
  const gap = x*x + y*y + z*z - radius*radius
  if (gap <= 0) return 0

  const dx = nextA[0] - nextB[0] - x
  const dy = nextA[1] - nextB[1] - y
  const dz = nextA[2] - nextB[2] - z
  const approach = -(x*dx + y*dy + z*dz)
  if (approach <= 0) return Infinity

  // |r × d|² avoids cancellation for a fast crossing of a small sphere.
  const cross2 = (y*dz - z*dy)**2 + (z*dx - x*dz)**2 + (x*dy - y*dx)**2
  const scale = radius*radius * (dx*dx + dy*dy + dz*dz)
  const discriminant = scale - cross2
  if (discriminant < -8 * Number.EPSILON * scale) return Infinity
  const fraction = gap / (approach + Math.sqrt(Math.max(0, discriminant)))
  return fraction <= 1 + 8 * Number.EPSILON ? Math.min(1, fraction) : Infinity
}

export function firstContact(from: SimulationState, to: SimulationState, radii: number[]): Collision | null {
  let earliest = Infinity
  let hit: Collision | null = null
  for (let i = 0; i < radii.length; i++) {
    for (let j = i + 1; j < radii.length; j++) {
      const a = from.bodies[i], b = from.bodies[j]
      const fraction = entry(a.position, b.position, to.bodies[i].position, to.bodies[j].position, radii[i] + radii[j])
      if (fraction < earliest) {
        earliest = fraction
        hit = { time: from.time + fraction * (to.time - from.time), first: i, second: j }
      }
    }
  }
  return hit
}
