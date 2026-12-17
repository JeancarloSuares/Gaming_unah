"""Estado del jugador."""
class Player:
    def __init__(self): self.score = 0; self.level = 1; self.moves = 0
    def reset(self, level=1): self.score = 0; self.level = level; self.moves = 0
