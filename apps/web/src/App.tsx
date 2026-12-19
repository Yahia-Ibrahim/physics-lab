import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Atom, BookOpen, FolderOpen, Orbit, Play, X } from 'lucide-react'

const Simulator = lazy(() => import('./features/celestial/Simulator'))

function Library() {
  const [selection, select] = useState<'editor' | 'two' | 'solar'>('editor')
  const example = selection !== 'editor'
  const solar = selection === 'solar'
  return <main className="library">
    <div className="catalog">
      <div className="tree">
        <h1>Simulation library</h1>
        <div className="folder"><FolderOpen /> Mechanics</div>
        <button aria-pressed={!example} onClick={() => select('editor')}><Orbit /> Celestial mechanics</button>
        <div className="folder"><FolderOpen /> Examples</div>
        <button aria-pressed={selection === 'two'} onClick={() => select('two')}><Play /> Two-body example</button>
        <button aria-pressed={solar} onClick={() => select('solar')}><Play /> Solar System</button>
      </div>
      <div className="preview">
        <img src="/giants.png" alt="Jupiter and Saturn against a star field" />
        <h2>{solar ? 'Solar System' : example ? 'Two-body example' : 'Celestial mechanics'}</h2>
        {solar ? <>
          <p>The Sun and eight planets, starting from a NASA JPL Horizons snapshot. Each planet and its moons move as one mass.</p>
          <dl><dt>Epoch</dt><dd>1 Jan 2026, 00:00 TDB</dd><dt>Reference</dt><dd>Solar System barycenter · J2000 ecliptic</dd><dt>Playback</dt><dd>10 simulated days per second</dd></dl>
        </> : example ? <>
          <p>Two equal masses start 3,000 km apart. Both paths are tracked.</p>
          <table><thead><tr><th>Body</th><th>Position (km)</th><th>Velocity (km/s)</th></tr></thead>
            <tbody><tr><td>1</td><td>0, 0, 0</td><td>10, 20, 30</td></tr>
            <tr><td>2</td><td>3000, 0, 0</td><td>0, 40, 0</td></tr></tbody>
          </table>
        </> : <>
          <p>Calculate the motion of up to 32 bodies under mutual gravity. Set the mass, radius, position and velocity of each body before starting.</p>
          <dl><dt>Model</dt><dd>Newtonian gravity</dd><dt>Integrator</dt><dd>Runge–Kutta (RK45)</dd><dt>Units</dt><dd>km, kg, s</dd></dl>
        </>}
      </div>
    </div>
    <div className="actions">
      <a className={example ? '' : 'primary'} href={solar ? '#celestial/solar-system/edit' : '#celestial'}>Open simulator</a>
      <a className={example ? 'primary' : ''} href={solar ? '#celestial/solar-system' : '#celestial/example'}><Play /> Run example</a>
    </div>
  </main>
}

export default function App() {
  const [route, setRoute] = useState(location.hash)
  const guide = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const navigate = () => { setRoute(location.hash); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  const solar = route === '#celestial/solar-system' || route === '#celestial/solar-system/edit'
  const celestial = solar || route === '#celestial' || route === '#celestial/example'
  return <div className={'window ' + (celestial ? 'maximized' : 'chooser')}>
    <header className="caption"><Atom /> Physics Lab — {celestial ? 'Celestial mechanics' : 'Simulation library'}</header>
    <nav>
      <a href="#library" accessKey="l"><FolderOpen /> Library</a>
      <button onClick={() => guide.current?.showModal()} accessKey="h"><BookOpen /> Help</button>
    </nav>
    {celestial ? <Suspense fallback={<main>Loading simulator…</main>}>
      <Simulator key={route} solarPreset={solar} autoRun={route === '#celestial/example' || route === '#celestial/solar-system'} />
    </Suspense> : <Library />}
    <dialog ref={guide} aria-labelledby="guide-title">
      <div className="caption"><h2 id="guide-title">Physics Lab Help</h2>
        <button aria-label="Close guide" onClick={() => guide.current?.close()}><X /></button>
      </div>
      <div className="help">
        <h3>Starting a simulation</h3>
        <p>Run the two-body example or open the editor to set the starting conditions. Reset stops the run and returns to those settings.</p>
        <p>Edit a body’s name or click its color swatch at any time. Turn on Markers to show colored dots and names. Track path draws the body’s trail in the same color.</p>
        <h3>Moving the camera</h3>
        <p>Use the arrow keys or right-drag to pan. Page Up and Page Down move forward and back. Drag to rotate and scroll to zoom. On touchscreens, drag with one finger or pan and pinch with two.</p>
        <p>Follow barycenter keeps the system’s center of mass in view. You can still pan relative to it. Fit all bodies recenters the view and its navigation limits.</p>
        <h3>Playback</h3>
        <p>Rewind or drag the timeline to pause at a saved time. Resume replays the recorded motion and continues the run. Latest jumps to the furthest time reached.</p>
        <p>The Solar System example uses days for playback. Inner planets frames Mercury through Mars. Fit all bodies includes the outer planets. Markers make small bodies visible without changing their physical radii.</p>
        <p>The first contact between two surfaces pauses playback. Rewind to inspect the approach or reset to change the starting conditions.</p>
        <p>At 10×, one real second advances ten simulation seconds. Track path keeps the entire path from when you enable it. Rewind hides later segments until you play them again. Unchecking clears the path.</p>
      </div>
    </dialog>
  </div>
}
