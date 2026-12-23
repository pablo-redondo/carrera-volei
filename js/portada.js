/* ============================================================
   PORTADA — la pista viva de la pantalla de inicio
   Las letras del título son las jugadoras y jugadores: saltan por encima
   de la red para mantener el balón en el aire. Al pulsar en la pantalla se
   remata hacia ese punto: si es la red, la malla se comba; si es la pista,
   el balón bota y se canta "Dentro" o "Fuera".

   Hay dos lienzos: `fondo` (grada y pista, se pinta una vez por tamaño) y
   `escena` (balón y red, en cada fotograma). Entre ambos queda el título en
   HTML, así la red pasa por delante de las letras. Todas las medidas se
   leen del DOM: la maquetación la decide el CSS y aquí solo se dibuja.
   ============================================================ */

const TAU = Math.PI * 2;
const azar = (a, b) => a + Math.random() * (b - a);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

const BALON_PANEL = new Path2D("M66 96C60 70 66 40 90 20a46 46 0 0 1-24 76z");
const BALON_COSTURAS = new Path2D("M50 4C29 23 20 49 25 79M95 43C73 39 45 46 23 67M66 96C60 70 66 40 90 20");

export function iniciarPortada(raiz) {
  const fondo = raiz.querySelector(".portada-fondo");
  const escena = raiz.querySelector(".portada-escena");
  const palabra = raiz.querySelector(".portada-palabra");
  const letras = [...palabra.querySelectorAll("b")];
  const pie = raiz.querySelector(".portada-pie");
  const cf = fondo.getContext("2d");
  const ce = escena.getContext("2d");
  const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let G = null;          // geometría del tamaño actual
  let red = null;        // malla: desplazamiento y velocidad de cada nudo
  let balon = null;
  let aviso = null;      // "Dentro" / "Fuera"
  let saltos = letras.map(() => null);
  let ultima = -1;
  let anterior = 0;

  /* ---------------- geometría ---------------- */
  function medir() {
    const r = raiz.getBoundingClientRect();
    const W = r.width, H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [fondo, escena]) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    letras.forEach((l) => { l.style.transform = ""; });
    const p = palabra.getBoundingClientRect();
    // En vertical la palabra va en dos líneas: juega la de arriba.
    const alto = letras[0].getBoundingClientRect().height;
    const hueco = raiz.querySelector(".portada-red").getBoundingClientRect();
    const altoRed = hueco.height * .8;
    const yCinta = p.bottom - r.top + alto * .012;
    const yBajo = yCinta + altoRed;
    const ySuelo = yBajo + altoRed * .22;       // línea central, bajo la red
    const yHor = yCinta + altoRed * .62;        // donde acaba la pista al fondo
    const yFinal = pie.getBoundingClientRect().top - r.top - 6;
    // Cámara en perspectiva: la línea de fondo cercana cae en yFinal.
    const razon = Math.max(1.6, (yFinal - yHor) / (ySuelo - yHor));
    const D = (9 * razon) / (razon - 1);
    const A = (ySuelo - yHor) * D;
    const K = (W * .47 * D) / 4.5;
    G = {
      W, H, altoRed, yCinta, yBajo, ySuelo, yHor, yFinal, D, A, K, cx: W / 2,
      salto: alto * .13,      // cabe justo en el aire bajo «Carrera de»
      radio: limitar(alto * .17, 19, 38),
      letras: letras.map((l) => {
        const c = l.getBoundingClientRect();
        return { x: c.left - r.left + c.width / 2, y: c.top - r.top };
      }).filter((l) => l.y < p.top - r.top + alto / 2),
      techo: Math.max(24, (p.top - r.top) * .2),
    };
    const paso = Math.max(9, altoRed / 10);
    const cols = Math.ceil(W / paso) + 1;
    const filas = Math.round(altoRed / paso) + 1;
    red = { paso, cols, filas, z: new Float32Array(cols * filas), v: new Float32Array(cols * filas) };
    pintarFondo();
    if (!balon || balon.x > W) nuevoBalon();
  }

  /* Metros de pista → píxeles. `fondoM` es la distancia a la red: positiva
     hacia la cámara, negativa hacia el campo contrario. */
  const proyectar = (x, fondoM) => {
    const d = G.D - fondoM;
    return [G.cx + (x * G.K) / d, G.yHor + G.A / d];
  };

  /* ---------------- grada y pista ---------------- */
  function pintarFondo() {
    const { W, H, yHor } = G;
    const pared = cf.createLinearGradient(0, 0, 0, yHor);
    pared.addColorStop(0, "#07090f");
    pared.addColorStop(1, "#14323d");
    cf.fillStyle = pared;
    cf.fillRect(0, 0, W, H);

    // Público: filas de cabezas, más pequeñas y apagadas cuanto más arriba.
    const tonos = ["#2d6170", "#3a7584", "#214c59", "#8a4a2a", "#4d8794"];
    let y = yHor - 6, tam = limitar(W / 150, 4, 8);
    while (y > yHor * .08) {
      const vida = (y / yHor) ** 2.2;
      for (let x = azar(-tam, tam); x < W + tam; x += tam * 2.5) {
        if (Math.random() < .14) continue;
        cf.globalAlpha = vida * azar(.18, .62);
        cf.fillStyle = tonos[(Math.random() * tonos.length) | 0];
        cf.beginPath();
        cf.arc(x + azar(-1.5, 1.5), y + azar(-1.5, 1.5), tam * .62, 0, TAU);
        cf.moveTo(x + tam, y + tam * 1.7);
        cf.arc(x, y + tam * 1.7, tam, 0, Math.PI, true);
        cf.fill();
      }
      y -= tam * 2.5;
      tam = Math.max(2.4, tam * .965);   // con mínimo: si no, no llega nunca arriba
    }
    cf.globalAlpha = 1;

    // Zona libre y pista.
    const libre = cf.createLinearGradient(0, yHor, 0, H);
    libre.addColorStop(0, "#0f5560");
    libre.addColorStop(1, "#0a3a44");
    cf.fillStyle = libre;
    cf.fillRect(0, yHor, W, H - yHor);

    const poligono = (pts) => {
      cf.beginPath();
      pts.forEach(([a, b], i) => (i ? cf.lineTo(a, b) : cf.moveTo(a, b)));
      cf.closePath();
    };
    poligono([proyectar(-4.5, -9), proyectar(4.5, -9), proyectar(4.5, 9), proyectar(-4.5, 9)]);
    const suelo = cf.createLinearGradient(0, yHor, 0, G.yFinal);
    suelo.addColorStop(0, "#d9561a");
    suelo.addColorStop(.35, "#f57a2c");
    suelo.addColorStop(1, "#ee6c20");
    cf.fillStyle = suelo;
    cf.fill();

    // Líneas de 5 cm (algo más gruesas para que se lean de lejos).
    cf.fillStyle = "#fff6ea";
    const g = .09;
    for (const f of [-9, -3, 0, 3, 9]) {
      const f1 = f === 9 ? 9 - g / 3 : f, f2 = f === 9 ? 9 : f + g;
      poligono([proyectar(-4.5, f1), proyectar(4.5, f1), proyectar(4.5, f2), proyectar(-4.5, f2)]);
      cf.fill();
    }
    for (const x of [-4.5, 4.5 - g]) {
      poligono([proyectar(x, -9), proyectar(x + g, -9), proyectar(x + g, 9), proyectar(x, 9)]);
      cf.fill();
    }
  }

  /* ---------------- juego ---------------- */
  /* Parábola desde (x0,y0) hasta (x1,y1) con el punto alto en `cima`. */
  function lanzar(x1, y1, cima, alLlegar, extra = {}) {
    const gr = G.H * 1.15;
    const alto = Math.min(cima, balon.y - 2, y1 - 2);
    const t1 = Math.sqrt((2 * (balon.y - alto)) / gr);
    const t2 = Math.sqrt((2 * (y1 - alto)) / gr);
    const T = t1 + t2;
    Object.assign(balon, {
      t: 0, T, x0: balon.x, y0: balon.y, r0: balon.r,
      vx: (x1 - balon.x) / T, vy: -gr * t1, g: gr, r1: balon.r,
      giro: ((x1 - balon.x) / G.W) * 9 + azar(-1, 1), alLlegar, letra: -1, delante: false, ...extra,
    });
  }

  function nuevoBalon() {
    const lado = Math.random() < .5 ? -1 : 1;
    balon = { x: lado < 0 ? -40 : G.W + 40, y: G.yCinta * .6, r: G.radio, ang: 0 };
    aLetra();
  }

  /* El balón busca una letra distinta de la última que tocó. */
  function aLetra() {
    let i;
    do { i = (Math.random() * G.letras.length) | 0; } while (i === ultima);
    const l = G.letras[i];
    const salto = G.salto;
    lanzar(l.x, l.y - G.radio - salto, azar(G.techo, G.techo + (l.y - G.techo) * .3), () => {
      ultima = i;
      aLetra();
    }, { letra: i, r1: G.radio });
  }

  function rematar(x, y) {
    if (!balon || !G) return;
    aviso = null;
    const enRed = y < G.yBajo + 8;
    if (enRed) {
      const yr = limitar(y, G.yCinta + G.altoRed * .2, G.yBajo - G.radio * .7);
      // Trayectoria tensa hasta la malla.
      lanzar(x, yr, balon.y, () => golpearRed(x, yr));
      const T = .2;
      Object.assign(balon, { T, vx: (x - balon.x) / T, vy: (yr - balon.y) / T, g: 0, giro: 16 });
      return;
    }
    // Pasa por encima de la cinta y bota en nuestro campo.
    const yb = limitar(y, G.ySuelo + 12, G.H - 20);
    const d = G.A / (yb - G.yHor);
    const escala = limitar(G.D / d, 1, 2.6);
    const radio = G.radio * escala;
    lanzar(x, yb - radio, Math.min(balon.y, G.yCinta - G.radio * 2) - 14, () => {
      const metrosX = Math.abs(((x - G.cx) * d) / G.K);
      const dentro = metrosX <= 4.55 && G.D - d <= 9.05;
      aviso = { x, y: yb, t: 0, texto: dentro ? "¡Dentro!" : "Fuera", dentro };
      lanzar(x + (x < G.cx ? -1 : 1) * G.W * .3, G.H + radio * 3, yb - G.H * .28, nuevoBalon,
        { delante: true, r1: radio * 1.5 });
    }, { delante: true, r1: radio, suelo: yb });
  }

  function empujarRed(x, y, fuerza, radio) {
    const { paso, cols, filas, v } = red;
    for (let j = 1; j < filas; j++) for (let i = 0; i < cols; i++) {
      const d2 = (i * paso - x) ** 2 + (G.yCinta + j * paso - y) ** 2;
      v[j * cols + i] += fuerza * Math.exp(-d2 / (radio * radio));
    }
  }

  function golpearRed(x, y) {
    empujarRed(x, y, G.altoRed * 13, G.radio * 1.9);
    // Se queda sin fuerza, resbala por la malla, bota y vuelve al juego.
    const s = G.ySuelo - G.radio * .8;
    lanzar(x + azar(-20, 20), s, y - 3, () => {
      lanzar(balon.x + azar(-50, 50), s, s - G.altoRed * .5, aLetra);
    });
  }

  function avanzar(dt) {
    // Malla: onda amortiguada, sujeta arriba por la cinta.
    const { cols, filas, z, v } = red;
    const h = dt / 2;
    for (let n = 0; n < 2; n++) {
      for (let j = 1; j < filas; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i, c = z[k];
        const vecinos = z[k - cols] + (j < filas - 1 ? z[k + cols] : c)
          + (i ? z[k - 1] : 0) + (i < cols - 1 ? z[k + 1] : 0);
        v[k] += ((vecinos - 4 * c) * 1500 - c * 45 - v[k] * 3.6) * h;
      }
      for (let k = cols; k < z.length; k++) z[k] += v[k] * h;
    }

    const b = balon;
    b.t += dt;
    const t = Math.min(b.t, b.T);
    b.x = b.x0 + b.vx * t;
    b.y = b.y0 + b.vy * t + (b.g * t * t) / 2;
    b.r = b.r0 + (b.r1 - b.r0) * (t / b.T);
    b.ang += b.giro * dt;
    // La letra despega un instante antes para llegar arriba con el balón.
    if (b.letra >= 0 && b.T - b.t < .17 && saltos[b.letra] === null) saltos[b.letra] = -.17;
    if (b.t >= b.T) b.alLlegar();

    letras.forEach((l, i) => {
      if (saltos[i] === null) return;
      const s = (saltos[i] += dt);
      const alto = G.salto;
      let y = 0, sx = 1, sy = 1;
      if (s < 0) {
        const p = 1 - s / -.17;
        y = -alto * Math.sin((p * Math.PI) / 2);
        sy = 1 + .1 * Math.sin(p * Math.PI); sx = 1 - .05 * Math.sin(p * Math.PI);
      } else if (s < .3) {
        const p = s / .3;
        y = -alto * (1 - p * p);
      } else if (s < .62) {
        const p = (s - .3) / .32;                 // aterriza y se recompone
        sy = 1 - .13 * Math.sin(p * Math.PI) * (1 - p * .4); sx = 1 + .05 * Math.sin(p * Math.PI);
      } else { saltos[i] = null; l.style.transform = ""; return; }
      l.style.transform = `translateY(${y.toFixed(1)}px) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
    });

    if (aviso && (aviso.t += dt) > 1.5) aviso = null;
  }

  /* ---------------- dibujo ---------------- */
  function pintarSombra() {
    const b = balon;
    const y = b.delante && b.suelo ? b.suelo : (b.delante ? null : G.ySuelo - 4);
    if (y === null) return;
    const cerca = limitar(1 - (y - b.y) / (G.H * .7), .15, 1);
    ce.fillStyle = `rgba(60,16,0,${.42 * cerca})`;
    ce.beginPath();
    ce.ellipse(b.x, y, b.r * (1.5 - cerca * .5), b.r * .26, 0, 0, TAU);
    ce.fill();
  }

  function pintarBalon() {
    const { x, y, r, ang } = balon;
    ce.save();
    ce.translate(x, y);
    ce.beginPath(); ce.arc(0, 0, r, 0, TAU);
    ce.fillStyle = "#f7f1e6"; ce.fill();
    ce.save();
    ce.rotate(ang); ce.scale(r / 46, r / 46); ce.translate(-50, -50);
    ce.fillStyle = "#ff7a24"; ce.fill(BALON_PANEL);
    ce.strokeStyle = "#1b2430"; ce.lineWidth = 3.4; ce.lineCap = "round"; ce.stroke(BALON_COSTURAS);
    ce.restore();
    // La luz no gira con el balón: viene siempre de los focos.
    const luz = ce.createRadialGradient(-r * .35, -r * .45, r * .1, 0, 0, r);
    luz.addColorStop(0, "rgba(255,255,255,.55)");
    luz.addColorStop(.45, "rgba(255,255,255,0)");
    luz.addColorStop(1, "rgba(20,12,30,.55)");
    ce.fillStyle = luz;
    ce.beginPath(); ce.arc(0, 0, r, 0, TAU); ce.fill();
    ce.restore();
  }

  function pintarRed() {
    const { paso, cols, filas, z } = red;
    const px = new Float32Array(z.length), py = new Float32Array(z.length);
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      // Los nudos se separan alrededor del bulto: así parece que viene hacia ti.
      const gx = (z[k + (i < cols - 1 ? 1 : 0)] - z[k - (i ? 1 : 0)]) / 2;
      const gy = ((j < filas - 1 ? z[k + cols] : z[k]) - (j ? z[k - cols] : z[k])) / 2;
      px[k] = i * paso - gx * .9;
      py[k] = G.yCinta + j * paso - gy * .9 + z[k] * .22;
    }
    const trazar = () => {
      ce.beginPath();
      for (let j = 1; j < filas; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        i ? ce.lineTo(px[k], py[k]) : ce.moveTo(px[k], py[k]);
      }
      for (let i = 0; i < cols; i++) for (let j = 0; j < filas; j++) {
        const k = j * cols + i;
        j ? ce.lineTo(px[k], py[k]) : ce.moveTo(px[k], py[k]);
      }
      ce.stroke();
    };
    ce.lineJoin = "round";
    ce.strokeStyle = "rgba(4,10,16,.55)"; ce.lineWidth = 2.6; trazar();
    ce.strokeStyle = "rgba(240,240,232,.72)"; ce.lineWidth = 1.1; trazar();

    // Cinta superior y cable inferior.
    const cinta = G.altoRed * .085;
    ce.fillStyle = "rgba(0,0,0,.35)"; ce.fillRect(0, G.yCinta + cinta, G.W, 4);
    ce.fillStyle = "#0b1a22"; ce.fillRect(0, G.yCinta - 2.5, G.W, 2.5);
    ce.fillStyle = "#fbf6ec"; ce.fillRect(0, G.yCinta, G.W, cinta);
    ce.fillStyle = "rgba(20,30,40,.18)"; ce.fillRect(0, G.yCinta + cinta - 2, G.W, 2);
    ce.strokeStyle = "#fbf6ec"; ce.lineWidth = Math.max(2.5, cinta * .4);
    ce.beginPath();
    for (let i = 0; i < cols; i++) {
      const k = (filas - 1) * cols + i;
      i ? ce.lineTo(px[k], py[k]) : ce.moveTo(px[k], py[k]);
    }
    ce.stroke();

    // Varillas a rayas en los límites de la pista.
    const ancho = limitar(G.altoRed * .03, 3, 6), tramo = G.altoRed * .1;
    for (const x of [G.cx - G.W * .47, G.cx + G.W * .47]) {
      for (let n = 0; n < 18; n++) {
        const y = G.yBajo - (n + 1) * tramo;
        ce.fillStyle = n % 2 ? "#fbf6ec" : "#e0332b";
        ce.fillRect(x - ancho / 2, y, ancho, tramo + .5);
      }
    }
  }

  function pintarAviso() {
    if (!aviso) return;
    const p = Math.min(1, aviso.t / .22);
    const tam = limitar(G.W * .05, 30, 58) * (1.5 - .5 * (1 - (1 - p) ** 3));
    ce.save();
    ce.globalAlpha = Math.min(1, (1.5 - aviso.t) / .35);
    ce.font = `800 ${tam}px "Barlow Condensed", sans-serif`;
    ce.textAlign = "center";
    const medio = ce.measureText(aviso.texto).width / 2 + 14;
    ce.translate(limitar(aviso.x, medio, G.W - medio), Math.min(aviso.y - 14, G.ySuelo + tam * .2));
    ce.lineJoin = "round"; ce.lineWidth = tam * .2; ce.strokeStyle = "#0c1117";
    ce.strokeText(aviso.texto, 0, 0);
    ce.fillStyle = aviso.dentro ? "#ffffff" : "#ffd23e";
    ce.fillText(aviso.texto, 0, 0);
    ce.restore();
  }

  function pintar() {
    ce.clearRect(0, 0, G.W, G.H);
    pintarSombra();
    if (!balon.delante) pintarBalon();
    pintarRed();
    if (balon.delante) pintarBalon();
    pintarAviso();
  }

  /* ---------------- ciclo de vida ---------------- */
  function fotograma(ahora) {
    if (!raiz.isConnected) { observador.disconnect(); return; }
    // Con la pestaña oculta el navegador deja de llamar; al volver, el tope
    // de dt evita que todo dé un salto.
    const dt = Math.min(.033, (ahora - anterior) / 1000 || 0);
    anterior = ahora;
    avanzar(dt);
    pintar();
    requestAnimationFrame(fotograma);
  }

  function recolocar() {
    if (!raiz.isConnected) return;
    saltos = letras.map(() => null);
    balon = null;
    medir();
    if (quieto) {
      // Sin movimiento: una sola imagen, con el balón sobre la penúltima letra (a la
      // izquierda está «Carrera de»).
      const l = G.letras.at(-2);
      Object.assign(balon, { x: l.x, y: l.y - G.radio * 2.2, r: G.radio, ang: .4, delante: false });
    }
    pintar();
  }

  const observador = new ResizeObserver(recolocar);
  recolocar();
  observador.observe(raiz);
  if (document.fonts?.ready) document.fonts.ready.then(recolocar);
  // El navegador puede vaciar un lienzo (reinicio de la gráfica, pestaña
  // dormida). La escena se repinta sola; el fondo, no: hay que rehacerlo.
  for (const c of [fondo, escena]) c.addEventListener("contextrestored", recolocar);
  document.addEventListener("visibilitychange", function alVolver() {
    if (!raiz.isConnected) document.removeEventListener("visibilitychange", alVolver);
    else if (!document.hidden) recolocar();
  });
  if (quieto) return;

  raiz.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest("button")) return;
    const r = raiz.getBoundingClientRect();
    rematar(ev.clientX - r.left, ev.clientY - r.top);
  });
  // Pasar el ratón por la malla la roza.
  raiz.addEventListener("pointermove", (ev) => {
    if (ev.pointerType !== "mouse" || !red) return;
    const r = raiz.getBoundingClientRect();
    const y = ev.clientY - r.top;
    if (y < G.yCinta || y > G.yBajo) return;
    empujarRed(ev.clientX - r.left, y, Math.min(30, Math.hypot(ev.movementX, ev.movementY)) * G.altoRed * .016, G.altoRed * .16);
  });
  requestAnimationFrame(fotograma);
}
