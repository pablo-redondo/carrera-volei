import { ATRIBUTOS, POSICIONES, PUNTOS_CREACION, TOPE_CREACION, PAISES } from "./data.js";
import {
  calcularOverall, calcularOverallMedio, calcularOverallMaximo, equiposIniciales,
  clamp as clampNumero, EDAD_INICIAL, EDAD_RETIRO_OBLIGATORIO,
} from "./engine.js";
import { LOGROS, cargarDesbloqueados } from "./logros.js";
import { escudoClub, trofeoSvg, ico, colorClub, banderaSvg, camisetaSvg } from "./graficos.js";
import { iniciarPortada } from "./portada.js";
import { lanzarConfeti } from "./celebracion.js";

const $pantalla = () => document.getElementById("pantalla");
const $ficha = () => document.getElementById("ficha");
const $trayectoria = () => document.getElementById("trayectoria");
const $cabeceraTemporada = () => document.getElementById("cabecera-temporada");

function escapar(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* Al cambiar de pantalla volvemos arriba: si no, el usuario aparece a media
   página y la cabecera fija le tapa el título. */
function irArriba() {
  window.scrollTo({ top: 0, behavior: "auto" });
}

function etiquetaDivision(division) {
  return division === "primera" ? "1ª división" : "2ª división";
}

/* Cifras cortas para los huecos estrechos de la ficha: por debajo de mil no
   se abrevia (un "0K €" al empezar la carrera quedaba raro). */
function formatearDinero(valor) {
  const v = Math.round(valor);
  if (Math.abs(v) >= 1000000) return `${(v / 1000000).toFixed(1).replace(".", ",")}M €`;
  if (Math.abs(v) >= 1000) return `${Math.round(v / 1000)}K €`;
  return `${v} €`;
}

/* Anima los números de las tarjetas de estadística contando hasta su valor. */
function animarContadores(raiz) {
  const sinMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  raiz.querySelectorAll("[data-contador]").forEach((el) => {
    const destino = Number(el.dataset.contador);
    const sufijo = el.dataset.sufijo || "";
    // Sin animación (o si no hay nada que contar) mostramos ya el valor final:
    // de lo contrario la cifra se quedaría congelada en 0.
    if (!Number.isFinite(destino) || destino === 0 || sinMovimiento) {
      el.textContent = (Number.isFinite(destino) ? destino : 0).toLocaleString("es-ES") + sufijo;
      return;
    }
    const duracion = 750;
    const inicio = performance.now();
    function paso(ahora) {
      const t = Math.min(1, (ahora - inicio) / duracion);
      const suave = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(destino * suave).toLocaleString("es-ES") + sufijo;
      if (t < 1) requestAnimationFrame(paso);
    }
    requestAnimationFrame(paso);
  });
}

/* ================= ENCAJE SIN SCROLL =================
   Con la partida en marcha la app ocupa exactamente la ventana: ni la página
   ni la columna de juego se desplazan nunca. El maquetado de cada pantalla ya
   está pensado para caber, pero el contenido varía (textos de evento largos,
   varios trofeos, cinco ofertas…), así que como red de seguridad la pantalla
   se reduce con `zoom` justo lo necesario para que quepa entera. `zoom`, a
   diferencia de transform: scale, recoloca el contenido al nuevo tamaño, así
   que no deja huecos ni corta nada. */
const ZOOM_MINIMO = 0.62;

function encajar(raiz) {
  if (!raiz || !raiz.isConnected) return;
  raiz.style.zoom = "";
  raiz.classList.remove("desborda");
  if (!document.body.classList.contains("marco-fijo")) return;
  // Las que recortan a propósito (la camiseta que se sale) no cuentan.
  if (getComputedStyle(raiz).overflowY !== "visible") return;
  // El último bloque puede comerse el margen de abajo sin llegar a desbordar:
  // también cuenta, porque se queda pegado al borde.
  const ultimo = raiz.lastElementChild;
  const corta = () => raiz.scrollHeight - raiz.clientHeight > 1;
  const sobra = () => corta()
    || ultimo.getBoundingClientRect().bottom > raiz.getBoundingClientRect().bottom - parseFloat(getComputedStyle(raiz).paddingBottom) * (raiz.style.zoom || 1) + 2;
  // Se baja poco a poco: al reducir, los textos se reparten en menos líneas
  // y una regla de tres directa encogería más de la cuenta.
  for (let z = .96; sobra() && z >= ZOOM_MINIMO; z -= .04) raiz.style.zoom = z.toFixed(2);
  // Último recurso: si ni al mínimo cabe, mejor desplazar dentro que cortar.
  if (corta()) raiz.classList.add("desborda");
}

function encajarTodo() {
  encajar($pantalla().firstElementChild);
  if ($trayectoria().classList.contains("abierta")) encajar($trayectoria().querySelector(".tray-capa"));
}

let encajePendiente = 0;
function programarEncaje() {
  cancelAnimationFrame(encajePendiente);
  encajePendiente = requestAnimationFrame(encajarTodo);
}

/* Activa o desactiva el marco fijo (partida en curso o balance final). */
function marcoFijo(activo) {
  document.body.classList.toggle("marco-fijo", activo);
  if (!activo) cerrarCapas();
}

function cerrarCapas() {
  $ficha().classList.remove("abierta");
  $trayectoria().classList.remove("abierta");
  document.body.classList.remove("capa-abierta");
}

/* Pinta una pantalla nueva: sube arriba, inserta el HTML y lanza las animaciones. */
function pintarPantalla(html) {
  irArriba();
  const el = $pantalla();
  document.body.classList.remove("en-portada", "en-creacion");
  el.innerHTML = html;
  animarContadores(el);
  cerrarCapas();
  encajarTodo();
  correrCortina(el);
  return el;
}

/* Cambio de pantalla en partida: un paño del color del club sale de la ficha
   y se retira dejando ver lo nuevo. El HTML ya está puesto debajo, así que no
   retrasa nada ni bloquea las pulsaciones. */
function correrCortina(el) {
  if (!document.body.classList.contains("marco-fijo") || sinMovimiento()) return;
  el.animate(
    { transform: ["scaleX(1)", "scaleX(0)"] },
    { duration: 460, easing: "cubic-bezier(.7, 0, .2, 1)", pseudoElement: "::after" },
  );
}

/* ================= COLORES DE CLUB =================
   Durante la carrera la pantalla es tu club: al fichar por otro, todo el
   juego cambia de color. */
function tenir(el, fondo, acento) {
  const f = fondo === "#ffffff" ? CREMA : fondo;
  const a = acento === "#ffffff" ? CREMA : acento;
  el.style.setProperty("--fondo", f);
  el.style.setProperty("--tinta", tintaSobre(f));
  el.style.setProperty("--tono", f);
  el.style.setProperty("--acento", a);
  el.style.setProperty("--acento-tinta", tintaSobre(a));
  if (el === document.body) colorNavegador(f);
}
/* La barra del navegador, en el móvil, del mismo color que la cabecera. */
function colorNavegador(color) {
  document.querySelector('meta[name="theme-color"]').content = color;
}
const estiloClub = (nombre) => {
  const { base, acento } = colorClub(nombre);
  return `--club:${base};--club-acento:${acento};--club-tinta:${tintaSobre(base)}`;
};

/* Cuerpo de letra de un titular: --ancho dice cuánto mide el texto, y el CSS
   lo agranda hasta llenar su columna. Los largos se parten por palabras. */
function titular(texto, partirDesde = 15) {
  const largo = texto.length > partirDesde;
  const trozos = largo ? texto.split(" ") : [texto];
  const ancho = Math.max(...trozos.map(anchoTexto)).toFixed(3);
  return `class="titular${largo ? " largo" : ""}" style="--ancho:${ancho}"`;
}

/* Camiseta ya vestida (colores, nombre y dorsal). */
function camisaPuesta({ base, detalle, texto }, jugador, clase = "") {
  return `
    <div class="camisa ${clase}" aria-hidden="true" style="--kit-base:${base};--kit-detalle:${detalle};--kit-texto:${texto};${medidasCamisa(jugador.nombre, String(jugador.dorsal))}">
      ${camisetaSvg()}
      <span class="camisa-nombre">${escapar(jugador.nombre)}</span>
      <span class="camisa-dorsal">${jugador.dorsal}</span>
    </div>`;
}
/* Nombre y dorsal se ajustan al ancho de la espalda (en % de la camiseta). */
function medidasCamisa(nombre, dorsal) {
  return `--cuerpo-nombre:${Math.min(10.5, 45 / anchoTexto(nombre)).toFixed(2)};--cuerpo-dorsal:${Math.min(47, 40 / anchoTexto(dorsal)).toFixed(2)}`;
}
/* La del club va con el acento de base: sobre el fondo del club, resalta. */
const kitClub = (nombre) => {
  const { base, acento } = colorClub(nombre);
  return { base: acento, detalle: base, texto: base };
};

const esMedalla = (texto) => /oro|plata|bronce/i.test(texto);
const sinIcono = (texto) => texto.replace(/^[^\p{L}]+/u, "").trim();
const conSigno = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("es-ES")}`;

/* ================= FICHA DEL JUGADOR ================= */
/* Atributos con los que empezó la temporada: la ficha pinta aparte lo ganado. */
let inicioTemporada = null;

function renderSidebar(jugador, opts = {}) {
  const el = $ficha();
  if (!jugador) {
    el.classList.add("oculto");
    el.replaceChildren();
    inicioTemporada = null;
    marcoFijo(false);
    return;
  }
  el.classList.remove("oculto");
  marcoFijo(true);

  const overall = opts.overallOverride ?? calcularOverall(jugador);
  const { club } = jugador;
  const { base, acento } = colorClub(club.nombre);
  tenir(document.body, base, acento);

  if (inicioTemporada?.edad !== jugador.edad) {
    inicioTemporada = { edad: jugador.edad, atributos: { ...jugador.atributos } };
  }

  const liga = PAISES[club.paisId].ligas[club.division].nombre;
  const e = jugador.estadisticasCarrera;
  const datos = [
    ["Edad", jugador.edad], ["Ahorros", formatearDinero(jugador.dinero)], ["Partidos", e.partidosTotales],
    jugador.posicionId === "libero" ? ["Defensas", e.defensasTotales] : ["Puntos", e.puntosTotales],
  ];

  const piezas = [
    ...jugador.titulos.map((t) => t.tipo),
    ...jugador.torneosInternacionales.filter((t) => esMedalla(t.resultado)).map((t) => t.resultado),
  ];
  const VISIBLES = 6;
  const vitrina = piezas.length
    ? `<p class="ficha-vitrina">${piezas.slice(-VISIBLES).map((t) => trofeoSvg(t, 28)).join("")}${piezas.length > VISIBLES ? `<b>+${piezas.length - VISIBLES}</b>` : ""}</p>`
    : "";

  el.innerHTML = `
    <!-- Solo en móvil: la ficha se resume en esta tira, que abre la completa. -->
    <button type="button" class="ficha-tira" data-capa="ficha" aria-label="Ver tu ficha completa">
      <b>${overall}</b>
      <span><strong>${escapar(club.nombre)}</strong><small>${jugador.edad} años · ${formatearDinero(jugador.dinero)} · Ver ficha</small></span>
      ${escudoClub(club.nombre, 38)}
    </button>

    <div class="ficha-cuerpo">
      <div class="ficha-club">
        <h2 ${titular(club.nombre, 17)}>${escapar(club.nombre)}</h2>
        <p>${escapar(liga)}, ${etiquetaDivision(club.division)}</p>
      </div>
      <div class="ficha-percha">
        ${camisaPuesta(kitClub(club.nombre), jugador)}
        <div class="ficha-perfil">
          <p class="ficha-media">Valoración <b>${overall}</b></p>
          <p>${banderaSvg(jugador.paisId, 21)} ${escapar(nombrePuesto(jugador.posicionId))}, ${jugador.manoHabil === "izquierda" ? "zurdo/a" : "diestro/a"}</p>
          ${vitrina}
        </div>
      </div>
      <dl class="ficha-datos">${datos.map(([n, v]) => `<div><dt>${n}</dt><dd>${typeof v === "number" ? v.toLocaleString("es-ES") : v}</dd></div>`).join("")}</dl>
      <div class="columnas">
        ${ATRIBUTOS.map((a) => {
          const v = jugador.atributos[a.id];
          return columnaAtributo("div", a, Math.min(v, inicioTemporada.atributos[a.id]), v);
        }).join("")}
      </div>
    </div>
    <button type="button" class="btn-cerrar-capa" data-cerrar-capa>Volver a la partida</button>`;

  engancharCapas(el);
  programarEncaje();
}

/* Columna de atributo: lo que ya tenías en tinta y lo ganado en el acento. */
function columnaAtributo(etiqueta, atributo, base, valor, extra = "") {
  return `
    <${etiqueta} class="columna-attr" ${extra} style="--base:${base}%;--valor:${valor}%">
      <span class="columna-pista"><span class="columna-nombre">${atributo.nombre}</span><output>${valor}</output></span>
    </${etiqueta}>`;
}

function engancharCapas(el) {
  el.querySelectorAll("[data-capa]").forEach((b) => { b.onclick = () => abrirCapa(b.dataset.capa); });
  el.querySelectorAll("[data-cerrar-capa]").forEach((b) => { b.onclick = cerrarCapas; });
}

function abrirCapa(cual) {
  cerrarCapas();
  const el = cual === "ficha" ? $ficha() : $trayectoria();
  el.classList.add("abierta");
  document.body.classList.add("capa-abierta");
  if (cual === "trayectoria") encajar(el.querySelector(".tray-capa"));
  el.querySelector("[data-cerrar-capa]").focus({ preventScroll: true });
}

/* ================= TRAYECTORIA =================
   Al pie, una columna por temporada (de los 16 a los 38): la altura es la
   valoración y el color, el del club de ese año. Se ve crecer la carrera.
   Al tocarla se abre la tabla completa. */
function renderTrayectoria(jugador) {
  const el = $trayectoria();
  if (!jugador) {
    el.classList.add("oculto");
    el.replaceChildren();
    return;
  }
  el.classList.remove("oculto");

  const esLibero = jugador.posicionId === "libero";
  const porEdad = new Map(jugador.historialTemporadas.map((t) => [t.edad, t]));
  const altura = (ovr) => clampNumero(((ovr - 30) / 64) * 100, 6, 100).toFixed(1);

  const anios = [];
  const filas = [];
  for (let edad = EDAD_INICIAL; edad <= EDAD_RETIRO_OBLIGATORIO; edad++) {
    const t = porEdad.get(edad);
    const enCurso = !t && edad === jugador.edad && !jugador.retirado;
    const ultima = edad === jugador.edad ? " actual" : "";
    if (t) {
      const trofeo = t.titulos?.length ? trofeoSvg(t.titulos[0], 18) : "";
      anios.push(`
        <span class="anio jugado${ultima}${trofeo ? " con-titulo" : ""}" style="${estiloClub(t.club)};--alto:${altura(t.overall)}%">
          <span class="anio-barra"><b>${t.overall}</b>${t.overall >= 54 ? trofeo : ""}</span><small>${edad}</small>
        </span>`);
      filas.push(`
        <tr style="${estiloClub(t.club)}">
          <td>${edad}</td>
          <td class="izq"><span class="club-celda">${escudoClub(t.club, 20)}<span>${escapar(t.club)}</span>${trofeo}</span></td>
          <td><b>${t.overall}</b></td>
          <td class="extra">${t.partidosJugados ?? 0}</td>
          <td data-unidad="${esLibero ? "def." : "puntos"}">${(esLibero ? t.defensasTotales ?? 0 : t.puntosTotales ?? 0).toLocaleString("es-ES")}</td>
          <td>${t.acesTotales ?? 0}</td>
        </tr>`);
    } else {
      const ovr = enCurso ? calcularOverall(jugador) : 0;
      anios.push(`
        <span class="anio${enCurso ? " en-curso actual" : ""}" style="--alto:${enCurso ? altura(ovr) : 0}%">
          <span class="anio-barra">${enCurso ? `<b>${ovr}</b>` : ""}</span><small>${edad}</small>
        </span>`);
      if (enCurso) filas.push(`<tr class="en-curso"><td>${edad}</td><td class="izq">Temporada en juego</td><td><b>${ovr}</b></td><td class="extra"></td><td></td><td></td></tr>`);
    }
  }

  const nTemp = jugador.historialTemporadas.length;
  const nTit = jugador.titulos.length;
  const resumenTray = !nTemp ? "Acabas de empezar" : `${nTemp} ${nTemp === 1 ? "temporada" : "temporadas"}${nTit ? ` · ${nTit} ${nTit === 1 ? "título" : "títulos"}` : ""}`;
  const medallas = jugador.torneosInternacionales.filter((t) => esMedalla(t.resultado)).length;
  const n = jugador.convocatoriasSeleccion;
  const seleccion = n
    ? `${n} ${n === 1 ? "convocatoria" : "convocatorias"} con la selección ${PAISES[jugador.paisId].gentilicio}${medallas ? ` y ${medallas} ${medallas === 1 ? "medalla" : "medallas"}` : ""}.`
    : `Todavía sin convocatorias con la selección ${PAISES[jugador.paisId].gentilicio}.`;

  el.innerHTML = `
    <button type="button" class="tray-tira" data-capa="trayectoria" aria-label="Ver tu trayectoria, temporada a temporada">
      <span class="tray-rotulo"><b>Trayectoria</b><small>${resumenTray} · Ver tabla</small></span>
      <span class="tray-anios">${anios.join("")}</span>
    </button>
    <div class="tray-capa">
      <div>
        <h2 class="tray-titulo">Trayectoria</h2>
        <p class="tray-nota">${banderaSvg(jugador.paisId, 21)} ${escapar(seleccion)}</p>
      </div>
      <table class="tabla-trayectoria">
        <thead><tr><th>Edad</th><th class="izq">Club</th><th>Val.</th><th class="extra">Part.</th><th>${esLibero ? "Def." : "Puntos"}</th><th>Aces</th></tr></thead>
        <tbody>${filas.join("")}</tbody>
      </table>
      <button type="button" class="btn-cerrar-capa" data-cerrar-capa>Volver a la partida</button>
    </div>`;
  engancharCapas(el);
}

function actualizarCabeceraTemporada(jugador, temporadaNum) {
  $cabeceraTemporada().textContent = jugador ? `Temporada ${temporadaNum}` : "";
}

/* ================= PANTALLA DE INICIO ================= */
function renderInicio({ partida }, cb) {
  $ficha().classList.add("oculto");
  $trayectoria().classList.add("oculto");
  $cabeceraTemporada().textContent = "";

  // Con una partida a medias, lo primero que se ofrece es seguirla, y se
  // enseña de quién es para no continuar a ciegas.
  const j = partida?.jugador;
  const acciones = j ? `
    <button class="portada-seguir" id="btn-continuar">
      ${escudoClub(j.club.nombre, 46)}
      <span class="portada-seguir-txt">
        <b>${j.retirado ? "Ver el balance de" : "Continuar con"} ${escapar(j.nombre)}</b>
        <span>${j.edad} años · ${escapar(j.club.nombre)} · Valoración&nbsp;${calcularOverall(j)}</span>
      </span>
    </button>
    <button class="portada-otra" id="btn-nueva">Nueva carrera</button>`
    : `<button class="portada-empezar" id="btn-nueva">Nueva carrera</button>`;

  pintarPantalla(`
    <div class="portada">
      <canvas class="portada-fondo" aria-hidden="true"></canvas>
      <h1 class="portada-titulo" aria-label="Carrera de Voleibol">
        <span class="portada-previa" aria-hidden="true">Carrera de</span>
        <span class="portada-palabra" aria-hidden="true">${["VOLEI", "BOL"].map((trozo) => `<span>${[...trozo].map((l) => `<b>${l}</b>`).join("")}</span>`).join("")}</span>
      </h1>
      <canvas class="portada-escena" aria-hidden="true"></canvas>
      <div class="portada-red" aria-hidden="true"></div>
      <div class="portada-pista">
        <div class="portada-texto">
          <p>Empiezas con 16 años en un club de segunda. Hasta los 38, cada entrenamiento, cada fichaje y cada decisión son cosa tuya.</p>
          <p class="portada-pista-juego">Toca la red o la pista para rematar.</p>
        </div>
        <div class="portada-acciones">${acciones}</div>
      </div>
      <p class="portada-pie">Historia ficticia generada por tus decisiones y el azar.</p>
    </div>
  `);
  document.body.classList.add("en-portada");
  colorNavegador("#070a10");
  iniciarPortada(document.querySelector(".portada"));
  document.getElementById("btn-nueva").onclick = cb.onNueva;
  if (j) document.getElementById("btn-continuar").onclick = cb.onContinuar;
}

/* ================= CREACIÓN DE PERSONAJE =================
   No hay formulario: se toca lo que se ve. La camiseta es la pantalla (el
   nombre y el dorsal se escriben en la tela, la mano se elige en la manga),
   el puesto se pisa en la pista y los atributos se suben tirando de una
   columna. El color de fondo cuenta en qué punto estás: país, pista, club. */

/* Qué se le pide a cada puesto; zona = numeración oficial del voleibol. */
const PUESTOS_CANCHA = {
  receptor:  { corto: "REC", zona: 4, clave: "ataque, recepción y saque" },
  central:   { corto: "CEN", zona: 3, clave: "bloqueo, ataque y físico" },
  opuesto:   { corto: "OPU", zona: 2, clave: "ataque, saque y bloqueo" },
  libero:    { corto: "LIB", zona: 5, clave: "recepción, defensa y colocación" },
  colocador: { corto: "COL", zona: 1, clave: "colocación, saque y defensa" },
};

const CREMA = "#fbf6ec";
const NOCHE = "#0c1117";

/* Tinta legible sobre un color: crema o noche, la que más contraste dé. */
function tintaSobre(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  const luz = .2126 * r + .7152 * g + .0722 * b;
  return .97 / (luz + .05) > (luz + .05) / .055 ? CREMA : NOCHE;
}

/* Ancho de un texto en la condensada, en veces el cuerpo de letra. */
const lienzoMedida = document.createElement("canvas").getContext("2d");
function anchoTexto(texto) {
  lienzoMedida.font = '700 100px "Barlow Condensed"';
  return Math.max(.4, lienzoMedida.measureText(texto.toUpperCase()).width / 100);
}

const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function renderCreacion(cb) {
  const datos = {
    nombre: "",
    dorsal: String(Math.floor(Math.random() * 99) + 1),
    paisId: "espana",
    posicionId: null,
    manoHabil: "derecha",
    clubNombre: null,
    reparto: {},
  };
  const vaciarReparto = () => { datos.reparto = Object.fromEntries(ATRIBUTOS.map((a) => [a.id, 0])); };
  vaciarReparto();

  let paso = 1;
  let candidatos = null; // los tres clubes se sortean una vez por país

  pintarPantalla(`<div class="vest"></div>`);
  document.body.classList.add("en-creacion");
  const raiz = document.querySelector(".vest");
  const $ = (s) => raiz.querySelector(s);
  const $$ = (s) => raiz.querySelectorAll(s);

  const dorsalValido = () => /^\d{1,2}$/.test(datos.dorsal) && Number(datos.dorsal) >= 1;
  const nombreCamiseta = () => datos.nombre.trim();
  const puntosLibres = () => PUNTOS_CREACION - Object.values(datos.reparto).reduce((a, b) => a + b, 0);

  /* Cada paso: qué falta para seguir (o null si ya está) y qué dice el botón. */
  const PASOS = [
    { nombre: "Camiseta", pintar: pintarCamiseta, listo: "A la pista",
      falta: () => (!nombreCamiseta() ? "Escribe tu nombre" : !dorsalValido() ? "Pon un dorsal del 1 al 99" : null) },
    { nombre: "Puesto", pintar: pintarPuesto, listo: "Buscar club",
      falta: () => (datos.posicionId ? null : "Elige tu sitio") },
    { nombre: "Club", pintar: pintarClub, listo: "Firmar y empezar",
      falta: () => (datos.clubNombre ? null : "Elige un banderín") },
  ];

  function ponerTitular(previa, grande, texto) {
    $(".vest-previa").textContent = previa;
    const g = $(".vest-grande");
    g.textContent = grande;
    // El titular llena su columna en una línea; los nombres largos de club se
    // parten y entonces manda su palabra más larga.
    const largo = grande.length > 13;
    const trozos = largo ? grande.split(" ") : [grande];
    g.style.setProperty("--ancho", Math.max(...trozos.map(anchoTexto)).toFixed(3));
    g.classList.toggle("largo", largo);
    $(".vest-nota").textContent = texto;
  }

  function refrescarAccion() {
    const falta = PASOS[paso - 1].falta();
    const boton = $("#btn-crear-seguir");
    boton.textContent = falta || PASOS[paso - 1].listo;
    boton.classList.toggle("falta", Boolean(falta));
    $$("[data-ir-paso]").forEach((b) => {
      const n = Number(b.dataset.irPaso);
      b.disabled = n > paso && PASOS.slice(0, n - 1).some((p) => p.falta());
    });
  }

  function irA(destino) {
    const cambio = () => {
      if (!raiz.isConnected) return;
      paso = destino;
      pintar();
      $(".vest-titulo").focus({ preventScroll: true });
    };
    // La camiseta viaja del probador a la pista donde el navegador lo permite.
    if (document.startViewTransition && !sinMovimiento()) document.startViewTransition(cambio);
    else cambio();
  }

  function avanzar() {
    if (PASOS[paso - 1].falta()) {
      if (paso === 1) $(nombreCamiseta() ? "#input-dorsal" : "#input-nombre").focus();
      sacudir($(".vest-escena"));
      return;
    }
    if (paso === PASOS.length) cb.onCrear({ ...datos, nombre: nombreCamiseta() });
    else irA(paso + 1);
  }

  function sacudir(el) {
    if (sinMovimiento()) return;
    el.animate({ transform: ["none", "translateX(-9px)", "translateX(8px)", "translateX(-5px)", "none"] }, { duration: 320 });
  }

  function pintar() {
    raiz.dataset.paso = paso;
    raiz.innerHTML = `
      <nav class="vest-nav" aria-label="Pasos">
        <button type="button" class="vest-volver" id="btn-crear-volver" aria-label="Volver">←</button>
        ${PASOS.map((p, i) => `
          <button type="button" data-ir-paso="${i + 1}" ${i + 1 === paso ? 'aria-current="step"' : ""}>${p.nombre}</button>`).join("")}
      </nav>
      <div class="vest-texto">
        <h2 class="vest-titulo" tabindex="-1"><span class="vest-previa"></span> <span class="vest-grande"></span></h2>
        <p class="vest-nota"></p>
      </div>
      <div class="vest-escena"></div>
      <div class="vest-tira"></div>
      <div class="vest-accion"><button type="button" id="btn-crear-seguir"></button></div>`;
    $("#btn-crear-volver").onclick = () => (paso === 1 ? cb.onVolver() : irA(paso - 1));
    $("#btn-crear-seguir").onclick = avanzar;
    $$("[data-ir-paso]").forEach((b) => {
      b.onclick = () => { if (Number(b.dataset.irPaso) !== paso) irA(Number(b.dataset.irPaso)); };
    });
    PASOS[paso - 1].pintar();
    refrescarAccion();
  }

  function vestir() {
    const { kit } = PAISES[datos.paisId];
    const camisa = $(".camisa");
    camisa.style.setProperty("--kit-base", kit.base);
    camisa.style.setProperty("--kit-detalle", kit.detalle);
    camisa.style.setProperty("--kit-texto", kit.texto);
    for (const par of medidasCamisa(nombreCamiseta() || "Tu nombre", datos.dorsal || "0").split(";")) camisa.style.setProperty(...par.split(":"));
  }

  /* ---------- 1 · La camiseta ---------- */
  function pintarCamiseta() {
    $(".vest-escena").innerHTML = `
      <div class="camisa camisa-grande">
        ${camisetaSvg()}
        <input type="text" id="input-nombre" class="camisa-nombre" maxlength="16" placeholder="Tu nombre"
               aria-label="Nombre en la camiseta" autocomplete="off" spellcheck="false" enterkeyhint="done">
        <input type="text" id="input-dorsal" class="camisa-dorsal" maxlength="2" inputmode="numeric"
               aria-label="Dorsal, del 1 al 99" autocomplete="off">
        <div class="camisa-mandos">
          <button type="button" id="btn-dorsal-menos" aria-label="Dorsal anterior">−</button>
          <button type="button" id="btn-dorsal-random">Al azar</button>
          <button type="button" id="btn-dorsal-mas" aria-label="Dorsal siguiente">+</button>
        </div>
        <button type="button" class="manga manga-izq" data-mano="izquierda">Zurdo/a</button>
        <button type="button" class="manga manga-der" data-mano="derecha">Diestro/a</button>
        <div class="camisa-balon" aria-hidden="true"><svg viewBox="0 0 100 100"><use href="#ico-balon"/></svg></div>
      </div>`;
    $(".vest-tira").innerHTML = `
      <div class="banderas" role="group" aria-label="País">
        ${Object.entries(PAISES).map(([id, p]) => `
          <button type="button" class="pais" data-pais="${id}">
            ${banderaSvg(id, 90, true)}<span>${escapar(p.nombre)}</span>
          </button>`).join("")}
      </div>`;

    const nombre = $("#input-nombre");
    const dorsal = $("#input-dorsal");
    nombre.value = datos.nombre;
    dorsal.value = datos.dorsal;

    const refrescar = () => { vestir(); refrescarAccion(); };
    nombre.oninput = () => { datos.nombre = nombre.value; refrescar(); };
    nombre.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) nombre.blur(); };

    const ponerDorsal = (n) => { datos.dorsal = String(n); dorsal.value = datos.dorsal; refrescar(); };
    dorsal.onfocus = () => dorsal.select();
    dorsal.oninput = () => {
      datos.dorsal = dorsal.value.replace(/\D/g, "");
      dorsal.value = datos.dorsal;
      refrescar();
    };
    dorsal.onblur = () => ponerDorsal(clampNumero(Number(datos.dorsal) || 1, 1, 99));
    dorsal.onkeydown = (e) => {
      const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (d) { e.preventDefault(); girar(d); }
    };
    const girar = (d) => ponerDorsal(((Number(datos.dorsal) || 1) - 1 + d + 99) % 99 + 1);
    $("#btn-dorsal-menos").onclick = () => girar(-1);
    $("#btn-dorsal-mas").onclick = () => girar(1);
    $("#btn-dorsal-random").onclick = () => ponerDorsal(Math.floor(Math.random() * 99) + 1);

    const marcarMano = () => {
      $(".camisa").dataset.mano = datos.manoHabil;
      $$(".manga").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mano === datos.manoHabil));
    };
    $$(".manga").forEach((b) => {
      b.onclick = () => {
        if (datos.manoHabil === b.dataset.mano) return;
        datos.manoHabil = b.dataset.mano;
        marcarMano();
        // El balón pasa de una mano a otra por encima de los hombros.
        if (!sinMovimiento()) {
          $(".camisa-balon svg").animate(
            { transform: ["none", "translateY(-420%) rotate(200deg)", "none"], easing: ["cubic-bezier(.2,.7,.4,1)", "cubic-bezier(.6,0,.8,.3)"] },
            { duration: 620 });
        }
      };
    });

    const marcarPais = () => {
      const pais = PAISES[datos.paisId];
      tenir(document.body, pais.kit.detalle, pais.kit.base);
      ponerTitular("La camiseta de", pais.nombre, "Escribe tu nombre en la espalda y toca la manga de la mano con la que rematas.");
      $$(".pais").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pais === datos.paisId));
      vestir();
    };
    $$(".pais").forEach((b) => {
      b.onclick = () => {
        if (datos.paisId === b.dataset.pais) return;
        datos.paisId = b.dataset.pais;
        datos.clubNombre = null;
        candidatos = null;
        marcarPais();
        refrescarAccion();
      };
    });
    marcarMano();
    marcarPais();
    // La primera vez la fuente puede no haber llegado y las medidas bailan.
    document.fonts?.load('700 20px "Barlow Condensed"').then(() => { if (paso === 1 && raiz.isConnected) marcarPais(); });
  }

  /* ---------- 2 · El puesto ---------- */
  function pintarPuesto() {
    tenir(document.body, "#0e4a55", "#f47a2a");
    $(".vest-escena").innerHTML = `
      <div class="red-alta" aria-hidden="true"></div>
      <div class="suelo" role="group" aria-label="Puesto en la pista">
        ${Object.keys(PUESTOS_CANCHA).map((id) => `
          <button type="button" class="sitio sitio-${id}" data-pos="${id}">
            <span>${escapar(nombrePuesto(id))}</span>
          </button>`).join("")}
      </div>
      <div class="camisa camisa-pie" aria-hidden="true">
        ${camisetaSvg()}
        <span class="camisa-nombre">${escapar(nombreCamiseta())}</span>
        <span class="camisa-dorsal">${escapar(datos.dorsal)}</span>
      </div>`;
    vestir();

    const escena = $(".vest-escena");
    const camisa = $(".camisa-pie");
    let sitio = null;
    // El suelo está inclinado con CSS: se pregunta al navegador dónde ha
    // quedado cada zona y la camiseta se planta encima, sin deformarse.
    const colocar = (saltando) => {
      const e = escena.getBoundingClientRect();
      const suelo = $(".suelo").getBoundingClientRect();
      escena.style.setProperty("--fondo-pista", `${suelo.top - e.top}px`);
      const s = sitio?.getBoundingClientRect();
      const x = s ? s.left + s.width / 2 - e.left : e.width / 2;
      const y = s ? s.top + s.height * .56 - e.top : e.height * .97;
      const antes = [camisa.style.left, camisa.style.top];
      camisa.style.left = `${x}px`;
      camisa.style.top = `${y}px`;
      camisa.style.setProperty("--lejania", clampNumero(.62 + .38 * (y / e.height), .6, 1).toFixed(3));
      if (!saltando || sinMovimiento()) return;
      const dx = parseFloat(antes[0]) - x;
      const dy = parseFloat(antes[1]) - y;
      camisa.animate([
        { translate: `${dx}px ${dy}px`, easing: "cubic-bezier(.2,.7,.5,1)" },
        { translate: `${dx / 2}px ${Math.min(dy, 0) - e.height * .16}px`, easing: "cubic-bezier(.5,0,.8,.4)" },
        { translate: "0 0" },
      ], { duration: 460 });
    };
    const marcar = (saltando) => {
      const id = datos.posicionId;
      sitio = id ? $(`.sitio-${id}`) : null;
      $$(".sitio").forEach((b) => b.setAttribute("aria-pressed", b === sitio));
      if (id) ponerTitular("Juegas de", nombrePuesto(id), `${POSICIONES[id].descripcion} Lo tuyo: ${PUESTOS_CANCHA[id].clave}.`);
      else ponerTitular("¿Dónde vas a", "jugar?", "Toca tu sitio en la pista. Cada puesto pide unas cualidades distintas.");
      colocar(saltando);
    };
    $$(".sitio").forEach((b) => {
      b.onclick = () => {
        if (datos.posicionId === b.dataset.pos) return;
        datos.posicionId = b.dataset.pos;
        vaciarReparto(); // el reparto depende de los valores base del puesto
        marcar(true);
        refrescarAccion();
      };
    });
    marcar(false);
    new ResizeObserver((_, obs) => (escena.isConnected ? colocar(false) : obs.disconnect())).observe(escena);
  }

  /* ---------- 3 · El club y los atributos ---------- */
  function pintarClub() {
    const pais = PAISES[datos.paisId];
    const perfil = POSICIONES[datos.posicionId];
    candidatos ||= equiposIniciales(datos.paisId, 3);

    $(".vest-escena").innerHTML = `
      <div class="banderines" role="group" aria-label="Primer club">
        ${candidatos.map((c) => {
          const { base, acento } = colorClub(c.nombre);
          return `
          <button type="button" class="banderin" data-club="${escapar(c.nombre)}" style="--club:${base};--club-acento:${acento};--club-tinta:${tintaSobre(base)}">
            <span class="banderin-tela">${escudoClub(c.nombre, 90)}<b>${escapar(c.nombre)}</b><small>Prestigio ${c.prestigio}/10</small></span>
          </button>`;
        }).join("")}
      </div>`;
    $(".vest-tira").innerHTML = `
      <p class="puntos"><b id="puntos-libres"></b> <span></span></p>
      <div class="columnas" id="lista-reparto">
        ${ATRIBUTOS.filter((a) => perfil.pesos[a.id] > 0).map((a) => `
          <label class="columna-attr" data-fila="${a.id}">
            <input type="range" class="deslizador-pro" data-attr="${a.id}" min="0" max="${TOPE_CREACION}" step="1" aria-label="${a.nombre}">
            <span class="columna-pista"><span class="columna-nombre">${a.nombre}</span><output></output></span>
          </label>`).join("")}
      </div>`;

    const marcarClub = () => {
      const club = candidatos.find((c) => c.nombre === datos.clubNombre);
      const { base, acento } = club ? colorClub(club.nombre) : { base: NOCHE, acento: "#f47a2a" };
      tenir(document.body, base, acento);
      ponerTitular("Tu primer club", club ? club.nombre : "Tres ofertas",
        `${club ? "Compites" : "Compiten"} en ${pais.ligas.segunda.nombre}, la segunda división de ${pais.nombre}.`);
      $$(".banderin").forEach((b) => b.setAttribute("aria-pressed", b.dataset.club === datos.clubNombre));
    };
    $$(".banderin").forEach((b) => {
      b.onclick = () => { datos.clubNombre = b.dataset.club; marcarClub(); refrescarAccion(); };
    });

    const refrescarColumnas = () => {
      const libres = puntosLibres();
      $("#puntos-libres").textContent = libres;
      $(".puntos span").textContent = libres === 0 ? "Todo repartido. Baja una para mover puntos."
        : `${libres === 1 ? "punto" : "puntos"} por repartir. Tira hacia arriba.`;
      $$("[data-fila]").forEach((col) => {
        const base = perfil.base[col.dataset.fila];
        const valor = base + datos.reparto[col.dataset.fila];
        col.querySelector("input").value = valor;
        col.querySelector("output").textContent = valor;
        col.style.setProperty("--base", `${(base / TOPE_CREACION) * 100}%`);
        col.style.setProperty("--valor", `${(valor / TOPE_CREACION) * 100}%`);
      });
    };
    const poner = (attr, valor) => {
      const base = perfil.base[attr];
      const maximo = Math.min(TOPE_CREACION - base, puntosLibres() + datos.reparto[attr]);
      datos.reparto[attr] = clampNumero(Math.round(valor) - base, 0, maximo);
      refrescarColumnas();
    };
    $$("[data-fila]").forEach((col) => {
      const attr = col.dataset.fila;
      const entrada = col.querySelector("input");
      entrada.oninput = () => poner(attr, Number(entrada.value)); // teclado y lectores
      const pista = col.querySelector(".columna-pista");
      const tirar = (e) => {
        const r = pista.getBoundingClientRect();
        poner(attr, ((r.bottom - e.clientY) / r.height) * TOPE_CREACION);
      };
      col.onpointerdown = (e) => { col.setPointerCapture(e.pointerId); tirar(e); };
      col.onpointermove = (e) => { if (col.hasPointerCapture(e.pointerId)) tirar(e); };
    });
    marcarClub();
    refrescarColumnas();
  }

  pintar();
}

/* «Receptor/a-Atacante» no cabe pintado en el suelo: basta la primera parte. */
function nombrePuesto(id) {
  return POSICIONES[id].nombre.split("-")[0];
}

/* ================= PRETEMPORADA: ENTRENAMIENTO ================= */
/* Las mismas columnas de la creación: tocas la que quieres hacer subir. */
function renderEntrenamiento(jugador, cb) {
  const entrenables = ATRIBUTOS.filter((a) => POSICIONES[jugador.posicionId].pesos[a.id] > 0);
  pintarPantalla(`
    <div class="panel-juego panel-entreno">
      <div>
        <p class="previa">Pretemporada, ${jugador.edad} años</p>
        <h2 ${titular("¿Qué entrenas?")}>¿Qué entrenas?</h2>
      </div>
      <div class="columnas">
        ${entrenables.map((a) => columnaAtributo("button", a, jugador.atributos[a.id], jugador.atributos[a.id], `type="button" data-foco="${a.id}"`)).join("")}
      </div>
      <button type="button" class="accion accion-hueca" data-foco="descanso">Descansar<small>Sube el físico y la moral, y baja el riesgo de lesión</small></button>
    </div>
  `);
  document.querySelectorAll("[data-foco]").forEach((el) => {
    el.onclick = () => cb.onElegir(el.dataset.foco);
  });
}

/* ================= EVENTO NARRATIVO ================= */
/* Resumen corto del efecto de un desenlace: los dos cambios de mayor peso. */
function resumenEfecto(efecto) {
  const entradas = Object.entries(efecto || {});
  if (!entradas.length) return "Todo sigue igual";
  return entradas
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 2)
    .map(([clave, valor]) => {
      if (clave === "dinero") return `${Math.abs(valor) < 1000 ? conSigno(valor) : `${conSigno(Math.round(valor / 1000))}K`}\u00a0€`;
      return `${conSigno(valor)}\u00a0${nombreEfecto(clave).toLowerCase()}`;
    })
    .join(", ");
}

/* Cada opción es un bloque partido en franjas: el alto de cada franja es la
   probabilidad de ese desenlace. El riesgo se ve antes de leerlo. */
function renderEvento(jugador, evento, titulo, cb) {
  const opciones = evento.opciones.map((op, i) => {
    // `prob` es un peso, no un porcentaje: hay que normalizarlo sobre el
    // total igual que hace el motor al sortear el desenlace.
    const total = op.resultados.reduce((s, r) => s + r.prob, 0) || 1;
    const falta = cb.requisito(op);
    return `
      <button type="button" class="apuesta${falta ? " cerrada" : ""}" data-idx="${i}" ${falta ? "disabled" : ""}>
        <span class="apuesta-titulo">${escapar(op.texto)}${falta ? `<small>Necesitas ${falta.minimo.toLocaleString("es-ES")}${falta.clave === "dinero" ? " € ahorrados" : ` de ${nombreEfecto(falta.clave).toLowerCase()}`}</small>` : ""}</span>
        <span class="apuesta-franjas">
          ${op.resultados.map((r) => {
            const p = Math.round(r.prob / total * 100);
            return `<span class="franja ${r.signo || "neutro"}" style="--p:${p}"><b>${p}%</b><span>${escapar(resumenEfecto(r.efecto))}</span></span>`;
          }).join("")}
        </span>
      </button>`;
  }).join("");

  pintarPantalla(`
    <div class="panel-juego panel-evento">
      <div>
        <p class="previa">${escapar(evento.titulo || titulo)}</p>
        <h2 class="pregunta">${escapar(evento.texto(jugador))}</h2>
      </div>
      <div class="apuestas${evento.opciones.length > 2 ? " tres" : ""}">${opciones}</div>
    </div>
  `);
  document.querySelectorAll("[data-idx]").forEach((el) => {
    el.onclick = () => cb.onElegir(evento.opciones[Number(el.dataset.idx)]);
  });
}

/* Nombre legible de cada cosa que puede cambiar un evento. */
const NOMBRES_EFECTO = { moral: "Moral", dinero: "Ahorros", reputacion: "Reputación", riesgoLesion: "Riesgo de lesión" };
const nombreEfecto = (clave) => ATRIBUTOS.find((a) => a.id === clave)?.nombre || NOMBRES_EFECTO[clave] || clave;

const DESENLACE = { bien: "¡Ha salido bien!", mal: "Ha salido mal", neutro: "Ni bien ni mal" };

/* El desenlace se decide en la cinta: el balón baila encima de la red y cae
   en el campo contrario (punto tuyo), en el tuyo (malo) o se queda arriba. */
function renderResultadoEvento(resultado, cb) {
  const signo = resultado.signo || "neutro";
  const efectos = Object.entries(resultado.efecto || {}).map(([clave, valor]) => {
    // En el riesgo de lesión, subir es malo.
    const bueno = clave === "riesgoLesion" ? valor < 0 : valor > 0;
    return `<li class="${bueno ? "bien" : "mal"}"><b>${conSigno(valor)}${clave === "dinero" ? " €" : ""}</b> ${escapar(nombreEfecto(clave))}</li>`;
  }).join("");

  pintarPantalla(`
    <div class="panel-juego panel-desenlace ${signo}">
      <div class="desenlace-txt">
        <h2 ${titular(DESENLACE[signo], 99)}>${DESENLACE[signo]}</h2>
        <p class="desenlace-texto">${escapar(resultado.texto)}</p>
        <ul class="efectos">${efectos}</ul>
        ${resultado.siembra ? '<p class="volvera">Esto volverá dentro de unos años.</p>' : ""}
      </div>
      <div class="cinta" aria-hidden="true">
        <span class="cinta-campo">Tu campo</span><span class="cinta-campo">Su campo</span>
        <span class="cinta-poste"></span>
        <span class="cinta-balon"><svg viewBox="0 0 100 100"><use href="#ico-balon"/></svg></span>
      </div>
      <button type="button" class="accion" id="btn-continuar">Continuar</button>
    </div>
  `);

  const panel = document.querySelector(".panel-desenlace");
  const cinta = panel.querySelector(".cinta");
  const balon = panel.querySelector(".cinta-balon");
  let sorteo = null;
  let revelado = false;
  const revelar = () => {
    if (revelado) return;
    revelado = true;
    sorteo?.cancel();
    panel.classList.remove("en-juego");
    programarEncaje();
  };

  if (sinMovimiento()) revelar();
  else {
    // Posición final según CSS; la animación cuenta cómo ha llegado hasta allí.
    const caja = cinta.getBoundingClientRect();
    const b = balon.getBoundingClientRect();
    const alto = panel.querySelector(".cinta-poste").getBoundingClientRect().height;
    const dx = caja.left + caja.width / 2 - (b.left + b.width / 2);
    const dy = signo === "neutro" ? 0 : -alto;
    const en = (x, y, giro, offset, easing) => ({ transform: `translate(${dx + x}px, ${dy + y}px) rotate(${giro}deg)`, offset, easing });
    const sube = "cubic-bezier(.2,.7,.5,1)";
    const baja = "cubic-bezier(.5,0,.8,.4)";
    const lado = signo === "mal" ? -1 : 1;
    panel.classList.add("en-juego");
    sorteo = balon.animate([
      en(-lado * caja.width * .3, -alto * .5, -160 * lado, 0, baja),
      en(0, 0, 0, .24, sube), en(-lado * 9, -alto * .3, 60, .38, baja),
      en(-lado * 5, 0, 90, .52, sube), en(lado * 3, -alto * .13, 120, .61, baja),
      en(lado * 2, 0, 150, .7, "linear"), en(lado * 5, 0, 170, .8, signo === "neutro" ? "linear" : baja),
      { transform: "none", offset: 1 },
    ], { duration: 1500 });
    sorteo.onfinish = revelar;
  }

  // El botón nunca se bloquea: si el balón sigue en el aire, la primera
  // pulsación se salta la animación y muestra ya el desenlace.
  document.getElementById("btn-continuar").onclick = () => (revelado ? cb.onContinuar() : revelar());
}

/* ================= RESUMEN DE TEMPORADA ================= */
/* ================= PUNTO DECISIVO =================
   Un partido se juega aquí de verdad: la pista son zonas con tu probabilidad
   en vivo y hay que elegir dónde y, sobre todo, cuándo. Los números los da el
   motor (cb.probabilidades) y son los mismos que luego se sortean. */
function renderPartido(jugador, partido, cb) {
  const { rival } = partido;
  const duelo = rival
    ? `${rival.v + rival.d ? `Contra ${partido.contrario} llevas ${rival.v} ${rival.v === 1 ? "victoria" : "victorias"} y ${rival.d} ${rival.d === 1 ? "derrota" : "derrotas"}` : `Primera vez que te cruzas con ${partido.contrario}`}.`
    : `Enfrente, ${partido.contrario}.`;
  pintarPantalla(`
    <div class="panel-juego panel-partido">
      <div class="partido-cab">
        <h2 ${titular(partido.titulo, 99)}>${escapar(partido.titulo)}</h2>
        <p class="marcador" aria-label="Marcador"><b style="${estiloClub(jugador.club.nombre)}">0</b><b style="${estiloClub(partido.contrario)}">0</b></p>
      </div>
      <div class="partido-pista">
        <div class="partido-previa">
          <div class="cara-a-cara" aria-hidden="true">${[jugador.club.nombre, partido.contrario].map((c) => `
            <p style="${estiloClub(c)}">${escudoClub(c, 200)}<b>${escapar(c)}</b></p>`).join("")}
          </div>
          <p class="partido-premio">${escapar(partido.premio)}</p>
          <p class="nota">${escapar(duelo)} Al mejor de tres jugadas: cada zona de la pista muestra tu probabilidad de acertar, y cambia en directo.</p>
        </div>
      </div>
      <div class="partido-pie"><button type="button" class="accion" id="btn-jugar">Saltar a la pista</button></div>
    </div>
  `);
  const panel = document.querySelector(".panel-partido");
  const pista = panel.querySelector(".partido-pista");
  const pie = panel.querySelector(".partido-pie");
  const [mio, suyo] = panel.querySelectorAll(".marcador b");
  const vivo = () => panel.isConnected;
  const quieto = sinMovimiento();
  const luego = (ms, fn) => setTimeout(() => { if (vivo()) fn(); }, ms);

  function sello(texto, clase) {
    const el = document.createElement("p");
    el.className = `sello ${clase}`;
    el.setAttribute("role", "status");
    el.style.setProperty("--ancho", anchoTexto(texto).toFixed(3));
    el.textContent = texto;
    pista.append(el);
  }

  function jugar() {
    const jugada = cb.onJugada();
    const lectura = jugada.modo === "lectura";
    pista.innerHTML = `
      <div class="cancha${lectura ? " propia" : ""}">
        <div class="zonas filas-${jugada.filas}">
        ${Array.from({ length: jugada.zonas }, (_, i) => `<button type="button" class="zona" data-zona="${i}">${jugada.etiquetas ? `<small>${jugada.etiquetas[i]}</small>` : ""}<b></b></button>`).join("")}
        </div>
        <span class="cancha-red" aria-hidden="true"></span>
      </div>
      <span class="partido-balon" aria-hidden="true"><svg viewBox="0 0 100 100"><use href="#ico-balon"/></svg></span>`;
    pie.innerHTML = `<p class="orden"><b>${jugada.orden}</b><span>${jugada.ayuda}</span></p><span class="crono"><i></i></span>`;
    const zonas = [...pista.querySelectorAll(".zona")];
    const cifras = zonas.map((z) => z.querySelector("b"));
    const barra = pie.querySelector(".crono i");
    const balon = pista.querySelector(".partido-balon");
    let t = 0, anterior = 0, pintado = -1, elegido = false;

    const pintar = () => {
      cb.probabilidades(jugada, t).forEach((p, i) => {
        zonas[i].style.setProperty("--p", p / 100);
        cifras[i].textContent = `${p}%`;
      });
    };
    function fotograma(ahora) {
      if (elegido || !vivo()) return;
      // Con el menú o los logros abiertos, el reloj espera.
      if (hayModal()) { anterior = ahora; requestAnimationFrame(fotograma); return; }
      t += Math.min(.05, (ahora - anterior) / 1000 || 0);
      anterior = ahora;
      if (t >= jugada.segundos) { elegir(null); return; }
      barra.style.transform = `scaleX(${1 - t / jugada.segundos})`;
      // Las cifras cambian unas diez veces por segundo: más no se podrían leer.
      if (t - pintado > .09) { pintado = t; pintar(); }
      requestAnimationFrame(fotograma);
    }

    function elegir(zona) {
      if (elegido) return;
      elegido = true;
      const r = cb.onElegir(jugada, zona, pintado < 0 ? t : pintado);
      zonas.forEach((z) => { z.disabled = true; });
      if (zona !== null) zonas[zona].classList.add("elegida");
      const destino = lectura ? jugada.objetivo : zona;
      const llegar = () => {
        if (zona !== null) zonas[zona].classList.add(r.acierto ? "bien" : "mal");
        const texto = r.acierto ? jugada.exito : zona === null ? "Demasiado tarde" : jugada.fallo[Math.floor(Math.random() * jugada.fallo.length)];
        sello(texto, r.acierto ? "bien" : "mal");
        (r.acierto ? mio : suyo).textContent = partido.puntos[r.acierto ? 0 : 1];
        luego(quieto ? 1500 : 1250, () => (r.fin ? terminar(r.ganado) : jugar()));
      };
      if (quieto || destino === null) { llegar(); return; }
      const caja = pista.getBoundingClientRect(), z = zonas[destino].getBoundingClientRect();
      // Con la pantalla reducida por encajar(), las medidas vienen a escala.
      const escala = caja.width / pista.offsetWidth;
      const x = (z.left + z.width / 2 - caja.left) / escala, y = (z.top + z.height / 2 - caja.top) / escala;
      const x0 = pista.offsetWidth / 2, y0 = lectura ? -40 : pista.offsetHeight + 40;
      balon.classList.add("en-vuelo");
      balon.animate([
        { transform: `translate(${x0}px, ${y0}px) translate(-50%, -50%) scale(${lectura ? .5 : 1.5}) rotate(0deg)` },
        { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(1) rotate(420deg)` },
      ], { duration: 360, easing: "cubic-bezier(.3,.1,.8,.7)", fill: "forwards" }).onfinish = () => { if (vivo()) llegar(); };
    }

    zonas.forEach((z, i) => { z.onclick = () => elegir(i); });
    panel.onkeydown = (ev) => { const n = Number(ev.key); if (n >= 1 && n <= zonas.length) elegir(n - 1); };
    if (!hayModal()) zonas[0].focus({ preventScroll: true });
    if (quieto) {
      // Sin movimiento no hay reloj: una foto fija de la jugada, sin prisa.
      t = lectura ? jugada.segundos * .5 : Math.random() * 6;
      pie.querySelector(".crono").remove();
      pintar();
    } else requestAnimationFrame(fotograma);
    programarEncaje();
  }

  function terminar(ganado) {
    panel.onkeydown = null;
    panel.classList.add(ganado ? "bien" : "mal");
    pista.innerHTML = "";
    sello(ganado ? "¡Victoria!" : "Derrota", "final");
    pie.innerHTML = '<button type="button" class="accion" id="btn-continuar">Continuar</button>';
    const boton = document.getElementById("btn-continuar");
    boton.onclick = () => cb.onFin(ganado);
    if (!hayModal()) boton.focus({ preventScroll: true });
    programarEncaje();
  }

  document.getElementById("btn-jugar").onclick = jugar;
}

/* ================= CELEBRACIÓN =================
   A pantalla completa, por encima de todo: rayos, letras que caen una a una,
   el trofeo que sube y confeti que se lanza al tocar. */
function renderCelebracion(jugador, motivo, cb) {
  const pais = PAISES[jugador.paisId];
  const club = colorClub(jugador.club.nombre);
  const casos = {
    liga: { lineas: ["La liga", "es vuestra"], pieza: trofeoSvg("liga", 200) },
    copa: { lineas: ["La copa", "es vuestra"], pieza: trofeoSvg("copa", 200) },
    ascenso: { lineas: ["Ya sois", "de primera"], pieza: escudoClub(jugador.club.nombre, 200) },
    medalla: { lineas: [sinIcono(motivo.resultado || "").replace(/^medalla de /i, ""), `para ${pais.nombre}`], pieza: trofeoSvg(motivo.resultado || "", 200) },
  };
  const { lineas, pieza } = casos[motivo.tipo];
  const seleccion = motivo.tipo === "medalla";
  const [fondo, acento] = seleccion ? [pais.kit.detalle, pais.kit.base] : [club.base, club.acento];
  const cinta = `${seleccion ? `${pais.nombre} · ${motivo.torneo}` : jugador.club.nombre} · ${jugador.nombre} · ${jugador.dorsal} · `;

  const el = document.createElement("div");
  el.className = `celebracion ${motivo.tipo}`;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", lineas.join(" "));
  let n = 0;
  el.innerHTML = `
    <div class="cele-rayos" aria-hidden="true"></div>
    <canvas aria-hidden="true"></canvas>
    <div class="cele-centro" aria-hidden="true">
      <div class="cele-pieza">${pieza}</div>
      ${lineas.map((l) => `<p class="cele-linea" style="--ancho:${anchoTexto(l).toFixed(3)}">${[...l].map((c) => `<span style="--n:${n++}">${c === " " ? "&nbsp;" : escapar(c)}</span>`).join("")}</p>`).join("")}
    </div>
    <div class="cele-cinta" aria-hidden="true"><span>${escapar(cinta.repeat(8))}</span><span>${escapar(cinta.repeat(8))}</span></div>
    <button type="button" class="accion">Continuar<small>${sinMovimiento() ? "" : "O toca la pantalla: hay confeti de sobra"}</small></button>`;
  tenir(el, fondo, acento);
  document.body.append(el);

  const boton = el.querySelector(".accion");
  if (!sinMovimiento()) {
    const lanzar = lanzarConfeti(el.querySelector("canvas"), [acento, CREMA, "#ffc23d", acento]);
    el.addEventListener("pointerdown", (ev) => { if (!ev.target.closest("button")) lanzar(ev.clientX, ev.clientY); });
  }
  boton.focus({ preventScroll: true });
  boton.onclick = () => {
    boton.onclick = null;
    cb.onContinuar();
    el.classList.add("fuera");
    setTimeout(() => el.remove(), sinMovimiento() ? 0 : 380);
  };
}

const cifra = (valor, rotulo, sufijo = "") => `
  <div><dd data-contador="${valor}" data-sufijo="${sufijo}">0${sufijo}</dd><dt>${rotulo}</dt></div>`;

function renderResumenTemporada(jugador, resultado, cb) {
  // Ojo: si el club ascendió/descendió esta misma temporada, jugador.club.division
  // ya apunta a la división NUEVA — para el resumen usamos la que realmente se jugó.
  const liga = PAISES[jugador.club.paisId].ligas[resultado.divisionJugada];
  const hechos = [];
  if (resultado.ascensoDivision) hechos.push(["bien", "flecha-arriba", "¡Ascenso a 1ª división!"]);
  if (resultado.descensoDivision) hechos.push(["mal", "flecha-abajo", "Descenso a 2ª división"]);
  if (resultado.temporadaDificil && !resultado.descensoDivision) hechos.push(["mal", "flecha-abajo", "Temporada difícil"]);
  if (resultado.lesionado) hechos.push(["mal", "lesion", "Lesión"]);
  const { partido } = resultado;
  if (partido && !partido.ganado && partido.tipo !== "permanencia") hechos.push(["mal", "flecha-abajo", { liga: "Final de liga perdida", copa: "Final de copa perdida", ascenso: "Sin ascenso" }[partido.tipo]]);
  if (partido?.ganado && partido.tipo === "permanencia") hechos.push(["bien", "flecha-arriba", "Permanencia salvada"]);
  hechos.push(["", resultado.titular ? "liderazgo" : "descanso", resultado.titular ? "Titular habitual" : "Has sido suplente"]);

  const trofeos = [];
  if (resultado.esCampeon) trofeos.push(["liga", "Campeón/a de liga"]);
  if (resultado.copa) trofeos.push(["copa", "Campeón/a de copa"]);

  const s = resultado.stats;
  const cifras = jugador.posicionId === "libero"
    ? [[resultado.partidosJugados, "partidos"], [s.recepcionPct, "recepción", "%"], [s.defensasTotales, "defensas"]]
    : [[s.puntosTotales, "puntos"], [resultado.partidosJugados, "partidos"], [s.acesTotales, "aces"], [s.bloqueosTotales, "bloqueos"]];

  const fin = resultado.finanzas;
  const euros = (n) => `<b>${conSigno(n)} €</b>`;

  pintarPantalla(`
    <div class="panel-juego panel-resumen${trofeos.length ? " con-titulos" : ""}">
      <div class="puesto-final">
        <h2><b>${resultado.posicion}º</b><span>de ${resultado.nClubes} en ${escapar(liga.nombre)}</span></h2>
        <ol class="escalera" aria-hidden="true">
          ${Array.from({ length: resultado.nClubes }, (_, i) => `<li class="${i + 1 === resultado.posicion ? "tuyo" : ""}">${i + 1}</li>`).join("")}
        </ol>
      </div>
      ${trofeos.length ? `<div class="podio">${trofeos.map(([tipo, txt]) => `<p>${trofeoSvg(tipo, 60)}<b>${txt}</b></p>`).join("")}</div>` : ""}
      ${resultado.fraseFinal ? `<p class="frase">«${escapar(resultado.fraseFinal)}»</p>` : ""}
      <ul class="hechos">${hechos.map(([clase, icono, txt]) => `<li class="${clase}">${ico(icono)} ${txt}</li>`).join("")}</ul>
      <dl class="cifras">${cifras.map((c) => cifra(...c)).join("")}</dl>
      ${fin ? `<p class="cuentas">${euros(fin.neto)} ahorrados esta temporada.${fin.evento ? ` ${escapar(fin.evento.texto)} (${euros(fin.evento.delta)})` : ""}</p>` : ""}
      <button type="button" class="accion" id="btn-continuar">Continuar</button>
    </div>
  `);
  document.getElementById("btn-continuar").onclick = cb.onContinuar;
}

/* ================= CONVOCATORIA SELECCIÓN NACIONAL ================= */
/* Vuelve la camiseta del primer día, la de tu país, con sus colores. */
function renderConvocatoria(jugador, info, cb) {
  const pais = PAISES[jugador.paisId];
  const torneo = info.torneoResultado;
  // Con medalla, el resultado no se adelanta: se descubre en la celebración.
  const medalla = torneo && esMedalla(torneo.resultado);
  pintarPantalla(`
    <div class="panel-juego panel-convocatoria">
      <div class="convocatoria-txt">
        <p class="previa">Te llama</p>
        <h2 ${titular(pais.nombre)}>${escapar(pais.nombre)}</h2>
        <p class="nota">La selección ${escapar(pais.gentilicio)} cuenta contigo${torneo ? ` para el torneo: <b>${escapar(torneo.torneo)}</b>` : ""}.</p>
        ${torneo && !medalla ? `<p class="torneo"><b>${escapar(sinIcono(torneo.resultado))}</b></p>` : ""}
      </div>
      <div class="convocatoria-camisa">${camisaPuesta(pais.kit, jugador)}</div>
      <button type="button" class="accion" id="btn-continuar">${medalla ? "Jugar el torneo" : "Continuar"}</button>
    </div>
  `);
  tenir(document.querySelector(".panel-convocatoria"), pais.kit.detalle, pais.kit.base);
  document.getElementById("btn-continuar").onclick = cb.onContinuar;
}

/* ================= FICHAJES ================= */
/* Cada oferta es una bufanda con los colores del club. */
function renderFichajes(jugador, ofertas, permiteRetiro, cb) {
  const bufandas = ofertas.map((o, i) => {
    const pais = PAISES[o.paisId];
    const detalles = [o.esActual ? "Renovar" : null, o.ascenso ? "Ascenso a 1ª" : null].filter(Boolean);
    return `
    <button type="button" class="bufanda${o.esActual ? " actual" : ""}" data-idx="${i}" style="${estiloClub(o.club)}">
      <span class="bufanda-tela">
        ${escudoClub(o.club, 54)}
        <span class="bufanda-txt">
          <b>${escapar(o.club)}</b>
          <span>${o.internacional ? `${banderaSvg(o.paisId, 18)} ` : ""}${escapar(pais.ligas[o.division].nombre)}, ${etiquetaDivision(o.division)}${detalles.map((d) => `. <strong>${d}</strong>`).join("")}</span>
        </span>
        <span class="bufanda-sueldo"><b>${o.salario.toLocaleString("es-ES")} €</b><span>al año</span></span>
      </span>
    </button>`;
  }).join("");

  pintarPantalla(`
    <div class="panel-juego panel-fichajes">
      <div>
        <p class="previa">Mercado de fichajes</p>
        <h2 ${titular("¿Dónde jugarás?")}>¿Dónde jugarás?</h2>
      </div>
      <div class="bufandas${ofertas.length > 4 ? " muchas" : ""}">${bufandas}</div>
      ${permiteRetiro ? `<button type="button" class="accion accion-hueca" id="btn-retiro">Retirarte<small>Cuelgas la camiseta y cierras tu carrera</small></button>` : ""}
    </div>
  `);
  document.querySelectorAll("[data-idx]").forEach((el) => {
    el.onclick = () => cb.onElegir(ofertas[Number(el.dataset.idx)]);
  });
  if (permiteRetiro) document.getElementById("btn-retiro").onclick = cb.onRetiro;
}

/* ================= RETIRO / FIN DE CARRERA ================= */
/* Tu camiseta, colgada: el dorsal que se retira. Al pie sigue la tira con
   todas las temporadas. */
function renderRetiro(jugador, legado, cb) {
  $ficha().classList.add("oculto");
  const e = jugador.estadisticasCarrera;
  const duelos = jugador.rival ? jugador.rival.v + jugador.rival.d : 0;

  const clubes = jugador.historialClubes.map((c) => `
    <li>${escudoClub(c.club, 26)}<span>${c.desdeEdad} <b>${escapar(c.club)}</b></span></li>`).join("");

  // Palmarés agrupado por metal, con su contador: ocupa lo mismo por muchos
  // trofeos que se ganen. Llegar a semifinales es un mérito, no un trofeo.
  const grupos = new Map();
  const anotar = (tipo, donde) => {
    if (!grupos.has(tipo)) grupos.set(tipo, { veces: 0, donde: new Set() });
    const g = grupos.get(tipo);
    g.veces += 1;
    g.donde.add(donde);
  };
  jugador.titulos.forEach((t) => anotar(t.tipo, t.liga));
  jugador.torneosInternacionales.filter((t) => esMedalla(t.resultado)).forEach((t) => anotar(t.resultado, t.torneo));
  const palmares = [...grupos].map(([tipo, g]) => `
    <li>${trofeoSvg(tipo, 34)}<span><b>${g.veces > 1 ? `${g.veces} × ` : ""}${escapar(sinIcono(tipo))}</b> ${escapar([...g.donde].join(", "))}</span></li>`).join("");

  const cifras = [
    [calcularOverallMaximo(jugador), "valoración máxima"],
    [calcularOverallMedio(jugador), "valoración media"],
    [jugador.historialTemporadas.length, "temporadas"],
    [e.partidosTotales, "partidos"],
    ...(jugador.posicionId === "libero"
      ? [[e.defensasTotales, "defensas"]]
      : [[e.puntosTotales, "puntos"], [e.acesTotales, "aces"], [e.bloqueosTotales, "bloqueos"]]),
    [jugador.convocatoriasSeleccion, "con la selección"],
  ];

  pintarPantalla(`
    <div class="panel-juego panel-retiro">
      <div class="retiro-percha">${camisaPuesta(kitClub(jugador.club.nombre), jugador)}</div>
      <div class="retiro-txt">
        <p class="previa">Se retira el ${jugador.dorsal}</p>
        <h2 ${titular(legado.titulo).replace('class="', 'class="legado-titulo ')}>${escapar(legado.titulo)}</h2>
        <p class="nota">${escapar(legado.descripcion)}${duelos ? `<span class="nota-rival"> Contra ${escapar(jugador.rival.nombre)}, ${duelos > 1 ? "tu rival de siempre" : "una sola vez"}: ${jugador.rival.v} ${jugador.rival.v === 1 ? "victoria" : "victorias"} y ${jugador.rival.d} ${jugador.rival.d === 1 ? "derrota" : "derrotas"}.</span>` : ""}</p>
      </div>
      <dl class="cifras">${cifras.map((c) => cifra(...c)).join("")}</dl>
      <div class="retiro-listas">
        <section><h3>Palmarés</h3>${palmares ? `<ul>${palmares}</ul>` : "<p>Sin títulos, pero cada temporada dejó su huella.</p>"}</section>
        <section class="retiro-clubes"><h3>Clubes</h3><ol>${clubes}</ol></section>
      </div>
      <button type="button" class="accion" id="btn-nueva-carrera">Nueva carrera</button>
    </div>
  `);
  document.getElementById("btn-nueva-carrera").onclick = cb.onNuevaCarrera;
}

/* Reencaja al cambiar el tamaño de la ventana (girar el móvil, redimensionar)
   y cuando terminan de cargar las fuentes, que cambian el alto de los textos. */
if (typeof ResizeObserver !== "undefined") {
  const observador = new ResizeObserver(programarEncaje);
  // Se observan contenedores cuyo tamaño no depende del zoom aplicado
  // dentro: observar el propio elemento encajado provocaría un bucle.
  observador.observe($pantalla());
  observador.observe(document.querySelector(".contenido"));
}
window.addEventListener("resize", programarEncaje);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(programarEncaje);
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && document.body.classList.contains("capa-abierta")) cerrarCapas();
});

/* ================= LOGROS ================= */
/* El modal vive fuera de #pantalla (ver index.html), así que se puede abrir
   desde cualquier momento de la partida sin tocar el estado del juego. */
function tarjetaLogro(logro, info) {
  if (!info) return `<li class="logro-card bloqueado">${ico("candado")}<b class="logro-nombre">${escapar(logro.nombre)}</b></li>`;
  return `
    <li class="logro-card conseguido">
      <span class="logro-icono" aria-hidden="true">${logro.icono}</span>
      <span class="logro-texto">
        <b class="logro-nombre">${escapar(logro.nombre)}</b>
        <span>${escapar(logro.descripcion)}</span>
        <span class="logro-meta">A los ${info.edad} años</span>
      </span>
    </li>`;
}

/* Cada categoría enseña primero lo ganado, a lo grande, y debajo lo que falta. */
function renderLogros() {
  const desbloqueados = cargarDesbloqueados();
  const bloques = [...new Set(LOGROS.map((l) => l.categoria))].map((cat) => {
    const suyos = LOGROS.filter((l) => l.categoria === cat);
    const ganados = suyos.filter((l) => desbloqueados[l.id]);
    const porGanar = suyos.filter((l) => !desbloqueados[l.id]);
    return `
      <section class="logros-categoria">
        <h3>${escapar(cat)} <span>${ganados.length} de ${suyos.length}</span></h3>
        <ul class="logros-grid">${[...ganados, ...porGanar].map((l) => tarjetaLogro(l, desbloqueados[l.id])).join("")}</ul>
      </section>`;
  }).join("");

  const conseguidos = LOGROS.filter((l) => desbloqueados[l.id]).length;
  document.getElementById("logros-contenido").innerHTML = `
    <p class="logros-progreso"><b>${conseguidos}</b><span>de ${LOGROS.length} conseguidos</span></p>
    <p class="logros-tramos" aria-hidden="true">${LOGROS.map((_, i) => `<i${i < conseguidos ? ' class="lleno"' : ""}></i>`).join("")}</p>
    ${bloques}`;
}

/* Menú y logros son <dialog> nativos: el navegador pone el foco, lo devuelve
   al cerrar, atiende a Escape y deja inerte lo de detrás. */
const hayModal = () => Boolean(document.querySelector("dialog[open]"));

function prepararDialogo(id) {
  const dialogo = document.getElementById(id);
  // El contenido ocupa todo el panel: pulsar «en el diálogo» es pulsar fuera.
  dialogo.addEventListener("click", (e) => { if (e.target === dialogo) dialogo.close(); });
  dialogo.querySelectorAll("[data-cerrar]").forEach((b) => { b.onclick = () => dialogo.close(); });
  return dialogo;
}

/* Engancha los controles una sola vez, al arrancar la aplicación. */
function inicializarLogrosUI() {
  const dialogo = prepararDialogo("modal-logros");
  document.getElementById("btn-logros").onclick = () => {
    renderLogros();
    dialogo.showModal();
    dialogo.querySelector(".modal-logros-cuerpo").scrollTop = 0;
  };
}

/* ================= MENÚ DE LA PARTIDA ================= */
function inicializarMenuUI(cb) {
  const dialogo = prepararDialogo("modal-menu");
  document.getElementById("btn-menu").onclick = () => {
    const jugador = cb.jugador();
    document.getElementById("menu-quien").innerHTML = `
      ${camisaPuesta(kitClub(jugador.club.nombre), jugador)}
      <p><b>${escapar(jugador.club.nombre)}</b><span>${jugador.edad} años</span></p>`;
    document.getElementById("menu-aviso").textContent = cb.temporadaAMedias()
      ? "Tu carrera se guarda, pero esta temporada volverá a empezar."
      : "Tu carrera se guarda y sigues donde la dejas.";
    dialogo.showModal();
  };
  document.getElementById("btn-marca").onclick = () => cb.onInicio();
  document.getElementById("menu-inicio").onclick = () => { dialogo.close(); cb.onInicio(); };
  document.getElementById("menu-nueva").onclick = () => { dialogo.close(); cb.onNueva(); };
}

/* Aviso emergente al desbloquear un logro, apilado en la esquina. */
const MAX_TOASTS = 3;

function mostrarLogroToast(logro) {
  const cont = document.getElementById("logros-toast");
  // Una temporada redonda puede desbloquear media docena de logros a la vez;
  // apilados taparían justo las estadísticas que el jugador quiere leer.
  while (cont.children.length >= MAX_TOASTS) cont.firstElementChild.remove();
  const el = document.createElement("div");
  el.className = "logro-toast";
  el.innerHTML = `
    <span class="logro-toast-icono">${logro.icono}</span>
    <span class="logro-toast-texto"><b>Logro conseguido</b>${escapar(logro.nombre)}</span>
  `;
  cont.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("visible")));
  setTimeout(() => {
    el.classList.remove("visible");
    setTimeout(() => el.remove(), 400);
  }, 4200);
}

export {
  renderSidebar, actualizarCabeceraTemporada, renderInicio, renderCreacion,
  renderEntrenamiento, renderEvento, renderResultadoEvento, renderResumenTemporada,
  renderConvocatoria, renderFichajes, renderRetiro, renderPartido, renderCelebracion,
  inicializarLogrosUI, inicializarMenuUI, mostrarLogroToast, renderTrayectoria,
};
