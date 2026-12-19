"""Tablero Match-3 y reglas de creación y activación de fichas especiales."""
import random


class Board:
    HORIZONTAL, VERTICAL, AREA, COLOR = 1, 2, 3, 4
    EFFECTS = {1: "horizontal", 2: "vertical", 3: "area", 4: "color"}

    def __init__(self, rows=7, cols=7, colors=6, rng=None, active_colors=None):
        self.rows, self.cols, self.colors = rows, cols, colors
        self.rng = rng or random.Random()
        count = min(colors, active_colors or (6 if colors >= 10 else colors))
        self.palette = self.rng.sample(range(colors), count)
        self.preferred = ()
        self.pending = []
        self.grid = [[self.rng.choice(self.palette) for _ in range(cols)] for _ in range(rows)]
        self._remove_initial_matches()
        self._ensure_move()

    def special(self, value):
        return 0 if value is None else value // self.colors

    def color(self, value):
        return None if value is None or self.special(value) == self.COLOR else value % self.colors

    def lines(self):
        """Devuelve cada línea máxima, conservando su orientación."""
        lines = []
        for horizontal in (True, False):
            count = self.rows if horizontal else self.cols
            length = self.cols if horizontal else self.rows
            for fixed in range(count):
                cells = [(fixed, i) if horizontal else (i, fixed) for i in range(length)]
                start = 0
                while start < length:
                    r, c = cells[start]
                    color = self.color(self.grid[r][c])
                    end = start + 1
                    while end < length:
                        r, c = cells[end]
                        if self.color(self.grid[r][c]) != color:
                            break
                        end += 1
                    if color is not None and end - start >= 3:
                        lines.append((self.HORIZONTAL if horizontal else self.VERTICAL, cells[start:end]))
                    start = end
        return lines

    def matches(self):
        return {cell for _, line in self.lines() for cell in line}

    def match_at(self, row, col):
        """Comprueba solo las líneas que pasan por una ficha intercambiada."""
        color = self.color(self.grid[row][col])
        if color is None:
            return False
        for dr, dc in ((1, 0), (0, 1)):
            count = 1
            for sign in (-1, 1):
                r, c = row + sign*dr, col + sign*dc
                while (0 <= r < self.rows and 0 <= c < self.cols
                       and self.color(self.grid[r][c]) == color):
                    count += 1
                    r, c = r + sign*dr, c + sign*dc
            if count >= 3:
                return True
        return False

    def swap(self, a, b):
        if not self.adjacent(a, b):
            return False
        av, bv = self.grid[a[0]][a[1]], self.grid[b[0]][b[1]]
        self.grid[a[0]][a[1]], self.grid[b[0]][b[1]] = bv, av
        if self.special(av) or self.special(bv) or self.match_at(*a) or self.match_at(*b):
            self.preferred = (b, a)
            self.pending = []
            for cell, value, partner in ((b, av, bv), (a, bv, av)):
                if self.special(value):
                    target = self.color(partner)
                    if self.special(value) == self.COLOR and target is None:
                        target = -1
                    self.pending.append((cell, target))
            return True
        self.grid[a[0]][a[1]], self.grid[b[0]][b[1]] = av, bv
        return False

    def resolve_wave(self):
        """Resuelve una oleada y conserva los datos para representar sus efectos."""
        lines = self.lines()
        components = []
        for direction, line in lines:
            cells = set(line)
            linked = [part for part in components if part[0] & cells]
            parts = [(direction, line)]
            for part in linked:
                cells.update(part[0])
                parts.extend(part[1])
                components.remove(part)
            components.append((cells, parts))

        hit = set()
        created = []
        groups = []
        protected = set()
        for cells, parts in components:
            groups.append(len(cells))
            hit.update(cells)
            longest = max(len(line) for _, line in parts)
            if longest >= 5:
                special = self.COLOR
            elif len({direction for direction, _ in parts}) > 1:
                special = self.AREA
            elif longest == 4:
                special = self.VERTICAL if parts[0][0] == self.HORIZONTAL else self.HORIZONTAL
            else:
                continue
            candidates = [cell for cell in self.preferred if cell in cells]
            intersections = [cell for cell in sorted(cells)
                             if sum(cell in line for _, line in parts) > 1]
            middle = [line[len(line) // 2] for _, line in sorted(parts, key=lambda p: -len(p[1]))]
            if special == self.AREA:
                candidates = intersections + candidates
            candidates += intersections + middle + sorted(cells)
            location = next((cell for cell in candidates
                             if not self.special(self.grid[cell[0]][cell[1]])), None)
            if location is not None:
                r, c = location
                value = special * self.colors + self.color(self.grid[r][c])
                created.append((r, c, value))
                protected.add(location)

        targets = dict(self.pending)
        hit.update(targets)
        effects = []
        activated = set()
        if len(targets) == 2:
            positions = list(targets)
            kinds = {self.special(self.grid[r][c]) for r, c in positions}
            if self.AREA in kinds and kinds & {self.HORIZONTAL, self.VERTICAL}:
                r, c = self.preferred[0] if self.preferred else positions[0]
                cr = max(1, min(self.rows-2, r))
                cc = max(1, min(self.cols-2, c))
                activated.update(positions)
                hit.update((y, x) for y in range(self.rows) for x in range(self.cols)
                           if abs(y-cr) <= 1 or abs(x-cc) <= 1)
                effects.append((cr, cc, "cross"))
        while True:
            active = next((cell for cell in sorted(hit - protected - activated)
                           if self.special(self.grid[cell[0]][cell[1]])), None)
            if active is None:
                break
            activated.add(active)
            r, c = active
            special = self.special(self.grid[r][c])
            effects.append((r, c, self.EFFECTS[special]))
            if special == self.HORIZONTAL:
                hit.update((r, x) for x in range(self.cols))
            elif special == self.VERTICAL:
                hit.update((y, c) for y in range(self.rows))
            elif special == self.AREA:
                hit.update((y, x) for y in range(max(0, r-1), min(self.rows, r+2))
                           for x in range(max(0, c-1), min(self.cols, c+2)))
            else:
                target = targets.get(active)
                if target is None:
                    target = self.rng.choice(self.palette)
                hit.update((y, x) for y in range(self.rows) for x in range(self.cols)
                           if target == -1 or self.color(self.grid[y][x]) == target)

        removed = hit - protected
        extra = len(removed - {cell for cells, _ in components for cell in cells})
        if extra:
            groups.append(extra)
        for r, c in removed:
            self.grid[r][c] = None
        for r, c, value in created:
            self.grid[r][c] = value
        self.preferred = ()
        self.pending = []
        return removed, groups, created, effects

    def clear_matches(self):
        hit, groups, _, _ = self.resolve_wave()
        return hit, groups

    def resolve(self):
        cascades = []
        while True:
            hit, groups, _, _ = self.resolve_wave()
            if not hit:
                break
            cascades.append(groups)
            self.collapse(hit)
        self._ensure_move()
        return cascades

    def collapse(self, hit):
        """Aplica gravedad y devuelve piezas como (valor, columna, fila_ini, fila_fin)."""
        falls = []
        for c in range(self.cols):
            survivors = [(r, self.grid[r][c]) for r in range(self.rows)
                         if self.grid[r][c] is not None]
            slots = self.rows - len(survivors)
            for i, (source, color) in enumerate(reversed(survivors)):
                target = self.rows - 1 - i
                self.grid[target][c] = color
                if source != target:
                    falls.append((color, c, source, target))
            for r in range(slots):
                color = self.rng.choice(self.palette)
                self.grid[r][c] = color
                falls.append((color, c, r-slots, r))
        return falls

    def reshuffle(self, force=False):
        if self.has_move() and not force:
            return False
        original = [row[:] for row in self.grid]
        values = [value for row in self.grid for value in row]
        for _ in range(200):
            self.rng.shuffle(values)
            self.grid = [values[i*self.cols:(i+1)*self.cols] for i in range(self.rows)]
            if not self.matches() and len(self.available_moves(limit=4)) >= 4 and (not force or self.grid != original):
                return True
        self.grid = [[self.palette[(r + c) % len(self.palette)] for c in range(self.cols)]
                     for r in range(self.rows)]
        if self.rows >= 2 and self.cols >= 3 and self.colors >= 3:
            self.grid[0][0:3] = [self.palette[0], self.palette[1], self.palette[0]]
            self.grid[1][1] = self.palette[0]
        return True

    @staticmethod
    def adjacent(a, b):
        return abs(a[0]-b[0]) + abs(a[1]-b[1]) == 1

    def available_moves(self, limit=None):
        moves = []
        for r in range(self.rows):
            for c in range(self.cols):
                for dr, dc in ((0, 1), (1, 0)):
                    nr, nc = r+dr, c+dc
                    if nr >= self.rows or nc >= self.cols:
                        continue
                    a, b = self.grid[r][c], self.grid[nr][nc]
                    valid = bool(self.special(a) or self.special(b))
                    if not valid and self.color(a) != self.color(b):
                        self.grid[r][c], self.grid[nr][nc] = b, a
                        valid = self.match_at(r, c) or self.match_at(nr, nc)
                        self.grid[r][c], self.grid[nr][nc] = a, b
                    if valid:
                        moves.append(((r, c), (nr, nc)))
                        if limit and len(moves) >= limit:
                            return moves
        return moves

    def find_valid_move(self):
        moves = self.available_moves(limit=1)
        return moves[0] if moves else None

    def has_move(self):
        return self.find_valid_move() is not None

    def _remove_initial_matches(self):
        while self.matches():
            for r, c in self.matches():
                self.grid[r][c] = self.rng.choice(self.palette)

    def _ensure_move(self):
        if len(self.available_moves(limit=4)) < 4:
            self.reshuffle(force=True)
