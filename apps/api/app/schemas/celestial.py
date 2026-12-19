"""HTTP request and response contract for a simulation run."""

from typing import Literal

from pydantic import BaseModel, Field


class BodyInput(BaseModel):
    name: str = Field(min_length=1)
    mass: float = Field(gt=0)
    radius: float = Field(gt=0)
    position: tuple[float, float, float]
    velocity: tuple[float, float, float] = (0.0, 0.0, 0.0)


class SimulationCreate(BaseModel):
    flow: Literal["push", "pull"] = "push"
    units: Literal["normalized", "km-kg-s"] = "normalized"
    bodies: list[BodyInput] = Field(min_length=1, max_length=32)
    time_step: float = Field(default=0.02, gt=0, le=10)
    batch_steps: int = Field(default=20, ge=1, le=1000)
    batch_interval: float = Field(default=0.05, ge=0, le=10)
    max_batches: int | None = Field(default=100, ge=1, le=10000)


class SimulationCreated(BaseModel):
    simulation_id: str
    stream_url: str
