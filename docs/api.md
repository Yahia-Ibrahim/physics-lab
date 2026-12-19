# Celestial simulation API

Send `POST /api/v1/celestial/simulations` with a JSON body. This short example requests two batches.

```json
{
  "units": "km-kg-s",
  "flow": "pull",
  "time_step": 0.5,
  "batch_steps": 32,
  "max_batches": 2,
  "bodies": [
    {"name":"Body 1","mass":3e25,"radius":180,"position":[0,0,0],"velocity":[10,20,30]},
    {"name":"Body 2","mass":3e25,"radius":120,"position":[3000,0,0],"velocity":[0,40,0]}
  ]
}
```

Supply 1–32 uniquely named bodies with positive mass and radius. Velocity defaults to zero.
For `km-kg-s`, the service multiplies mass in kg by G = 6.67430 × 10⁻²⁰ km³/(kg s²)
before passing it to the normalized solver. Omit `units` for normalized values with G = 1.

The API returns HTTP 201 with `simulation_id` and a relative `stream_url`.
Open one WebSocket at that path within 120 seconds. The server releases the run
after disconnect, completion or failure. An unknown or already claimed ID fails the handshake.

## Pull protocol

1. The server sends an `initialized` frame with `state` containing time zero and all bodies.
2. Send `{"type":"next","index":0}`. The server then integrates one batch and returns a
   `batch` frame with `index` and ordered `states`. Each state contains `time` and
   `bodies`, each with `name`, `position` and `velocity`. The first sample advances
   by one time step. Adjacent batches share no duplicate time point.
3. Increment the index for every request. An invalid request or solver failure
   generates an `error` frame with a `message` and ends the stream.
4. After the last finite batch the server sends `{"type":"completed","batches":2}`
   for this example. Set `max_batches` to `null` to continue until disconnect.

The web app requests batches of 32 samples. The two-body example
uses 0.5-second samples. The Solar System preset uses `units: "normalized"` with
kilometers and days, a step of 1/16 day, velocities in km/day, and GM in km³/day²
in the mass field. The editor and stored preset still use kg, km and km/s.

The browser can send several consecutive `next` requests before receiving
the first reply. The server solves them in order. The browser estimates the
initial delay from the creation request and updates it with each batch's
round-trip time. It requests enough samples to cover roughly two round trips
at the current playback speed, with a minimum refill threshold of 16 samples.
The queue and outstanding requests together hold at most 512 future samples.
No new requests are issued while paused or replaying history. Replies already
in flight can still arrive. Detecting contact closes the stream immediately,
and the viewer finishes playing the buffered motion up to the contact time.
The client uses simulation timestamps for interpolation, waits when the queue
empties, and renders on demand. Rewind retains 2,048 complete samples. Each
tracked path stores its positions separately for the duration of tracking.

## Compact WebSocket batches

The browser adds `?batch_format=f64` to the returned WebSocket URL. Only
batch replies change format. Initialization, pull requests, completion and
errors still use JSON. Clients that omit the parameter receive JSON throughout.

Each binary message starts with the batch index as a little-endian unsigned
32-bit integer. It contains `batch_steps` rows of little-endian 64-bit floats.
Each row holds the timestamp, the XYZ positions of all bodies in initialization
order and then their XYZ velocities in that same order. The nine-body Solar
System preset uses 14,084 bytes for a 32-sample message before compression.

## Compatibility

Omitting `flow` selects `push`. The server sends batches automatically and waits
`batch_interval` seconds after each one (default 0.05). Pull mode ignores that delay.
Defaults for both modes are `time_step: 0.02`, `batch_steps: 20` and `max_batches: 100`.
