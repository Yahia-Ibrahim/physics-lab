"""Own simulation state and convert solver rows into transport frames."""

import math
import struct
from dataclasses import dataclass
from uuid import uuid4

from physics_lab.celestial.bodies import CelestialBody
from physics_lab.celestial.simulation import CelestialSimulation

from app.schemas.celestial import SimulationCreate


@dataclass
class SimulationRun:
    simulation: CelestialSimulation
    names: list[str]
    time_step: float
    batch_steps: int
    batch_interval: float
    max_batches: int | None
    pull: bool
    streaming: bool = False

    def snapshot(self, time: float, row) -> dict:
        count = len(self.names)
        return {
            "time": time,
            "bodies": [
                {
                    "name": name,
                    "position": row[i * 3:i * 3 + 3].tolist(),
                    "velocity": row[count * 3 + i * 3:count * 3 + i * 3 + 3].tolist(),
                }
                for i, name in enumerate(self.names)
            ],
        }

    def initial_frame(self) -> dict:
        return {"type": "initialized", "state": self.snapshot(0.0, self.simulation.current_state.state_vector)}

    def next_batch(self, index: int, binary: bool = False) -> dict | bytes:
        start = self.simulation.current_time
        end = start + self.time_step * self.batch_steps
        rows = self.simulation.solve_batch(start, end, self.time_step)
        # The solver returns one row per requested time step, excluding start.
        if binary:
            # Preserve the solver's double precision and original vector order.
            # Body names are constant and already sent in the initial frame.
            pack_row = struct.Struct(f"<{1 + 6 * len(self.names)}d").pack
            return struct.pack("<I", index) + b"".join(
                pack_row(start + (step + 1) * self.time_step, *row)
                for step, row in enumerate(rows)
            )
        return {
            "type": "batch",
            "index": index,
            "states": [self.snapshot(start + (step + 1) * self.time_step, row)
                       for step, row in enumerate(rows)],
        }


class SimulationService:
    def __init__(self):
        self.runs: dict[str, SimulationRun] = {}

    def create(self, config: SimulationCreate) -> str:
        for body in config.bodies:
            if not all(math.isfinite(value) for value in (
                body.mass, body.radius, *body.position, *body.velocity
            )):
                raise ValueError("Body values must be finite")
        if not math.isfinite(config.time_step) or not math.isfinite(config.batch_interval):
            raise ValueError("Time step and batch interval must be finite")
        if len({body.name for body in config.bodies}) != len(config.bodies):
            raise ValueError("Body names must be unique")

        bodies = []
        # The normalized solver multiplies by mass directly. Supply GM for km/s.
        gravity = 6.67430e-20 if config.units == "km-kg-s" else 1.0
        for item in config.bodies:
            body = CelestialBody(item.name, item.mass * gravity, item.radius, item.position)
            body.update_velocity(item.velocity)
            bodies.append(body)
        run_id = str(uuid4())
        self.runs[run_id] = SimulationRun(
            CelestialSimulation(bodies), [body.name for body in bodies],
            config.time_step, config.batch_steps, config.batch_interval,
            config.max_batches, config.flow == "pull",
        )
        return run_id

    def get(self, run_id: str) -> SimulationRun | None:
        return self.runs.get(run_id)

    def remove(self, run_id: str) -> None:
        self.runs.pop(run_id, None)


simulation_service = SimulationService()
