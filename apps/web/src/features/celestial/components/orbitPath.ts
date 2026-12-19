import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Line, LineBasicMaterial, Vector3 } from 'three'
import type { Playback } from '../services/playback'

function geometryFor(count: number) {
  const geometry = new BufferGeometry()
  const points = new BufferAttribute(new Float32Array(count * 3), 3)
  geometry.setAttribute('position', points.setUsage(DynamicDrawUsage))
  geometry.setDrawRange(0, 0)
  return geometry
}

// Keep only xyz coordinates for the full path. The player can recycle its
// much larger state records independently when the rewind window advances.
export class OrbitPath extends Line<BufferGeometry, LineBasicMaterial> {
  private start: number
  private written = 0
  private tip = new Vector3()

  constructor(color: string, start: number) {
    super(geometryFor(1024), new LineBasicMaterial({ color, transparent: true, opacity: 0.8 }))
    this.frustumCulled = false
    this.start = start
  }

  update(player: Playback, index: number) {
    if (player.cursor < this.start) {
      this.geometry.setDrawRange(0, 0)
      return
    }

    const count = player.cursor - this.start + 1
    let points = this.geometry.getAttribute('position') as BufferAttribute
    // Three.js cannot resize an uploaded attribute. Grow geometrically so the
    // path stays one draw call and copying is infrequent, even for long runs.
    if (count + 1 > points.count) {
      const old = this.geometry
      this.geometry = geometryFor(Math.max(points.count * 2, count + 1))
      const larger = this.geometry.getAttribute('position') as BufferAttribute
      larger.array.set(points.array)
      points = larger
      old.dispose()
    }

    // Rewind shortens the draw range. On replay, replace the temporary tip
    // with the corresponding samples, leaving the earlier path untouched.
    const first = Math.min(this.written, count)
    for (let i = first; i < count; i++) {
      points.setXYZ(i, ...player.sample(this.start + i).bodies[index].position)
    }
    this.written = count
    player.position(index, this.tip)
    points.setXYZ(count, this.tip.x, this.tip.y, this.tip.z)
    points.addUpdateRange(first * 3, (count + 1 - first) * 3)
    points.needsUpdate = true
    this.geometry.setDrawRange(0, count + 1)
  }

  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}
