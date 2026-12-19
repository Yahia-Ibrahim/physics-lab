# Architecture and local development

```mermaid
flowchart LR
    Browser["React + Three.js"] -->|HTTP and WebSocket| Web["Caddy · 8181 on host"]
    Web -->|"/api/*"| API["FastAPI · 8000 in Compose"]
    API -->|advance a batch| Physics["physics_lab · NumPy + SciPy"]
    Physics -->|state vectors| API
```

## Running a simulation

The browser sends initial conditions once. FastAPI assigns each run an ID and holds its state in memory. The browser claims that ID with a WebSocket within two minutes. Each request advances one batch in a background thread. The server releases the run when its socket closes.

The browser handles playback speed, interpolation, camera controls and collisions. It adjusts the number of outstanding requests to match playback speed and network delay. Queued and requested samples share a limit of 512. Rewind stores a separate history of 2,048 samples. Tracked paths retain coordinates for the duration of tracking, so their memory use grows with time. See the [protocol](api.md) and [celestial mechanics guide](physics/celestial.md).

A single worker handles multiple runs. A second worker would have a different registry and could receive a WebSocket for an ID it does not know. Before distributing runs, route both requests to the same worker or move run ownership to a shared service. Restarting the API loses active runs.

## Development without Docker

Run the FastAPI solver and the React app in separate terminals from the repository root.
Use Python 3.12 and Node.js 22. The commands below use PowerShell.

### API

```powershell
Set-Location apps/api
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Use a single worker because each running simulation is held in memory.
To run the API checks from `apps/api`, use `.\.venv\Scripts\python.exe -m pytest tests`.

### Web app

```powershell
Set-Location apps/web
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

Open the [library](http://127.0.0.1:5173/), [run the two-body example](http://127.0.0.1:5173/#celestial/example)
or [run the Solar System](http://127.0.0.1:5173/#celestial/solar-system).
Vite proxies HTTP and WebSocket requests to port 8000. Use `npm.cmd run build` to type-check and bundle the app.
From `apps/web`, run `npm.cmd test` with Node 22.6 or later to check playback and collisions.

## Container checks

Run these commands from the repository root with Docker Compose and Node 22. The smoke test checks the built page, sends a two-body simulation request through Caddy and verifies the first batch and completion message on the same port.

```sh
docker compose up --build --pull never --wait
node scripts/smoke.mjs
docker compose down
```

Pass a different origin as the first argument if you set a custom port, for example `node scripts/smoke.mjs http://127.0.0.1:8282`. The [GitHub Actions workflow](../.github/workflows/ci.yml) runs API and playback tests before building and checking the containers.
