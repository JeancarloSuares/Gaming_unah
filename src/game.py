"""Partida, animaciones por tiempo y presentación arcade de Puma Blast UNAH."""
import math
import random
from pathlib import Path
import pygame
import config
from src.board import Board
from src.assets import build_game_sprites
from src.particles import Particle
from src.audio import AudioManager
from src.ui import draw_button

class Game:
    def __init__(self):
        self.screen = pygame.display.set_mode((config.WIDTH, config.HEIGHT))
        pygame.display.set_caption(config.TITLE)
        self.clock = pygame.time.Clock()
        self.font = pygame.font.SysFont("consolas", 19, bold=True)
        self.small = pygame.font.SysFont("consolas", 14, bold=True)
        self.tiny = pygame.font.SysFont("consolas", 11, bold=True)
        self.big = pygame.font.SysFont("consolas", 36, bold=True)
        self.sprites = build_game_sprites(self.tiny)
        self.scaled_sprites = {}
        self.flash_layer = None
        self.audio = AudioManager()
        self.level = 1
        self.score = 0
        self.moves = 25
        self.board = Board(colors=10)
        self.selected = None
        self.particles = []
        self.effect_flashes = []
        self.animation = None
        self.cascade_index = 0
        self.celebration = 0.0
        self.screen_state = "menu"
        self.transition_alpha = 0
        self.menu_time = 0.0
        self.idle_time = 0.0
        self.hint_move = None
        self.hint_visible = 0.0
        self.hint_pulse = 0.0
        self.paused = False
        self.finished = ""
        self.defeat_audio_played = False
        self.notice = "ELIGE UNA FICHA Y DESPUÉS OTRA ADYACENTE"
        self.notice_time = 4.0
        self._campus = self._make_campus()
        self.mascot_sprite = self._make_mascot_sprite()

    @property
    def target(self):
        return config.LEVEL_TARGETS[min(self.level - 1, len(config.LEVEL_TARGETS) - 1)]

    def run(self):
        running = True
        while running:
            dt = min(self.clock.tick(config.FPS) / 1000, .05)
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    running = False
                elif event.type == pygame.KEYDOWN:
                    if event.key == pygame.K_ESCAPE:
                        if self.screen_state == "settings":
                            self.set_screen("menu")
                        elif self.screen_state == "game" and not self.animation and not self.finished:
                            self.paused = not self.paused
                    elif event.key == pygame.K_r:
                        if self.screen_state == "game":
                            self.new_game()
                elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                    self.click(event.pos)
            if self.screen_state != "game" or not self.paused:
                self.update(dt)
            self.draw()

    def update(self, dt):
        self.menu_time += dt
        self.transition_alpha = max(0, self.transition_alpha - 640*dt)
        if self.screen_state != "game":
            return
        self.notice_time = max(0, self.notice_time - dt)
        self.celebration = max(0, self.celebration - dt)
        self.hint_pulse += dt
        for particle in self.particles:
            particle.update(dt)
        self.particles = [p for p in self.particles if p.life > 0]
        for flash in self.effect_flashes:
            flash[3] -= dt
        self.effect_flashes = [flash for flash in self.effect_flashes if flash[3] > 0]
        if not self.paused and not self.finished and not self.animation:
            if self.hint_move:
                self.hint_visible -= dt
                if self.hint_visible <= 0:
                    self.hint_move = None
            else:
                self.idle_time += dt
                if self.idle_time >= 8.0:
                    self.hint_move = self.board.find_valid_move()
                    self.hint_visible = 2.8 if self.hint_move else 0
                    self.idle_time = 0
        if not self.animation:
            return
        self.animation["elapsed"] += dt
        if self.animation["elapsed"] < self.animation["duration"]:
            return
        phase = self.animation["phase"]
        if phase == "swap" or phase == "reject":
            if phase == "swap":
                self.begin_clear()
            else:
                self.animation = None
            return
        if phase == "clear":
            hit = self.animation["hit"]
            falls = self.board.collapse(hit)
            self.animation = None
            if falls:
                distance = max(abs(start - end) for _, _, start, end in falls)
                self.animation = {"phase": "fall", "elapsed": 0,
                                  "duration": .13 + .045 * distance, "falls": falls}
            return
        if phase == "fall":
            self.animation = None
            self.cascade_index += 1
            self.begin_clear()
            return
        if phase == "shuffle":
            self.animation = None
            self.finish_turn()

    def new_game(self):
        self.score = 0
        self.moves = max(15, 26 - self.level)
        self.board = Board(colors=10)
        self.effect_flashes = []
        self.finished = ""
        self.selected = None
        self.animation = None
        self.cascade_index = 0
        self.idle_time = 0
        self.hint_move = None
        self.hint_visible = 0
        self.paused = False
        self.set_screen("game")
        self.defeat_audio_played = False
        self.audio.start_music()
        self.notice = "¡NUEVA PARTIDA! COMBINA 3 FICHAS O MÁS"
        self.notice_time = 3

    def click(self, pos):
        if self.screen_state == "menu":
            if self.menu_play_rect().collidepoint(pos):
                self.new_game()
            elif self.menu_settings_rect().collidepoint(pos):
                self.set_screen("settings")
            elif self.menu_quit_rect().collidepoint(pos):
                pygame.event.post(pygame.event.Event(pygame.QUIT))
            return
        if self.screen_state == "settings":
            self.handle_settings_click(pos)
            return
        # Any gameplay click resets the hint's independent inactivity timer.
        self.idle_time = 0
        self.hint_move = None
        self.hint_visible = 0
        if self.paused:
            if pygame.Rect(510, 400, 260, 58).collidepoint(pos):
                self.paused = False
            elif pygame.Rect(510, 485, 260, 58).collidepoint(pos):
                self.return_to_menu()
            return
        if self.finished:
            if pygame.Rect(510, 400, 260, 58).collidepoint(pos):
                if self.finished == "¡NIVEL COMPLETADO!":
                    self.level += 1
                self.new_game()
            elif pygame.Rect(510, 485, 260, 58).collidepoint(pos):
                self.return_to_menu()
            return
        if self.animation:
            return
        if pygame.Rect(1123, 31, 125, 45).collidepoint(pos):
            self.paused = True
            return
        if any(rect.collidepoint(pos) for rect in self.booster_rects()):
            self.notice = "POTENCIADORES UNIVERSITARIOS"
            self.notice_time = 1.5
            return
        cell = self.cell_at(pos)
        if cell is None:
            return
        if self.selected is None:
            self.selected = cell
            return
        if cell == self.selected:
            self.selected = None
            return
        if not self.board.adjacent(cell, self.selected):
            self.selected = cell
            return

        first, second = self.selected, cell
        before = [row[:] for row in self.board.grid]
        self.selected = None
        self.audio.play_effect("swap")
        if self.board.swap(first, second):
            self.moves -= 1
            self.cascade_index = 0
            self.animation = {"phase": "swap", "elapsed": 0, "duration": .15,
                              "before": before, "cells": (first, second)}
        else:
            self.audio.play_effect("invalid")
            self.animation = {"phase": "reject", "elapsed": 0, "duration": .22,
                              "before": before, "cells": (first, second)}
            self.notice = "ESE CAMBIO NO FORMA UNA COMBINACIÓN"
            self.notice_time = 1.5

    def begin_clear(self):
        before = [row[:] for row in self.board.grid]
        hit, groups, created, effects = self.board.resolve_wave()
        if not hit:
            self.settle_board()
            return
        points = 0
        for size in groups:
            base = 30 if size == 3 else 60 if size == 4 else 100
            points += base * (self.cascade_index + 1)
        self.score += points
        self.celebration = .9
        combo = self.cascade_index + 1
        self.notice = f"¡COMBO X{combo}!  +{points:,} PUNTOS" if combo > 1 else f"¡BUENA COMBINACIÓN!  +{points:,} PUNTOS"
        self.notice_time = 2.0
        self.spawn_particles(hit)
        if not effects:
            self.audio.play_effect("clear")
        for index, (row, col, effect) in enumerate(effects):
            if index < 4:
                self.audio.play_effect(effect)
            self.effect_flashes.append([row, col, effect, .45])
            affected = ([(r, c) for r in range(config.ROWS) for c in range(config.COLS)
                         if abs(r-row) <= 1 or abs(c-col) <= 1] if effect == "cross"
                        else [(row, c) for c in range(config.COLS)] if effect == "horizontal"
                        else [(r, col) for r in range(config.ROWS)] if effect == "vertical"
                        else [(r, c) for r in range(config.ROWS) for c in range(config.COLS)
                              if effect == "color" or (abs(r-row) <= 1 and abs(c-col) <= 1)])
            self.spawn_particles(affected)
        self.animation = {"phase": "clear", "elapsed": 0, "duration": .23,
                          "snapshot": before, "hit": hit}

    def settle_board(self):
        if not self.board.has_move():
            before = [row[:] for row in self.board.grid]
            self.board.reshuffle()
            self.animation = {"phase": "shuffle", "elapsed": 0, "duration": .48,
                              "before": before}
            self.notice = "SIN JUGADAS: ¡MEZCLANDO FICHAS!"
            self.notice_time = 2.0
            return
        self.finish_turn()

    def finish_turn(self):
        if self.score >= self.target:
            self.finished = "¡NIVEL COMPLETADO!"
        elif self.moves <= 0:
            self.finished = "FIN DE MOVIMIENTOS"
            if not self.defeat_audio_played:
                self.audio.play_defeat()
                self.defeat_audio_played = True

    def set_screen(self, state):
        self.screen_state = state
        self.transition_alpha = 185

    def return_to_menu(self):
        self.audio.stop_music()
        self.paused = False
        self.finished = ""
        self.animation = None
        self.set_screen("menu")

    @staticmethod
    def menu_play_rect(): return pygame.Rect(690, 338, 285, 64)

    @staticmethod
    def menu_settings_rect(): return pygame.Rect(690, 428, 285, 64)

    @staticmethod
    def menu_quit_rect(): return pygame.Rect(690, 518, 285, 64)

    def handle_settings_click(self, pos):
        music_track = pygame.Rect(470, 327, 340, 24)
        effects_track = pygame.Rect(470, 420, 340, 24)
        if music_track.inflate(0, 24).collidepoint(pos):
            self.audio.set_music_volume((pos[0]-music_track.x)/music_track.w)
        elif effects_track.inflate(0, 24).collidepoint(pos):
            self.audio.set_effects_volume((pos[0]-effects_track.x)/effects_track.w)
        elif pygame.Rect(510, 530, 260, 58).collidepoint(pos):
            self.set_screen("menu")

    def _button(self, rect, label, hover=False, primary=False):
        draw_button(self.screen, rect, label, self.font, hover, primary, config.GOLD)

    def cell_at(self, pos):
        x, y = pos
        x -= config.BOARD_X + config.BOARD_PAD
        y -= config.BOARD_Y + config.BOARD_PAD
        col, row = x // config.TILE, y // config.TILE
        if 0 <= row < config.ROWS and 0 <= col < config.COLS:
            return int(row), int(col)
        return None

    def spawn_particles(self, positions):
        for row, col in positions:
            x = config.BOARD_X + config.BOARD_PAD + col * config.TILE + config.TILE // 2
            y = config.BOARD_Y + config.BOARD_PAD + row * config.TILE + config.TILE // 2
            for _ in range(5):
                self.particles.append(Particle(x, y, random.choice(config.CANDY_COLORS)))

    def draw(self):
        self.screen.blit(self._campus, (0, 0))
        if self.screen_state == "menu":
            self.draw_menu()
            pygame.display.flip()
            return
        if self.screen_state == "settings":
            self.draw_settings()
            pygame.display.flip()
            return
        self.draw_header()
        self.draw_mascot()
        self.draw_panel()
        self.draw_board()
        self.draw_boosters()
        for particle in self.particles:
            pygame.draw.rect(self.screen, particle.color,
                             (int(particle.x), int(particle.y), 5, 5))
        self.draw_effect_flashes()
        if self.notice_time > 0 and not self.finished and not self.paused:
            self.text(self.notice, 557, 99, 12, config.WHITE)
        if self.paused:
            self.overlay("PAUSA", "EL TABLERO ESPERA TU REGRESO", show_menu=True)
        elif self.finished:
            subtitle = "¡OBJETIVO ALCANZADO!" if self.score >= self.target else "INTÉNTALO OTRA VEZ"
            self.overlay(self.finished, subtitle, show_menu=True)
        if self.transition_alpha > 0:
            self._draw_transition()
        pygame.display.flip()

    def draw_menu(self):
        # Dark glass panel and warm highlights frame a clear three-action menu.
        panel = pygame.Surface((570, 500), pygame.SRCALPHA)
        panel.fill((4, 30, 66, 224))
        self.screen.blit(panel, (635, 143))
        pygame.draw.rect(self.screen, config.GOLD, (635,143,570,500), 3, border_radius=18)
        title_shadow = self.big.render("PUMA BLAST UNAH", True, (9,25,49))
        title = pygame.font.SysFont("consolas", 48, bold=True).render("PUMA BLAST UNAH", True, config.GOLD)
        self.screen.blit(title_shadow, title_shadow.get_rect(center=(920,225+3)))
        self.screen.blit(title, title.get_rect(center=(920,225)))
        self.text("MATCH-3 UNIVERSITARIO", 0, 268, 16, (221,239,255), center=True)
        self._button(self.menu_play_rect(), "JUGAR", self.menu_play_rect().collidepoint(pygame.mouse.get_pos()), True)
        self._button(self.menu_settings_rect(), "CONFIGURACIÓN", self.menu_settings_rect().collidepoint(pygame.mouse.get_pos()))
        self._button(self.menu_quit_rect(), "SALIR", self.menu_quit_rect().collidepoint(pygame.mouse.get_pos()))
        self.draw_menu_mascot()
        if self.transition_alpha > 0:
            self._draw_transition()

    def draw_menu_mascot(self):
        # Scale proportionally, keeping transparency and the original silhouette.
        source = self.mascot_sprite
        factor = min(1.45, 315 / source.get_height())
        size = (int(source.get_width()*factor), int(source.get_height()*factor))
        sprite = pygame.transform.smoothscale(source, size)
        bob = int(math.sin(self.menu_time*2.2)*5)
        self.screen.blit(sprite, (211, 279+bob))
        self.text("¡BIENVENIDO!", 203, 632, 15, config.WHITE)

    def draw_settings(self):
        panel=pygame.Rect(300,115,680,500)
        pygame.draw.rect(self.screen,(5,30,66),panel,border_radius=18)
        pygame.draw.rect(self.screen,config.GOLD,panel,3,border_radius=18)
        self.text("CONFIGURACIÓN",0,157,34,config.GOLD,center=True)
        self.text("VOLUMEN DE MÚSICA",470,270,17,config.WHITE)
        self._volume_slider(470,327,self.audio.music_volume)
        self.text("VOLUMEN DE EFECTOS",470,365,17,config.WHITE)
        self._volume_slider(470,420,self.audio.effects_volume)
        self.text("Haz clic en la barra para ajustar cada volumen",0,471,13,(205,221,240),center=True)
        back=pygame.Rect(510,530,260,58)
        self._button(back,"VOLVER",back.collidepoint(pygame.mouse.get_pos()),True)
        if self.transition_alpha > 0:
            self._draw_transition()

    def _volume_slider(self,x,y,value):
        pygame.draw.rect(self.screen,(49,76,108),(x,y,340,12),border_radius=6)
        pygame.draw.rect(self.screen,config.GOLD,(x,y,int(340*value),12),border_radius=6)
        knob_x=x+int(340*value)
        pygame.draw.circle(self.screen,config.WHITE,(knob_x,y+6),11)
        pygame.draw.circle(self.screen,config.BLUE_BRIGHT,(knob_x,y+6),7)

    def _draw_transition(self):
        veil=pygame.Surface((config.WIDTH,config.HEIGHT),pygame.SRCALPHA)
        veil.fill((3,16,37,int(self.transition_alpha)))
        self.screen.blit(veil,(0,0))

    def _make_campus(self):
        campus_path = Path(__file__).resolve().parent.parent / "assets" / "images" / "backgrounds" / "campus.png"
        if campus_path.is_file():
            return pygame.transform.scale(pygame.image.load(str(campus_path)).convert(),
                                          (config.WIDTH, config.HEIGHT))
        bg = pygame.Surface((config.WIDTH, config.HEIGHT))
        bg.fill((60, 147, 239))
        # Pixel clouds and distant green hills
        for x, y in ((90, 80), (500, 64), (1060, 97), (1125, 45)):
            pygame.draw.rect(bg, (245, 250, 255), (x, y + 12, 95, 22))
            pygame.draw.rect(bg, (245, 250, 255), (x + 19, y, 54, 42))
            pygame.draw.rect(bg, (198, 224, 250), (x + 9, y + 31, 84, 7))
        pygame.draw.rect(bg, (61, 144, 80), (0, 258, 1280, 462))
        pygame.draw.rect(bg, (41, 116, 66), (0, 355, 1280, 365))
        # Main campus building, shaded into chunky pixel-art planes
        pygame.draw.polygon(bg, (222, 183, 151), [(430, 274), (678, 139), (902, 196), (902, 441), (430, 441)])
        pygame.draw.polygon(bg, (244, 210, 176), [(430, 274), (678, 139), (678, 441), (430, 441)])
        pygame.draw.polygon(bg, (190, 145, 124), [(678, 139), (902, 196), (902, 226), (678, 178)])
        for row in range(3):
            for col in range(5):
                x, y = 459 + col * 42, 278 + row * 49
                pygame.draw.rect(bg, (39, 79, 112), (x, y, 25, 29))
                pygame.draw.rect(bg, (253, 222, 181), (x - 4, y - 5, 33, 5))
        for row in range(3):
            for col in range(4):
                x, y = 709 + col * 43, 238 + row * 51
                pygame.draw.rect(bg, (39, 79, 112), (x, y, 25, 31))
                pygame.draw.rect(bg, (252, 218, 176), (x - 4, y - 5, 33, 5))
        # Campus walk, bushes and blocky trees
        pygame.draw.polygon(bg, (213, 200, 168), [(455, 720), (659, 442), (872, 442), (1072, 720)])
        for x, y in ((333, 308), (978, 322), (1176, 260), (45, 320)):
            pygame.draw.rect(bg, (93, 62, 43), (x + 28, y + 72, 18, 94))
            for dx, dy, w, h in ((0,28,52,54),(18,0,60,58),(45,34,45,50)):
                pygame.draw.rect(bg, (34, 135, 68), (x+dx, y+dy, w, h))
                pygame.draw.rect(bg, (70, 172, 81), (x+dx+7, y+dy+7, w-20, 13))
        # Tiny flowers bring the reference's bright campus edges into the scene.
        for x in range(15, 1280, 53):
            pygame.draw.rect(bg, (248, 96, 157), (x, 472 + (x % 3) * 11, 7, 7))
        return bg

    def draw_header(self):
        # Gold-edged institutional plaque inspired by the supplied reference.
        pygame.draw.rect(self.screen, (10, 30, 60), (25, 18, 352, 86), border_radius=8)
        pygame.draw.rect(self.screen, config.GOLD, (20, 13, 352, 86), 4, border_radius=8)
        self.text("UNAH", 39, 23, 31, config.GOLD)
        self.text("CRUSH", 148, 23, 31, config.WHITE)
        self.text("UNIVERSIDAD NACIONAL AUTÓNOMA", 40, 66, 12, config.WHITE)
        pygame.draw.rect(self.screen, (5, 40, 91), (1120, 31, 128, 45), border_radius=7)
        pygame.draw.rect(self.screen, config.GOLD, (1120, 31, 128, 45), 2, border_radius=7)
        self.text("Ⅱ  PAUSA", 1142, 43, 14, config.WHITE)

    def _make_mascot_sprite(self):
        mascot_path = Path(__file__).resolve().parent.parent / "assets" / "images" / "mascot" / "puma_idle.png"
        if mascot_path.is_file():
            return pygame.image.load(str(mascot_path)).convert_alpha()
        previous_screen = self.screen
        canvas = pygame.Surface((config.WIDTH, config.HEIGHT), pygame.SRCALPHA)
        self.screen = canvas
        try:
            self._paint_mascot()
        finally:
            self.screen = previous_screen
        return canvas.subsurface((61, 393, 235, 320)).copy()

    def draw_mascot(self):
        bounce = int(math.sin((.9-self.celebration)*18) * 9) if self.celebration > 0 else 0
        factor = min(1.0, 300 / self.mascot_sprite.get_height())
        size = (int(self.mascot_sprite.get_width()*factor),
                int(self.mascot_sprite.get_height()*factor))
        sprite = pygame.transform.smoothscale(self.mascot_sprite, size)
        self.screen.blit(sprite, (77, 403-bounce))
        if self.celebration > 0:
            for x,y in ((92,405),(254,432),(275,483)):
                pygame.draw.rect(self.screen,config.GOLD,(x,y,5,16))
                pygame.draw.rect(self.screen,config.GOLD,(x-5,y+5,15,5))

    def _paint_mascot(self):
        # Independent chunky pixel shapes: a cheerful puma wearing a UNAH uniform.
        x, y = 61, 393
        fur, dark, cream = (255, 181, 38), (27, 31, 48), (255, 239, 218)
        # Tail and torso
        pygame.draw.rect(self.screen, dark, (x+13, y+132, 69, 23), border_radius=10)
        pygame.draw.rect(self.screen, fur, (x+12, y+126, 66, 17), border_radius=9)
        pygame.draw.rect(self.screen, dark, (x+65, y+145, 117, 112), border_radius=19)
        pygame.draw.rect(self.screen, (0, 59, 112), (x+72, y+152, 103, 98), border_radius=16)
        pygame.draw.rect(self.screen, config.GOLD, (x+72, y+152, 103, 9))
        crest = self.small.render("UNAH", True, config.GOLD)
        self.screen.blit(crest, crest.get_rect(center=(x+124, y+193)))
        # Legs and shoes
        pygame.draw.rect(self.screen, fur, (x+79, y+229, 35, 52), border_radius=9)
        pygame.draw.rect(self.screen, fur, (x+140, y+229, 34, 52), border_radius=9)
        pygame.draw.rect(self.screen, (246, 247, 245), (x+64, y+268, 60, 21), border_radius=8)
        pygame.draw.rect(self.screen, (246, 247, 245), (x+126, y+268, 61, 21), border_radius=8)
        pygame.draw.rect(self.screen, (18, 75, 147), (x+70, y+282, 53, 8))
        pygame.draw.rect(self.screen, (18, 75, 147), (x+131, y+282, 53, 8))
        # Raised arm with paw
        pygame.draw.polygon(self.screen, dark, [(x+157,y+172),(x+191,y+122),(x+211,y+135),(x+187,y+198)])
        pygame.draw.polygon(self.screen, fur, [(x+161,y+170),(x+190,y+128),(x+202,y+138),(x+180,y+191)])
        pygame.draw.rect(self.screen, dark, (x+181,y+108,38,37), border_radius=10)
        pygame.draw.rect(self.screen, fur, (x+185,y+111,31,30), border_radius=9)
        # Head, ears and muzzle
        pygame.draw.polygon(self.screen, dark, [(x+46,y+69),(x+43,y+25),(x+78,y+44),(x+105,y+35),(x+139,y+43),(x+175,y+22),(x+176,y+73),(x+166,y+126),(x+142,y+145),(x+79,y+145),(x+55,y+123)])
        pygame.draw.polygon(self.screen, fur, [(x+53,y+67),(x+51,y+35),(x+80,y+51),(x+106,y+42),(x+139,y+49),(x+168,y+33),(x+168,y+72),(x+158,y+119),(x+139,y+136),(x+81,y+136),(x+62,y+117)])
        pygame.draw.polygon(self.screen, (255,220,178), [(x+56,y+42),(x+63,y+51),(x+76,y+54),(x+63,y+66)])
        pygame.draw.polygon(self.screen, (255,220,178), [(x+163,y+41),(x+154,y+52),(x+143,y+55),(x+158,y+66)])
        pygame.draw.ellipse(self.screen, dark, (x+72,y+77,22,23)); pygame.draw.ellipse(self.screen, dark, (x+132,y+77,22,23))
        pygame.draw.rect(self.screen, config.WHITE, (x+78,y+81,7,7)); pygame.draw.rect(self.screen, config.WHITE, (x+138,y+81,7,7))
        pygame.draw.polygon(self.screen, cream, [(x+67,y+107),(x+91,y+98),(x+111,y+105),(x+130,y+98),(x+153,y+107),(x+143,y+130),(x+120,y+137),(x+95,y+135),(x+76,y+126)])
        pygame.draw.polygon(self.screen, dark, [(x+104,y+106),(x+119,y+106),(x+115,y+114),(x+109,y+114)])
        pygame.draw.arc(self.screen, dark, (x+92,y+111,41,29), math.pi, 2*math.pi, 4)
        pygame.draw.rect(self.screen, (233,57,67), (x+108,y+128,16,8))
        for sx in (40, 188):
            pygame.draw.line(self.screen, config.GOLD, (x+sx,y+11), (x+sx-5,y-2), 5)

    def draw_panel(self):
        # Compact inset panels echo the framed score and moves cards in the image.
        self._card((325, 122, 205, 180), "MOVIMIENTOS", str(self.moves), (163, 44, 77))
        self._card((325, 320, 205, 244), "PUNTOS", f"{self.score:,}", (20, 78, 153))
        self.text(f"META  {self.target:,}", 345, 413, 14, config.WHITE)
        pygame.draw.rect(self.screen, (8, 40, 83), (345, 439, 165, 13), border_radius=6)
        progress = min(1, self.score / max(1, self.target))
        pygame.draw.rect(self.screen, config.GOLD, (345, 439, int(165 * progress), 13), border_radius=6)
        self.text(f"{int(progress*100)}%", 470, 455, 12, config.WHITE)
        # Earned stars advance with the level objective.
        for i in range(3):
            star_color = config.GOLD if progress >= (i+1)/3 else (79, 89, 123)
            self._draw_star(369 + i*54, 502, 19, star_color)
        self.text(f"NIVEL {self.level:02d}", 345, 542, 14, config.WHITE)
        pygame.draw.rect(self.screen,(14,55,108),(340,574,176,25),border_radius=6)
        self.text("R  REINICIAR", 351, 580, 12, (225,237,250))

    def _card(self, rect, title, value, color):
        pygame.draw.rect(self.screen, (11, 27, 52), (rect[0]+5,rect[1]+6,rect[2],rect[3]), border_radius=10)
        pygame.draw.rect(self.screen, config.GOLD, rect, 3, border_radius=10)
        inner = (rect[0]+7,rect[1]+7,rect[2]-14,rect[3]-14)
        pygame.draw.rect(self.screen, color, inner, border_radius=7)
        self.text(title, rect[0]+18, rect[1]+17, 14, config.WHITE)
        self.text(value, rect[0]+20, rect[1]+60, 34, config.WHITE)
        if title == "MOVIMIENTOS":
            self._draw_paw(rect[0]+153, rect[1]+91, 32)

    def _draw_paw(self, x, y, size):
        c=(255,199,44)
        for ox,oy,r in ((2,3,5),(12,0,5),(23,3,5),(3,15,5),(22,15,5)):
            pygame.draw.circle(self.screen,c,(x+ox,y+oy),r)
        pygame.draw.ellipse(self.screen,c,(x+5,y+10,20,18))

    def _draw_star(self, x, y, radius, color):
        points=[]
        for i in range(10):
            a=-math.pi/2+i*math.pi/5
            rad=radius if i%2==0 else radius*.45
            points.append((x+math.cos(a)*rad,y+math.sin(a)*rad))
        pygame.draw.polygon(self.screen, (10,31,61), [(px,py+2) for px,py in points])
        pygame.draw.polygon(self.screen, color, points)

    def draw_board(self):
        outer = pygame.Rect(config.BOARD_X,config.BOARD_Y,config.BOARD_W,config.BOARD_H)
        pygame.draw.rect(self.screen,(7,31,64),outer.move(0,5),border_radius=12)
        pygame.draw.rect(self.screen,(221,233,244),outer,border_radius=12)
        pygame.draw.rect(self.screen,config.GOLD,outer,3,border_radius=12)
        for row in range(config.ROWS):
            for col in range(config.COLS):
                x=config.BOARD_X+config.BOARD_PAD+col*config.TILE
                y=config.BOARD_Y+config.BOARD_PAD+row*config.TILE
                rect=pygame.Rect(x+2,y+2,config.TILE-7,config.TILE-7)
                pygame.draw.rect(self.screen,(196,216,235),rect.move(0,3),border_radius=7)
                pygame.draw.rect(self.screen,(238,245,251) if (row+col)%2==0 else (226,237,247),rect,border_radius=7)
                pygame.draw.rect(self.screen,(168,192,216),rect,1,border_radius=7)
        clip = self.screen.get_clip()
        self.screen.set_clip(outer)
        anim = self.animation
        if anim and anim["phase"] in ("swap", "reject"):
            self._draw_swap_animation(anim)
        elif anim and anim["phase"] == "clear":
            self._draw_clear_animation(anim)
        elif anim and anim["phase"] == "fall":
            self._draw_fall_animation(anim)
        elif anim and anim["phase"] == "shuffle":
            self._draw_shuffle_animation(anim)
        else:
            for row in range(config.ROWS):
                for col in range(config.COLS):
                    self._draw_item(row,col,self.board.grid[row][col])
        if self.selected and not self.animation:
            row,col=self.selected
            x=config.BOARD_X+config.BOARD_PAD+col*config.TILE
            y=config.BOARD_Y+config.BOARD_PAD+row*config.TILE
            pygame.draw.rect(self.screen,config.GOLD,(x+2,y+2,config.TILE-7,config.TILE-7),3,border_radius=6)
        if self.hint_move and self.hint_visible > 0 and not self.animation:
            glow=105+int(100*(.5+.5*math.sin(self.hint_pulse*5)))
            for row,col in self.hint_move:
                x=config.BOARD_X+config.BOARD_PAD+col*config.TILE
                y=config.BOARD_Y+config.BOARD_PAD+row*config.TILE
                overlay=pygame.Surface((config.TILE-3,config.TILE-3),pygame.SRCALPHA)
                pygame.draw.rect(overlay,(255,199,44,glow),(0,0,config.TILE-3,config.TILE-3),4,border_radius=7)
                self.screen.blit(overlay,(x+2,y+2))
        self.screen.set_clip(clip)

    def booster_rects(self):
        return [pygame.Rect(570+i*120, 646, 108, 61) for i in range(4)]

    def draw_boosters(self):
        """Bottom toolbar of standalone power-up buttons, as in the reference."""
        for i, rect in enumerate(self.booster_rects()):
            pygame.draw.rect(self.screen,(7,29,63),(rect.x+3,rect.y+4,rect.w,rect.h),border_radius=8)
            pygame.draw.rect(self.screen,(8,69,145),rect,border_radius=8)
            pygame.draw.rect(self.screen,config.GOLD,rect,3,border_radius=8)
            cx,cy=rect.centerx,rect.centery-2
            if i == 0:  # pixel hammer
                pygame.draw.line(self.screen,(183,213,241),(cx-5,cy+12),(cx+9,cy-7),7)
                pygame.draw.polygon(self.screen,(202,224,244),[(cx-16,cy-13),(cx+4,cy-23),(cx+15,cy-11),(cx-6,cy-1)])
                pygame.draw.polygon(self.screen,(110,152,195),[(cx-16,cy-13),(cx-6,cy-1),(cx-12,cy+3),(cx-22,cy-7)])
            elif i == 1:  # striped blue candy
                pygame.draw.ellipse(self.screen,(15,36,71),(cx-24,cy-15,48,31))
                pygame.draw.ellipse(self.screen,(37,137,247),(cx-21,cy-18,42,29))
                pygame.draw.polygon(self.screen,(244,249,255),[(cx-12,cy-16),(cx-4,cy-17),(cx+10,cy+8),(cx+2,cy+10)])
            elif i == 2:  # sprinkle bomb
                pygame.draw.circle(self.screen,(26,30,39),(cx,cy),20)
                pygame.draw.arc(self.screen,(255,187,31),(cx-22,cy-22,44,44),0,math.pi*1.7,4)
                for dx,dy,color in ((-8,-7,(238,68,60)),(6,-11,(69,182,249)),(11,4,(254,202,42)),(-7,8,(77,211,117)),(1,2,(244,98,212))):
                    pygame.draw.rect(self.screen,color,(cx+dx,cy+dy,5,5))
            else:  # wrapped booster
                pygame.draw.polygon(self.screen,(255,200,45),[(cx,cy-21),(cx+7,cy-9),(cx+20,cy-5),(cx+10,cy+4),(cx+8,cy+19),(cx,cy+10),(cx-9,cy+19),(cx-9,cy+5),(cx-20,cy-3),(cx-7,cy-9)])
                pygame.draw.rect(self.screen,(255,255,238),(cx-3,cy-14,6,29))
            pygame.draw.circle(self.screen,(7,35,76),(rect.right-5,rect.bottom-6),12)
            pygame.draw.circle(self.screen,config.GOLD,(rect.right-5,rect.bottom-6),11,2)
            self.text("+",rect.right-9,rect.bottom-15,13,config.WHITE)

    def draw_effect_flashes(self):
        if not self.effect_flashes:
            return
        if self.flash_layer is None:
            self.flash_layer = pygame.Surface((config.WIDTH, config.HEIGHT), pygame.SRCALPHA)
        layer = self.flash_layer
        layer.fill((0, 0, 0, 0))
        left = config.BOARD_X + config.BOARD_PAD
        top = config.BOARD_Y + config.BOARD_PAD
        for row, col, effect, life in self.effect_flashes:
            alpha = int(210 * min(1, life / .45))
            x, y = left + (col + .5) * config.TILE, top + (row + .5) * config.TILE
            color = (255, 208, 66, alpha)
            if effect == "horizontal":
                pygame.draw.line(layer, color, (left, y), (left + config.COLS * config.TILE, y), 12)
            elif effect == "vertical":
                pygame.draw.line(layer, color, (x, top), (x, top + config.ROWS * config.TILE), 12)
            elif effect == "cross":
                for offset in (-1, 0, 1):
                    yy, xx = y + offset * config.TILE, x + offset * config.TILE
                    pygame.draw.line(layer, color, (left, yy), (left + config.COLS * config.TILE, yy), 12)
                    pygame.draw.line(layer, color, (xx, top), (xx, top + config.ROWS * config.TILE), 12)
            elif effect == "area":
                pygame.draw.circle(layer, color, (int(x), int(y)), int(config.TILE * (1.6 - life)), 7)
            else:
                pygame.draw.circle(layer, color, (int(x), int(y)), int(config.TILE * (2.5 - life)), 6)
                rng = random.Random(row * 31 + col)
                destinations = rng.sample([(r, c) for r in range(config.ROWS)
                                           for c in range(config.COLS) if (r, c) != (row, col)], 16)
                for target_row, target_col in destinations:
                    end_x = left + (target_col + .5) * config.TILE
                    end_y = top + (target_row + .5) * config.TILE
                    points = [(x, y)]
                    for step in range(1, 5):
                        progress = step / 5
                        points.append((x + (end_x-x)*progress + rng.uniform(-10, 10),
                                       y + (end_y-y)*progress + rng.uniform(-10, 10)))
                    points.append((end_x, end_y))
                    pygame.draw.lines(layer, (55, 170, 255, alpha), False, points, 5)
                    pygame.draw.lines(layer, (235, 255, 255, alpha), False, points, 2)
        self.screen.blit(layer, (0, 0))

    def _cell_pos(self, row, col):
        return config.BOARD_X+config.BOARD_PAD+col*config.TILE, config.BOARD_Y+config.BOARD_PAD+row*config.TILE

    def _draw_item(self,row,col,kind,scale=1,alpha=255,position=None):
        if kind is None or scale <= 0.02:
            return
        cx,cy=self._cell_pos(row,col)
        cx+=config.TILE//2; cy+=config.TILE//2
        if position is not None:
            cx,cy=position
        size=max(1,int((config.TILE-10)*scale))
        if size == config.TILE - 10:
            if kind not in self.scaled_sprites:
                self.scaled_sprites[kind] = pygame.transform.scale(self.sprites[kind], (size, size))
            sprite = self.scaled_sprites[kind]
        else:
            sprite = pygame.transform.scale(self.sprites[kind], (size, size))
        if alpha < 255:
            sprite = sprite.copy()
            sprite.set_alpha(max(0,min(255,int(alpha))))
        self.screen.blit(sprite,(int(cx-size/2),int(cy-size/2)))

    def _draw_swap_animation(self, anim):
        elapsed=anim["elapsed"]/anim["duration"]
        if anim["phase"] == "reject":
            progress=1-abs(2*elapsed-1)
            progress=min(1,progress*1.4)
        else:
            raw=min(1,elapsed)
            progress=raw*raw*(3-2*raw)
        a,b=anim["cells"]
        for r in range(config.ROWS):
            for c in range(config.COLS):
                if (r,c) not in (a,b):
                    self._draw_item(r,c,self.board.grid[r][c])
        ar,ac=a; br,bc=b
        ax,ay=self._cell_pos(ar,ac); bx,by=self._cell_pos(br,bc)
        size=config.TILE//2
        self._draw_item(ar,ac,anim["before"][ar][ac],position=(ax+size+(bx-ax)*progress,ay+size+(by-ay)*progress))
        self._draw_item(br,bc,anim["before"][br][bc],position=(bx+size+(ax-bx)*progress,by+size+(ay-by)*progress))

    def _draw_clear_animation(self,anim):
        p=min(1,anim["elapsed"]/anim["duration"])
        for r in range(config.ROWS):
            for c in range(config.COLS):
                if (r,c) not in anim["hit"]:
                    self._draw_item(r,c,self.board.grid[r][c])
        scale=1-.82*p
        for row,col in anim["hit"]:
            self._draw_item(row,col,anim["snapshot"][row][col],scale,255*(1-p))

    def _draw_fall_animation(self,anim):
        raw=min(1,anim["elapsed"]/anim["duration"])
        p=1-(1-raw)**3
        moving={(col,end) for _,col,_,end in anim["falls"]}
        for r in range(config.ROWS):
            for c in range(config.COLS):
                if (c,r) not in moving:
                    self._draw_item(r,c,self.board.grid[r][c])
        for kind,col,start,end in anim["falls"]:
            x,y=self._cell_pos(start+(end-start)*p,col)
            self._draw_item(int(end),col,kind,position=(x+config.TILE//2,y+config.TILE//2))

    def _draw_shuffle_animation(self,anim):
        p=min(1,anim["elapsed"]/anim["duration"])
        if p < .5:
            scale=max(.05,1-p*2)
            for r in range(config.ROWS):
                for c in range(config.COLS):
                    self._draw_item(r,c,anim["before"][r][c],scale)
        else:
            scale=max(.05,(p-.5)*2)
            for r in range(config.ROWS):
                for c in range(config.COLS):
                    self._draw_item(r,c,self.board.grid[r][c],scale)

    def overlay(self,title,subtitle,show_menu=False):
        shade=pygame.Surface((config.WIDTH,config.HEIGHT),pygame.SRCALPHA)
        shade.fill((2,13,34,205)); self.screen.blit(shade,(0,0))
        self.text(title,0,274,38,config.GOLD,center=True)
        self.text(subtitle,0,337,16,config.WHITE,center=True)
        rect=pygame.Rect(510,400,260,58)
        label="CONTINUAR" if self.paused else "JUGAR DE NUEVO"
        self._button(rect,label,rect.collidepoint(pygame.mouse.get_pos()),True)
        if show_menu:
            menu_rect=pygame.Rect(510,476,260,58)
            self._button(menu_rect,"MENÚ PRINCIPAL",menu_rect.collidepoint(pygame.mouse.get_pos()))

    def text(self,value,x,y,size,color,center=False):
        font=self.big if size>=32 else self.font if size>=17 else self.small if size>=12 else self.tiny
        image=font.render(str(value),True,color)
        if center:
            x=(config.WIDTH-image.get_width())//2
        self.screen.blit(image,(x,y))
