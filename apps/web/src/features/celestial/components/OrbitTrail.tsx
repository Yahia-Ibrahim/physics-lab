import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Playback } from '../services/playback'
import { OrbitPath } from './orbitPath'

export function OrbitTrail({ player, index, color }: { player: Playback; index: number; color: string }) {
  const path = useMemo(() => new OrbitPath('white', player.cursor), [player, index])
  useFrame(() => path.update(player, index))
  useEffect(() => () => path.dispose(), [path])
  return <primitive object={path} material-color={color} frustumCulled={false} />
}
