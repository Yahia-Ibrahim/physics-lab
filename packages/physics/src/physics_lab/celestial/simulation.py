"""Stateful, batched wrapper around the N-body integrator."""

from physics_lab.celestial.dynamics import NBodyDynamics
from physics_lab.core.state import State

class CelestialSimulation:
    def __init__(self, bodies):
        self.dynamics = NBodyDynamics(bodies)
        self.current_state = State(self.dynamics.state.state_vector)
        self.current_time = 0.0

    def solve_batch(self, t1, t2, dt):
        """Advance from the current state, omitting the duplicate starting row."""
        if abs(t1 - self.current_time) > 1e-9:
            raise ValueError("Batch start must equal the current simulation time")
        if dt <= 0 or t2 <= t1:
            raise ValueError("Batch duration and time step must be positive")
        state_vector = self.current_state.state_vector.copy()
        batch_results = self.dynamics.integrate(state_vector, t1, t2, dt)
        # Carry the final row into the next batch for a continuous trajectory.
        self.current_state = State(batch_results[-1])
        self.current_time = t2
        return batch_results[1:]

    def reset(self):
        self.current_state = State(self.dynamics.state.state_vector)
        self.current_time = 0.0
