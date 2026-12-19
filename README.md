# Jadispara Py

*¡Vamos pues a correr!* App de prueba para correr por la ciudad y ganar puntos siguiendo rutas de un punto A a un punto B. Solo usa la ubicación del teléfono, sin conexión con otras apps.

## Cómo funciona

1. Permite la ubicación.
2. Crea un reto: toca el mapa para marcar la salida (A), el camino y la llegada (B), y elige los puntos.
3. Ve al punto A, toca **Iniciar** y sigue la línea.
4. Al llegar a B, habiendo recorrido al menos el 80 % de la ruta, ganas los puntos.

Si el GPS indica una velocidad de auto o moto, la corrida no cuenta. Los puntos y los retos se guardan solo en tu teléfono (versión de prueba).

## Probar en el celular

Abre la página en el navegador del celular (Safari en iPhone, Chrome en Android) y usa **Compartir → Agregar a pantalla de inicio**. Mantén la pantalla encendida mientras corres.

## Archivos

- `index.html`, `app.css`, `app.js`: la app (sin compilación, HTML y JavaScript simples).
- `vendor/`: [Leaflet](https://leafletjs.com) 1.9.4 para el mapa (licencia BSD-2).
- Mapa: teselas de © OpenStreetMap y CARTO.
