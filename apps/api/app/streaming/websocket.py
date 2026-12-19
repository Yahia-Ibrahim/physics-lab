"""WebSocket transport for batches of solved states."""

import asyncio

from fastapi import WebSocket, WebSocketDisconnect

from app.services.simulation_service import SimulationRun


async def stream_simulation(websocket: WebSocket, run: SimulationRun) -> None:
    binary = websocket.query_params.get("batch_format") == "f64"
    await websocket.accept()
    try:
        await websocket.send_json(run.initial_frame())
        index = 0
        while run.max_batches is None or index < run.max_batches:
            if run.pull:
                # Wait before integrating so a paused viewer costs no solver work.
                request = await websocket.receive_json()
                if request != {"type": "next", "index": index}:
                    await websocket.send_json({"type": "error", "message": f"Expected batch {index}"})
                    return
            # SciPy is synchronous; keep the event loop free for other clients.
            frame = await asyncio.to_thread(run.next_batch, index, binary)
            if isinstance(frame, bytes):
                await websocket.send_bytes(frame)
            else:
                await websocket.send_json(frame)
            index += 1
            if not run.pull and run.batch_interval:
                await asyncio.sleep(run.batch_interval)
        await websocket.send_json({"type": "completed", "batches": index})
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        # Solver errors are visible to the client before the socket closes.
        try:
            await websocket.send_json({"type": "error", "message": str(exc)})
        except (WebSocketDisconnect, RuntimeError):
            pass
    finally:
        try:
            await websocket.close()
        except RuntimeError:
            # A disconnected client has already closed the connection.
            pass
