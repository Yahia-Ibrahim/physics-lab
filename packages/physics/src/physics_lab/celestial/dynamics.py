import numpy as np
from physics_lab.core.state import State
from scipy.integrate import solve_ivp


class NBodyDynamics:
    def __init__(self, bodies):
        self.bodies = bodies
        self.state = self.initialize_state()


    def initialize_state(self):
        state_vector = np.zeros(len(self.bodies) * 6)  # Each body has 3 position and 3 velocity components
        for i, body in enumerate(self.bodies):
            state_vector[i * 3:i * 3 + 3] = body.position
            state_vector[state_vector.size // 2 + i * 3:state_vector.size // 2 + i * 3 + 3] = body.velocity
        return State(state_vector)

    def acceleration(self, t, state_vector):
        num_bodies = len(self.bodies)
        accelerations = np.zeros((num_bodies, 3))
        for i in range(num_bodies):
            for j in range(num_bodies):
                if i != j:
                    r_vec = state_vector[j * 3:j * 3 + 3] - state_vector[i * 3:i * 3 + 3]
                    r_mag = np.linalg.norm(r_vec)
                    if r_mag > 0:
                        accelerations[i] += self.bodies[j].mass * r_vec / (r_mag ** 3)
        # Positions use normalized units, with gravitational constant G = 1.
        return accelerations

    def derivative(self, t, state_vector):
        num_bodies = len(self.bodies)
        derivatives = np.zeros_like(state_vector)
        accelerations = self.acceleration(t, state_vector)

        for i in range(num_bodies):
            derivatives[i * 3:i * 3 + 3] = state_vector[num_bodies * 3 + i * 3:num_bodies * 3 + i * 3 + 3]  # Velocity
            derivatives[num_bodies * 3 + i * 3:num_bodies * 3 + i * 3 + 3] = accelerations[i]  # Acceleration

        return derivatives


    def integrate(self, state_vector, t1, t2, dt):
        # Round the count to avoid dropping a step due to floating-point drift.
        step_count = round((t2 - t1) / dt)
        if step_count < 1:
            raise ValueError("Integration interval must contain at least one step")
        t_steps = np.linspace(t1, t2, step_count + 1)
        sol = solve_ivp(self.derivative, (t1, t2), state_vector, t_eval=t_steps, method='RK45')
        if not sol.success:
            raise RuntimeError(f"Integration failed: {sol.message}")
        return sol.y.T  # Transpose to have time steps as rows and state variables as columns
