"""Pieza de juego (identificador de color)."""
from dataclasses import dataclass
@dataclass(frozen=True)
class Candy:
    color: int
