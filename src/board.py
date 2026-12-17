"""Lógica de tablero para PumaRush UNAH."""
import random

class Board:
    def __init__(self, rows=7, cols=7, colors=6, rng=None):
        self.rows, self.cols, self.colors = rows, cols, colors
        self.rng = rng or random.Random()
        self.grid = [[self.rng.randrange(colors) for _ in range(cols)] for _ in range(rows)]
        self._remove_initial_matches()
        self._ensure_move()

    def matches(self):
        found = set()
        for r in range(self.rows):
            c = 0
            while c < self.cols:
                end = c + 1
                while end < self.cols and self.grid[r][c] == self.grid[r][end]: end += 1
                if self.grid[r][c] is not None and end - c >= 3:
                    found.update((r, x) for x in range(c, end))
                c = end
        for c in range(self.cols):
            r = 0
            while r < self.rows:
                end = r + 1
                while end < self.rows and self.grid[r][c] == self.grid[end][c]: end += 1
                if self.grid[r][c] is not None and end - r >= 3:
                    found.update((x, c) for x in range(r, end))
                r = end
        return found

    def swap(self, a, b):
        if not self.adjacent(a, b): return False
        self.grid[a[0]][a[1]], self.grid[b[0]][b[1]] = self.grid[b[0]][b[1]], self.grid[a[0]][a[1]]
        if self.matches(): return True
        self.grid[a[0]][a[1]], self.grid[b[0]][b[1]] = self.grid[b[0]][b[1]], self.grid[a[0]][a[1]]
        return False

    def resolve(self):
        """Quita matches y aplica gravedad; retorna grupos resueltos por cascada."""
        cascades = []
        while True:
            hit = self.matches()
            if not hit: break
            groups = []
            remaining = set(hit)
            while remaining:
                stack = [remaining.pop()]
                group = set(stack)
                while stack:
                    r, c = stack.pop()
                    for neighbor in ((r-1,c),(r+1,c),(r,c-1),(r,c+1)):
                        if neighbor in remaining:
                            remaining.remove(neighbor)
                            group.add(neighbor)
                            stack.append(neighbor)
                groups.append(len(group))
            cascades.append(groups)
            for r, c in hit: self.grid[r][c] = None
            for c in range(self.cols):
                survivors = [self.grid[r][c] for r in range(self.rows) if self.grid[r][c] is not None]
                new = [self.rng.randrange(self.colors) for _ in range(self.rows - len(survivors))] + survivors
                for r in range(self.rows): self.grid[r][c] = new[r]
        self._ensure_move()
        return cascades

    def clear_matches(self):
        """Quita una oleada de matches y devuelve posiciones y grupos."""
        hit = self.matches()
        groups = []
        remaining = set(hit)
        while remaining:
            stack = [remaining.pop()]
            group = set(stack)
            while stack:
                r, c = stack.pop()
                for neighbor in ((r-1,c),(r+1,c),(r,c-1),(r,c+1)):
                    if neighbor in remaining:
                        remaining.remove(neighbor)
                        group.add(neighbor)
                        stack.append(neighbor)
            groups.append(len(group))
        for r, c in hit:
            self.grid[r][c] = None
        return hit, groups

    def collapse(self, hit):
        """Aplica gravedad y devuelve piezas como (color, col, fila_ini, fila_fin)."""
        falls = []
        removed = set(hit)
        for c in range(self.cols):
            survivors = [(r, self.grid[r][c]) for r in range(self.rows)
                         if (r, c) not in removed and self.grid[r][c] is not None]
            slots = self.rows - len(survivors)
            new_values = [self.rng.randrange(self.colors) for _ in range(slots)]
            for i, color in enumerate(new_values):
                target = i
                falls.append((color, c, target - slots, target))
            for i, (source, color) in enumerate(reversed(survivors)):
                target = self.rows - 1 - i
                self.grid[target][c] = color
                if source != target:
                    falls.append((color, c, source, target))
            for r in range(slots):
                self.grid[r][c] = new_values[r]
        return falls

    def reshuffle(self, force=False):
        """Mezcla las fichas cuando no quedan jugadas (o a petición del jugador)."""
        if self.has_move() and not force:
            return False
        original = [row[:] for row in self.grid]
        values = [value for row in self.grid for value in row]
        for _ in range(200):
            self.rng.shuffle(values)
            candidate = [values[i*self.cols:(i+1)*self.cols] for i in range(self.rows)]
            self.grid = candidate
            if not self.matches() and self.has_move() and (not force or self.grid != original):
                return True
        # A deterministic fallback is extremely unlikely, but guarantees a playable board.
        self.grid = [[(r + c) % self.colors for c in range(self.cols)]
                     for r in range(self.rows)]
        return True

    @staticmethod
    def adjacent(a, b): return abs(a[0]-b[0]) + abs(a[1]-b[1]) == 1

    def find_valid_move(self):
        """Return one adjacent swap that creates a match, or None."""
        for r in range(self.rows):
            for c in range(self.cols):
                for dr, dc in ((0, 1), (1, 0)):
                    nr, nc = r+dr, c+dc
                    if nr >= self.rows or nc >= self.cols: continue
                    self.grid[r][c], self.grid[nr][nc] = self.grid[nr][nc], self.grid[r][c]
                    valid = bool(self.matches())
                    self.grid[r][c], self.grid[nr][nc] = self.grid[nr][nc], self.grid[r][c]
                    if valid: return ((r, c), (nr, nc))
        return None

    def has_move(self):
        return self.find_valid_move() is not None

    def _remove_initial_matches(self):
        for r, c in self.matches(): self.grid[r][c] = self.rng.randrange(self.colors)
        if self.matches(): self._remove_initial_matches()

    def _ensure_move(self):
        if self.has_move(): return
        # Reorganizar el mismo conjunto de fichas hasta tener un tablero jugable.
        values = [x for row in self.grid for x in row]
        for _ in range(100):
            self.rng.shuffle(values)
            self.grid = [values[i*self.cols:(i+1)*self.cols] for i in range(self.rows)]
            if not self.matches() and self.has_move(): return
        self.grid = [[(r + c) % self.colors for c in range(self.cols)] for r in range(self.rows)]
