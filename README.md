# Physics Lab

Build a planetary system, change a velocity, and watch how the orbit changes. Physics Lab runs a Python N-body solver on the server and renders the results in an interactive Three.js scene in your browser.

[Quick start](#quick-start) · [Simulator guide](docs/physics/celestial.md) · [API](docs/api.md) · [Google Cloud deployment](docs/deployment.md) · [Roadmap](#roadmap)

![The inner Solar System after 331 simulated days, with orbit trails and editable initial conditions](docs/screenshots/solar-system.png)

*The Solar System preset starts from a [JPL Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html) snapshot at 00:00 TDB on 1 January 2026. The same Newtonian solver advances every preset. The dots mark positions at a readable size. The simulation uses physical radii for contact.*

## Quick start

Install [Docker with Compose](https://docs.docker.com/compose/install/) and sign in to GitHub with an account that can read this private repository.

```sh
git clone https://github.com/Yahia-Ibrahim/physics-lab.git
cd physics-lab
docker compose up --build --pull never -d --wait
```

Open the [simulation library](http://127.0.0.1:8181/), or jump straight into the [two-body example](http://127.0.0.1:8181/#celestial/example) or [Solar System](http://127.0.0.1:8181/#celestial/solar-system). The first build downloads the base images and dependencies. No local Python, Node.js or GPU driver setup is needed on the server.

Run `docker compose down` to stop the lab. To change the local port, set `WEB_PORT=8282` in a root `.env` file and repeat the startup command.

## What you can do

| Control | What to try |
| --- | --- |
| **Initial conditions** | Configure up to 32 bodies with a mass in kg, radius in km, position in km and velocity in km/s. Change names and colors even during playback. |
| **Camera** | Drag to orbit, scroll to zoom, right-drag or use the arrow keys to pan. Follow the barycenter to keep the center of mass in view. |
| **Markers and paths** | Label small bodies and trace individual trajectories. Trails extend beyond the rewind window and stay visible until tracking ends. |
| **Playback** | Pause, change speed or scrub through the last 2,048 samples. Resume replays the saved motion before requesting more data. |
| **Surface contact** | Playback pauses at the first detected touch. Rewind to inspect the approach. Collision response is outside the current model. |

### Try a binary orbit

In **Celestial mechanics**, keep the two starting masses and positions. Set their velocity vectors to **(0, −16, 0)** and **(0, 16, 0)** km/s, enable **Markers** and **Follow barycenter**, then run at **50×**. Try decreasing both speeds and compare the closest approach.

| Choose a simulation | Two equal masses with opposite velocities |
| :---: | :---: |
| [![The desktop-style simulation library and example chooser](docs/screenshots/library.png)](docs/screenshots/library.png) | [![The two-body editor showing the Amber and Azure trajectories](docs/screenshots/two-body.png)](docs/screenshots/two-body.png) |

## How it works

1. [React and Three.js](apps/web) send the initial conditions to [FastAPI](apps/api) and open the returned WebSocket.
2. The [physics package](packages/physics) integrates mutual gravity with SciPy’s adaptive RK45 solver. Each batch starts from the previous batch’s final state.
3. The browser requests 32 samples at a time, with one request in flight. Pausing stops further requests. Rendering, rewind and contact detection run in the browser.

Caddy serves the web build and forwards HTTP and WebSocket traffic to one API process. Runs live in memory and end on disconnect or restart. For a single Google Cloud VM, start with [Compose over an SSH tunnel](docs/deployment.md). The same setup can also pull prebuilt images.

See the [architecture and development guide](docs/architecture.md) for local development and tests. The [stream contract](docs/api.md) includes an example request.

## Roadmap

- [ ] **Lagrange points** — plot L1 through L5 for a selected pair under the circular restricted three-body approximation. Add a rotating frame to explore motion near each point.
- [ ] **Rocket simulator** — model changing mass, engine thrust, gravity and atmospheric drag. Compare launch profiles and staging strategies.
- [ ] **Fluid dynamics simulator** — start with a two-dimensional flow field, adjustable boundaries and tracer particles. Visualize velocity and pressure around obstacles.
