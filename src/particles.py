"""Pequeño sistema de partículas."""
import random
class Particle:
    def __init__(self, x, y, color):
        self.x, self.y = x, y; self.vx = random.uniform(-90,90); self.vy = random.uniform(-150,-30)
        self.life = self.max_life = random.uniform(.3,.65); self.color = color
    def update(self, dt):
        self.life -= dt; self.x += self.vx*dt; self.y += self.vy*dt; self.vy += 320*dt
