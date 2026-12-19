# Puma Blast UNAH

Juego Match-3 con el Camino Universitario, narración grabada y cliente web instalable como PWA.

## Ejecutar

```powershell
python -m pip install -r requirements.txt
python main.py
```

El lanzador abre el juego en el navegador local. También puedes iniciar el servidor con `python web_app.py` y abrir <http://127.0.0.1:8765>.

La versión anterior de Pygame sigue disponible con `python main.py --pygame`. Sus niveles clásicos permanecen en `src/`.

## Camino Universitario

| Niveles | Reto |
| --- | --- |
| 1–10 | Libera pumitas golpeando el hielo adyacente. |
| 11–25 | Retira las capas de los pastelitos con combinaciones cercanas. |
| 26–40 | Califica los exámenes mediante combinaciones sobre sus casillas. |
| 41–55 | Despierta a los perros con combinaciones adyacentes. |
| 56–70 | Destruye fichas mientras una fila se desplaza en cada turno. |
| 71 en adelante | Haz caer los títulos hasta la última fila. |

La dificultad, los tableros y la ubicación de los retos se generan con una semilla por nivel. Algunas etapas mezclan bloqueos anteriores. El progreso se guarda en el navegador de cada dispositivo.

Toca dos fichas adyacentes o desliza el dedo sobre una ficha. En escritorio también puedes usar `H` para pista, `M` para mezclar, `R` para reiniciar y `Esc` para pausar.

## Pruebas

```powershell
node --test tests/university-game.test.cjs
```

## PWA y despliegue

`render.yaml` configura el servicio Python para Render. La PWA guarda la interfaz, las imágenes y las voces. La música se transmite desde el servidor. La instalación requiere HTTPS o localhost.

Antes de publicar, confirma los permisos de distribución de las canciones y grabaciones incluidas en `assets/sounds`.
