import numpy as np

class State:
    def __init__(self, state_vector: np.ndarray):
        # The first half stores xyz positions; the second stores xyz velocities.
        self.state_vector = np.asarray(state_vector, dtype=float).copy()

    def size(self) -> int:
        return self.state_vector.size

    def positions(self) -> np.ndarray:
        return self.state_vector[:self.state_vector.size // 2]

    def velocities(self) -> np.ndarray:
        return self.state_vector[self.state_vector.size // 2:self.state_vector.size]

    def get_position(self, index: int) -> float:
        return self.positions()[index]

    def get_velocity(self, index: int) -> float:
        return self.velocities()[index]
