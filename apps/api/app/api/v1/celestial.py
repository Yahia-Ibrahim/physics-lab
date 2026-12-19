import asyncio

from fastapi import APIRouter, HTTPException, WebSocket

from app.schemas.celestial import SimulationCreate, SimulationCreated
from app.services.simulation_service import simulation_service
from app.streaming.websocket import stream_simulation


router = APIRouter(prefix="/api/v1/celestial", tags=["celestial"])


@router.post("/simulations", response_model=SimulationCreated, status_code=201)
async def create_simulation(config: SimulationCreate) -> SimulationCreated:
    try:
        run_id = simulation_service.create(config)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # A tab may close between POST and the WebSocket handshake.
    def expire_unclaimed() -> None:
        run = simulation_service.get(run_id)
        if run and not run.streaming:
            simulation_service.remove(run_id)

    asyncio.get_running_loop().call_later(120, expire_unclaimed)
    return SimulationCreated(
        simulation_id=run_id,
        stream_url=f"/api/v1/celestial/simulations/{run_id}/stream",
    )


@router.websocket("/simulations/{run_id}/stream")
async def simulation_socket(websocket: WebSocket, run_id: str) -> None:
    run = simulation_service.get(run_id)
    if run is None:
        await websocket.close(code=4404)
        return
    if run.streaming:
        await websocket.close(code=4409)
        return
    run.streaming = True
    try:
        await stream_simulation(websocket, run)
    finally:
        simulation_service.remove(run_id)
