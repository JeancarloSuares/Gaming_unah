# PumaRush UNAH

PumaRush UNAH conserva su motor Match-3 de Python/Pygame y ahora ofrece un cliente web responsive instalable como PWA. `src/board.py` sigue siendo la fuente única de reglas: validación de movimientos, matches, cascadas, puntuación y mezclado. El navegador dibuja la interfaz, las animaciones de destrucción y caída, y envía acciones a la API local de Python. El arte de Descargas se usa como icono PWA.

## Ejecutar el juego de escritorio

```powershell
python -m pip install -r requirements.txt
python main.py
```

## Ejecutar la versión web y PWA

```powershell
python -m pip install -r requirements.txt
python web_app.py
```

Abre <http://127.0.0.1:8765> en un navegador moderno. Mantén `web_app.py` activo mientras juegas: el service worker conserva la interfaz e imágenes estáticas, pero no almacena ni simula el estado de la partida. Sin el backend Python, la PWA informa que no puede jugar sin conexión.

### Publicar una demo en Render

El archivo `render.yaml` configura una instancia web de Python. Sube el repositorio a GitHub, crea un Blueprint en Render y selecciona el repositorio; Render ejecutará `pip install -r requirements.txt` y `python web_app.py`. La aplicación toma el puerto `PORT` de la plataforma.

El plan gratuito de Render se suspende después de 15 minutos sin tráfico y puede tardar alrededor de un minuto en despertar. Es útil para una muestra académica; para una demostración continua, usa una instancia que no duerma. Hoy la partida vive en una sola sesión en memoria, así que todos los visitantes del mismo servicio compartirían el tablero. Antes de abrirlo a varios jugadores simultáneos hay que crear sesiones separadas por jugador. La música de Pygame se reproduce en el servidor, así que todavía habría que mover ese MP3 al navegador para que se escuche en un despliegue remoto.

La PWA se puede instalar desde navegadores compatibles cuando se sirve desde `localhost` o HTTPS. Para abrirlo en otro equipo de la red, puedes iniciar `serve(host="0.0.0.0")`; el navegador de ese equipo necesitará un origen seguro (HTTPS) para instalar la PWA. PyWebView no se añade: el servidor local ya integra Python con la interfaz y conserva las capacidades PWA del navegador. Dentro de un contenedor WebView de escritorio no se debe asumir que el navegador mostrará la instalación PWA.

## Funciones web

- Menú de juego, niveles, créditos y configuración.
- Tablero centrado, táctil y adaptado a escritorio, tablet y móvil.
- Diez sprites del proyecto usados desde `assets/images/`.
- Sugerencia automática después de 8 segundos; el backend verifica la jugada. Mezcla manual animada sin gastar movimientos, además de mezcla automática cuando no quedan jugadas válidas.
- La versión de escritorio reproduce la música con Pygame; la web genera efectos y narración en el navegador.
- PWA con el icono ilustrado del puma, manifiesto, caché versionada de recursos estáticos y pantalla offline informativa. La versión web genera sonidos de intercambio, movimiento inválido y eliminación de fichas; anuncia en voz alta los combos múltiples cuando el navegador ofrece síntesis de voz en español.
- Iconos SVG locales de trazo coherente, sin depender de una CDN en línea.
- Las solicitudes `/api/` no se guardan en caché.

## Controles web

- Toca o haz clic en dos fichas adyacentes.
- `H`: pedir una pista; `R`: reiniciar; `M`: mezclar el tablero sin gastar un movimiento; `Esc`: pausa.
- La mezcla automática sucede cuando el motor detecta que ya no quedan movimientos.

La API local usa la biblioteca estándar de Python (`http.server`) y no requiere un framework adicional. El servidor se enlaza a `127.0.0.1` por defecto; en Render usa automáticamente la interfaz pública y el puerto de la plataforma. Para probar desde otro dispositivo de tu red se puede iniciar con `serve(host="0.0.0.0")` en `src/web_backend.py` y abrir el puerto del equipo servidor; esa modalidad requiere una red confiable.
