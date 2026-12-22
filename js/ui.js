import { ATRIBUTOS, POSICIONES, PUNTOS_CREACION, TOPE_CREACION, PAISES } from "./data.js";
import {
  calcularOverall, calcularOverallMedio, calcularOverallMaximo, equiposIniciales,
  clamp as clampNumero, EDAD_INICIAL, EDAD_RETIRO_OBLIGATORIO, probabilidadesOpcion,
} from "./engine.js";
import { LOGROS, cargarDesbloqueados } from "./logros.js";
import { escudoClub, emblemaLiga, trofeoSvg, ico, colorClub, nivelOverall, banderaSvg, camisetaSvg } from "./graficos.js";
import { iniciarPortada } from "./portada.js";

const $pantalla = () => document.getElementById("pantalla");
const $ficha = () => document.getElementById("ficha");
const $trayectoria = () => document.getElementById("trayectoria");
const $cabeceraTemporada = () => document.getElementById("cabecera-temporada");
const $cabeceraOverall = () => document.getElementById("cabecera-overall");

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

/* Alto que pide el contenido, en las mismas unidades que clientHeight. Se
   mide con offsetTop/offsetHeight de los hijos directos (que no incluyen
   las animaciones de entrada con transform) en vez de con scrollHeight. */
function altoNecesario(raiz) {
  let fondo = 0;
  for (const hijo of raiz.children) {
    if (hijo.offsetParent !== raiz) continue;
    const margen = parseFloat(getComputedStyle(hijo).marginBottom) || 0;
    fondo = Math.max(fondo, hijo.offsetTop + hijo.offsetHeight + margen);
  }
  return fondo + (parseFloat(getComputedStyle(raiz).paddingBottom) || 0);
}

function encajar(raiz, medir = altoNecesario) {
  if (!raiz || !raiz.isConnected) return;
  raiz.style.zoom = "";
  raiz.classList.remove("desborda");
  if (!document.body.classList.contains("marco-fijo")) return;
  let z = 1;
  for (let i = 0; i < 6; i++) {
    const disponible = raiz.clientHeight;
    const necesario = medir(raiz);
    if (!disponible || necesario <= disponible + 1) return;
    z = Math.max(ZOOM_MINIMO, Math.floor((z * disponible / necesario) * 1000) / 1000);
    raiz.style.zoom = String(z);
    if (z === ZOOM_MINIMO) break;
  }
  // Último recurso: si ni al mínimo cabe, mejor desplazar dentro que cortar.
  if (medir(raiz) > raiz.clientHeight + 1) raiz.classList.add("desborda");
}

/* La trayectoria tiene un único hijo flexible (la tabla), así que lo que
   cuenta es el alto natural de la tabla más el resto de la columna. */
function altoTrayectoria(raiz) {
  const env = raiz.querySelector(".tabla-envoltorio-tray");
  const tabla = env && env.querySelector("table");
  if (!tabla) return altoNecesario(raiz);
  return raiz.clientHeight - env.clientHeight + tabla.offsetHeight;
}

function encajarTodo() {
  encajar($pantalla().firstElementChild);
  encajar($trayectoria(), altoTrayectoria);
}

let encajePendiente = 0;
function programarEncaje() {
  cancelAnimationFrame(encajePendiente);
  encajePendiente = requestAnimationFrame(encajarTodo);
}

/* Activa o desactiva el marco fijo (partida en curso o balance final). */
function marcoFijo(activo) {
  document.body.classList.toggle("marco-fijo", activo);
  if (!activo) cerrarCapasMovil();
}

function cerrarCapasMovil() {
  $ficha().classList.remove("expandida");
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
  cerrarCapasMovil();
  encajarTodo();
  return el;
}

/* ================= FICHA DEL JUGADOR ================= */
/* Cabecera con la valoración en grande, el club como banner (con su escudo
   de marca de agua) y el resumen acumulado de la carrera. */
function renderSidebar(jugador, opts = {}) {
  const el = $ficha();
  if (!jugador) {
    el.classList.add("oculto");
    el.innerHTML = "";
    $cabeceraOverall().textContent = "";
    marcoFijo(false);
    return;
  }
  el.classList.remove("oculto");
  marcoFijo(true);

  const overall = opts.overallOverride ?? calcularOverall(jugador);
  const etiquetaOverall = opts.etiquetaOverall ?? "OVR";
  const paisJugador = PAISES[jugador.paisId];
  const ligaClub = PAISES[jugador.club.paisId].ligas[jugador.club.division];
  const color = colorClub(jugador.club.nombre);
  const e = jugador.estadisticasCarrera;
  const esLibero = jugador.posicionId === "libero";

  const datos = esLibero
    ? [["partido", "PJ", e.partidosTotales], ["defensa", "DEF", e.defensasTotales], ["recepcion", "REC", e.acesTotales]]
    : [["partido", "PJ", e.partidosTotales], ["ataque", "PTS", e.puntosTotales], ["saque", "ACE", e.acesTotales]];

  // Vitrina: una silueta por título, o el aviso de vitrina vacía.
  const piezas = [
    ...jugador.titulos.map((t) => trofeoSvg(t.tipo, 26)),
    ...jugador.torneosInternacionales.filter((t) => /oro|plata|bronce/i.test(t.resultado)).map((t) => trofeoSvg(t.resultado, 26)),
  ];
  // La vitrina comparte fila con los datos y no puede crecer: a partir de
  // cierto número de piezas se resume el resto con un contador.
  const VISIBLES = 6;
  const resto = piezas.length - VISIBLES;
  const vitrina = piezas.length
    ? `<div class="vitrina-mini">${piezas.slice(0, VISIBLES).join("")}${resto > 0 ? `<span class="vitrina-mas">+${resto}</span>` : ""}</div>`
    : `<div class="vitrina-mini vacia">${trofeoSvg("liga", 30)}<span>Vitrina vacía</span></div>`;

  el.innerHTML = `
    <div class="ficha-superior">
      <div class="ovr-caja ${nivelOverall(overall)}">
        <span class="ovr-lbl">${escapar(etiquetaOverall)}</span>
        <span class="ovr-num">${overall}</span>
      </div>

      <div class="club-banner" style="--club-base:${color.base}; --club-acento:${color.acento}">
        <span class="club-marca" aria-hidden="true">${escudoClub(jugador.club.nombre, 150)}</span>
        <div class="club-fila-chips">
          <span class="chip-pais">${banderaSvg(jugador.paisId, 18)} ${escapar(paisJugador.nombre)}</span>
          <span class="chip-dorsal">#${jugador.dorsal} ${PUESTOS_CANCHA[jugador.posicionId].corto}</span>
          <span class="chip-pais">${jugador.manoHabil === "izquierda" ? "Zurdo/a" : "Diestro/a"}</span>
        </div>
        <div class="club-fila-nombre">
          ${escudoClub(jugador.club.nombre, 34)}
          <b>${escapar(jugador.club.nombre)}</b>
        </div>
        <div class="club-meta">
          <span><i>Edad</i><b>${jugador.edad}</b></span>
          <span><i>Ahorros</i><b>${formatearDinero(jugador.dinero)}</b></span>
        </div>
        <span class="club-liga">${emblemaLiga(jugador.club.paisId, jugador.club.division, 20)} ${escapar(ligaClub.nombre)}</span>
      </div>
    </div>

    <div class="ficha-inferior">
      <div class="ficha-datos">
        ${datos.map(([icono, lbl, val]) => `
          <span class="dato"><i>${lbl}</i><b>${ico(icono)} ${val.toLocaleString("es-ES")}</b></span>`).join("")}
      </div>
      ${vitrina}
    </div>

    <div class="tira-atributos">
      ${ATRIBUTOS.map((a) => {
        const v = jugador.atributos[a.id];
        return `<span class="attr-mini" title="${a.nombre}">
          ${ico(a.id)}<b>${v}</b>
          <span class="attr-barra"><span style="width:${v}%"></span></span>
        </span>`;
      }).join("")}
    </div>

    <!-- Solo en móvil: la ficha queda reducida a una tira y estos botones
         abren la ficha completa o la trayectoria como capa a pantalla
         completa, para que la decisión de turno tenga todo el alto. -->
    <div class="ficha-acciones-movil">
      <button type="button" class="btn-capa" data-capa="ficha">${ico("fisico")}<span>Ficha</span></button>
      <button type="button" class="btn-capa" data-capa="trayectoria">${ico("partido")}<span>Trayectoria</span></button>
    </div>
    <button type="button" class="btn-cerrar-capa" data-cerrar-capa aria-label="Cerrar ficha">✕ <span>Volver a la partida</span></button>
  `;

  el.querySelectorAll("[data-capa]").forEach((btn) => {
    btn.onclick = () => abrirCapaMovil(btn.dataset.capa);
  });
  el.querySelector("[data-cerrar-capa]").onclick = cerrarCapasMovil;

  $cabeceraOverall().innerHTML = `${escapar(etiquetaOverall)} <b>${overall}</b>`;
  programarEncaje();
}

function abrirCapaMovil(cual) {
  cerrarCapasMovil();
  if (cual === "ficha") $ficha().classList.add("expandida");
  else $trayectoria().classList.add("abierta");
  document.body.classList.add("capa-abierta");
  if (cual !== "ficha") encajar($trayectoria(), altoTrayectoria);
}

/* ================= TRAYECTORIA (columna derecha) =================
   Una fila por edad, de los 16 a los 38, con las temporadas ya jugadas
   rellenas y las futuras en gris. Al estar siempre completa, la columna
   nunca deja un hueco vacío por muy corta que sea la decisión de turno. */
function renderTrayectoria(jugador) {
  const el = $trayectoria();
  if (!jugador) {
    el.classList.add("oculto");
    el.innerHTML = "";
    return;
  }
  el.classList.remove("oculto");

  const esLibero = jugador.posicionId === "libero";
  const porEdad = new Map(jugador.historialTemporadas.map((t) => [t.edad, t]));
  const paisJugador = PAISES[jugador.paisId];

  const filas = [];
  for (let edad = EDAD_INICIAL; edad <= EDAD_RETIRO_OBLIGATORIO; edad++) {
    const t = porEdad.get(edad);

    if (!t) {
      // Temporada en curso (la que se está jugando ahora) o futura.
      const enCurso = edad === jugador.edad && !jugador.retirado;
      filas.push(`
        <tr class="fila-vacia ${enCurso ? "en-curso" : ""}">
          <td class="col-edad"><span class="edad-badge">${edad}</span></td>
          <td class="col-club">${enCurso ? `<span class="tenue">Temporada en juego…</span>` : ""}</td>
          <td class="col-ovr">${enCurso ? `<span class="ovr-pill ${nivelOverall(calcularOverall(jugador))}">${calcularOverall(jugador)}</span>` : ""}</td>
          <td></td><td></td><td></td>
        </tr>`);
      continue;
    }

    const color = colorClub(t.club);
    const titulo = (t.titulos && t.titulos.length)
      ? `<span class="fila-trofeo" title="${escapar(t.titulos[0])}">${trofeoSvg(t.titulos[0], 15)}</span>` : "";
    const c1 = t.partidosJugados ?? 0;
    const c2 = esLibero ? (t.defensasTotales ?? 0) : (t.puntosTotales ?? 0);
    const c3 = t.acesTotales ?? 0;

    filas.push(`
      <tr style="--club-base:${color.base}">
        <td class="col-edad"><span class="edad-badge jugada">${t.edad}</span></td>
        <td class="col-club">
          <span class="club-celda">${escudoClub(t.club, 19)}<span class="club-nom">${escapar(t.club)}</span>${titulo}</span>
        </td>
        <td class="col-ovr"><span class="ovr-pill ${nivelOverall(t.overall)}">${t.overall}</span></td>
        <td class="col-num">${c1}</td>
        <td class="col-num">${c2.toLocaleString("es-ES")}</td>
        <td class="col-num">${c3}</td>
      </tr>`);
  }

  // Pie: resumen con la selección nacional.
  const medallas = jugador.torneosInternacionales.filter((t) => /oro|plata|bronce/i.test(t.resultado)).length;

  el.innerHTML = `
    <div class="tabla-envoltorio-tray">
      <table class="tabla-trayectoria">
        <thead>
          <tr>
            <th class="col-edad">Edad</th>
            <th class="col-club">Club</th>
            <th class="col-ovr">OVR</th>
            <th class="col-num">PJ</th>
            <th class="col-num">${esLibero ? "DEF" : "PTS"}</th>
            <th class="col-num">ACE</th>
          </tr>
        </thead>
        <tbody>${filas.join("")}</tbody>
      </table>
    </div>
    <button type="button" class="btn-cerrar-capa" data-cerrar-capa aria-label="Cerrar trayectoria">✕ <span>Volver a la partida</span></button>
    <div class="tray-pie">
      <span class="club-celda">${ico("seleccion")}<span class="club-nom">${banderaSvg(jugador.paisId, 18)} ${escapar(paisJugador.nombre)}</span></span>
      <span class="tray-pie-datos">
        <span><i>Conv.</i> ${jugador.convocatoriasSeleccion}</span>
        <span><i>Medallas</i> ${medallas}</span>
      </span>
    </div>
  `;
  el.querySelector("[data-cerrar-capa]").onclick = cerrarCapasMovil;
  programarEncaje();
}

function actualizarCabeceraTemporada(jugador, temporadaNum) {
  const el = $cabeceraTemporada();
  el.textContent = jugador ? `T${temporadaNum} · ${jugador.edad} años` : "";

  const relleno = document.getElementById("progreso-carrera-fill");
  if (relleno) {
    const pct = jugador
      ? clampNumero(((jugador.edad - EDAD_INICIAL) / (EDAD_RETIRO_OBLIGATORIO - EDAD_INICIAL)) * 100, 0, 100)
      : 0;
    relleno.style.width = `${pct}%`;
  }
}

/* ================= PANTALLA DE INICIO ================= */
function renderInicio({ partida }, cb) {
  $ficha().classList.add("oculto");
  $trayectoria().classList.add("oculto");
  $cabeceraTemporada().textContent = "";
  $cabeceraOverall().textContent = "";

  // Con una partida a medias, lo primero que se ofrece es seguirla, y se
  // enseña de quién es para no continuar a ciegas.
  const j = partida?.jugador;
  const acciones = j ? `
    <button class="portada-seguir" id="btn-continuar">
      ${escudoClub(j.club.nombre, 46)}
      <span class="portada-seguir-txt">
        <b>${j.retirado ? "Ver el balance de" : "Continuar con"} ${escapar(j.nombre)}</b>
        <span>${j.edad} años · ${escapar(j.club.nombre)} · OVR&nbsp;${calcularOverall(j)}</span>
      </span>
    </button>
    <button class="portada-otra" id="btn-nueva">Nueva carrera</button>`
    : `<button class="portada-empezar" id="btn-nueva">Nueva carrera</button>`;

  pintarPantalla(`
    <div class="portada">
      <canvas class="portada-fondo" aria-hidden="true"></canvas>
      <h1 class="portada-titulo" aria-label="Carrera de Voleibol">
        <span class="portada-previa" aria-hidden="true">Carrera de</span>
        <span class="portada-palabra" aria-hidden="true">${[..."VOLEIBOL"].map((l) => `<span>${l}</span>`).join("")}</span>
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

  function colores(fondo, extra = {}) {
    const f = fondo === "#ffffff" ? CREMA : fondo;
    const vars = { "--fondo": f, "--tinta": tintaSobre(f), ...extra };
    for (const [k, v] of Object.entries(vars)) raiz.style.setProperty(k, v);
  }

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
    // Nombre y dorsal se ajustan al ancho de la espalda (en % de la camiseta).
    camisa.style.setProperty("--cuerpo-nombre", Math.min(10.5, 45 / anchoTexto(nombreCamiseta() || "Tu nombre")).toFixed(2));
    camisa.style.setProperty("--cuerpo-dorsal", Math.min(47, 40 / anchoTexto(datos.dorsal || "0")).toFixed(2));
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
    nombre.onkeydown = (e) => { if (e.key === "Enter") nombre.blur(); };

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
      colores(pais.kit.detalle);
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
    colores("#0e4a55");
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
      colores(base, { "--acento": acento });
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
function renderEntrenamiento(jugador, cb) {
  const entrenables = ATRIBUTOS.filter((a) => POSICIONES[jugador.posicionId].pesos[a.id] > 0);
  const opciones = entrenables.map((a, i) => `
    <button class="ficha-entreno" data-foco="${a.id}" style="--i:${i}">
      <span class="ficha-icono">${ico(a.id)}</span>
      <span class="ficha-nombre">${a.nombre}</span>
      <span class="ficha-valor">${jugador.atributos[a.id]}</span>
    </button>
  `).join("");

  pintarPantalla(`
    <div class="panel panel-juego panel-entreno">
      <div class="panel-cabecera">
        <div>
          <span class="eyebrow">Pretemporada</span>
          <h2>${jugador.edad} años · ${escapar(jugador.club.nombre)}</h2>
          <p class="narrativa panel-sub">¿En qué centras tu preparación esta temporada?</p>
        </div>
      </div>
      <div class="rejilla-entreno panel-cuerpo" style="--cols:${Math.ceil(entrenables.length / 2)}">
        ${opciones}
        <button class="ficha-entreno ancha" data-foco="descanso" style="--i:${entrenables.length}">
          <span class="ficha-icono">${ico("descanso")}</span>
          <span class="ficha-texto">
            <span class="ficha-nombre">Descanso y recuperación</span>
            <span class="ficha-detalle">Mejora tu físico y tu moral, reduciendo el riesgo de lesión.</span>
          </span>
        </button>
      </div>
    </div>
  `);
  document.querySelectorAll("[data-foco]").forEach((el) => {
    el.onclick = () => cb.onElegir(el.dataset.foco);
  });
}

/* ================= EVENTO NARRATIVO ================= */
/* Barra con el reparto de probabilidades de una opción: verde lo que puede
   salir bien, rojo lo que puede salir mal y gris lo que no cambia nada. */
function barraProbabilidad(p) {
  if (p.segura && p.neutro === 100) {
    return `<span class="prob"><span class="prob-etiqueta neutro">Sin riesgo · nada cambia</span></span>`;
  }
  if (p.segura) {
    const clase = p.bien >= 100 ? "bien" : (p.mal >= 100 ? "mal" : "neutro");
    return `<span class="prob"><span class="prob-etiqueta ${clase}">Resultado asegurado</span></span>`;
  }
  const trozo = (clase, valor) => valor > 0 ? `<span class="prob-trozo ${clase}" style="width:${valor}%"></span>` : "";
  const dato = (clase, icono, valor) => valor > 0 ? `<span class="prob-dato ${clase}">${icono} ${valor}%</span>` : "";
  return `
    <span class="prob">
      <span class="prob-barra">
        ${trozo("bien", p.bien)}${trozo("neutro", p.neutro)}${trozo("mal", p.mal)}
      </span>
      <span class="prob-datos">
        ${dato("bien", "✔", p.bien)}${dato("neutro", "•", p.neutro)}${dato("mal", "✖", p.mal)}
      </span>
    </span>`;
}

/* Resumen corto del efecto de un desenlace, para caber en la tarjeta:
   se queda con los dos cambios de mayor peso. */
function resumenEfecto(efecto) {
  const entradas = Object.entries(efecto || {});
  if (!entradas.length) return "Sin cambios";
  return entradas
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 2)
    .map(([clave, valor]) => {
      const attr = ATRIBUTOS.find((a) => a.id === clave);
      const nombre = attr ? attr.nombre : (NOMBRES_EFECTO[clave]?.nombre || clave);
      const signo = valor > 0 ? "+" : "";
      const cifra = clave === "dinero" ? `${signo}${(valor / 1000).toFixed(0)}K €` : `${signo}${valor}`;
      return `${cifra} ${nombre}`;
    })
    .join(" · ");
}

/* Cada opción es una tarjeta con sus desenlaces posibles y la probabilidad
   de cada uno, para poder comparar las dos apuestas de un vistazo. */
function renderEvento(jugador, evento, titulo, cb) {
  const opciones = evento.opciones.map((op, i) => {
    // `prob` es un peso, no un porcentaje: hay que normalizarlo sobre el
    // total igual que hace el motor al sortear el desenlace.
    const total = op.resultados.reduce((s, r) => s + r.prob, 0) || 1;
    const desenlaces = op.resultados.map((r) => `
      <span class="oc-des ${r.signo || "neutro"}">
        <b>${escapar(resumenEfecto(r.efecto))}</b>
        <i>${Math.round(r.prob / total * 100)}%</i>
      </span>`).join("");

    return `
      <button class="opcion-card" data-idx="${i}" style="--i:${i}">
        <span class="oc-titulo">${escapar(op.texto)}</span>
        <span class="oc-arte" aria-hidden="true">
          <svg viewBox="0 0 160 160"><use href="#ico-remate"/></svg>
        </span>
        <span class="oc-desenlaces">${desenlaces}</span>
      </button>`;
  }).join("");

  pintarPantalla(`
    <div class="panel panel-juego panel-evento">
      <div class="panel-cabecera">
        <div>
          <span class="eyebrow">${escapar(titulo)}</span>
          <h2>Tienes que decidir</h2>
        </div>
      </div>
      <p class="narrativa narrativa-evento">${evento.texto(jugador)}</p>
      <div class="opciones-grid panel-cuerpo">${opciones}</div>
    </div>
  `);
  document.querySelectorAll("[data-idx]").forEach((el) => {
    el.onclick = () => cb.onElegir(evento.opciones[Number(el.dataset.idx)]);
  });
}

/* Etiquetas legibles para cada cosa que puede cambiar un evento. */
const NOMBRES_EFECTO = {
  moral: { icono: ico("moral"), nombre: "Moral" },
  dinero: { icono: ico("dinero"), nombre: "Ahorros", sufijo: " €" },
  reputacion: { icono: ico("reputacion"), nombre: "Reputación" },
  riesgoLesion: { icono: ico("lesion"), nombre: "Riesgo de lesión", alRevés: true },
};

function chipsEfecto(efecto) {
  const entradas = Object.entries(efecto || {});
  if (!entradas.length) return `<div class="chips"><span class="chip">Sin cambios</span></div>`;

  const chips = entradas.map(([clave, valor], i) => {
    const attr = ATRIBUTOS.find((a) => a.id === clave);
    const meta = attr ? { icono: ico(attr.id), nombre: attr.nombre } : (NOMBRES_EFECTO[clave] || { icono: "", nombre: clave });
    // En el riesgo de lesión, subir es malo: el color se invierte.
    const positivo = meta.alRevés ? valor < 0 : valor > 0;
    const signo = valor > 0 ? "+" : "";
    const cantidad = `${signo}${valor.toLocaleString("es-ES")}${meta.sufijo || ""}`;
    return `<span style="--i:${i}" class="chip ${positivo ? "verde" : "rojo"}">${meta.icono} ${escapar(meta.nombre)} ${cantidad}</span>`;
  }).join("");

  return `<div class="chips">${chips}</div>`;
}

const DESENLACE = {
  bien:   { icono: "✔", titulo: "¡Ha salido bien!" },
  mal:    { icono: "✖", titulo: "No ha salido como esperabas" },
  neutro: { icono: "•", titulo: "Sin sorpresas" },
};

function renderResultadoEvento(resultado, cb) {
  const signo = resultado.signo || "neutro";
  const info = DESENLACE[signo];
  const sinMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  pintarPantalla(`
    <div class="panel panel-juego panel-desenlace">
      <span class="eyebrow">Consecuencias</span>
      <div class="panel-cuerpo cuerpo-centrado">
      <div class="desenlace ${signo}" id="desenlace">
        <div class="desenlace-sello" id="desenlace-sello">?</div>
        <div class="desenlace-cuerpo">
          <h3 class="desenlace-titulo">Veamos cómo sale…</h3>
          <p class="desenlace-texto"></p>
        </div>
      </div>
      <div id="desenlace-efectos"></div>
      </div>
      <div class="opciones panel-acciones">
        <button class="principal" id="btn-continuar">Continuar</button>
      </div>
    </div>
  `);

  const caja = document.getElementById("desenlace");
  const sello = document.getElementById("desenlace-sello");
  const titulo = caja.querySelector(".desenlace-titulo");
  const texto = caja.querySelector(".desenlace-texto");
  const efectos = document.getElementById("desenlace-efectos");
  const btn = document.getElementById("btn-continuar");

  let giro = null;
  let temporizador = null;
  let revelado = false;

  function revelar() {
    if (revelado) return;
    revelado = true;
    clearInterval(giro);
    clearTimeout(temporizador);
    caja.classList.remove("sorteando");
    caja.classList.add("revelado");
    sello.textContent = info.icono;
    titulo.textContent = info.titulo;
    texto.textContent = resultado.texto;
    efectos.innerHTML = chipsEfecto(resultado.efecto);
    programarEncaje();
  }

  if (sinMovimiento) {
    revelar();
  } else {
    // Suspense breve: el sello va alternando antes de fijarse en el desenlace.
    caja.classList.add("sorteando");
    const caras = ["✔", "✖", "•"];
    let n = 0;
    giro = setInterval(() => { sello.textContent = caras[n++ % caras.length]; }, 110);
    temporizador = setTimeout(revelar, 1100);
  }

  // El botón nunca se bloquea: si aún se está sorteando, la primera pulsación
  // se salta la animación y muestra ya el desenlace.
  btn.onclick = () => {
    if (!revelado) revelar();
    else cb.onContinuar();
  };
}

/* ================= GRÁFICO DE EVOLUCIÓN =================
   Valoración temporada a temporada sobre el eje completo de la carrera
   (16 → 38 años). Es el bloque elástico del resumen y del balance final:
   crece hasta llenar el alto libre del panel, así la columna izquierda
   termina a la misma altura que la trayectoria sin dejar huecos vacíos. */
function graficoEvolucion(jugador, titulo = "Evolución de tu valoración") {
  const puntos = jugador.historialTemporadas.map((t) => ({ edad: t.edad, ovr: t.overall }));
  if (!puntos.length) return "";
  const valores = puntos.map((p) => p.ovr);
  const min = Math.max(0, Math.floor((Math.min(...valores) - 6) / 10) * 10);
  const max = Math.min(100, Math.ceil((Math.max(...valores) + 6) / 10) * 10);
  const x = (edad) => ((edad - EDAD_INICIAL) / (EDAD_RETIRO_OBLIGATORIO - EDAD_INICIAL)) * 100;
  const y = (ovr) => 100 - ((ovr - min) / (max - min || 1)) * 100;
  const linea = puntos.map((p) => `${x(p.edad).toFixed(2)},${y(p.ovr).toFixed(2)}`).join(" ");
  const area = `${x(puntos[0].edad).toFixed(2)},100 ${linea} ${x(puntos[puntos.length - 1].edad).toFixed(2)},100`;
  const ultimo = puntos[puntos.length - 1];
  const delta = puntos.length > 1 ? ultimo.ovr - puntos[puntos.length - 2].ovr : 0;
  const deltaTxt = puntos.length > 1
    ? `<b class="${delta >= 0 ? "positivo" : "negativo"}">${delta >= 0 ? "+" : ""}${delta}</b> respecto a la temporada anterior`
    : "Primera temporada como profesional";
  const marcas = [min, Math.round((min + max) / 2), max];

  return `
    <div class="evolucion">
      <div class="evolucion-cabecera">
        <span class="bloque-titulo">${titulo}</span>
        <span class="evolucion-delta">${deltaTxt}</span>
      </div>
      <div class="evolucion-lienzo">
        ${marcas.map((m) => `<span class="evolucion-guia" style="top:${y(m)}%"><i>${m}</i></span>`).join("")}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="evolucion-relleno" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#ff6b1a" stop-opacity=".38"/>
              <stop offset="1" stop-color="#ff6b1a" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <polygon points="${area}" fill="url(#evolucion-relleno)"/>
          <polyline points="${linea}" fill="none" stroke="#ff8a3d" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        </svg>
        ${puntos.map((p, i) => `<span class="evolucion-punto${i === puntos.length - 1 ? " actual" : ""}" style="left:${x(p.edad)}%; top:${y(p.ovr)}%" title="${p.edad} años · ${p.ovr}">${i === puntos.length - 1 ? `<em>${p.ovr}</em>` : ""}</span>`).join("")}
      </div>
      <div class="evolucion-eje"><span>${EDAD_INICIAL} años</span><span>${Math.round((EDAD_INICIAL + EDAD_RETIRO_OBLIGATORIO) / 2)}</span><span>${EDAD_RETIRO_OBLIGATORIO} años</span></div>
    </div>`;
}

/* ================= RESUMEN DE TEMPORADA ================= */
function renderResumenTemporada(jugador, resultado, cb) {
  // Ojo: si el club ascendió/descendió esta misma temporada, jugador.club.division
  // ya apunta a la división NUEVA — para el resumen usamos la que realmente se jugó.
  const liga = PAISES[jugador.club.paisId].ligas[resultado.divisionJugada];
  const chips = [];
  if (resultado.esCampeon) chips.push(`<span class="chip oro destaca">${ico("titulo")} Campeón/a de ${escapar(liga.nombre)}</span>`);
  if (resultado.copa) chips.push(`<span class="chip oro">${ico("titulo")} Copa</span>`);
  if (resultado.ascensoDivision) chips.push(`<span class="chip verde destaca">${ico("flecha-arriba")} ¡Asciende a 1ª división!</span>`);
  if (resultado.descensoDivision) chips.push(`<span class="chip rojo">${ico("flecha-abajo")} Desciende a 2ª división</span>`);
  if (resultado.temporadaDificil && !resultado.descensoDivision) chips.push(`<span class="chip rojo">${ico("flecha-abajo")} Temporada difícil</span>`);
  if (resultado.lesionado) chips.push(`<span class="chip rojo">${ico("lesion")} Lesión</span>`);
  chips.push(`<span class="chip azul">${ico(resultado.titular ? "liderazgo" : "descanso")} ${resultado.titular ? "Titular habitual" : "Rol suplente"}</span>`);
  const chipsHtml = chips.map((c, i) => c.replace('class="chip', `style="--i:${i}" class="chip`)).join("");

  // Si se ha ganado algo, la vitrina enseña el trofeo en grande: es el
  // momento culminante de la temporada y merece más que una etiqueta.
  const trofeos = [];
  if (resultado.esCampeon) trofeos.push({ svg: trofeoSvg("liga", 56), titulo: escapar(liga.nombre), sub: "Campeón/a de liga" });
  if (resultado.copa) trofeos.push({ svg: trofeoSvg("copa", 56), titulo: "Copa nacional", sub: "Título de copa" });
  const vitrinaHtml = trofeos.length ? `
    <div class="vitrina">
      ${trofeos.map((t, i) => `
        <div class="vitrina-pieza" style="--i:${i}">
          ${t.svg}
          <span class="vitrina-txt"><b>${t.titulo}</b><span>${t.sub}</span></span>
        </div>`).join("")}
    </div>` : "";

  const s = resultado.stats;
  const esLibero = jugador.posicionId === "libero";
  const tilesDatos = esLibero
    ? [["", resultado.partidosJugados, "Partidos", ""], ["fria", s.recepcionPct, "Recepción", "%"], ["fria", s.defensasTotales, "Defensas", ""]]
    : [["", s.puntosTotales, "Puntos", ""], ["", resultado.partidosJugados, "Partidos", ""], ["fria", s.acesTotales, "Aces", ""], ["fria", s.bloqueosTotales, "Bloqueos", ""]];
  const tiles = tilesDatos.map(([clase, valor, label, sufijo], i) => `
    <div class="stat-tile ${clase}" style="--i:${i}">
      <span class="stat-valor" data-contador="${valor}" data-sufijo="${sufijo}">0${sufijo}</span>
      <span class="stat-label">${label}</span>
    </div>`).join("");

  const fin = resultado.finanzas;
  let finanzasHtml = "";
  if (fin) {
    const signo = fin.neto >= 0 ? "+" : "";
    // Las finanzas van en una sola franja (neto + incidencia económica):
    // antes ocupaban título, fila de chips y un párrafo destacado aparte.
    finanzasHtml = `
      <div class="finanzas-fila">
        <span class="finanzas-rotulo">Finanzas</span>
        <span class="chip ${fin.neto >= 0 ? "verde" : "rojo"}">${ico("dinero")} ${signo}${fin.neto.toLocaleString("es-ES")} € netos</span>
        ${fin.evento ? `<span class="finanzas-evento">${escapar(fin.evento.texto)} <b class="${fin.evento.delta >= 0 ? "positivo" : "negativo"}">(${fin.evento.delta >= 0 ? "+" : ""}${fin.evento.delta.toLocaleString("es-ES")} €)</b></span>` : ""}
      </div>
    `;
  }

  pintarPantalla(`
    <div class="panel panel-juego panel-resumen">
      <div class="panel-cabecera">
        <div>
          <span class="eyebrow">Fin de temporada · ${jugador.edad} años</span>
          <h2>${resultado.posicion}º de ${resultado.nClubes} en ${escapar(liga.nombre)}</h2>
          <p class="narrativa panel-sub"><b>${escapar(jugador.club.nombre)}</b> cierra la temporada en la <b>${resultado.posicion}ª posición</b>.</p>
        </div>
        ${emblemaLiga(jugador.club.paisId, resultado.divisionJugada, 46)}
      </div>
      <div class="panel-cuerpo">
        ${resultado.fraseFinal ? `<p class="narrativa destacada">${resultado.fraseFinal}</p>` : ""}
        ${vitrinaHtml}
        <div class="chips">${chipsHtml}</div>
        <div class="stats-grid stats-${tilesDatos.length}">${tiles}</div>
        ${graficoEvolucion(jugador)}
        ${finanzasHtml}
      </div>
      <div class="opciones panel-acciones">
        <button class="principal" id="btn-continuar">Continuar</button>
      </div>
    </div>
  `);
  document.getElementById("btn-continuar").onclick = cb.onContinuar;
}

/* ================= CONVOCATORIA SELECCIÓN NACIONAL ================= */
function renderConvocatoria(jugador, info, cb) {
  const paisJugador = PAISES[jugador.paisId];
  let extra = "";
  if (info.torneoResultado) {
    const res = info.torneoResultado.resultado;
    const hayMedalla = /oro|plata|bronce/i.test(res);
    extra = `
      <p class="narrativa destacada">
        Compites en <b>${escapar(info.torneoResultado.torneo)}</b> con la selección ${escapar(paisJugador.gentilicio)}.
      </p>
      ${hayMedalla ? `
        <div class="vitrina">
          <div class="vitrina-pieza" style="--i:0">
            ${trofeoSvg(res, 60)}
            <span class="vitrina-txt"><b>${escapar(res.replace(/^[^\p{L}]+/u, ""))}</b><span>${escapar(info.torneoResultado.torneo)}</span></span>
          </div>
        </div>`
        : `<div class="chips"><span class="chip azul">${escapar(res)}</span></div>`}`;
  }
  pintarPantalla(`
    <div class="panel panel-juego panel-convocatoria">
      <div class="panel-cabecera">
        <div>
          <span class="eyebrow">Selección nacional</span>
          <h2>Te llaman</h2>
        </div>
        ${ico("seleccion", "ico-cabecera")}
      </div>
      <div class="panel-cuerpo cuerpo-centrado">
        <p class="narrativa">¡Recibes una convocatoria de la selección ${escapar(paisJugador.gentilicio)}!</p>
        ${extra}
      </div>
      <div class="opciones panel-acciones">
        <button class="principal" id="btn-continuar">Continuar</button>
      </div>
    </div>
  `);
  document.getElementById("btn-continuar").onclick = cb.onContinuar;
}

/* ================= FICHAJES ================= */
function renderFichajes(jugador, ofertas, permiteRetiro, cb) {
  const tarjetas = ofertas.map((o, i) => {
    const paisOferta = PAISES[o.paisId];
    const ligaOferta = paisOferta.ligas[o.division];
    const insignias = [];
    if (o.esActual) insignias.push(`<span class="chip">Tu club</span>`);
    if (o.ascenso) insignias.push(`<span class="chip verde">${ico("flecha-arriba")} Ascenso a 1ª</span>`);
    if (o.internacional) insignias.push(`<span class="chip azul">${banderaSvg(o.paisId, 16)} ${escapar(paisOferta.nombre)}</span>`);

    return `
    <button class="opcion oferta" data-idx="${i}" style="--i:${i}">
      ${escudoClub(o.club, 44)}
      <span class="oferta-datos">
        <span class="titulo-opcion">${o.esActual ? "Renovar con " : "Fichar por "}${escapar(o.club)}</span>
        <span class="detalle-opcion">${escapar(ligaOferta.nombre)} · ${etiquetaDivision(o.division)}${insignias.join("")}</span>
      </span>
      <span class="oferta-salario"><b>${o.salario.toLocaleString("es-ES")} €</b><span>por temporada</span></span>
    </button>`;
  }).join("");

  pintarPantalla(`
    <div class="panel panel-juego panel-fichajes">
      <div class="panel-cabecera">
        <div>
          <span class="eyebrow">Mercado de fichajes</span>
          <h2>¿Dónde jugarás?</h2>
          <p class="narrativa panel-sub">Estas son las propuestas que recibes de cara a la próxima temporada.</p>
        </div>
      </div>
      <div class="opciones lista-ofertas panel-cuerpo">${tarjetas}</div>
      ${permiteRetiro ? `
        <div class="opciones panel-acciones">
          <button class="opcion opcion-retiro" id="btn-retiro">
            <span class="titulo-opcion">Poner fin a tu carrera profesional</span>
            <span class="detalle-opcion">Te retiras del voleibol profesional y cierras tu palmarés.</span>
          </button>
        </div>` : ""}
    </div>
  `);
  document.querySelectorAll("[data-idx]").forEach((el) => {
    el.onclick = () => cb.onElegir(ofertas[Number(el.dataset.idx)]);
  });
  if (permiteRetiro) document.getElementById("btn-retiro").onclick = cb.onRetiro;
}

/* ================= RETIRO / FIN DE CARRERA ================= */
function renderRetiro(jugador, legado, cb) {
  // El balance de carrera se lee a pantalla completa: la ficha y la tabla de
  // trayectoria sobran aquí porque este resumen ya recoge ambas cosas.
  $ficha().classList.add("oculto");
  $trayectoria().classList.add("oculto");
  const e = jugador.estadisticasCarrera;

  // Clubes como rejilla de fichas compactas (y no tabla de tres columnas):
  // una carrera larga pasa por más de diez clubes y la tabla no cabía.
  const historialClubes = jugador.historialClubes.map((c, i) => {
    const pais = PAISES[c.paisId];
    // Si el club cambió de categoría durante la etapa, se listan las dos ligas.
    const divisiones = c.divisiones && c.divisiones.length ? c.divisiones : [c.division];
    const competiciones = divisiones.map((d) => pais.ligas[d].nombre).join(" → ");
    const categoria = divisiones.map((d) => (d === "primera" ? "1ª" : "2ª")).join("→");
    return `<li class="club-etapa" style="--i:${i}" title="${escapar(competiciones)}">
      ${escudoClub(c.club, 26)}
      <span class="club-etapa-txt">
        <b>${escapar(c.club)}</b>
        <span>${c.desdeEdad} años · ${escapar(pais.nombre)} · ${categoria}</span>
      </span>
    </li>`;
  }).join("");

  // Palmarés agrupado: un título repetido (la misma liga cinco veces) es una
  // sola pieza con su contador, así la vitrina tiene un tamaño acotado por
  // muchos trofeos que se ganen y el balance cabe entero en pantalla.
  // Solo entran los metales de verdad: llegar a semifinales es un mérito,
  // pero no es un trofeo.
  const esMedalla = (texto) => /oro|plata|bronce/i.test(texto);
  const grupos = new Map();
  const anotar = (clave, svgTipo, titulo, sub, edad) => {
    if (!grupos.has(clave)) grupos.set(clave, { svgTipo, titulo, sub, edades: [] });
    grupos.get(clave).edades.push(edad);
  };
  jugador.titulos.forEach((t) => anotar(`t|${t.tipo}|${t.liga}`, t.tipo, t.tipo, t.liga, t.edad));
  jugador.torneosInternacionales.filter((t) => esMedalla(t.resultado)).forEach((t) =>
    anotar(`m|${t.resultado}|${t.torneo}`, t.resultado, t.resultado.replace(/^[^\p{L}]+/u, "").trim(), t.torneo, t.edad));

  const piezas = [...grupos.values()].map((g, i) => `
    <div class="vitrina-pieza" style="--i:${i}">
      ${trofeoSvg(g.svgTipo, 40)}
      <span class="vitrina-txt">
        <b>${escapar(g.titulo)}${g.edades.length > 1 ? ` <em class="vitrina-veces">×${g.edades.length}</em>` : ""}</b>
        <span>${escapar(g.sub)} · ${g.edades.join(", ")} años</span>
      </span>
    </div>`).join("");

  // Participaciones sin medalla: un único aviso, como mérito.
  const sinMedalla = jugador.torneosInternacionales.filter((t) => !esMedalla(t.resultado)).length;
  const otrasHtml = sinMedalla
    ? `<div class="chips"><span class="chip azul">${ico("seleccion")} ${sinMedalla} ${sinMedalla === 1 ? "torneo internacional" : "torneos internacionales"} sin medalla</span></div>`
    : "";

  const palmares = (piezas
    ? `<div class="vitrina vitrina-retiro">${piezas}</div>`
    : `<p class="narrativa">No conseguiste títulos, pero cada temporada dejó su huella.</p>`) + otrasHtml;

  const esLibero = jugador.posicionId === "libero";
  const datos = [
    ["", calcularOverallMedio(jugador), "Media global"],
    ["fria", calcularOverallMaximo(jugador), "Máxima global"],
    ["", jugador.historialTemporadas.length, "Temporadas"],
    ["", e.partidosTotales, "Partidos"],
    ...(esLibero
      ? [["fria", e.defensasTotales, "Defensas"]]
      : [["", e.puntosTotales, "Puntos"], ["fria", e.acesTotales, "Aces"], ["fria", e.bloqueosTotales, "Bloqueos"]]),
    ["fria", jugador.convocatoriasSeleccion, "Selección"],
  ];
  const tilesCarrera = datos.map(([clase, valor, label], i) => `
    <div class="stat-tile ${clase}" style="--i:${i}">
      <span class="stat-valor" data-contador="${valor}">0</span>
      <span class="stat-label">${label}</span>
    </div>`).join("");

  // Un solo panel (y no cuatro apilados) para que el balance final se lea de
  // un vistazo, sin desplazar la página, igual que el resto de la partida.
  pintarPantalla(`
    <div class="panel panel-juego panel-retiro">
      <div class="retiro-hero">
        <span class="franjas" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <svg class="trofeo-hero" viewBox="0 0 100 100" aria-hidden="true"><use href="#ico-trofeo"/></svg>
        <div class="retiro-hero-txt">
          <span class="eyebrow">Fin de tu carrera</span>
          <div class="legado-titulo">${escapar(legado.titulo)}</div>
          <p>${escapar(legado.descripcion)}</p>
        </div>
      </div>

      <div class="retiro-rejilla panel-cuerpo">
        <section class="retiro-bloque retiro-stats">
          <h3 class="bloque-titulo">Estadísticas de carrera</h3>
          <div class="stats-grid">${tilesCarrera}</div>
        </section>
        <section class="retiro-bloque retiro-palmares">
          <h3 class="bloque-titulo">Palmarés</h3>
          ${palmares}
        </section>
        <section class="retiro-bloque retiro-evolucion">
          ${graficoEvolucion(jugador, "Tu valoración, temporada a temporada")}
        </section>
        <section class="retiro-bloque retiro-clubes">
          <h3 class="bloque-titulo">Clubes defendidos</h3>
          <ol class="clubes-lista">${historialClubes}</ol>
        </section>
      </div>

      <div class="opciones panel-acciones">
        <button class="principal" id="btn-nueva-carrera">Empezar una nueva carrera</button>
      </div>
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
  if (ev.key === "Escape" && document.body.classList.contains("capa-abierta")) cerrarCapasMovil();
});

/* ================= LOGROS ================= */
/* El modal vive fuera de #pantalla (ver index.html), así que se puede abrir
   desde cualquier momento de la partida sin tocar el estado del juego. */
function tarjetaLogro(logro, info) {
  const conseguido = Boolean(info);
  return `
    <div class="logro-card ${conseguido ? "conseguido" : "bloqueado"}">
      <span class="logro-icono">${conseguido ? logro.icono : ico("candado")}</span>
      <span class="logro-texto">
        <span class="logro-nombre">${escapar(logro.nombre)}</span>
        <span class="logro-desc">${conseguido ? escapar(logro.descripcion) : "???"}</span>
        ${conseguido ? `<span class="logro-meta">Conseguido a los ${info.edad} años</span>` : ""}
      </span>
    </div>`;
}

function renderLogros() {
  const desbloqueados = cargarDesbloqueados();
  const categorias = [];
  for (const l of LOGROS) if (!categorias.includes(l.categoria)) categorias.push(l.categoria);

  const bloques = categorias.map((cat) => {
    const items = LOGROS.filter((l) => l.categoria === cat)
      .map((l) => tarjetaLogro(l, desbloqueados[l.id])).join("");
    return `<div class="logros-categoria"><h3>${escapar(cat)}</h3><div class="logros-grid">${items}</div></div>`;
  }).join("");

  const conseguidos = Object.keys(desbloqueados).length;
  const total = LOGROS.length;

  document.getElementById("logros-contenido").innerHTML = `
    <div class="logros-progreso">
      <div class="logros-progreso-pista"><div class="logros-progreso-relleno" style="width:${Math.round((conseguidos / total) * 100)}%"></div></div>
      <span>${conseguidos} / ${total} conseguidos</span>
    </div>
    ${bloques}
  `;
}

function abrirLogros() {
  renderLogros();
  document.getElementById("modal-logros").classList.remove("oculto");
  document.body.classList.add("modal-abierto");
}

function cerrarLogros() {
  document.getElementById("modal-logros").classList.add("oculto");
  document.body.classList.remove("modal-abierto");
}

/* Engancha los controles del modal una sola vez, al arrancar la aplicación. */
function inicializarLogrosUI() {
  document.getElementById("btn-logros").onclick = abrirLogros;
  document.getElementById("cerrar-logros").onclick = cerrarLogros;
  document.getElementById("modal-logros").addEventListener("click", (e) => {
    if (e.target.id === "modal-logros") cerrarLogros();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !document.getElementById("modal-logros").classList.contains("oculto")) cerrarLogros();
  });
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
  renderConvocatoria, renderFichajes, renderRetiro,
  inicializarLogrosUI, mostrarLogroToast, renderTrayectoria,
};
