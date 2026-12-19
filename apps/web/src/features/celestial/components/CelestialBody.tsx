import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Mesh } from 'three'
import type { Body } from '../types'
import type { Playback } from '../services/playback'
import { OrbitTrail } from './OrbitTrail'

export function CelestialBody({ body, index, player }: { body: Body; index: number; player: Playback | null }) {
  const mesh = useRef<Mesh>(null!)
  useFrame(() => {
    if (player) player.position(index, mesh.current.position)
    else mesh.current.position.set(...body.position)
  })
  return <>
    <mesh ref={mesh} position={body.position} scale={body.radius}>
      <sphereGeometry args={[1, 40, 28]} />
      <meshStandardMaterial color={body.color} roughness={0.78} emissive={body.color} emissiveIntensity={0.055} />
    </mesh>
    {body.tracked && player && <OrbitTrail player={player} index={index} color={body.color} />}
  </>
}
