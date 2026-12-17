"""Arranque del videojuego PumaRush UNAH."""
import sys
try:
    import pygame
except ImportError as exc:
    raise SystemExit("Falta Pygame. Instala las dependencias con: python -m pip install -r requirements.txt") from exc
from src.game import Game

def main():
    pygame.init()
    try:
        Game().run()
    finally:
        pygame.quit()

if __name__ == "__main__": main()
