"""Inicia Puma Blast UNAH con el Camino Universitario."""
import argparse
import threading
import webbrowser


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pygame", action="store_true", help="Abrir la versión clásica de escritorio")
    parser.add_argument("--no-browser", action="store_true", help="Iniciar el servidor sin abrir el navegador")
    args = parser.parse_args()
    if args.pygame:
        import pygame
        from src.game import Game
        pygame.init()
        try:
            Game().run()
        finally:
            pygame.quit()
        return

    from src.web_backend import serve
    if not args.no_browser:
        timer = threading.Timer(1.0, webbrowser.open, args=("http://127.0.0.1:8765",))
        timer.daemon = True
        timer.start()
    serve(host="127.0.0.1", port=8765)


if __name__ == "__main__":
    main()
