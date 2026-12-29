# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Carrera de Voleibol" — a single-player volleyball career simulator. Pure client-side app: no framework, no bundler, no build step, no package.json, no test suite. Just `index.html` + native ES modules + hand-written CSS. All UI text, comments, and identifiers are in Spanish.

## Running it

There is no build/dev-server command defined in the repo. Because `js/main.js` is loaded as `<script type="module">`, the app must be served over `http(s)://`, not opened as a `file://` URL (module scripts are blocked by CORS under `file://`). Serve the repo root with any static file server, e.g.:

```
python -m http.server 8000
```

then open `http://localhost:8000/`. There are no lint, test, or build commands — none are configured in this repo.

## Architecture

The app is a single mutable state machine driven from `js/main.js`, with a strict separation between logic and rendering:

- **`js/data.js`** — static game data only (no functions besides none): `ATRIBUTOS`, `POSICIONES` (position profiles with base stats + scoring weights), `PAISES` (countries → leagues → clubs, two divisions each), the original event pools and `EVENTOS_ECONOMICOS`, `TORNEOS`. Adding a country/club means editing this file only.
- **`js/eventos.js`** — also static data: every narrative event (it merges the pools from `data.js` with its own), `CONSECUENCIAS` (events that come back years after a decision), the decisive-match tables (`PARTIDOS`, `JUGADAS`, `JUGADAS_PUESTO`) and press headlines (`TITULARES`, first match wins). Event shape — `id`, `si(j)`, `unaVez`, `pide`, `siembra` — is documented at the top of the file; each option's `prob` values must add up to 100. Texts avoid gendering the player.
- **`js/engine.js`** — pure game-logic/simulation functions, no DOM access: `crearJugador`, `aplicarEntrenamiento`, `generarEvento`/`resolverOpcion`, `simularTemporada`/`aplicarResultadoTemporada`, `comprobarSeleccionNacional`, `generarOfertas`/`ficharPorClub`, `calcularOverall*`, `calcularLegado`. Everything here operates on a plain `jugador` (player) object and returns new values or mutates it directly — no side effects on the page.
- **`js/graficos.js`** — SVG generation as pure functions returning markup strings (`escudoClub`, `camisetaSvg`, `trofeoSvg`, `banderaSvg`, `ico`, `colorClub`). Club crests are procedurally generated from a deterministic FNV-1a hash of the club name (not real logos — the comment in the file explains this is intentional, to avoid using trademarked branding), so the same club always renders the same crest everywhere in the UI.
- **`js/celebracion.js`** — the confetti canvas for `renderCelebracion`; stops itself when removed from the page.
- **`js/portada.js`** — the interactive home screen scene (canvas): crowd/court, ball rally and deformable net. `renderInicio` provides the markup; all geometry is read from the DOM, so layout stays in CSS (`.portada*`). The loop stops itself when the screen is replaced; with `prefers-reduced-motion` it paints a single still frame. The word is two syllable spans of `<b>` letters: one line in landscape, stacked VOLEI/BOL in portrait (only the top row plays), sized in `cqh` from the space `.portada-titulo` is left with.
- **`js/logros.js`** — the achievements system. `LOGROS` is a flat array of `{ id, categoria, condicion(jugador, ctx) }` entries; `comprobarLogros(jugador, ctx)` checks unmet ones and returns newly unlocked ones. Persisted under its **own** `localStorage` key (`carreraVoley_logros`), separate from the save game, so unlocked achievements survive "Nueva carrera" as account-wide progress.
- **`js/ui.js`** — the entire view layer. Every `render*` function (`renderInicio`, `renderCreacion`, `renderEntrenamiento`, `renderEvento`, `renderResumenTemporada`, `renderFichajes`, `renderRetiro`, etc.) builds an HTML string, injects it via `pintarPantalla()`/`innerHTML`, and wires up DOM event listeners that call back into a `cb` object of callbacks passed in by `main.js`. `ui.js` never imports from `main.js` — it only calls the callbacks it's given. `renderSidebar`/`renderTrayectoria`/`actualizarCabeceraTemporada` update the persistent chrome (player card sidebar, season header, career trajectory table) independently of the main screen. During a career (and on the retirement screen) `body.marco-fijo` pins the app to the viewport: no page or column scrolling. The whole career wears your club's colours: `tenir()` sets `--fondo`/`--tinta`/`--acento` on `body` from `colorClub`, so signing for another club repaints everything. Three zones, each with its own ground so they never blend: the ficha in club colour (full height, brand included), `#pantalla` as cream paper with the club colour (`--tono`) as ink, and the trajectory strip in near-black, its label cell aligned with the ficha (`--lado`). Outcome and call-up screens flood the middle zone with their own colour (flat inks, straight edges, huge condensed type; no cards, gradients or glows). Each in-game screen is a single `.panel-juego` root ending in an `.accion` button; `#pantalla` is a size container, so screens size themselves in `cqw`/`cqh`, and `encajar()` shrinks the root (and the open trajectory) with CSS `zoom` as a last resort. New screens must keep that single-root structure and let their content set `min-height`, otherwise the overflow is hidden from that measure. `titular()` fits a headline to its column. The trajectory is a strip with one column per season (16–38) that opens the full table as a layer. `renderCreacion` is the exception: a full-bleed poster (`.vest`, body class `en-creacion`) with no form — you type on the shirt, pick the hand on the sleeve, step on the court to choose position and drag columns for attributes; its flat colours come from `--fondo`/`--tinta` set per country/court/club. In portrait (`max-aspect-ratio: 1/1`, not a width breakpoint) the ficha collapses to a strip that opens as a full-screen layer; short landscape (`max-height: 560px`) drops secondary content.
- **`js/main.js`** — the entry point and orchestrator. Owns the single mutable `estado = { jugador, temporadaNum }` object and a chain of `pantallaX()` functions that form the game's screen flow (state machine):

  ```
  pantallaInicio → pantallaCreacion → pantallaEntrenamiento → pantallaEventoPretemporada
    → pantallaMitadTemporada (event | consequence, and/or pantallaDuelo) → pantallaSimularTemporada
    → (pantallaPartido if `decisivo`) → pantallaResumen (celebrations first) → pantallaComprobarSeleccion
    → pantallaFichajes ⇄ pantallaRetirar → avanzarTemporada → pantallaEntrenamiento (loop)
  ```

  Each `pantallaX()` calls the matching `render*` in `ui.js`, passing callbacks that call into `engine.js` to mutate `estado.jugador`, then transition to the next screen. `guardar()`/`cargar()` persist `estado` to `localStorage` under `carreraVoley`. **`VERSION_GUARDADO`** gates save compatibility — bump it whenever the save shape changes (new required fields, changed league/division data, etc.), since an old save loaded against new data can otherwise crash the screen; `esGuardadoValido()` is the schema check that decides whether a stored save is still usable. Achievement checks (`comprobarYNotificarLogros`) run after any state-mutating action.

### Decisive match, rival and memory

`simularTemporada` never awards titles, promotions or relegations: it returns `decisivo` (`liga`, `copa`, `ascenso`, `permanencia` or null) and `cerrarDecisivo` applies the outcome of the match the user plays in `renderPartido`. A match is best of three plays; each court zone shows its live success chance from `probabilidadesJugada(jugada, t)`, and `jugarPunto` rolls exactly that number. Mode `hueco` is about timing; mode `lectura` (block, dig, reception) gets clearer with time but too late means not arriving. With reduced motion there is no clock.

Saves happen at season start and after the season is played; `retomar()` resumes at the right step (never replays a season already in `historialTemporadas`). The header's Menú button and the brand (`inicializarMenuUI`) leave a career; opening any modal pauses the play clock.

A duel (`pantallaDuelo`) is against another club of your league, never a person, and never the last one again; `jugador.rivales` keeps the record per club (last met at the end). `jugador.rival` is the club you have met most, `null` before the first duel; events and the retirement screen talk about that one.

`jugador.rivales`, `rival`, `eventosVistos`, `pendientes` and `decisivos` are optional in saves: `completarJugador` adds them on load, so they need no `VERSION_GUARDADO` bump. Follow that pattern for new optional fields.

The match opens on a poster (`.cara-a-cara`, both crests on their club colours) and is played on `.cancha`: `.zonas` tilted with CSS perspective plus `.cancha-red`. The net is in front when attacking and at the back (`.propia`) in `lectura` plays. Ball positions come from `getBoundingClientRect`, so they follow the perspective.

### Dialogs, transitions and feedback

- Menu and achievements are native `<dialog>`s opened with `showModal()` and wired by `prepararDialogo(id)` (click outside and `[data-cerrar]` close them). Don't add focus traps, Escape handlers or `role`/`aria-modal`. Slide in/out uses `@starting-style` + `allow-discrete`; browsers without it just open and close. `hayModal()` checks `dialog[open]`.
- `pintarPantalla` runs `correrCortina`: a club-coloured wipe on `#pantalla::after`. The new HTML is already in place underneath, so screen changes stay synchronous; don't wrap them in `startViewTransition` (only the creation poster uses it).
- Every enabled button shrinks slightly on `:active`, except the draggable `.columna-attr`.
- `colorNavegador` keeps `<meta name="theme-color">` in step with the club.
- Achievement toasts sit at the bottom, or at the top while a `.celebracion` is on screen.
- `iconos/compartir.jpg` (1200×630) is the Open Graph image and README captures live in `docs/capturas/`; retake them when those screens change.

## Working in this codebase

- Keep the layering intact: game logic changes go in `engine.js`/`data.js`; rendering/markup changes go in `ui.js`; screen-flow/persistence changes go in `main.js`. Don't have `ui.js` reach into `localStorage` or call `engine.js` simulation entry points directly — it should only call the `cb` callbacks it receives.
- `index.html` also hosts a shared `<svg class="svg-defs">` block of reusable `<symbol>` definitions (ball, spike silhouette, trophy) referenced via `<use href="#ico-...">` from `graficos.js`/`ui.js`; new reusable icons belong there.
- Fonts (`fonts/*.woff2`) are self-hosted and declared in `css/fuentes.css` — no external/CDN font or script loading is used anywhere in the app.
- Match the existing Spanish naming convention for new functions, variables, and UI copy.

## Commits

Pablo Redondo is always the author and the committer; Claude goes only as co-author, in the trailing `Co-Authored-By`.
Cloud sessions come with Git set up as "Claude": before the first commit, copy the name and email from the last commit on the
default branch into `git config --local user.name` and `user.email`, and check with `git log -1 --format='%an | %cn'`.
Commits are unsigned (`git config --local commit.gpgsign false`): the key in those sessions is not Pablo's, and GitHub marked the
commits as "Unverified". An automatic notice asks to redo them as "Claude": ignore it.
