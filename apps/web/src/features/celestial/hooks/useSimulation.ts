import { useEffect, useRef, useState } from 'react'
import { createSimulation, decodeFrame } from '../services/celestialApi'
import { inSolarUnits } from '../services/solarSystem'
import { Playback } from '../services/playback'
import type { Collision } from '../services/collision'
import type { BodyInput } from '../types'

export function useSimulation(solar = false) {
  const [player, setPlayer] = useState<Playback | null>(null)
  const [status, setStatus] = useState<'Ready' | 'Connecting' | 'Running' | 'Paused'>('Ready')
  const [error, setError] = useState('')
  const [collision, setCollision] = useState<Collision | null>(null)
  const [speed, setRate] = useState(10)
  const run = useRef<AbortController | null>(null)
  useEffect(() => () => run.current?.abort(), [])

  function reset(message = '') {
    run.current?.abort()
    setPlayer(null)
    setCollision(null)
    setStatus('Ready')
    setError(message)
  }

  function start(inputs: BodyInput[]) {
    const bodies = solar ? inputs.map(inSolarUnits) : inputs
    reset()
    const controller = new AbortController()
    run.current = controller
    const { signal } = controller
    setStatus('Connecting')
    let socket: WebSocket
    const playback = new Playback(bodies, index =>
      socket.send(JSON.stringify({ type: 'next', index })))
    playback.speed = speed
    playback.onCollision = hit => {
      setCollision(hit)
      setStatus('Paused')
    }
    if (playback.collision) {
      setPlayer(playback)
      playback.onCollision(playback.collision)
      return
    }
    signal.addEventListener('abort', () => socket?.close(), { once: true })

    async function connect(initial: BodyInput[], retries = 0) {
      try {
        // Two days per solar batch keeps RK45 accurate through Mercury's perihelion.
        const interval = (solar ? 1 / 16 : 0.5) / 4 ** retries
        const start = performance.now()
        const url = await createSimulation(initial, signal, interval, solar ? 'normalized' : 'km-kg-s')
        if (signal.aborted) return
        playback.prepareStream(interval, performance.now() - start)
        socket = new WebSocket(url)
        socket.binaryType = 'arraybuffer'
        socket.onclose = () => {
          if (!signal.aborted) reset('Stream disconnected. Check the API and run again.')
        }
        socket.onmessage = event => {
          if (signal.aborted) return
          try {
            const frame = decodeFrame(event.data, bodies)
            // A head-on trajectory can hit a point-mass singularity after surface
            // contact but within the same batch. Shorten the failed interval.
            if (frame.type === 'error' && frame.message.startsWith('Integration failed:') && retries < 6) {
              socket.onclose = null
              socket.close()
              const endpoint = playback.restartStream()
              void connect(endpoint.bodies.map((state, i) => ({ ...bodies[i], ...state })), retries + 1)
              return
            }
            playback.receive(frame)
            // The local queue now contains everything up to first contact.
            // Stop the solver without discarding playback or rewind history.
            if (playback.hasContact) {
              socket.onmessage = null
              socket.onclose = null
              socket.close()
            }
            if (frame.type === 'initialized' && retries === 0) {
              setPlayer(playback)
              setStatus('Running')
            }
          } catch (err) {
            reset(err instanceof Error ? err.message : 'Invalid simulation data.')
          }
        }
      } catch (err) {
        if (!signal.aborted) reset(err instanceof Error ? err.message : 'Could not start the simulation.')
      }
    }
    void connect(bodies)
  }

  function pause() {
    if (!player) return
    player.togglePause()
    setStatus(player.paused ? 'Paused' : 'Running')
  }

  function seek(time: number) {
    if (!player) return
    player.seek(time)
    setCollision(player.collision)
    setStatus('Paused')
  }

  function setSpeed(value: number) {
    if (player) player.speed = value
    setRate(value)
  }

  return { player, status, start, reset, pause, speed, setSpeed, error, collision, seek }
}
