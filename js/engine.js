import {
  ATRIBUTOS, POSICIONES, PAISES,
  EVENTOS_ECONOMICOS, TORNEOS,
} from "./data.js";
import { CONSECUENCIAS, PARTIDOS, JUGADAS, JUGADAS_PUESTO, RIVALES, TITULARES } from "./eventos.js";

const EDAD_INICIAL = 16;
const EDAD_RETIRO_OBLIGATORIO = 38;
const PARTIDOS_LIGA = 26;

/* ---------------- utilidades ---------------- */
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
function clampAtributo(v) { return clamp(Math.round(v), 1, 99); }
function divisionLiga(paisId, division) { return PAISES[paisId].ligas[division]; }

/* Elige un elemento de una lista ponderada [{ prob, ... }] según su peso relativo. */
function elegirPonderado(lista) {
  const total = lista.reduce((s, x) => s + x.prob, 0);
  let r = Math.random() * total;
  for (const item of lista) {
    r -= item.prob;
    if (r <= 0) return item;
  }
  return lista[lista.length - 1];
}

/* Tres clubes de la 2ª división del país entre los que empezar la carrera. */
function equiposIniciales(paisId, cuantos = 3) {
  const clubes = [...PAISES[paisId].ligas.segunda.clubes];
  const elegidos = [];
  while (elegidos.length < Math.min(cuantos, clubes.length)) {
    elegidos.push(clubes.splice(randInt(0, clubes.length - 1), 1)[0]);
  }
  return elegidos;
}

/* ---------------- creación de jugador ---------------- */
function crearJugador({ nombre, dorsal, paisId, posicionId, reparto, clubNombre, manoHabil }) {
  const perfil = POSICIONES[posicionId];
  const atributos = {};
  for (const a of ATRIBUTOS) {
    atributos[a.id] = clampAtributo(perfil.base[a.id] + (reparto[a.id] || 0));
  }

  const segunda = PAISES[paisId].ligas.segunda;
  const clubInicial = segunda.clubes.find((c) => c.nombre === clubNombre) || pick(segunda.clubes);

  return completarJugador({
    nombre: nombre || "Jugador/a",
    dorsal: clamp(Number(dorsal) || randInt(1, 99), 1, 99),
    paisId,
    posicionId,
    // En voleibol la mano hábil marca el perfil del jugador (los zurdos son
    // especialmente valorados como opuestos), aunque aquí es identidad, no
    // una ventaja mecánica.
    manoHabil: manoHabil === "izquierda" ? "izquierda" : "derecha",
    edad: EDAD_INICIAL,
    atributos,
    moral: 70,
    dinero: 0,
    reputacion: 10,
    club: { nombre: clubInicial.nombre, paisId, division: "segunda", prestigio: clubInicial.prestigio },
    // Una entrada por etapa en un club. Si el club sube o baja de división
    // durante la etapa se anota en "divisiones", sin duplicar la fila.
    historialClubes: [{ club: clubInicial.nombre, paisId, division: "segunda", divisiones: ["segunda"], desdeEdad: EDAD_INICIAL }],
    titulos: [],
    convocatoriasSeleccion: 0,
    torneosInternacionales: [],
    riesgoLesionBase: 5,
    estadisticasCarrera: {
      puntosTotales: 0, partidosTotales: 0, acesTotales: 0, bloqueosTotales: 0,
      defensasTotales: 0, mejorTemporadaPuntos: 0, temporadasComoTitular: 0,
    },
    historialTemporadas: [],
    retirado: false,
  });
}

/* Memoria de la historia: los rivales, los eventos ya vividos y las decisiones
   que aún tienen que volver. Se añade también a las partidas guardadas antes
   de que existiera, para que se puedan seguir jugando. */
function completarJugador(jugador) {
  // `rivales`: todos los del cara a cara, el último al final. `rival`: con
  // quien más te has cruzado (null hasta el primero); es el de los eventos.
  jugador.rivales ||= jugador.rival?.v + jugador.rival?.d > 0 ? [jugador.rival] : [];
  if (!jugador.rivales.length) jugador.rival = null;
  jugador.eventosVistos ||= [];
  jugador.pendientes ||= [];
  jugador.decisivos ||= { v: 0, d: 0 };
  return jugador;
}

function calcularOverall(jugador) {
  const pesos = POSICIONES[jugador.posicionId].pesos;
  let total = 0;
  for (const a of ATRIBUTOS) total += jugador.atributos[a.id] * (pesos[a.id] || 0);
  return Math.round(total);
}

/* Valoración media de toda la carrera (no solo la última temporada jugada). */
function calcularOverallMedio(jugador) {
  if (!jugador.historialTemporadas.length) return calcularOverall(jugador);
  const suma = jugador.historialTemporadas.reduce((s, t) => s + t.overall, 0);
  return Math.round(suma / jugador.historialTemporadas.length);
}

function calcularOverallMaximo(jugador) {
  if (!jugador.historialTemporadas.length) return calcularOverall(jugador);
  return jugador.historialTemporadas.reduce((m, t) => Math.max(m, t.overall), 0);
}

/* ---------------- curva de crecimiento por edad ---------------- */
function rangoCrecimiento(edad) {
  if (edad <= 19) return { entrenado: [6, 10], secundario: [3, 6] };
  if (edad <= 23) return { entrenado: [4, 7], secundario: [2, 4] };
  if (edad <= 27) return { entrenado: [1, 3], secundario: [1, 2] };
  if (edad <= 30) return { entrenado: [0, 2], secundario: [0, 1] };
  if (edad <= 33) return { entrenado: [-1, 1], secundario: [-1, 1] };
  if (edad <= 36) return { entrenado: [-3, -1], secundario: [-2, 0] };
  return { entrenado: [-5, -2], secundario: [-4, -2] };
}

/* Las 3 características (además del foco elegido) con más peso en la posición
   del jugador: son las que un profesional desarrolla de forma natural al
   entrenar, sea cual sea el ejercicio concreto que elija cada temporada. */
function atributosSecundarios(jugador, focoId) {
  const pesos = POSICIONES[jugador.posicionId].pesos;
  return ATRIBUTOS.map((a) => a.id)
    .filter((id) => id !== focoId && pesos[id] > 0)
    .sort((a, b) => pesos[b] - pesos[a])
    .slice(0, 3);
}

function aplicarEntrenamiento(jugador, focoId) {
  const rango = rangoCrecimiento(jugador.edad);
  const cambios = {};

  if (focoId === "descanso") {
    cambios.fisico = randInt(1, 3);
    jugador.moral = clamp(jugador.moral + 3, 0, 100);
  } else {
    cambios[focoId] = randInt(rango.entrenado[0], rango.entrenado[1]);
    for (const id of atributosSecundarios(jugador, focoId)) {
      cambios[id] = (cambios[id] || 0) + randInt(rango.secundario[0], rango.secundario[1]);
    }
  }

  for (const [id, delta] of Object.entries(cambios)) {
    jugador.atributos[id] = clampAtributo(jugador.atributos[id] + delta);
  }
  return cambios;
}

/* ---------------- eventos aleatorios ---------------- */
/* Un evento que encaje con el momento de la carrera y que no haya salido ya.
   Solo se repite cuando se agotan los posibles, y entonces el más antiguo. */
function generarEvento(jugador, pool) {
  const vistos = jugador.eventosVistos;
  const posibles = pool.filter((e) => !(e.unaVez && vistos.includes(e.id)) && (!e.si || e.si(jugador)));
  const nuevos = posibles.filter((e) => !vistos.includes(e.id));
  // Los que tienen condición hablan de ti: salen con el doble de frecuencia.
  const evento = nuevos.length
    ? elegirPonderado(nuevos.map((e) => ({ prob: e.si ? 2 : 1, e }))).e
    : posibles.reduce((a, b) => (vistos.lastIndexOf(a.id) <= vistos.lastIndexOf(b.id) ? a : b));
  jugador.eventosVistos = [...vistos.filter((id) => id !== evento.id), evento.id];
  return evento;
}

/* Una decisión de hace años que vuelve esta temporada, si toca. */
function consecuenciaPendiente(jugador) {
  const i = jugador.pendientes.findIndex((p) => p.edad <= jugador.edad && CONSECUENCIAS[p.id]);
  if (i < 0) return null;
  const [p] = jugador.pendientes.splice(i, 1);
  jugador.consecuencias = (jugador.consecuencias || 0) + 1;
  const hace = jugador.edad - p.desde;
  return { ...CONSECUENCIAS[p.id], titulo: `Lo decidiste hace ${hace} ${hace === 1 ? "año" : "años"}` };
}

/* Qué le falta para poder elegir una opción ("pide"); null si puede. */
function requisitoPendiente(jugador, opcion) {
  for (const [clave, minimo] of Object.entries(opcion.pide || {})) {
    if ((jugador.atributos[clave] ?? jugador[clave] ?? 0) < minimo) return { clave, minimo };
  }
  return null;
}

function aplicarEfectoEvento(jugador, efecto) {
  const resumen = [];
  for (const [clave, valor] of Object.entries(efecto)) {
    if (clave === "moral") {
      jugador.moral = clamp(jugador.moral + valor, 0, 100);
    } else if (clave === "dinero") {
      jugador.dinero = Math.max(0, jugador.dinero + valor);
    } else if (clave === "reputacion") {
      jugador.reputacion = clamp(jugador.reputacion + valor, 0, 100);
    } else if (clave === "riesgoLesion") {
      jugador.riesgoLesionBase = clamp(jugador.riesgoLesionBase + valor, 0, 60);
    } else if (ATRIBUTOS.some((a) => a.id === clave)) {
      jugador.atributos[clave] = clampAtributo(jugador.atributos[clave] + valor);
    }
    resumen.push({ clave, valor });
  }
  return resumen;
}

/* Resuelve una opción de evento cuyo desenlace es incierto: cada opción trae
   varios resultados posibles con su propia probabilidad ("resultados": [{signo,
   prob, efecto, texto}]), así la misma decisión no siempre acaba igual.
   Devuelve el resultado completo para poder mostrar cómo ha salido. */
function resolverOpcion(jugador, opcion) {
  const resultado = elegirPonderado(opcion.resultados);
  aplicarEfectoEvento(jugador, resultado.efecto);
  if (resultado.siembra) {
    const { id, en } = resultado.siembra;
    jugador.pendientes.push({ id, desde: jugador.edad, edad: jugador.edad + randInt(...en) });
  }
  return resultado;
}

/* ---------------- simulación de temporada ---------------- */
function simularTemporada(jugador) {
  const overall = calcularOverall(jugador);
  const divisionJugada = jugador.club.division;
  const liga = divisionLiga(jugador.club.paisId, divisionJugada);
  const clubesLiga = liga.clubes;
  const nClubes = clubesLiga.length;

  const fuerzaEquipo = clamp(overall * 0.5 + liga.nivelLiga * 3 + jugador.club.prestigio * 2.5 + (jugador.moral - 70) / 6 + randInt(-6, 6), 5, 99);
  const promedioLiga = 15 + liga.nivelLiga * 6.5;
  const diferencia = fuerzaEquipo - promedioLiga;

  let posicion = clamp(Math.round((nClubes + 1) / 2 - (diferencia - 4) / 9 + randInt(-2, 2)), 1, nClubes);

  const temporadaDificil = posicion >= nClubes - 1 && Math.random() < 0.5;

  // Los títulos, los ascensos y la permanencia no caen del cielo: se deciden
  // en un último partido que juega el usuario (ver cerrarDecisivo).
  let decisivo = null;
  if (posicion === 1) decisivo = "liga";
  else if (divisionJugada === "segunda" && posicion === 2 && Math.random() < 0.4) decisivo = "ascenso";
  else if (divisionJugada === "primera" && posicion >= nClubes - 1) decisivo = "permanencia";
  else if (posicion <= 3 && Math.random() < 0.25) decisivo = "copa";

  // Riesgo de lesión
  const riesgoLesion = clamp(
    jugador.riesgoLesionBase + Math.max(0, jugador.edad - 30) * 2 - Math.floor(jugador.atributos.fisico / 15),
    2, 45
  );
  const lesionado = Math.random() * 100 < riesgoLesion;

  // Minutos / rol
  const experiencia = clamp((jugador.edad - 16) / 6, 0, 1);
  let minutosFactor = clamp(0.25 + (overall / 100) * 0.55 + experiencia * 0.25 + randInt(-8, 8) / 100, 0.15, 1);
  if (lesionado) minutosFactor *= randInt(30, 70) / 100;
  const titular = minutosFactor >= 0.55;

  const partidosJugados = Math.round(PARTIDOS_LIGA * minutosFactor);

  const esLibero = jugador.posicionId === "libero";
  let stats;
  if (esLibero) {
    const recepcionPct = clamp(38 + jugador.atributos.recepcion * 0.5 + randInt(-5, 5), 20, 96);
    const defensasTotales = Math.round(partidosJugados * (jugador.atributos.defensa / 100) * randInt(18, 24) / 10);
    stats = { puntosTotales: 0, acesTotales: 0, bloqueosTotales: 0, recepcionPct, defensasTotales };
  } else {
    const puntosPorPartido = ((jugador.atributos.ataque * 0.6 + jugador.atributos.saque * 0.25 + jugador.atributos.bloqueo * 0.15) / 10) * (randInt(85, 115) / 100);
    const puntosTotales = Math.round(partidosJugados * puntosPorPartido);
    const acesTotales = Math.round(partidosJugados * (jugador.atributos.saque / 100) * randInt(10, 20) / 10);
    const bloqueosTotales = Math.round(partidosJugados * (jugador.atributos.bloqueo / 100) * randInt(8, 16) / 10);
    stats = { puntosTotales, acesTotales, bloqueosTotales, recepcionPct: null, defensasTotales: 0 };
  }

  return {
    overall, fuerzaEquipo, posicion, nClubes, divisionJugada, decisivo,
    esCampeon: false, copa: false, ascensoDivision: false, descensoDivision: false,
    temporadaDificil, lesionado, titular, partidosJugados, stats,
  };
}

/* Traslada a la temporada lo que ha pasado en el partido decisivo. */
function cerrarDecisivo(jugador, resultado, ganado) {
  const tipo = resultado.decisivo;
  resultado.partido = { tipo, ganado };
  jugador.decisivos[ganado ? "v" : "d"]++;
  if (tipo === "liga") {
    resultado.esCampeon = ganado;
    resultado.ascensoDivision = resultado.divisionJugada === "segunda" && (ganado || Math.random() < 0.25);
    if (!ganado) resultado.posicion = 2;
    // Quien gana la liga llega a veces también a la copa.
    resultado.copa = ganado && Math.random() < 0.15;
  } else if (tipo === "copa") resultado.copa = ganado;
  else if (tipo === "ascenso") resultado.ascensoDivision = ganado;
  else if (tipo === "permanencia") resultado.descensoDivision = !ganado;
}

/* ---------------- punto decisivo ----------------
   Al mejor de tres jugadas. En cada una la pista se divide en zonas y cada
   zona tiene una probabilidad de éxito que cambia con el tiempo: la que se ve
   en pantalla es exactamente la que se sortea al elegir. */
const SEGUNDOS_JUGADA = 6.5;

/* Quién te toca en el cara a cara: alguien nuevo o un viejo conocido, pero
   nunca la misma persona dos veces seguidas. */
function elegirRival({ rivales }) {
  const conocidos = rivales.slice(0, -1);
  const nuevos = RIVALES.filter((n) => !rivales.some((r) => r.nombre === n));
  if (nuevos.length && (!conocidos.length || Math.random() < 0.5)) return { nombre: pick(nuevos), v: 0, d: 0 };
  return { ...pick(conocidos) };
}

function crearPartido(jugador, tipo) {
  const datos = PARTIDOS[tipo];
  const liga = divisionLiga(jugador.club.paisId, jugador.club.division);
  const contrario = pick(liga.clubes.filter((c) => c.nombre !== jugador.club.nombre));
  const rival = tipo === "duelo" ? elegirRival(jugador) : null;
  return {
    tipo, ...datos, contrario: contrario.nombre, puntos: [0, 0], jugada: 0,
    ...(rival && { titulo: `Contra ${rival.nombre}`, rival }),
  };
}

function siguienteJugada(jugador, partido) {
  const secuencia = JUGADAS_PUESTO[jugador.posicionId];
  const id = secuencia[partido.jugada++ % secuencia.length];
  const tipo = JUGADAS[id];
  const zonas = tipo.filas * 3;
  const nivel = jugador.atributos[tipo.atributo] * 0.6 + calcularOverall(jugador) * 0.4;
  return {
    id, ...tipo, zonas, segundos: SEGUNDOS_JUGADA,
    tope: clamp(41 + nivel * 0.42 + (jugador.moral - 70) * 0.15 - partido.dureza, 34, 86),
    objetivo: randInt(0, zonas - 1),
    // Cada zona se tapa y se destapa a su ritmo, como una defensa que bascula.
    ritmos: Array.from({ length: zonas }, () => [0.9 + Math.random() * 1.3, Math.random() * Math.PI * 2, 0.72 + Math.random() * 0.28]),
  };
}

/* Probabilidad (0-100) de cada zona a los `t` segundos de empezar. */
function probabilidadesJugada(jugada, t) {
  const { tope, zonas, ritmos, objetivo, segundos } = jugada;
  if (jugada.modo === "hueco") {
    return ritmos.map(([w, fase, techo]) => Math.round(clamp(tope * techo * (0.55 + 0.45 * Math.sin(t * w + fase)), 5, 95)));
  }
  // Lectura: la certeza sube con el tiempo, pero pasado el momento se llega tarde.
  const x = clamp(t / segundos, 0, 1);
  const certeza = 1 / zonas + (1 - 1 / zonas) * clamp(x / 0.62, 0, 1) ** 1.5;
  const llegada = x < 0.6 ? 1 : 1 - (x - 0.6) / 0.4 * 0.85;
  const resto = (1 - certeza) / (zonas - 1);
  // Las demás zonas engañan: se reparten la duda de forma desigual.
  const pesos = ritmos.map(([w, fase], i) => (i === objetivo ? 0 : 1 + 0.8 * Math.sin(t * w * 2 + fase)));
  const suma = pesos.reduce((a, b) => a + b, 0) || 1;
  return pesos.map((p, i) => {
    const c = i === objetivo ? certeza : resto * (zonas - 1) * p / suma;
    return Math.round(clamp(tope * c * llegada, 2, 95));
  });
}

/* Resuelve la jugada (zona null = se acabó el tiempo) y apunta el punto. */
function jugarPunto(partido, jugada, zona, t) {
  const acierto = zona !== null && Math.random() * 100 < probabilidadesJugada(jugada, t)[zona];
  partido.puntos[acierto ? 0 : 1]++;
  const fin = Math.max(...partido.puntos) >= 2;
  return { acierto, fin, ganado: fin && partido.puntos[0] > partido.puntos[1] };
}

/* El cara a cara de mitad de temporada: se apunta y pasa al final de la lista. */
function aplicarDuelo(jugador, { rival }, ganado) {
  const visto = { ...rival, [ganado ? "v" : "d"]: rival[ganado ? "v" : "d"] + 1 };
  jugador.rivales = [...jugador.rivales.filter((r) => r.nombre !== visto.nombre), visto];
  const cruces = (r) => r.v + r.d;
  const habitual = jugador.rivales.find((r) => r.nombre === jugador.rival?.nombre);
  // Si hay una deuda pendiente con tu rival, no puede cobrársela otra persona.
  const enDeuda = habitual && jugador.pendientes.some((p) => p.id === "rival_deuda");
  jugador.rival = enDeuda ? habitual
    : jugador.rivales.reduce((a, b) => (cruces(b) > cruces(a) ? b : a), habitual || visto);
  aplicarEfectoEvento(jugador, ganado ? { reputacion: 5, moral: 6 } : { moral: -4 });
}

/* Titular de prensa que resume el año. */
function titularTemporada(jugador, resultado) {
  return pick(TITULARES.find((t) => t.si(jugador, resultado)).textos);
}

/* Ingresos de la temporada: sueldo según club y nivel, menos gastos
   (impuestos, agente, tren de vida), más un posible imprevisto económico. */
function calcularFinanzasTemporada(jugador, overall) {
  const ingresoBruto = Math.max(0, Math.round(jugador.club.prestigio * 900 + overall * 70 + randInt(-200, 400)));
  const gastos = Math.round(ingresoBruto * (randInt(15, 35) / 100));
  let neto = ingresoBruto - gastos;

  let evento = null;
  if (Math.random() < 0.4) {
    evento = elegirPonderado(EVENTOS_ECONOMICOS);
    const delta = Math.round(ingresoBruto * evento.factor);
    neto += delta;
    evento = { texto: evento.texto, delta };
  }

  jugador.dinero = Math.max(0, jugador.dinero + neto);
  return { ingresoBruto, gastos, neto, evento };
}

function aplicarResultadoTemporada(jugador, resultado) {
  resultado.fraseFinal = titularTemporada(jugador, resultado);
  const e = jugador.estadisticasCarrera;
  e.puntosTotales += resultado.stats.puntosTotales;
  e.partidosTotales += resultado.partidosJugados;
  e.acesTotales += resultado.stats.acesTotales;
  e.bloqueosTotales += resultado.stats.bloqueosTotales;
  e.defensasTotales += resultado.stats.defensasTotales;
  e.mejorTemporadaPuntos = Math.max(e.mejorTemporadaPuntos, resultado.stats.puntosTotales);
  if (resultado.titular) e.temporadasComoTitular++;

  const pais = PAISES[jugador.club.paisId];
  const liga = pais.ligas[resultado.divisionJugada];
  if (resultado.esCampeon) jugador.titulos.push({ tipo: "Liga", liga: liga.nombre, edad: jugador.edad, club: jugador.club.nombre, pais: pais.nombre });
  if (resultado.copa) jugador.titulos.push({ tipo: "Copa", liga: liga.nombre, edad: jugador.edad, club: jugador.club.nombre, pais: pais.nombre });

  jugador.reputacion = clamp(jugador.reputacion + (resultado.esCampeon ? 8 : 0) + (resultado.titular ? 3 : -1) - (resultado.temporadaDificil ? 3 : 0), 0, 100);
  jugador.moral = clamp(jugador.moral + (resultado.esCampeon ? 10 : 0) - (resultado.temporadaDificil ? 6 : 0) - (resultado.lesionado ? 8 : 0), 0, 100);

  jugador.historialTemporadas.push({
    edad: jugador.edad,
    club: jugador.club.nombre,
    pais: pais.nombre,
    liga: liga.nombre,
    division: resultado.divisionJugada,
    posicion: resultado.posicion,
    nClubes: resultado.nClubes,
    overall: resultado.overall,
    ...resultado.stats,
    partidosJugados: resultado.partidosJugados,
    titulos: [resultado.esCampeon && "Liga", resultado.copa && "Copa"].filter(Boolean),
  });

  const finanzas = calcularFinanzasTemporada(jugador, resultado.overall);

  // El ascenso/descenso de TU club se aplica al final, una vez registrada
  // la temporada (que se jugó en la división de partida). No abrimos una etapa
  // nueva en el historial: sigues en el mismo club, solo cambia su categoría.
  const nuevaDivision = resultado.ascensoDivision ? "primera" : (resultado.descensoDivision ? "segunda" : null);
  if (nuevaDivision) {
    jugador.club.division = nuevaDivision;
    const etapa = jugador.historialClubes[jugador.historialClubes.length - 1];
    if (etapa) {
      etapa.division = nuevaDivision;
      if (!etapa.divisiones) etapa.divisiones = [];
      if (!etapa.divisiones.includes(nuevaDivision)) etapa.divisiones.push(nuevaDivision);
    }
  }

  return finanzas;
}

/* ---------------- selección nacional ---------------- */
function comprobarSeleccionNacional(jugador) {
  const overall = calcularOverall(jugador);
  const umbral = jugador.posicionId === "libero" ? 70 : 76;
  if (overall < umbral || jugador.edad < 18 || jugador.edad > 34) return null;

  const probabilidad = clamp((overall - umbral) * 2.2 + jugador.reputacion / 4, 0, 55);
  if (Math.random() * 100 > probabilidad) return null;

  jugador.convocatoriasSeleccion++;
  jugador.reputacion = clamp(jugador.reputacion + 4, 0, 100);

  const esGranTorneo = Math.random() < 0.4;
  let torneoResultado = null;
  if (esGranTorneo) {
    const torneo = pick(TORNEOS);
    const rendimiento = overall + randInt(-15, 15);
    let resultadoTexto;
    if (rendimiento >= 95) resultadoTexto = "🥇 Medalla de oro";
    else if (rendimiento >= 88) resultadoTexto = "🥈 Medalla de plata";
    else if (rendimiento >= 82) resultadoTexto = "🥉 Medalla de bronce";
    else if (rendimiento >= 72) resultadoTexto = "Semifinales";
    else resultadoTexto = "Fase de grupos";
    torneoResultado = { torneo, resultado: resultadoTexto, edad: jugador.edad };
    jugador.torneosInternacionales.push(torneoResultado);
    if (resultadoTexto.includes("edalla")) {
      jugador.reputacion = clamp(jugador.reputacion + 10, 0, 100);
    }
  }

  return { convocado: true, torneoResultado };
}

/* ---------------- ofertas de fichaje ---------------- */
function generarOfertas(jugador, resultadoTemporada) {
  const overall = resultadoTemporada.overall;
  const paisActual = PAISES[jugador.club.paisId];
  const divisionActual = jugador.club.division;
  const ofertas = [];

  // Renovación con el club actual
  ofertas.push({
    club: jugador.club.nombre,
    paisId: jugador.club.paisId,
    division: divisionActual,
    prestigio: jugador.club.prestigio,
    salario: Math.round(jugador.club.prestigio * 1000 + overall * 90 + randInt(-300, 300)),
    esActual: true,
  });

  // Ofertas nacionales de la misma división
  const candidatosMismaDivision = paisActual.ligas[divisionActual].clubes.filter((c) => c.nombre !== jugador.club.nombre);
  const nOfertasNacionales = randInt(1, 2);
  for (let i = 0; i < nOfertasNacionales && candidatosMismaDivision.length; i++) {
    const club = pick(candidatosMismaDivision);
    if (ofertas.some((o) => o.club === club.nombre)) continue;
    ofertas.push({
      club: club.nombre,
      paisId: jugador.club.paisId,
      division: divisionActual,
      prestigio: club.prestigio,
      salario: Math.round(club.prestigio * 1000 + overall * 90 + randInt(-300, 500)),
      esActual: false,
    });
  }

  // Ascenso a primera división vía fichaje (si juegas en segunda y rindes muy bien)
  if (divisionActual === "segunda") {
    const probAscenso = clamp((overall - 55) * 2 + jugador.reputacion / 3, 0, 55);
    if (Math.random() * 100 < probAscenso) {
      const club = pick(paisActual.ligas.primera.clubes);
      ofertas.push({
        club: club.nombre,
        paisId: jugador.club.paisId,
        division: "primera",
        prestigio: club.prestigio,
        salario: Math.round(club.prestigio * 1400 + overall * 110 + randInt(0, 600)),
        esActual: false,
        ascenso: true,
      });
    }
  }

  // Oferta internacional: solo a clubes de primera división de otro país, si el nivel lo justifica
  const probInternacional = clamp((overall - 72) * 2.2 + jugador.reputacion / 3, 0, 55);
  if (Math.random() * 100 < probInternacional) {
    const otrosPaisesIds = Object.keys(PAISES).filter((id) => id !== jugador.club.paisId);
    const paisDestinoId = pick(otrosPaisesIds);
    const paisDestino = PAISES[paisDestinoId];
    const club = pick(paisDestino.ligas.primera.clubes);
    ofertas.push({
      club: club.nombre,
      paisId: paisDestinoId,
      division: "primera",
      prestigio: club.prestigio,
      salario: Math.round(club.prestigio * 1600 + paisDestino.ligas.primera.nivelLiga * 300 + overall * 120 + randInt(0, 800)),
      esActual: false,
      internacional: true,
    });
  }

  return ofertas;
}

function ficharPorClub(jugador, oferta) {
  if (!oferta.esActual) {
    jugador.club = { nombre: oferta.club, paisId: oferta.paisId, division: oferta.division, prestigio: oferta.prestigio };
    jugador.historialClubes.push({
      club: oferta.club, paisId: oferta.paisId, division: oferta.division,
      divisiones: [oferta.division], desdeEdad: jugador.edad + 1,
    });
  }
}

/* ---------------- legado / retiro ---------------- */
function calcularLegado(jugador) {
  const mejorOverall = calcularOverallMaximo(jugador);
  const nTitulosLiga = jugador.titulos.filter((t) => t.tipo === "Liga").length;
  const nMedallas = jugador.torneosInternacionales.filter((t) => t.resultado.includes("edalla")).length;

  let puntuacion = mejorOverall + nTitulosLiga * 12 + nMedallas * 15 + jugador.convocatoriasSeleccion * 2;

  if (puntuacion >= 170) return { titulo: "Leyenda del Voleibol", descripcion: "Tu nombre quedará escrito en la historia de este deporte." };
  if (puntuacion >= 135) return { titulo: "Ídolo de la Afición", descripcion: "Una carrera brillante que se recordará durante años." };
  if (puntuacion >= 100) return { titulo: "Profesional Consagrado/a", descripcion: "Una trayectoria sólida y respetada en el mundo del voleibol." };
  if (puntuacion >= 65) return { titulo: "Jugador/a de Club", descripcion: "Diste todo por tus colores partido tras partido." };
  return { titulo: "Carrera Discreta", descripcion: "El voleibol profesional no fue sencillo, pero disfrutaste del camino." };
}

export {
  EDAD_INICIAL, EDAD_RETIRO_OBLIGATORIO, equiposIniciales,
  crearJugador, calcularOverall, calcularOverallMedio, calcularOverallMaximo, aplicarEntrenamiento,
  completarJugador, generarEvento, consecuenciaPendiente, requisitoPendiente, resolverOpcion,
  crearPartido, siguienteJugada, probabilidadesJugada, jugarPunto, aplicarDuelo, cerrarDecisivo,
  simularTemporada, aplicarResultadoTemporada,
  comprobarSeleccionNacional, generarOfertas, ficharPorClub,
  calcularLegado, clamp, randInt,
};
