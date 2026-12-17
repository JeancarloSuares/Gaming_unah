"""Helpers de interfaz simples y reutilizables."""
import pygame

def draw_button(surface, rect, label, font, hovered=False, primary=False,
                accent=(255, 199, 44)):
    """Draw a raised button and return the label rect for interaction tests."""
    fill = (16, 96, 184) if primary else (17, 60, 115)
    if hovered:
        fill = (27, 126, 216) if primary else (30, 82, 143)
    pygame.draw.rect(surface, (5, 22, 46), rect.move(0, 5), border_radius=10)
    pygame.draw.rect(surface, fill, rect, border_radius=10)
    pygame.draw.rect(surface, accent if hovered or primary else (138, 180, 220),
                     rect, 3, border_radius=10)
    image = font.render(label, True, (255, 255, 255))
    return surface.blit(image, image.get_rect(center=rect.center))
