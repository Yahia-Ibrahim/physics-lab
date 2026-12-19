import { useEffect, useState } from 'react'
import { FlaskConical, Pause, Play, RotateCcw } from 'lucide-react'
import { CelestialScene, useSimulation } from './index'
import { BodyEditor } from './components/SimulationControls'
import { Timeline } from './components/Timeline'
import { solarSystem } from './services/solarSystem'
import type { Body } from './types'

const example: Body[] = [
  { id: 'first', name: 'Body 1', color: '#ffb660', mass: 3e25, radius: 180, position: [0, 0, 0], velocity: [10, 20, 30], tracked: true },
  { id: 'second', name: 'Body 2', color: '#63c7ff', mass: 3e25, radius: 120, position: [3000, 0, 0], velocity: [0, 40, 0], tracked: true },
]

export default function Simulator({ autoRun, solarPreset }: { autoRun: boolean; solarPreset: boolean }) {
  const [solar, setSolar] = useState(solarPreset)
  const [selected, select] = useState(solarPreset ? 'solar' : 'two')
  const [bodies, update] = useState(solarPreset ? solarSystem : example)
  const [version, restore] = useState(0)
  const { player, status, pause, start, reset, speed, setSpeed, error, collision, seek } = useSimulation(solar)
  const locked = status !== 'Ready'

  useEffect(() => {
    if (!autoRun) return
    const id = requestAnimationFrame(() => start(bodies))
    return () => cancelAnimationFrame(id)
  }, [autoRun])

  return <main className="lab">
    <div className="title">
      <h1>Celestial mechanics</h1>
      <div className="presets">
        <select aria-label="Example" value={selected} onChange={event => select(event.target.value)}>
          <option value="two">Two-body example</option>
          <option value="solar">Solar System</option>
        </select>
        <button onClick={() => {
          reset()
          setSolar(selected === 'solar')
          setSpeed(10)
          update(selected === 'solar' ? solarSystem : example)
          restore(v => v + 1)
        }}><FlaskConical /> Load example</button>
      </div>
    </div>
    <div className="workspace">
      <div className="viewer">
        <CelestialScene key={version} bodies={bodies} player={player} solar={solar} />
        <Timeline player={player} seek={seek} unit={solar ? 'd' : 's'} />
        <div className="toolbar">
          {!locked ? <button className="primary" type="submit" form="system"><Play /> Run simulation</button> :
            <button className="primary" disabled={!player || !!collision} onClick={pause}>
              {status === 'Running' ? <><Pause /> Pause</> : status === 'Paused' ? <><Play /> Resume</> : 'Connecting…'}
            </button>}
          <button className="reset" title="Reset simulation" aria-label="Reset simulation" disabled={!locked} onClick={() => reset()}><RotateCcw /> Reset</button>
          <label className="speed">Speed
            <select aria-label="Playback speed" value={speed} disabled={status === 'Connecting'} onChange={e => setSpeed(Number(e.target.value))}>
              {(solar ? [0.25, 1, 5, 10, 20, 40] : [0.25, 0.5, 1, 2, 5, 10, 20, 50, 100]).map(n =>
                <option key={n} value={n}>{n}{solar ? ' d/s' : '×'}</option>)}
            </select>
          </label>
          <span className={'status ' + status} role="status">{status}</span>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
      <BodyEditor key={version} bodies={bodies} update={update} locked={locked} run={() => void start(bodies)} />
    </div>
  </main>
}
