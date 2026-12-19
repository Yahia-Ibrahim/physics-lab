import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Vector3, type Points } from 'three'
import { CameraRig } from './CameraRig'
import type { Playback } from '../services/playback'
import type { Body } from '../types'
import { CelestialBody } from './CelestialBody'

type Props = { bodies: Body[]; player: Playback | null }

function Stars() {
  const stars = useRef<Points>(null!)
  const positions = useMemo(() => {
    const data = new Float32Array(6000 * 3)
    const point = new Vector3()
    for (let i = 0; i < data.length; i += 3) point.randomDirection().toArray(data, i)
    return data
  }, [])
  useFrame(({ camera }) => {
    stars.current.position.copy(camera.position)
    stars.current.scale.setScalar(camera.far / 2)
  })
  return <points ref={stars} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial size={1.5} sizeAttenuation={false} color="#a9c1e7" transparent opacity={0.63} depthWrite={false} />
  </points>
}

function Clock({ player, display, unit }: { player: Playback; display: React.RefObject<HTMLOutputElement | null>; unit: string }) {
  const invalidate = useThree(state => state.invalidate)
  useEffect(() => {
    player.wake = () => invalidate()
    invalidate()
    return () => { player.wake = () => {} }
  }, [player, invalidate])
  useFrame((_, delta) => {
    player.advance(delta)
    const time = player.time.toFixed(player.collision ? 3 : 1) + ' ' + unit
    if (display.current && display.current.value !== time) display.current.value = time
  }, -2)
  return null
}

// At astronomical distances the physical spheres can be much smaller than a
// pixel. Project separate markers without altering the meshes or collision radii.
function Markers({ bodies, player, overlay }: Props & { overlay: React.RefObject<HTMLDivElement | null> }) {
  const point = useMemo(() => new Vector3(), [])
  const invalidate = useThree(state => state.invalidate)
  // DOM-only changes also need one projection pass when playback is paused.
  useLayoutEffect(() => { invalidate() }, [bodies, invalidate])
  useFrame(({ camera, size }) => {
    if (!overlay.current) return
    camera.updateMatrixWorld()
    const focalLength = camera.projectionMatrix.elements[5] * size.height / 2
    const labels: { x: number; y: number }[] = []
    bodies.forEach((body, i) => {
      const marker = overlay.current?.children[i] as HTMLElement | undefined
      if (!marker) return
      if (player) player.position(i, point)
      else point.set(...body.position)
      point.applyMatrix4(camera.matrixWorldInverse)
      // Keep labels outside the sphere at normal zoom, even for large bodies.
      const radius = focalLength * body.radius / -point.z
      point.applyMatrix4(camera.projectionMatrix)
      marker.hidden = Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1
      if (marker.hidden) return
      const x = (1 + point.x) * size.width / 2
      const y = (1 - point.y) * size.height / 2
      marker.style.transform = 'translate(' + x + 'px,' + y + 'px)'
      const offset = Math.round(Math.max(12, Math.min(radius + 7, size.width / 4)))
      marker.style.setProperty('--offset', offset + 'px')
      const crowded = labels.some(p => Math.abs(p.x - x) < 28 && Math.abs(p.y - y) < 16)
      const stagger = labels.some(p => Math.abs(p.x - x) < 70 && Math.abs(p.y - y) < 17)
      marker.classList.toggle('crowded', crowded)
      marker.classList.toggle('stagger', stagger)
      marker.classList.toggle('left', x > size.width / 2 && x + offset + body.name.length * 8 > size.width)
      if (!crowded) labels.push({ x, y })
    })
  })
  return null
}

export function CelestialScene({ bodies, player, solar }: Props & { solar: boolean }) {
  const [recenter, fit] = useState(0)
  const [follow, setFollow] = useState(solar)
  const [inner, setInner] = useState(solar)
  const [markers, setMarkers] = useState(solar)
  const overlay = useRef<HTMLDivElement>(null)
  const unit = solar ? 'd' : 's'
  const display = useRef<HTMLOutputElement>(null)
  const coordinates = useRef<HTMLSpanElement>(null)
  const collision = player?.collision
  return <>
    <div className="view-tools">
      <label><input type="checkbox" checked={follow} onChange={event => setFollow(event.target.checked)} /> Follow barycenter</label>
      {solar && <button onClick={() => { setInner(true); fit(n => n + 1) }}>Inner planets</button>}
      <button onClick={() => { setInner(false); fit(n => n + 1) }}>Fit all bodies</button>
      <label><input type="checkbox" checked={markers} onChange={event => setMarkers(event.target.checked)} /> Markers</label>
      <div className="elapsed">{solar ? 'Elapsed' : 'Time'} <output key={player ? 'live' : 'idle'} ref={display} aria-live="off">0.0 {unit}</output></div>
    </div>
    <section className="scene" aria-label="Three-dimensional simulation">
      <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 43 }} gl={{ powerPreference: 'low-power' }}>
        <color attach="background" args={['#04070e']} />
        {player && <Clock player={player} display={display} unit={unit} />}
        <CameraRig bodies={bodies} player={player} recenter={recenter} inner={inner} follow={follow} coordinates={coordinates} />
        {markers && <Markers bodies={bodies} player={player} overlay={overlay} />}
        <Stars />
        <hemisphereLight intensity={0.65} color="#e5f1ff" groundColor="#535681" />
        <directionalLight position={[-5, 6, 3]} intensity={3.4} />
        {bodies.map((body, i) => <CelestialBody key={body.id} body={body} index={i} player={player} />)}
      </Canvas>
      {markers && <div className="planet-labels" ref={overlay} aria-hidden="true">
        {bodies.map(body => <span key={body.id} data-sun={body.id === 'Sun'} style={{ color: body.color }}>
          <i /><b>{body.name}</b>
        </span>)}
      </div>}
      {solar && <div className="epoch">Solar System · 1 Jan 2026 TDB{markers && ' · Markers not to scale'}</div>}
      <div className="target">Target (km) <span ref={coordinates} /></div>
      {collision && <div className="collision" role="alert">
        <strong>Collision at {collision.time.toFixed(3)} {unit} — {bodies[collision.first].name} and {bodies[collision.second].name}.</strong>
        {' '}Playback paused. {collision.time > 0 ? 'Rewind to review or reset to edit.' : 'Reset to separate the bodies.'}
      </div>}
    </section>
    <div className="hint">Arrows or right-drag to pan · Drag to orbit · Wheel to zoom · PgUp/PgDn to move in depth</div>
  </>
}
