/* ============================================================
   CELEBRACIÓN — confeti a pantalla completa
   Papeles planos que giran en el aire, con los colores que se le pasen.
   Dos cañones abren la fiesta, luego llueve suave y cada toque lanza una
   ráfaga. El bucle se para solo cuando el lienzo sale de la página.
   ============================================================ */
const azar = (a, b) => a + Math.random() * (b - a);
const MAXIMO = 420;

export function lanzarConfeti(lienzo, colores) {
  const c = lienzo.getContext("2d");
  const papeles = [];
  let W = 0, H = 0, anterior = 0, reloj = 0, lluvia = 0;

  function medir() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = lienzo.clientWidth; H = lienzo.clientHeight;
    lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function papel(x, y, vx, vy) {
    if (papeles.length >= MAXIMO) papeles.shift();
    const tira = Math.random() < .25;
    papeles.push({
      x, y, vx, vy, color: colores[(Math.random() * colores.length) | 0],
      an: tira ? azar(4, 7) : azar(9, 17), al: tira ? azar(24, 42) : azar(9, 17),
      ang: azar(0, 6.3), giro: azar(-5, 5), vuelta: azar(0, 6.3), ritmo: azar(5, 12), vaiven: azar(20, 60),
    });
  }
  function rafaga(x, y, cuantos, direccion, abanico, fuerza) {
    for (let i = 0; i < cuantos; i++) {
      const a = direccion + azar(-abanico, abanico), v = fuerza * azar(.45, 1);
      papel(x, y, Math.cos(a) * v, Math.sin(a) * v);
    }
  }
  const canones = () => {
    const v = Math.hypot(W * .5, H) * 1.75;
    rafaga(-10, H * .95, 90, -1.05, .32, v);
    rafaga(W + 10, H * .95, 90, -2.09, .32, v);
  };

  function fotograma(ahora) {
    if (!lienzo.isConnected) { observador.disconnect(); return; }
    const dt = Math.min(.033, (ahora - anterior) / 1000 || 0);
    anterior = ahora;
    const antes = reloj;
    reloj += dt;
    for (const s of [.25, .95]) if (antes < s && reloj >= s) canones();
    if (reloj > 1.6 && (lluvia += dt * 26) >= 1) { lluvia = 0; papel(azar(0, W), -20, azar(-20, 20), azar(60, 140)); }

    c.clearRect(0, 0, W, H);
    const freno = Math.exp(-1.5 * dt);
    for (let i = papeles.length - 1; i >= 0; i--) {
      const p = papeles[i];
      p.vx *= freno; p.vy = p.vy * freno + 460 * dt;
      p.vuelta += p.ritmo * dt; p.ang += p.giro * dt;
      p.x += (p.vx + Math.sin(p.vuelta * .5) * p.vaiven) * dt; p.y += p.vy * dt;
      if (p.y > H + 50) { papeles.splice(i, 1); continue; }
      c.save();
      c.translate(p.x, p.y); c.rotate(p.ang); c.scale(1, Math.cos(p.vuelta));
      c.fillStyle = p.color;
      c.fillRect(-p.an / 2, -p.al / 2, p.an, p.al);
      c.restore();
    }
    requestAnimationFrame(fotograma);
  }

  const observador = new ResizeObserver(medir);
  medir();
  observador.observe(lienzo);
  requestAnimationFrame(fotograma);
  return (x, y) => rafaga(x, y, 46, -Math.PI / 2, 1.5, Math.max(560, H * .95));
}
