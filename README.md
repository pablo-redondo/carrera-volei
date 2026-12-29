# Carrera de Voleibol

Juego de navegador en el que llevas la carrera de un jugador o jugadora de voleibol, de
los 16 a los 38 años: entrenas, decides, juegas los partidos importantes y fichas por
otros clubes.

**Jugar:** [voley.pablo-redondo.dev](https://voley.pablo-redondo.dev)

![Portada: el título asoma por encima de la red](docs/capturas/1.webp)

| Creas al jugador en su camiseta | Llegas a la final |
|---|---|
| ![Creación del jugador: el nombre se escribe en la camiseta](docs/capturas/2.webp) | ![Cartel de la final, con los escudos de los dos clubes frente a frente](docs/capturas/3.webp) |

![La pista en perspectiva, con la probabilidad de acierto en cada zona](docs/capturas/4.webp)

En el móvil no es la misma pantalla encogida: cada una se recoloca.

![Cuatro pantallas en el móvil: portada, cartel del partido, pista y entrenamiento](docs/capturas/5.webp)

HTML, CSS y JavaScript, sin framework, sin dependencias y sin proceso de compilación.

## Qué tiene

- 143 clubes en 24 ligas de 12 países, cada uno con dos divisiones.
- 61 eventos, algunos con consecuencias que vuelven años después.
- Partidos decisivos que juegas tú. Cada zona de la pista enseña su probabilidad de
  acierto, y es exactamente la que se usa para decidir el punto.
- Cara a cara contra otros equipos de tu liga: el juego recuerda cómo vas con cada uno.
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

**Se adapta y respeta tus ajustes.** Funciona en móvil, tableta y ordenador, en vertical y
tumbado, y si tienes activado «reducir movimiento», la portada se queda quieta y los
partidos van sin reloj.

## Diseño

La idea es un cartel deportivo: tintas planas, cantos rectos y letra condensada enorme,
como la de los dorsales. Sin tarjetas, sin degradados de relleno y sin plantilla.

- **El color lo pone tu club.** Fichas por otro equipo y cambia todo el juego, hasta la
  barra del navegador en el móvil. La tinta de encima se calcula para que siempre se lea.
- **La partida nunca tiene scroll.** Cada pantalla ocupa justo la ventana. Las medidas van
  con el tamaño de su zona (*container queries*), y si un texto muy largo no cabe, la
  pantalla se reduce lo necesario.
- **Portada.** En vertical, el título se parte en VOLEI / BOL para llenar el cielo. Se
  adapta al sitio que dejan la red y los botones.
- **Partidos.** Antes de jugar, los dos escudos frente a frente con sus colores. Después,
  la pista en perspectiva con su red: delante si atacas, al fondo si defiendes.
- **Desenlaces.** Lo que ganas o pierdes sale en cifras de marcador.
- **Entre pantallas.** Una cortina del color del club descubre la siguiente sin hacer
  esperar: se puede pulsar desde el primer instante.
- **Menú y logros.** Son `<dialog>` nativos: teclado, foco y Escape funcionan como deben.
  Los logros conseguidos destacan y los que faltan ocupan poco.
- **Al compartir el enlace** sale una tarjeta con imagen y descripción.

## Cómo lo hice

Dirigiendo a una IA, Claude, que por eso figura como coautor en los commits.

- **Lo que decidí yo.** Hacerlo sin framework y con las reglas separadas de la pantalla, para
  que añadir un país fuera tocar solo datos. No usar escudos ni marcas reales. Que la partida
  cupiera siempre en la ventana, sin scroll.
- **Lo que hizo la IA.** Proponer soluciones y escribir la mayor parte del código.
- **Cómo lo comprobé.** Reviso cada cambio: si no entiendo por qué está una línea, no se sube.
  Este proyecto no tiene tests automáticos, así que se comprueba jugando.

## En local

Los módulos de JavaScript no cargan abriendo el archivo directamente, así que hace falta
un servidor cualquiera:

```bash
python -m http.server 8000   # http://localhost:8000
```

Cada push a `main` se publica en Cloudflare.
