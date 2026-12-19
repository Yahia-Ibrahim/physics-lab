class CelestialBody:
    def __init__(self, name, mass, radius, position):
        self.name = name
        self.mass = mass
        self.radius = radius
        self.position = position
        # Callers may replace this before NBodyDynamics captures the initial state.
        self.velocity = [0, 0, 0]

    def update_position(self, new_position):
        self.position = new_position

    def update_velocity(self, new_velocity):
        self.velocity = new_velocity
