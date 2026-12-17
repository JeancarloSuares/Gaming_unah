"""Puntuación de partidas y niveles."""
def score_match(size, combo=1):
    base = 30 if size == 3 else 60 if size == 4 else 100
    return base * max(1, combo)
