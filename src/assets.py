"""Sprites independientes dibujados con formas pixeladas de Pygame."""
from pathlib import Path
import pygame

SIZE = 56
OUTLINE = (13, 31, 64)

def build_game_sprites(font):
    sprites = []
    names = ("laptop_unah", "platillo", "cookie", "star", "books", "coffee",
             "baleada", "cap", "paw", "puma")
    asset_dir = Path(__file__).resolve().parent.parent / "assets" / "images" / "candies"
    for kind in range(10):
        path = asset_dir / f"{names[kind]}.png"
        if path.is_file():
            sprite = pygame.image.load(str(path)).convert_alpha()
            sprite = pygame.transform.smoothscale(sprite, (SIZE, SIZE))
        else:
            sprite = pygame.Surface((SIZE, SIZE), pygame.SRCALPHA)
            _draw_sprite(sprite, kind, font)
        sprites.append(sprite)
    special_dir = asset_dir.parent / "specials"
    for direction in ("horizontal", "vertical", "area", "color"):
        for name in names:
            filename = "color" if direction == "color" else f"{direction}_{name}"
            path = special_dir / f"{filename}.png"
            if path.is_file():
                sprite = pygame.transform.smoothscale(
                    pygame.image.load(str(path)).convert_alpha(), (SIZE, SIZE))
            else:
                sprite = sprites[len(sprites) % 10].copy()
            sprites.append(sprite)
    return sprites

def _draw_sprite(s, kind, font):
    # Each tile has its own silhouette so colors alone are never the identifier.
    colors = [(48,130,246),(21,40,87),(19,91,187),(255,194,37),(238,47,52),
              (250,249,244),(58,192,96),(255,192,34),(246,124,25),(161,72,226)]
    fill = colors[kind]
    if kind in (4,6,8,9):
        shape = [(13,9),(25,7),(42,18),(48,33),(42,45),(29,50),(15,43),(8,30)]
        pygame.draw.polygon(s, OUTLINE, [(x,y+3) for x,y in shape])
        pygame.draw.polygon(s, fill, shape)
        pygame.draw.polygon(s, tuple(min(255,c+55) for c in fill), [(15,15),(24,12),(29,15),(19,19)])
        pygame.draw.rect(s, (255,255,255), (16,17,5,5))
        if kind == 9:
            pygame.draw.polygon(s, (239,215,255), [(14,30),(22,24),(25,39),(19,44)])
    elif kind == 0:  # Puma paw
        blue=(30,114,246); white=(248,251,255)
        for x,y,w,h in ((8,9,11,15),(21,4,12,16),(36,9,11,15),(7,27,12,13),(37,27,12,13)):
            pygame.draw.ellipse(s, OUTLINE, (x-2,y-2,w+4,h+4))
            pygame.draw.ellipse(s, blue, (x,y,w,h))
        pygame.draw.polygon(s, OUTLINE, [(11,39),(13,29),(21,25),(28,30),(35,25),(44,29),(46,39),(39,49),(18,49)])
        pygame.draw.polygon(s, blue, [(13,38),(15,31),(21,28),(28,33),(35,28),(42,31),(44,38),(37,46),(20,46)])
        pygame.draw.ellipse(s,white,(19,34,6,7)); pygame.draw.ellipse(s,white,(31,34,6,7))
    elif kind == 1:  # Mortarboard
        pygame.draw.polygon(s, OUTLINE, [(4,21),(28,8),(52,21),(28,34)])
        pygame.draw.polygon(s, (12,26,59), [(8,21),(28,12),(48,21),(28,31)])
        pygame.draw.polygon(s, (34,62,117), [(12,25),(28,34),(44,25),(42,38),(28,46),(14,38)])
        pygame.draw.line(s,(255,199,44),(48,21),(48,42),4)
        pygame.draw.circle(s,(255,199,44),(48,45),4)
    elif kind == 2:  # UNAH badge
        pygame.draw.rect(s,OUTLINE,(4,6,48,46),border_radius=5)
        pygame.draw.rect(s,(255,195,37),(7,8,42,40),border_radius=4)
        pygame.draw.rect(s,(11,75,164),(10,11,36,34),border_radius=3)
        label=font.render("UNAH",True,(255,199,44))
        s.blit(label,label.get_rect(center=(28,28)))
    elif kind == 3:  # Puma face
        pygame.draw.polygon(s,OUTLINE,[(5,17),(7,4),(21,9),(35,9),(49,4),(51,18),(48,42),(37,52),(19,52),(8,41)])
        pygame.draw.polygon(s,(255,192,37),[(9,17),(11,9),(22,13),(34,13),(45,9),(47,18),(43,39),(35,47),(20,47),(12,39)])
        pygame.draw.polygon(s,(20,30,53),[(14,25),(22,22),(25,27),(21,30),(15,29)])
        pygame.draw.polygon(s,(20,30,53),[(41,25),(33,22),(30,27),(34,30),(40,29)])
        pygame.draw.polygon(s,(255,245,225),[(19,34),(28,30),(37,34),(34,40),(28,43),(22,40)])
        pygame.draw.polygon(s,(30,26,35),[(24,32),(28,30),(32,32),(28,35)])
        pygame.draw.polygon(s,(220,38,56),[(24,37),(32,37),(30,42),(28,43),(25,41)])
    elif kind == 5:  # Open book
        pygame.draw.polygon(s,OUTLINE,[(5,13),(25,16),(28,21),(31,16),(51,13),(51,43),(31,46),(28,51),(24,46),(5,43)])
        pygame.draw.polygon(s,(255,255,249),[(8,17),(24,19),(26,43),(8,40)])
        pygame.draw.polygon(s,(247,244,235),[(30,19),(48,17),(48,40),(30,43)])
        for y in (23,29,35):
            pygame.draw.line(s,(140,161,183),(11,y),(22,y+1),2)
            pygame.draw.line(s,(140,161,183),(33,y+1),(45,y),2)
        pygame.draw.line(s,(30,94,175),(28,21),(28,45),2)
    elif kind == 7:  # Star
        points=[]
        for i in range(10):
            import math
            a=-math.pi/2+i*math.pi/5
            rad=24 if i%2==0 else 11
            points.append((28+math.cos(a)*rad,29+math.sin(a)*rad))
        pygame.draw.polygon(s,OUTLINE,[(x,y+2) for x,y in points])
        pygame.draw.polygon(s,(255,179,20),points)
        pygame.draw.polygon(s,(255,225,75),[(x*.8+11.2,y*.8+5.8) for x,y in points[:4]])
    if kind in (4,6,8,9):
        pygame.draw.ellipse(s,(255,255,255),(17,15,8,5))
