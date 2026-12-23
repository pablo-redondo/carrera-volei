# Carrera de Voleibol

Juego de navegador en el que llevas la carrera de un jugador o jugadora de voleibol, de
los 16 a los 38 años: entrenas, decides, juegas los partidos importantes y fichas por
otros clubes.

**Jugar:** [voley.pablo-redondo.dev](https://voley.pablo-redondo.dev)

![Portada: el título asoma por encima de la red](docs/capturas/1.webp)

| Creas al jugador en su camiseta | Juegas la final |
|---|---|
| ![Creación del jugador: el nombre se escribe en la camiseta](docs/capturas/2.webp) | ![La final de liga, con la probabilidad de cada zona](docs/capturas/3.webp) |

HTML, CSS y JavaScript, sin framework, sin dependencias y sin proceso de compilación.

## Qué tiene

- 143 clubes en 24 ligas de 12 países, cada uno con dos divisiones.
- 61 eventos, algunos con consecuencias que vuelven años después.
- Partidos decisivos que juegas tú. Cada zona de la pista enseña su probabilidad de
  acierto, y es exactamente la que se usa para decidir el punto.
- 33 logros que se conservan al empezar otra carrera.
- La partida se guarda sola en el navegador.

## Cómo está hecho

```
js/data.js, eventos.js   datos: clubes, ligas, puestos y eventos
js/engine.js             reglas y simulación, sin tocar la página
js/logros.js             los 33 logros, que se conservan entre carreras
js/graficos.js           escudos, camisetas, banderas y trofeos en SVG
js/ui.js                 pinta las pantallas y avisa de lo que eliges
js/portada.js            la pista de la portada, donde puedes rematar
js/celebracion.js        el confeti y las celebraciones
js/main.js               orden de las pantallas y partida guardada
```

**Las reglas no saben nada de la pantalla.** `engine.js` no toca el DOM y `ui.js` no
importa nada de `main.js`, solo llama a las funciones que recibe. Para añadir un país o un
club basta con editar `data.js`.

**Los escudos se generan.** No quería usar marcas registradas, así que cada escudo sale de
un hash del nombre del club, que elige los colores y el dibujo. El mismo club se ve igual
en todas partes sin guardar ninguna imagen.

**Una partida antigua no rompe el juego.** Cada partida guardada lleva su versión y se
comprueba antes de cargarla.

**Se adapta y respeta tus ajustes.** Funciona en móvil y en vertical, y si tienes activado
«reducir movimiento», la portada se queda quieta y los partidos van sin reloj.

## En local

Los módulos de JavaScript no cargan abriendo el archivo directamente, así que hace falta
un servidor cualquiera:

```bash
python -m http.server 8000   # http://localhost:8000
```

Cada push a `main` se publica en Cloudflare.
