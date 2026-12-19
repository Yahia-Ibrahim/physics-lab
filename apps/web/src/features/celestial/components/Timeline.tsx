import { useLayoutEffect, useState } from 'react'
import { Rewind } from 'lucide-react'
import type { Playback } from '../services/playback'

type Props = { player: Playback | null; seek: (time: number) => void; unit: 'd' | 's' }

export function Timeline({ player, seek, unit }: Props) {
  const [range, setRange] = useState({ first: 0, time: 0, latest: 0 })
  useLayoutEffect(() => {
    if (!player) {
      setRange({ first: 0, time: 0, latest: 0 })
      return
    }
    let lastUpdate = -Infinity
    function sync() {
      if (!player) return
      const now = performance.now()
      if (!player.paused && now - lastUpdate < 80) return
      lastUpdate = now
      setRange({ first: player.earliest, time: player.time, latest: player.latest })
    }
    player.onTime = sync
    sync()
    return () => { player.onTime = () => {} }
  }, [player])

  return <div className="timeline">
    <button disabled={range.time <= range.first} onClick={() => player && seek(player.time - 10)}
      title={'Rewind 10 ' + (unit === 'd' ? 'days' : 'seconds')}><Rewind /> Rewind 10 {unit}</button>
    <span>{range.first.toFixed(1)} {unit}</span>
    <input type="range" aria-label="Simulation history" aria-valuetext={range.time.toFixed(3) + ' ' + unit}
      min={range.first} max={range.latest} step="any" disabled={range.latest <= range.first}
      value={range.time} onChange={event => seek(event.target.valueAsNumber)} />
    <span>{range.latest.toFixed(1)} {unit}</span>
    <button disabled={range.time >= range.latest} onClick={() => player && seek(player.latest)}>Latest</button>
  </div>
}
