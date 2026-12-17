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
from urllib.parse import unquote, urlparse

if "PORT" in os.environ:
    os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
    os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

import pygame

from src.audio import AudioManager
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
        self.audio = AudioManager()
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
            self.defeat_played = False
            if start_audio:
                self.audio.start_music()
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
                "audio": {"music_volume": self.audio.music_volume,
                          "effects_volume": self.audio.effects_volume},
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
                hit, groups = self.board.clear_matches()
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
                    "before": before,
                    "falls": [list(item) for item in falls],
                    "after": deepcopy(self.board.grid),
                })

            reshuffled = False
            if not self.board.has_move():
                reshuffled = self.board.reshuffle()
            if self.score >= self.target:
                self.result = "won"
                self.audio.stop_music()
            elif self.moves <= 0:
                self.result = "lost"
                if not self.defeat_played:
                    self.audio.play_defeat()
                    self.defeat_played = True
            return {"valid": True, "swap_board": swap_board, "cascades": cascades,
                    "reshuffled": reshuffled, **self.state()}

    def set_audio(self, music_volume=None, effects_volume=None):
        with self.lock:
            if music_volume is not None:
                self.audio.set_music_volume(music_volume)
            if effects_volume is not None:
                self.audio.set_effects_volume(effects_volume)
            return self.state()

SESSION = GameSession()

class Handler(BaseHTTPRequestHandler):
    server_version = "PumaRushUNAH/1.0"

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
            SESSION.audio.stop_music()
            return self.json(200, {"ok": True})
        if parsed.path == "/api/pause":
            try:
                pygame.mixer.music.pause()
            except pygame.error:
                pass
            return self.json(200, {"ok": True})
        if parsed.path == "/api/resume":
            SESSION.audio.start_music()
            try:
                pygame.mixer.music.unpause()
            except pygame.error:
                pass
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
        content = target.read_bytes()
        mime = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if target.suffix == ".webmanifest":
            mime = "application/manifest+json"
        self.send_response(200)
        self.send_header("Content-Type", f"{mime}; charset=utf-8" if mime.startswith("text/") or "javascript" in mime else mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if target.name == "service-worker.js":
            self.send_header("Service-Worker-Allowed", "/")
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)


def serve(host=None, port=None):
    """Start locally on loopback or use the hosting platform's public port."""
    hosted = "PORT" in os.environ
    host = host or ("0.0.0.0" if hosted else "127.0.0.1")
    port = int(port or os.environ.get("PORT", "8765"))
    pygame.init()
    httpd = ThreadingHTTPServer((host, port), Handler)
    print(f"PumaRush UNAH web en http://{host}:{port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        SESSION.audio.stop_music()
        httpd.server_close()
        pygame.quit()

if __name__ == "__main__":
    serve()
