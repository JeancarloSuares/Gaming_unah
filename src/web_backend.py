"""HTTP API and static-file server for the browser client.

The Board object remains the single source of truth for all Match-3 rules.
"""
from __future__ import annotations

import json
import mimetypes
import os
import threading
from copy import deepcopy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from src.board import Board
import config

ROOT = Path(__file__).resolve().parent.parent
WEB_ROOT = ROOT / "frontend"
TARGETS = tuple(config.LEVEL_TARGETS)
MOVES = tuple(config.LEVEL_MOVES)

class GameSession:
    """One in-memory web game controlled by the Python board engine."""
    def __init__(self):
        self.lock = threading.RLock()
        self.level = 1
        self.music_volume = .35
        self.effects_volume = .9
        self.new_game(start_audio=False)

    @property
    def target(self):
        return TARGETS[min(self.level - 1, len(TARGETS) - 1)]

    def new_game(self, level=None, start_audio=True):
        with self.lock:
            if level is not None:
                self.level = max(1, min(5, int(level)))
            self.score = 0
            self.moves = MOVES[min(self.level - 1, len(MOVES) - 1)]
            self.board = Board(colors=10)
            self.result = "playing"
            return self.state()

    def state(self):
        with self.lock:
            return {
                "board": self.board.grid,
                "score": self.score,
                "moves": self.moves,
                "target": self.target,
                "level": self.level,
                "result": self.result,
                "has_move": self.board.has_move(),
                "audio": {"music_volume": self.music_volume,
                          "effects_volume": self.effects_volume},
            }

    def hint(self):
        with self.lock:
            move = self.board.find_valid_move()
            return {"move": move}

    def shuffle(self):
        """Mix the current tiles without consuming a move."""
        with self.lock:
            if self.result != "playing":
                return {"reshuffled": False, **self.state()}
            before = deepcopy(self.board.grid)
            reshuffled = self.board.reshuffle(force=True)
            return {"reshuffled": reshuffled, "shuffle_before": before, **self.state()}

    def levels(self):
        return [{"level": i + 1, "target": target, "moves": MOVES[i]}
                for i, target in enumerate(TARGETS)]

    def swap(self, first, second):
        with self.lock:
            if self.result != "playing":
                return {"valid": False, "reason": "partida_finalizada", **self.state()}
            try:
                a = (int(first[0]), int(first[1]))
                b = (int(second[0]), int(second[1]))
            except (TypeError, ValueError, IndexError):
                return {"valid": False, "reason": "coordenadas_invalidas", **self.state()}
            if any(not 0 <= value < 7 for value in (*a, *b)):
                return {"valid": False, "reason": "coordenadas_invalidas", **self.state()}
            if not self.board.swap(a, b):
                return {"valid": False, "reason": "movimiento_invalido", **self.state()}

            self.moves -= 1
            swap_board = deepcopy(self.board.grid)
            cascades = []
            while True:
                before = deepcopy(self.board.grid)
                hit, groups, created, effects = self.board.resolve_wave()
                if not hit:
                    break
                combo = len(cascades) + 1
                points = sum((30 if n == 3 else 60 if n == 4 else 100) * combo for n in groups)
                self.score += points
                falls = self.board.collapse(hit)
                cascades.append({
                    "combo": combo,
                    "groups": groups,
                    "points": points,
                    "removed": [list(cell) for cell in hit],
                    "created": [list(item) for item in created],
                    "effects": [list(item) for item in effects],
                    "before": before,
                    "falls": [list(item) for item in falls],
                    "after": deepcopy(self.board.grid),
                })

            reshuffled = False
            if not self.board.has_move():
                reshuffled = self.board.reshuffle()
            if self.score >= self.target:
                self.result = "won"
            elif self.moves <= 0:
                self.result = "lost"
            return {"valid": True, "swap_board": swap_board, "cascades": cascades,
                    "reshuffled": reshuffled, **self.state()}

    def set_audio(self, music_volume=None, effects_volume=None):
        with self.lock:
            if music_volume is not None:
                self.music_volume = max(0, min(1, float(music_volume)))
            if effects_volume is not None:
                self.effects_volume = max(0, min(1, float(effects_volume)))
            return self.state()

SESSION = GameSession()

class Handler(BaseHTTPRequestHandler):
    server_version = "PumaBlastUNAH/1.0"

    def log_message(self, fmt, *args):
        print(f"[Web] {self.address_string()} - {fmt % args}")

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/"):
            if parsed.path == "/api/state":
                return self.json(200, SESSION.state())
            if parsed.path == "/api/hint":
                return self.json(200, SESSION.hint())
            if parsed.path == "/api/levels":
                return self.json(200, {"levels": SESSION.levels()})
            return self.json(404, {"error": "endpoint_not_found"})
        self.serve_static(parsed.path)

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            length = min(int(self.headers.get("Content-Length", "0")), 1_000_000)
            data = json.loads(self.rfile.read(length) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return self.json(400, {"error": "invalid_json"})
        if parsed.path == "/api/new":
            try:
                return self.json(200, SESSION.new_game(data.get("level")))
            except (ValueError, TypeError):
                return self.json(400, {"error": "invalid_level"})
        if parsed.path == "/api/swap":
            return self.json(200, SESSION.swap(data.get("first"), data.get("second")))
        if parsed.path == "/api/shuffle":
            return self.json(200, SESSION.shuffle())
        if parsed.path == "/api/settings":
            try:
                return self.json(200, SESSION.set_audio(data.get("music_volume"), data.get("effects_volume")))
            except (ValueError, TypeError):
                return self.json(400, {"error": "invalid_volume"})
        if parsed.path == "/api/stop":
            return self.json(200, {"ok": True})
        if parsed.path == "/api/pause":
            return self.json(200, {"ok": True})
        if parsed.path == "/api/resume":
            return self.json(200, {"ok": True})
        return self.json(404, {"error": "endpoint_not_found"})

    def json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def serve_static(self, request_path):
        relative = unquote(request_path).lstrip("/") or "index.html"
        if relative.startswith("assets/"):
            target = (ROOT / relative).resolve()
            allowed_root = (ROOT / "assets").resolve()
        else:
            target = (WEB_ROOT / relative).resolve()
            allowed_root = WEB_ROOT.resolve()
        if not target.is_relative_to(allowed_root) or not target.is_file():
            return self.send_error(404)
        if target.suffix.lower() == ".mp3":
            return self.serve_audio(target)
        content = target.read_bytes()
        mime = {".js": "text/javascript", ".css": "text/css",
                ".webp": "image/webp", ".svg": "image/svg+xml",
                ".wav": "audio/wav"}.get(target.suffix.lower())
        mime = mime or mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if target.suffix == ".webmanifest":
            mime = "application/manifest+json"
        self.send_response(200)
        self.send_header("Content-Type", f"{mime}; charset=utf-8" if mime.startswith("text/") or "javascript" in mime else mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if target.name == "service-worker.js":
            self.send_header("Service-Worker-Allowed", "/")
            self.send_header("Cache-Control", "no-cache")
        elif parse_qs(urlparse(self.path).query).get("v"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        elif target.suffix.lower() in (".html", ".js", ".css", ".webmanifest"):
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    def serve_audio(self, path):
        """Entrega música por segmentos para reproductores móviles."""
        size = path.stat().st_size
        start, end = 0, size - 1
        requested = self.headers.get("Range")
        if requested:
            try:
                unit, value = requested.split("=", 1)
                first, last = value.split("-", 1)
                if unit != "bytes" or "," in value:
                    raise ValueError
                if first:
                    start = int(first)
                    end = min(int(last), end) if last else end
                else:
                    start = max(0, size - int(last))
                if not 0 <= start <= end < size:
                    raise ValueError
            except ValueError:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
        self.send_response(206 if requested else 200)
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end-start+1))
        if requested:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        try:
            with path.open("rb") as stream:
                stream.seek(start)
                remaining = end-start+1
                while remaining:
                    chunk = stream.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass


def serve(host=None, port=None):
    """Start locally on loopback or use the hosting platform's public port."""
    hosted = "PORT" in os.environ
    host = host or ("0.0.0.0" if hosted else "127.0.0.1")
    port = int(port or os.environ.get("PORT", "8765"))
    httpd = ThreadingHTTPServer((host, port), Handler)
    print(f"Puma Blast UNAH web en http://{host}:{port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        httpd.server_close()

if __name__ == "__main__":
    serve()
