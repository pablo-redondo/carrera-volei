import { PAISES, POSICIONES } from "./data.js";
import { EVENTOS_PRETEMPORADA, EVENTOS_TEMPORADA } from "./eventos.js";
import {
  EDAD_RETIRO_OBLIGATORIO, crearJugador, aplicarEntrenamiento,
  completarJugador, generarEvento, consecuenciaPendiente, requisitoPendiente, resolverOpcion,
  crearPartido, siguienteJugada, probabilidadesJugada, jugarPunto, aplicarDuelo, cerrarDecisivo,
  simularTemporada, aplicarResultadoTemporada,
  comprobarSeleccionNacional, generarOfertas, ficharPorClub, calcularLegado, calcularOverallMedio,
} from "./engine.js";
import {
  renderSidebar, actualizarCabeceraTemporada, renderInicio, renderCreacion,
  renderEntrenamiento, renderEvento, renderResultadoEvento, renderResumenTemporada,
  renderConvocatoria, renderFichajes, renderRetiro, renderPartido, renderCelebracion,
  inicializarLogrosUI, inicializarMenuUI, mostrarLogroToast, renderTrayectoria,
} from "./ui.js";
import { comprobarLogros } from "./logros.js";

const CLAVE_GUARDADO = "carreraVoley";
/* Subir esta versión invalida las partidas guardadas con un formato anterior.
   Sin esto, una partida vieja (con ligas o divisiones que ya no existen) hacía
   que la pantalla reventara al cargarla y el juego se quedaba colgado. */
const VERSION_GUARDADO = 6;

let estado = { jugador: null, temporadaNum: 1 };

/* ---------------- persistencia ---------------- */
function guardar() {
  try {
    localStorage.setItem(CLAVE_GUARDADO, JSON.stringify({ ...estado, version: VERSION_GUARDADO }));
  } catch (e) { /* almacenamiento no disponible */ }
}

/* Comprueba que la partida guardada encaja con los datos actuales del juego. */
function esGuardadoValido(g) {
  if (!g || g.version !== VERSION_GUARDADO || !g.jugador) return false;
  const j = g.jugador;
  const pais = PAISES[j.paisId];
  const paisClub = j.club && PAISES[j.club.paisId];
  return Boolean(
    pais && paisClub &&
    POSICIONES[j.posicionId] &&
    paisClub.ligas[j.club.division] &&
    j.atributos && Array.isArray(j.historialTemporadas) && Array.isArray(j.historialClubes)
  );
}

function cargar() {
  try {
    const raw = localStorage.getItem(CLAVE_GUARDADO);
    if (!raw) return null;
    const guardado = JSON.parse(raw);
    if (!esGuardadoValido(guardado)) { borrarGuardado(); return null; }
    completarJugador(guardado.jugador);
    return guardado;
  } catch (e) { return null; }
}
function borrarGuardado() {
  try { localStorage.removeItem(CLAVE_GUARDADO); } catch (e) { /* ignorar */ }
}

/* ---------------- refresco de UI persistente ---------------- */
function refrescarCabecera(opts) {
  renderSidebar(estado.jugador, opts);
  renderTrayectoria(estado.jugador);
  actualizarCabeceraTemporada(estado.jugador, estado.temporadaNum);
}

/* ---------------- logros ---------------- */
/* Comprueba los logros contra el jugador actual y avisa (con un pequeño
   desfase entre ellos) de los que se acaban de desbloquear. Se llama tras
   cualquier mutación relevante del jugador; los ya conseguidos se ignoran. */
function comprobarYNotificarLogros(ctx) {
  if (!estado.jugador) return;
  const nuevos = comprobarLogros(estado.jugador, ctx);
  nuevos.forEach((logro, i) => setTimeout(() => mostrarLogroToast(logro), i * 350));
}

/* ---------------- flujo del juego ---------------- */
/* ¿Ya se ha jugado la temporada de la edad actual? */
const temporadaJugada = ({ historialTemporadas: h, edad }) => h.length > 0 && h[h.length - 1].edad === edad;

/* Retoma una partida guardada. Si la temporada ya se había jugado se sigue
   por lo que faltaba; repetirla la apuntaría dos veces en el historial. */
function retomar() {
  const { jugador } = estado;
  if (jugador.retirado) pantallaRetiro();
  else if (!temporadaJugada(jugador)) pantallaEntrenamiento();
  else {
    refrescarCabecera();
    if (estado.faltaSeleccion) pantallaComprobarSeleccion();
    else pantallaSiguientePaso();
  }
}

function pantallaInicio() {
  estado = { jugador: null, temporadaNum: 1 };
  refrescarCabecera();
  renderInicio({ partida: cargar() }, {
    onNueva: pantallaCreacion,
    onContinuar: () => {
      const guardado = cargar();
      if (guardado && guardado.jugador) {
        estado = guardado;
        retomar();
      } else {
        pantallaCreacion();
      }
    },
  });
}

function pantallaCreacion() {
  estado = { jugador: null, temporadaNum: 1 };
  refrescarCabecera();
  renderCreacion({
    onVolver: pantallaInicio,
    onCrear: (datos) => {
      estado.jugador = crearJugador(datos);
      estado.temporadaNum = 1;
      guardar();
      comprobarYNotificarLogros({});
      pantallaEntrenamiento();
    },
  });
}

function pantallaEntrenamiento() {
  refrescarCabecera();
  renderEntrenamiento(estado.jugador, {
    onElegir: (focoId) => {
      aplicarEntrenamiento(estado.jugador, focoId);
      refrescarCabecera();
      pantallaEventoPretemporada();
    },
  });
}

/* Una situación: se elige, se resuelve y se enseña cómo ha salido. */
function pantallaEvento(evento, titulo, alTerminar) {
  renderEvento(estado.jugador, evento, titulo, {
    requisito: (opcion) => requisitoPendiente(estado.jugador, opcion),
    onElegir: (opcion) => {
      const resultado = resolverOpcion(estado.jugador, opcion);
      refrescarCabecera();
      renderResultadoEvento(resultado, { onContinuar: alTerminar });
    },
  });
}

function pantallaEventoPretemporada() {
  pantallaEvento(generarEvento(estado.jugador, EVENTOS_PRETEMPORADA), "Pretemporada", pantallaMitadTemporada);
}

/* A mitad de curso cada año es distinto: puede volver una decisión antigua,
   pasar algo nuevo, tocar un cara a cara con otro equipo... o nada. */
function pantallaMitadTemporada() {
  const { jugador } = estado;
  const duelo = jugador.edad > 16 && Math.random() < 0.28;
  const evento = consecuenciaPendiente(jugador)
    || (Math.random() < (duelo ? 0.4 : 0.8) ? generarEvento(jugador, EVENTOS_TEMPORADA) : null);
  const seguir = duelo ? pantallaDuelo : pantallaSimularTemporada;
  if (evento) pantallaEvento(evento, "Mitad de temporada", seguir);
  else seguir();
}

/* Un partido jugado punto a punto. `alTerminar` recibe si se ha ganado. */
function pantallaPartido(tipo, alTerminar) {
  const partido = crearPartido(estado.jugador, tipo);
  renderPartido(estado.jugador, partido, {
    onJugada: () => siguienteJugada(estado.jugador, partido),
    probabilidades: probabilidadesJugada,
    onElegir: (jugada, zona, t) => jugarPunto(partido, jugada, zona, t),
    onFin: (ganado) => alTerminar(ganado, partido),
  });
}

function pantallaDuelo() {
  pantallaPartido("duelo", (ganado, partido) => {
    aplicarDuelo(estado.jugador, partido, ganado);
    pantallaSimularTemporada();
  });
}

function pantallaSimularTemporada() {
  const resultado = simularTemporada(estado.jugador);
  if (!resultado.decisivo) { pantallaResumen(resultado); return; }
  pantallaPartido(resultado.decisivo, (ganado) => {
    cerrarDecisivo(estado.jugador, resultado, ganado);
    pantallaResumen(resultado);
  });
}

function pantallaResumen(resultado) {
  resultado.finanzas = aplicarResultadoTemporada(estado.jugador, resultado);
  refrescarCabecera();
  estado.faltaSeleccion = true;
  guardar();

  const motivos = [];
  if (resultado.esCampeon) motivos.push("liga");
  if (resultado.copa) motivos.push("copa");
  if (resultado.ascensoDivision) motivos.push("ascenso");
  const seguir = () => {
    if (motivos.length) { renderCelebracion(estado.jugador, { tipo: motivos.shift() }, { onContinuar: seguir }); return; }
    comprobarYNotificarLogros({ resultado });
    renderResumenTemporada(estado.jugador, resultado, { onContinuar: pantallaComprobarSeleccion });
  };
  seguir();
}

function pantallaComprobarSeleccion() {
  const info = comprobarSeleccionNacional(estado.jugador);
  estado.faltaSeleccion = false;
  guardar();
  if (!info) { pantallaSiguientePaso(); return; }
  const torneo = info.torneoResultado;
  const seguir = () => {
    refrescarCabecera();
    comprobarYNotificarLogros({ convocatoria: info });
    pantallaSiguientePaso();
  };
  renderConvocatoria(estado.jugador, info, {
    onContinuar: () => (torneo?.resultado.includes("edalla")
      ? renderCelebracion(estado.jugador, { tipo: "medalla", ...torneo }, { onContinuar: seguir })
      : seguir()),
  });
}

function pantallaSiguientePaso() {
  if (estado.jugador.edad >= EDAD_RETIRO_OBLIGATORIO) {
    pantallaRetirar();
    return;
  }
  pantallaFichajes();
}

function pantallaFichajes() {
  const ultimaTemporada = estado.jugador.historialTemporadas[estado.jugador.historialTemporadas.length - 1];
  const ofertas = generarOfertas(estado.jugador, { overall: ultimaTemporada.overall });
  const permiteRetiro = estado.jugador.edad >= 30;

  renderFichajes(estado.jugador, ofertas, permiteRetiro, {
    onElegir: (oferta) => {
      ficharPorClub(estado.jugador, oferta);
      comprobarYNotificarLogros({});
      avanzarTemporada();
    },
    onRetiro: () => pantallaRetirar(),
  });
}

function avanzarTemporada() {
  estado.jugador.edad += 1;
  estado.temporadaNum += 1;
  guardar();
  pantallaEntrenamiento();
}

function pantallaRetirar() {
  estado.jugador.retirado = true;
  guardar();
  pantallaRetiro();
}

function pantallaRetiro() {
  // En la ficha lateral, la carrera terminada muestra la valoración MEDIA
  // de toda la trayectoria en vez de la de la última temporada jugada.
  refrescarCabecera({ overallOverride: calcularOverallMedio(estado.jugador), etiquetaOverall: "MEDIA" });
  const legado = calcularLegado(estado.jugador);
  comprobarYNotificarLogros({ legado });
  renderRetiro(estado.jugador, legado, {
    onNuevaCarrera: () => {
      borrarGuardado();
      pantallaInicio();
    },
  });
}

/* ---------------- arranque ---------------- */
inicializarLogrosUI();
inicializarMenuUI({
  jugador: () => estado.jugador,
  temporadaAMedias: () => !estado.jugador.retirado && !temporadaJugada(estado.jugador),
  onInicio: pantallaInicio,
  onNueva: pantallaCreacion,
});
pantallaInicio();
