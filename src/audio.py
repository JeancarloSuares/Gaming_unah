"""Non-blocking music and sound-effect management for PumaRush UNAH."""
from pathlib import Path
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
        if not self.music_ready:
            return
        try:
            if not pygame.mixer.music.get_busy():
                pygame.mixer.music.play(-1)
            self.music_active = True
        except pygame.error as exc:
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
