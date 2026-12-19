import { Plus, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { Color } from 'three'
import type { Body, Vec3 } from '../types'

type Props = { bodies: Body[]; update: (bodies: Body[]) => void; locked: boolean; run: () => void }

// Compact only the unfocused display. Keep the original state vector at full precision.
function compact(value: number, width: number) {
  if (String(value).length <= width) return String(value)
  for (let digits = width - 1; digits > 0; digits--) {
    const text = value.toPrecision(digits).replace('e+', 'e')
    if (text.length <= width) return text
  }
  return value.toExponential(1)
}

export function BodyEditor({ bodies, update, locked, run }: Props) {
  const nextId = useRef(0)
  function add() {
    let number = bodies.length + 1
    while (bodies.some(body => body.name.trim() === 'Body ' + number)) number++
    const color = new Color('hsl(' + ((number * 137 + 95) % 360) + ', 85%, 70%)')
    const x = Math.max(...bodies.map(body => body.position[0] + body.radius)) + 1500
    update([...bodies, {
      id: 'custom-' + nextId.current++, name: 'Body ' + number, color: '#' + color.getHexString(),
      position: [x, 0, 0], velocity: [0, 0, 0], radius: 100, mass: 1e24, tracked: false,
    }])
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.body:last-child input[type=text]')?.select())
  }

  return <form id="system" onSubmit={event => { event.preventDefault(); if (!locked) run() }}>
    <div className="form-title"><h2>Initial conditions</h2>
      <button type="button" disabled={locked || bodies.length >= 32} onClick={add}><Plus /> Add body</button>
    </div>
    <div className="body-list">
      {bodies.map((body, i) => {
        const change = (patch: Partial<Body>) => update(bodies.map((b, j) => i === j ? { ...b, ...patch } : b))
        function number(label: string, value: number, onChange: (n: number) => void, positive = false) {
          const width = positive ? 12 : 7
          return <input type="number" step="any" required defaultValue={compact(value, width)}
            aria-label={body.name + ' ' + label} title={String(value)}
            onFocus={event => {
              const field = event.currentTarget
              if (field.validity.valid && field.value !== String(value)) {
                field.value = String(value)
                field.select()
              }
            }}
            onBlur={event => {
              const field = event.currentTarget
              if (field.validity.valid) field.value = compact(value, width)
            }}
            onChange={event => {
              const field = event.currentTarget
              const n = field.valueAsNumber
              field.setCustomValidity(positive && n <= 0 ? 'Enter a positive number.' : '')
              if (field.validity.valid && Number.isFinite(n)) onChange(n)
            }} />
        }
        function vector(key: 'position' | 'velocity', label: string) {
          return <div className="vector"><span>{label}</span><div>
            {['X', 'Y', 'Z'].map((axis, k) => <label key={axis}><span>{axis}</span>
              {number(key + ' ' + axis, body[key][k], n => {
                const value: Vec3 = [...body[key]]
                value[k] = n
                change({ [key]: value })
              })}
            </label>)}
          </div></div>
        }
        const name = body.name.trim()
        const nameError = !name ? 'Enter a body name.' :
          bodies.some(other => other.id !== body.id && other.name.trim() === name) ? 'Choose a unique name.' : ''
        return <section className="body" key={body.id}>
          <div className="body-title">
            <input type="color" value={body.color} aria-label={'Color for ' + body.name} title="Choose body color"
              onChange={event => change({ color: event.target.value })} />
            <input type="text" required value={body.name} aria-label={'Body ' + (i + 1) + ' name'}
              title={nameError || 'Body name'} aria-invalid={!!nameError}
              ref={field => { field?.setCustomValidity(nameError) }}
              onChange={event => change({ name: event.target.value })}
              onBlur={() => { if (body.name !== name) change({ name }) }}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (event.currentTarget.reportValidity()) event.currentTarget.blur()
                }
              }} />
            <label><input type="checkbox" checked={body.tracked} aria-label={'Track path for ' + body.name}
              onChange={event => change({ tracked: event.target.checked })} /> Track path</label>
            <button type="button" disabled={locked || bodies.length === 1} aria-label={'Remove ' + body.name}
              onClick={() => update(bodies.filter(b => b !== body))}><Trash2 /></button>
          </div>
          {nameError && <div className="name-error">{nameError}</div>}
          <fieldset disabled={locked}>
            <div className="physical">
              <label>Mass (kg){number('mass', body.mass, mass => change({ mass }), true)}</label>
              <label>Radius (km){number('radius', body.radius, radius => change({ radius }), true)}</label>
            </div>
            {vector('position', 'Position (km)')}
            {vector('velocity', 'Velocity (km/s)')}
          </fieldset>
        </section>
      })}
    </div>
  </form>
}
