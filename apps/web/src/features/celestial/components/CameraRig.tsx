import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Box3, Vector3, type PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Playback } from '../services/playback'
import type { Body } from '../types'

type Props = {
  bodies: Body[]
  player: Playback | null
  follow: boolean
  recenter: number
  inner: boolean
  coordinates: RefObject<HTMLSpanElement | null>
}

const directions: Record<string, [number, number, number]> = {
  ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0],
  ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0],
  PageUp: [0, 0, -1], PageDown: [0, 0, 1],
}

export function CameraRig({ bodies, player, recenter, inner, follow, coordinates }: Props) {
  const { camera, gl, invalidate, size } = useThree()
  const controls = useRef<OrbitControls>(null!)
  const point = useMemo(() => new Vector3(), [])
  const center = useMemo(() => new Vector3(), [])
  const box = useMemo(() => new Box3(), [])
  const held = useMemo(() => new Set<string>(), [])
  const move = useMemo(() => new Vector3(), [])
  const layout = bodies.map(body => [...body.position, body.radius].join(',')).join('|')
  const masses = bodies.map(body => body.mass).join(',')
  const weights = useMemo(() => {
    const values = masses.split(',').map(Number)
    const scale = Math.max(...values)
    const total = values.reduce((sum, mass) => sum + mass / scale, 0)
    return values.map(mass => mass / scale / total)
  }, [masses])

  function position(i: number) {
    if (player) player.position(i, point)
    else point.set(...bodies[i].position)
    return point
  }

  function barycenter() {
    // Use the same interpolated positions as the meshes, including between samples.
    center.set(0, 0, 0)
    for (let i = 0; i < weights.length; i++) center.addScaledVector(position(i), weights[i])
    return center
  }

  function translate(delta: Vector3) {
    const orbit = controls.current
    camera.position.add(delta)
    orbit.target.add(delta)
  }

  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement)
    controls.current = orbit
    const redraw = () => invalidate()
    const stop = () => held.clear()
    function press(event: KeyboardEvent) {
      if (!Object.hasOwn(directions, event.key) || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.target instanceof Element && event.target.closest('dialog,select,textarea,input:not([type=checkbox]),[contenteditable=true]')) return
      event.preventDefault()
      if (event.repeat) return
      held.add(event.key)
      // Move immediately even if the key is released before the next frame.
      move.set(...directions[event.key]).applyQuaternion(camera.quaternion).multiplyScalar(orbit.getDistance() * 0.025)
      translate(move)
      orbit.update()
      invalidate()
    }
    const release = (event: KeyboardEvent) => held.delete(event.key)
    orbit.addEventListener('change', redraw)
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', stop)
    window.addEventListener('focusin', stop)
    return () => {
      stop()
      orbit.removeEventListener('change', redraw)
      orbit.dispose()
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', stop)
      window.removeEventListener('focusin', stop)
    }
  }, [camera, gl, invalidate, held, move])

  useLayoutEffect(() => {
    box.makeEmpty()
    const nearby = bodies.map((body, i) => ({ body, i })).filter(({ body }) =>
      !inner || ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars'].includes(body.id))
    const visible = nearby.length ? nearby : bodies.map((body, i) => ({ body, i }))
    visible.forEach(({ body, i }) => {
      box.expandByPoint(position(i).addScalar(-body.radius))
      box.expandByPoint(point.addScalar(2 * body.radius))
    })
    if (follow) barycenter()
    else box.getCenter(center)
    const orbit = controls.current
    const cam = camera as PerspectiveCamera
    const span = box.getSize(point).length()
    const radius = Math.max(...visible.map(({ body, i }) => position(i).distanceTo(center) + body.radius))
    const distance = radius * 3.5 / Math.min(size.width / size.height, 1)
    cam.near = span / 10000
    cam.far = distance * 1000
    cam.updateProjectionMatrix()
    orbit.minDistance = span * 0.002
    orbit.maxDistance = distance * 100
    // The solver has no walls. Bound mouse and keyboard panning around the fitted view.
    orbit.maxTargetRadius = span * 10
    orbit.cursor.copy(center)
    orbit.target.copy(center)
    cam.position.set(0.18, -0.48, 1).normalize().multiplyScalar(distance).add(center)
    orbit.update()
    invalidate()
  }, [layout, player, recenter, inner, size.width, size.height])

  useLayoutEffect(() => {
    if (follow) {
      const orbit = controls.current
      orbit.cursor.copy(barycenter())
      translate(point.subVectors(center, orbit.target))
      orbit.update()
    }
    invalidate()
  }, [follow, masses, invalidate])

  useFrame((_, delta) => {
    const orbit = controls.current
    if (follow && player) {
      barycenter()
      // Move the navigation origin too, preserving any manual offset and zoom.
      translate(point.subVectors(center, orbit.cursor))
      orbit.cursor.copy(center)
    }
    if (held.size) {
      move.set(0, 0, 0)
      for (const key of held) move.add(point.set(...directions[key]))
      move.normalize().applyQuaternion(camera.quaternion)
      translate(move.multiplyScalar(orbit.getDistance() * Math.min(delta, 0.05) * 0.65))
      orbit.update()
      invalidate()
    }
    if (coordinates.current) {
      const { x, y, z } = orbit.target
      const text = [x, y, z].map(n => n.toFixed(1)).join(', ')
      if (coordinates.current.textContent !== text) coordinates.current.textContent = text
    }
  }, -1)
  return null
}
