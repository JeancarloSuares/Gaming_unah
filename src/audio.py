"""Non-blocking music and sound-effect management for Puma Blast UNAH."""
from pathlib import Path
from array import array
import math
import random
import pygame

class AudioManager:
    MUSIC_FILE = "ES_Oedo Koh - Sulu.mp3"
    DEFEAT_FILE = "ES_Cartoon, Musical, Funny, Teasing - Epidemic Sound.mp3"

    def __init__(self, music_volume=0.35, effects_volume=0.75):
        self.music_volume = float(music_volume)
        self.effects_volume = float(effects_volume)
        self.music_path = Path(__file__).resolve().parent.parent / "assets" / "sounds" / self.MUSIC_FILE
        self.defeat_path = Path(__file__).resolve().parent.parent / "assets" / "sounds" / self.DEFEAT_FILE
        self.music_ready = False
        self.defeat_sound = None
        self.music_active = False
        self.effects = {}
        self.music_paths = sorted((self.music_path.parent / "music").glob("*.mp3"))
        self.last_music = None
        try:
            if not pygame.mixer.get_init():
                pygame.mixer.init()
            if self.music_path.is_file():
                pygame.mixer.music.load(str(self.music_path))
                pygame.mixer.music.set_volume(self.music_volume)
                self.music_ready = True
            else:
                print(f"[Audio] No se encontró la música: {self.music_path}")
            if self.defeat_path.is_file():
                self.defeat_sound = pygame.mixer.Sound(str(self.defeat_path))
                self.defeat_sound.set_volume(self.effects_volume)
            else:
                print(f"[Audio] No se encontró el sonido de derrota: {self.defeat_path}")
        except (pygame.error, OSError) as exc:
            print(f"[Audio] El audio no está disponible: {exc}")

    def start_music(self):
        try:
            if not pygame.mixer.get_init():
                return
            choices = [path for path in self.music_paths if path != self.last_music]
            if choices or self.music_paths:
                path = random.choice(choices or self.music_paths)
                pygame.mixer.music.load(str(path))
                pygame.mixer.music.set_volume(self.music_volume)
                self.last_music = path
                self.music_ready = True
            if not self.music_ready:
                return
            pygame.mixer.music.play(-1)
            self.music_active = True
        except (pygame.error, OSError) as exc:
            print(f"[Audio] No se pudo iniciar la música: {exc}")

    def stop_music(self):
        if not self.music_ready:
            return
        try:
            pygame.mixer.music.stop()
        except pygame.error as exc:
            print(f"[Audio] No se pudo detener la música: {exc}")
        self.music_active = False

    def play_defeat(self):
        self.stop_music()
        if self.defeat_sound:
            try:
                self.defeat_sound.play()
            except pygame.error as exc:
                print(f"[Audio] No se pudo reproducir el sonido de derrota: {exc}")

    def play_effect(self, kind):
        """Reproduce efectos breves, generados una sola vez para el mezclador."""
        if not pygame.mixer.get_init() or self.effects_volume <= 0:
            return
        try:
            if kind not in self.effects:
                self.effects[kind] = self._make_effect(kind)
            sound = self.effects[kind]
            if sound:
                sound.set_volume(self.effects_volume * .7)
                sound.play()
        except (pygame.error, ValueError):
            pass

    def _make_effect(self, kind):
        rate, sample_format, channels = pygame.mixer.get_init()
        if sample_format != -16:
            return None
        duration = {"swap": .09, "invalid": .16, "clear": .15, "horizontal": .24,
                    "vertical": .24, "area": .38, "cross": .48, "color": .40}.get(kind, .15)
        rng = random.Random(42)
        samples = array("h")
        phase = 0.0
        for i in range(int(rate * duration)):
            t = i / rate
            p = t / duration
            envelope = min(1, t / .008) * (1-p) ** 1.7
            noise = rng.uniform(-1, 1)
            if kind == "color":
                frequency = 950 + 1900 * abs(math.sin(34*t)) * (1-p)
                texture = noise * (.6 if int(t*55) % 3 == 0 else .15)
            elif kind in ("area", "cross"):
                frequency = 145 * (1-p) + 38
                texture = noise * .75
            elif kind in ("horizontal", "vertical"):
                frequency = 800-560*p if kind == "horizontal" else 420+680*p
                texture = noise * .25
            elif kind == "invalid":
                frequency, texture = 240-130*p, noise * .1
            elif kind == "swap":
                frequency, texture = 350+220*p, 0
            else:
                frequency, texture = 580+330*p, 0
            phase += 2*math.pi*frequency/rate
            value = int(18000 * envelope * max(-1, min(1, math.sin(phase)*.55 + texture)))
            samples.extend([value] * channels)
        return pygame.mixer.Sound(buffer=samples.tobytes())

    def set_music_volume(self, value):
        self.music_volume = max(0.0, min(1.0, float(value)))
        if self.music_ready:
            try:
                pygame.mixer.music.set_volume(self.music_volume)
            except pygame.error:
                pass

    def set_effects_volume(self, value):
        self.effects_volume = max(0.0, min(1.0, float(value)))
        if self.defeat_sound:
            self.defeat_sound.set_volume(self.effects_volume)
        for sound in self.effects.values():
            if sound:
                sound.set_volume(self.effects_volume * .7)
