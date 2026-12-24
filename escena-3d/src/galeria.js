// «Seis órdenes»: una pared de tinta con seis hornacinas. La cámara la recorre de lado con el scroll,
// cada hornacina se enciende al acercarse y al elegir una se entra en ella. Las esculturas están en piezas.js.
import * as T from 'three';
import {acerca, limita, suave, mezcla} from './base.js';
import {estudio} from './cabeza.js';
import {ESCULTURAS} from './piezas.js';

const N = 6, R = 1, ALTA = 3.3, IMPOSTA = ALTA - R, FONDO = .95, FOV = 34;
// El color es el pigmento del interior; la lámpara es casi blanca. «brillo» es lo que se escapa a la pared.
const PIGMENTO = {
  amarillo: {muro: '#ffc51c', lampara: '#fff1cf', brillo: '#ffb81a', fuerza: 1},
  lila: {muro: '#b69cff', lampara: '#f6f0ff', brillo: '#b498ff', fuerza: 1},
  tinta: {muro: '#5b4c33', lampara: '#ffeccb', brillo: '#ffdf9c', fuerza: 1.5}};
const ORDEN = ['amarillo', 'lila', 'tinta', 'amarillo', 'lila', 'tinta'];

/* ---------- arquitectura ---------- */
function malla(filas, cols, punto, reves) { // rejilla (u, v) con normal propia
  const pos = [], nor = [], idx = [];
  for (let j = 0; j <= filas; j++) for (let i = 0; i <= cols; i++) { const [p, n] = punto(i / cols, j / filas); pos.push(...p); nor.push(...n); }
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; reves ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const uni = (...v) => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
// Ábside: medio cilindro y, sobre la imposta, un cuarto de esfera.
const abside = () => malla(56, 48, (u, v) => {
  const a = Math.PI * u, c = Math.cos(a), s = Math.sin(a), k = v * 1.75;
  if (k < 1) return [[R * c, IMPOSTA * k, -FONDO * s], uni(-c / R, 0, s / FONDO)];
  const e = (k - 1) / .75 * Math.PI / 2, ce = Math.cos(e), se = Math.sin(e);
  return [[R * ce * c, IMPOSTA + R * se, -FONDO * ce * s], uni(-ce * c, -se, ce * s)];
}, true);
// Moldura que remata el hueco: media caña barrida por el arco. Tapa el borde recortado de la pared.
const moldura = () => malla(9, 72, (u, v) => {
  const largo = 2 * IMPOSTA + Math.PI * R, l = u * largo;
  let c, n; if (l < IMPOSTA) { c = [-R, l]; n = [-1, 0]; } else if (l > largo - IMPOSTA) { c = [R, largo - l]; n = [1, 0]; } else { const a = Math.PI - (l - IMPOSTA) / R; c = [R * Math.cos(a), IMPOSTA + R * Math.sin(a)]; n = [Math.cos(a), Math.sin(a)]; }
  const b = Math.PI * v, r = .05 - .05 * Math.cos(b), z = .075 * Math.sin(b);
  return [[c[0] + n[0] * r, c[1] + n[1] * r, z], uni(-n[0] * Math.cos(b), -n[1] * Math.cos(b), Math.sin(b) * 1.2 + .001)];
});
const planta = () => { const g = new T.CircleGeometry(1, 48, Math.PI, Math.PI); g.scale(R, FONDO, 1); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); return g; };

// La pared: piedra de tinta estriada. Las estrías siguen el contorno de cada arco, como el sonido al alejarse,
// y se encuentran a medio camino. La luz de cada hornacina las roza y se apaga con la distancia.
function pared(u) {
  const m = new T.MeshStandardMaterial({color: '#292116', roughness: .62, metalness: .05});
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = `varying vec3 vP; uniform float uX[${N}]; uniform vec3 uLuz[${N}]; uniform float uT; uniform vec3 uFondo;
      float arco(vec2 p){ vec2 q = vec2(abs(p.x) - ${R.toFixed(2)}, -p.y); return p.y > ${IMPOSTA.toFixed(2)} ? length(p - vec2(0., ${IMPOSTA.toFixed(2)})) - ${R.toFixed(2)} : length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
      float lejos(vec2 p){ float d = 1e3; for (int i = 0; i < ${N}; i++) d = min(d, arco(p - vec2(uX[i], 0.))); return d; }
      float azar(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
      float dP, cresta, giroP; vec2 gP;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `dP = lejos(vP.xy); if (dP < .03) discard;
        gP = vec2(lejos(vP.xy + vec2(.004, 0.)) - dP, lejos(vP.xy + vec2(0., .004)) - dP); gP /= max(length(gP), 1e-5);
        float k = log(1. + max(dP - .1, 0.) * 1.15) * 11.5, f = fract(k) * 2. - 1.; // láminas cada vez más anchas
        cresta = sqrt(max(0., 1. - f * f * f * f)); giroP = f * abs(f) * step(.1, dP);
        float veta = ruido(vP.xy * vec2(1.3, 7.)) * .8 + ruido(vP.xy * 46.) * .2;
        diffuseColor.rgb *= (.22 + .78 * cresta) * (.72 + .56 * veta);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (ruido(vP.xy * 23.) - .5) * .3, .2, 1.);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(gP * giroP * .95, 1.)), 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', `vec3 roce = vec3(0.);
        for (int i = 0; i < ${N}; i++) { float d = arco(vP.xy - vec2(uX[i], 0.)); roce += uLuz[i] * exp(-d * 2.6) * (1. + .3 * sin(d * 10. - uT * 2.2)); }
        totalEmissiveRadiance += roce * (.02 + .3 * max(0., -giroP) + .035 * cresta);`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uFondo, smoothstep(-.5, -1.35, vP.y) * .85 + smoothstep(3.7, 5.2, vP.y) * .55);\n#include <opaque_fragment>');
  };
  return m;
}

/* ---------- la sección en HTML: los textos siguen siendo los de la lista ---------- */
function monta_html(sec) {
  const nodo = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const lista = sec.querySelector('.guion'), filas = [...lista.children], h2 = sec.querySelector('h2');
  const mandos = nodo('div', 'mandos'), aviso = nodo('p', 'oculto'); aviso.setAttribute('role', 'status');
  const flecha = (texto, d) => { const b = nodo('button'); b.type = 'button'; b.setAttribute('aria-label', texto); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return b; };
  const antes = flecha('Orden anterior', 'M15 4l-8 8 8 8'), luego = flecha('Orden siguiente', 'M9 4l8 8-8 8');
  mandos.append(nodo('p', '', 'Arrastra la pared o pulsa una orden para entrar'), antes, luego); h2.after(mandos); sec.querySelector('.escenario').append(aviso);
  const ordenes = filas.map((f, i) => {
    const dt = f.querySelector('dt'), [texto, orden] = f.querySelectorAll('dd'), nombre = dt.textContent, code = orden.querySelector('code');
    const b = nodo('button', 'nicho'); b.type = 'button'; b.append(nodo('span', '', nombre)); dt.replaceChildren(b);
    texto.id = `orden-${i}`; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', `mando-${i}`); b.setAttribute('aria-describedby', texto.id); orden.id = `mando-${i}`;
    const copia = nodo('button', 'copia', 'Copiar'), vuelve = nodo('button', 'vuelve', 'Volver a la pared'); copia.type = vuelve.type = 'button';
    copia.setAttribute('aria-label', `Copiar el comando de ${nombre}`); orden.append(copia, vuelve);
    let reloj; copia.onclick = async () => {
      try { await navigator.clipboard.writeText(code.textContent); copia.textContent = 'Copiado'; aviso.textContent = `Comando de ${nombre} copiado`; }
      catch { getSelection().selectAllChildren(code); copia.textContent = 'Usa ⌘C'; aviso.textContent = 'Comando seleccionado: usa Comando C'; }
      copia.setAttribute('aria-label', copia.textContent); clearTimeout(reloj);
      reloj = setTimeout(() => { copia.textContent = 'Copiar'; copia.setAttribute('aria-label', `Copiar el comando de ${nombre}`); aviso.textContent = ''; }, 2200);
    };
    return {f, b, vuelve, deshace() { dt.textContent = nombre; copia.remove(); vuelve.remove(); f.removeAttribute('style'); f.className = ''; }};
  });
  return {ordenes, antes, luego, deshace() { ordenes.forEach(o => o.deshace()); mandos.remove(); aviso.remove(); }};
}

export async function monta(sec, falla) {
  const escenario = sec.querySelector('.escenario'), lienzo = document.createElement('canvas'); lienzo.setAttribute('aria-hidden', 'true'); lienzo.className = 'pared';
  let gl; try { gl = new T.WebGLRenderer({canvas: lienzo, antialias: true, powerPreference: 'high-performance'}); } catch { return null; }
  const movil = matchMedia('(pointer:coarse)').matches;
  gl.toneMapping = T.NeutralToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.setClearColor('#16120a');
  const escena = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, .1, 60), env = estudio(gl);

  // Tres focos bastan: a la vez solo se ven tres hornacinas encendidas. Cada uno salta a la siguiente cuando está apagado.
  const focos = [0, 1, 2].map(() => { const l = new T.SpotLight('#fff', 0, 5, 1.36, 1, 1.5); l.castShadow = true; l.shadow.mapSize.setScalar(1024); l.shadow.camera.near = .3; l.shadow.radius = movil ? 2.5 : 3.5; l.shadow.bias = -.003; l.shadow.normalBias = .05; l.shadow.autoUpdate = false; escena.add(l, l.target); return l; });
  const sol = new T.DirectionalLight('#fff0d8', 1.5); sol.position.set(-3, 4.5, 5); escena.add(sol, sol.target);

  const uPared = {uX: {value: new Float32Array(N)}, uLuz: {value: Array.from({length: N}, () => new T.Vector3())}, uT: {value: 0}, uFondo: {value: new T.Color('#16120a')}};
  const muro = new T.Mesh(new T.PlaneGeometry(60, 16), pared(uPared)); muro.position.y = 1.6; escena.add(muro);
  const gA = abside(), gM = moldura(), gP = planta(), gB = new T.BoxGeometry(2.36, .11, .3), gL = new T.CylinderGeometry(.13, .15, .035, 32);
  const muestra = window.MUESTRAS?.voces.narrador.ondas.ninguno || Array.from({length: 120}, (_, i) => Math.abs(Math.sin(i * .37) * Math.sin(i * .11)));
  const nichos = ORDEN.map((p, i) => {
    const c = PIGMENTO[p], g = new T.Group();
    const dentro = new T.MeshStandardMaterial({color: c.muro, roughness: .88, emissive: c.muro, emissiveIntensity: 0});
    const borde = new T.MeshPhysicalMaterial({color: '#1c160d', roughness: .3, clearcoat: 1, clearcoatRoughness: .2, envMap: env, envMapIntensity: .3, side: T.DoubleSide});
    const lampara = new T.MeshBasicMaterial({color: c.lampara, toneMapped: false});
    const ap = new T.Mesh(gA, dentro), suelo = new T.Mesh(gP, dentro), arco = new T.Mesh(gM, borde), repisa = new T.Mesh(gB, borde), lam = new T.Mesh(gL, lampara);
    ap.receiveShadow = suelo.receiveShadow = true; repisa.position.set(0, -.056, .03); lam.position.set(0, ALTA - .16, -.14); lam.rotation.x = -.2;
    const pieza = ESCULTURAS[i]({env, muestra}); pieza.g.position.z = pieza.z ?? -.3; pieza.g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const mates = new Set(); pieza.g.traverse(o => { if (o.isMesh) mates.add(o.material); });
    const eje = new T.Group(); eje.add(pieza.g);
    g.add(ap, suelo, arco, repisa, lam, eje); escena.add(g);
    return {g, c, dentro, borde, lampara, colorL: new T.Color(c.lampara), brillo: new T.Color(c.brillo), pieza, eje, mates: [...mates], luz: 0, abre: 0, seg: 0, giro: 0, vg: 0};
  });

  const html = monta_html(sec), {ordenes} = html;
  escenario.prepend(lienzo);

  let W = 1, H = 1, alto = 0, S = 2.75, vertical = false, visible = false, raf = 0, t = 0, antes = 0;
  let pos = 0, vel = 0, abierta = -1, ab = 0, centro = -1, encima = -1, foco = -1, anclaAbierta = 0, px = 0, py = 0, rx = 0, ry = 0, recien = 0;
  const cuadroA = {alto: 1, cx: .5, cy: .5, ya: 1.65}, cuadroB = {...cuadroA}, V = new T.Vector3();

  function talla() {
    W = escenario.clientWidth; H = escenario.clientHeight; if (!W || !H) return;
    const a = W / H; vertical = a < .9; alto = sec.offsetHeight - H;
    if (vertical) {
      Object.assign(cuadroA, {alto: Math.max(2.8 / a, ALTA / .56), cx: .485, cy: .435, ya: 1.65});
      Object.assign(cuadroB, {alto: Math.max(2.75 / (H < 760 ? .4 : .47), 2.1 / a), cx: .5, cy: H < 760 ? .24 : .27, ya: 1.45});
    } else {
      Object.assign(cuadroA, {alto: ALTA / .575, cx: .5, cy: .475, ya: 1.65});
      Object.assign(cuadroB, {alto: Math.max(3.1, 4.3 / a), cx: .28, cy: .5, ya: 1.5});
    }
    const ancho = cuadroA.alto * a; S = vertical ? limita(1 + ancho / 2 - .15, 2.25, 3.2) : limita(ancho / 3.15, 2.5, 3.7);
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, W < 700 ? 1.75 : 1.5)); gl.setSize(W, H, false); cam.aspect = a;
    if (raf === 0) cuadro(performance.now(), true);
  }
  const arriba = () => sec.getBoundingClientRect().top + scrollY;
  const avance = () => limita((scrollY - arriba()) / alto) * (N - 1);
  const donde = i => arriba() + limita(i, 0, N - 1) / (N - 1) * alto;

  /* El recorrido siempre es el scroll de la página: arrastre, flechas y foco solo lo mueven. */
  let guia = null;
  const lleva = i => { guia = {de: scrollY, a: donde(i), t: 0, dura: .55 + .12 * Math.min(4, Math.abs(donde(i) - scrollY) / alto * 5)}; pide(); };
  const suelta = () => { guia = null; };
  const elige = i => {
    if (abierta === i) return;
    if (abierta >= 0) cierra(false);
    abierta = i; anclaAbierta = i; nichos[i].seg = 0; nichos[i].vg = 0; recien = t; sec.dataset.abierta = i;
    ordenes[i].f.classList.add('abierta'); ordenes[i].b.setAttribute('aria-expanded', 'true'); lleva(i);
  };
  let mudo = false; // devolver el foco no debe mover la página
  function cierra(enfoca = true) {
    if (abierta < 0) return; const o = ordenes[abierta]; abierta = -1; delete sec.dataset.abierta;
    const tenia = o.f.contains(document.activeElement) || document.activeElement === document.body; o.f.classList.remove('abierta'); o.b.setAttribute('aria-expanded', 'false');
    if (enfoca && tenia) { mudo = true; o.b.focus({preventScroll: true}); mudo = false; }
  }
  const corta = new AbortController(), op = {signal: corta.signal}, pas = {signal: corta.signal, passive: true};
  const vecina = d => { const i = limita((abierta >= 0 ? abierta : Math.round(guia ? (guia.a - arriba()) / alto * (N - 1) : pos)) + d, 0, N - 1); abierta >= 0 ? elige(i) : lleva(i); return i; };
  html.antes.addEventListener('click', () => vecina(-1), op); html.luego.addEventListener('click', () => vecina(1), op);
  ordenes.forEach((o, i) => {
    o.b.addEventListener('click', () => { if (camino > 7) return; abierta === i ? cierra() : elige(i); }, op);
    o.vuelve.addEventListener('click', () => cierra(), op);
    o.b.addEventListener('focus', () => { if (mudo || !o.b.matches(':focus-visible')) return; foco = i; if (abierta >= 0 && abierta !== i) cierra(false); lleva(i); }, op);
    o.b.addEventListener('blur', () => { if (foco === i) foco = -1; }, op);
    o.b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') encima = i; }, op);
    o.b.addEventListener('pointerleave', () => { if (encima === i) encima = -1; }, op);
  });
  sec.addEventListener('keydown', e => {
    if (e.key === 'Escape' && abierta >= 0) { e.preventDefault(); cierra(); return; }
    const d = {ArrowRight: 1, ArrowLeft: -1}[e.key], fin = {Home: -N, End: N}[e.key];
    if (!(d || fin) || e.target.tagName === 'CODE' || e.metaKey || e.altKey || e.ctrlKey) return;
    e.preventDefault(); const i = vecina(d || fin); if (!e.target.closest('.mandos')) ordenes[i].b.focus({preventScroll: true});
  }, op);
  addEventListener('keydown', e => { if (e.key === 'Escape' && abierta >= 0 && !sec.contains(document.activeElement)) cierra(); }, op);
  for (const ev of ['wheel', 'touchstart']) addEventListener(ev, suelta, pas);
  // En vertical solo cabe una hornacina: si la página se para entre dos, encaja en la más cercana.
  let parada = 0, dedos = 0;
  const encaja = () => {
    if (!vertical || dedos || agarre || guia || abierta >= 0 || !visible) return;
    const a = (scrollY - arriba()) / alto * (N - 1), i = Math.round(a); if (a <= 0 || a >= N - 1 || Math.abs(a - i) * alto / (N - 1) < 2) return;
    lleva(i);
  };
  const espera = () => { clearTimeout(parada); parada = setTimeout(encaja, 170); };
  addEventListener('scroll', () => { if (!guia) espera(); }, pas);
  addEventListener('touchstart', e => { dedos = e.touches.length; clearTimeout(parada); }, pas);
  for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, e => { dedos = e.touches.length; if (!dedos) espera(); }, pas);
  corta.signal.addEventListener('abort', () => clearTimeout(parada));

  // Arrastre horizontal: en la pared la recorre; dentro de una hornacina gira la escultura.
  let agarre = null, camino = 0;
  escenario.addEventListener('pointerdown', e => { if (e.button) return; camino = 0; if (e.target.closest('code,.copia,.vuelve,.mandos')) return; agarre = {x: e.clientX, y: scrollY, v: 0, ult: e.clientX, tm: e.timeStamp, id: e.pointerId}; }, op);
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || agarre) { px = e.clientX / innerWidth * 2 - 1; py = 1 - e.clientY / innerHeight * 2; }
    if (!agarre || agarre.id !== e.pointerId) return;
    const d = e.clientX - agarre.x; camino = Math.max(camino, Math.abs(d)); if (camino <= 7) return;
    if (!agarre.va) { agarre.va = true; suelta(); agarre.y = scrollY; agarre.x = e.clientX; escenario.setPointerCapture(e.pointerId); sec.classList.add('arrastra'); }
    const dt = Math.max(1, e.timeStamp - agarre.tm), paso = e.clientX - agarre.ult; agarre.v = mezcla(agarre.v, paso / dt, .5); agarre.ult = e.clientX; agarre.tm = e.timeStamp;
    if (abierta >= 0) { const n = nichos[abierta]; n.giro += paso / W * 5; n.vg = agarre.v * 1000 / W * 4; }
    else { const p = cam.projectionMatrix.elements[0] / cam.position.z * W / 2 * S; scrollTo({top: limita(agarre.y - (e.clientX - agarre.x) / p / (N - 1) * alto, donde(0), donde(N - 1)), behavior: 'instant'}); }
  }, pas);
  const deja = e => {
    if (!agarre || agarre.id !== e.pointerId) return; const a = agarre; agarre = null; sec.classList.remove('arrastra');
    if (a.va && abierta < 0) lleva(Math.round(avance() - limita(a.v * 1.1, -1, 1) * (e.timeStamp - a.tm < 90 ? 1 : 0)));
  };
  addEventListener('pointerup', deja, op); addEventListener('pointercancel', deja, op);
  escenario.addEventListener('click', e => { if (camino > 7) { e.preventDefault(); e.stopPropagation(); } }, {capture: true, signal: corta.signal});
  escenario.addEventListener('dragstart', e => e.preventDefault(), op);

  function cuadro(ms, suelto) {
    raf = 0; const dt = suelto ? 0 : Math.min((ms - antes) / 1000 || .016, .05); antes = ms; t += dt;
    if (guia && dt) { guia.t += dt / guia.dura; const e = 1 - (1 - limita(guia.t)) ** 3; scrollTo({top: mezcla(guia.de, guia.a, e), behavior: 'instant'}); if (guia.t >= 1) guia = null; }
    const meta = avance(), prev = pos; pos = suelto && !t ? meta : acerca(pos, meta, agarre ? 16 : 7, dt); vel = acerca(vel, dt ? (pos - prev) / dt : 0, 6, dt);
    if (abierta >= 0 && !guia && Math.abs(meta - anclaAbierta) > .42) cierra();
    ab = acerca(ab, abierta >= 0 ? 1 : 0, abierta >= 0 ? 3.4 : 4.6, dt); const e = suave(ab);
    rx = acerca(rx, px, 3, dt); ry = acerca(ry, py, 3, dt);

    // la pared se separa para dejar sitio al texto de la orden abierta
    const ejeX = i => i * S + limita((i - anclaAbierta) * 2, -1, 1) * e * (vertical ? 1 : 2.2);
    const q = {}; for (const k in cuadroA) q[k] = mezcla(cuadroA[k], cuadroB[k], e);
    const x = mezcla(pos * S, anclaAbierta * S, e), z = q.alto / 2 / Math.tan(T.MathUtils.degToRad(FOV / 2));
    cam.position.set(x + rx * mezcla(.28, .16, e) - limita(vel, -3, 3) * .1 * (1 - e), q.ya + ry * .07, z); cam.lookAt(x, q.ya, -.4);
    cam.setViewOffset(W, H, (.5 - q.cx) * W, (.5 - q.cy) * H, W, H); cam.updateMatrixWorld();
    sol.position.set(x - 3, 5, 5.5); sol.target.position.set(x, 1.4, 0); uPared.uT.value = t;

    const c = abierta >= 0 ? abierta : Math.round(pos);
    nichos.forEach((n, i) => {
      const d = i - pos, aqui = i === abierta;
      let l = suave(1 - (Math.abs(d) - .12) / 1.32); if (abierta >= 0) l = aqui ? 1 : 0; else if (encima === i || foco === i) l = Math.max(l, .8);
      n.luz = suelto ? l : acerca(n.luz, l, l > n.luz ? 4.5 : 6, dt); n.abre = acerca(n.abre, aqui ? 1 : 0, 3.4, dt); if (aqui) n.seg += dt;
      n.g.position.x = uPared.uX.value[i] = ejeX(i); n.g.visible = Math.abs(n.g.position.x - x) < q.alto * W / H + 2;
      uPared.uLuz.value[i].set(n.brillo.r, n.brillo.g, n.brillo.b).multiplyScalar(n.luz * n.c.fuerza);
      n.dentro.emissiveIntensity = .015 + n.luz * .13; n.lampara.color.copy(n.colorL).multiplyScalar(.12 + n.luz * 1.1); n.borde.envMapIntensity = .12 + n.luz * .4;
      for (const m of n.mates) { m.envMapIntensity = .1 + n.luz * .62; if (m.userData.u) { m.userData.u.uT.value = t; } }
      if (!n.g.visible) return;
      // al pasar por delante la escultura acompaña a la cámara; al entrar da una vuelta entera y luego se gira a mano
      if (!(agarre?.va && aqui)) { n.giro += n.vg * dt; n.vg *= Math.exp(-dt * 2.6); if (!aqui) n.giro = acerca(n.giro, 0, 4, dt); }
      const v0 = aqui ? suave(limita(n.seg / 2.1)) * Math.PI * 2 : 0;
      const an = -limita(d, -1.6, 1.6) * .42 * (n.pieza.ancha ? .35 : 1) + rx * .16 + v0 + n.giro + Math.sin(t * .5 + i) * .05;
      n.eje.rotation.y = an; n.eje.position.z = Math.abs(Math.sin(an)) * (n.pieza.ancha ? .5 : .14); // al girar sale un poco para no rozar el fondo
      n.pieza.paso(t, dt, n.luz, aqui, n.seg);
    });
    focos.forEach((l, k) => {
      const i = [k, k + 3].reduce((a, b) => nichos[a].luz >= nichos[b].luz ? a : b), n = nichos[i], gx = n.g.position.x;
      l.color.copy(n.colorL); l.intensity = 30 * n.luz * n.c.fuerza; l.position.set(gx, ALTA - .22, -.02); l.target.position.set(gx, .5, -.42); l.shadow.needsUpdate = n.luz > .02 && n.g.visible;
    });

    // los textos van pegados a su hornacina, en HTML
    ordenes.forEach((o, i) => {
      if (i === abierta) return;
      const gx = nichos[i].g.position.x, y = (a, b) => { V.set(gx + a, b, .05).project(cam); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; };
      const [x0] = y(-R, 0), [x1, y1] = y(R, 0), [, y0] = y(0, ALTA), s = o.f.style;
      s.setProperty('--x', x0.toFixed(1) + 'px'); s.setProperty('--y', y0.toFixed(1) + 'px'); s.setProperty('--w', (x1 - x0).toFixed(1) + 'px'); s.setProperty('--h', (y1 - y0).toFixed(1) + 'px');
      s.setProperty('--tx', vertical ? ((W - x0 - x1) / 2).toFixed(1) + 'px' : '0px'); // en el móvil el texto no se sale con su hornacina
    });
    if (c !== centro) { ordenes[centro]?.f.classList.remove('centro'); centro = c; ordenes[c].f.classList.add('centro'); html.antes.setAttribute('aria-disabled', c === 0); html.luego.setAttribute('aria-disabled', c === N - 1); }
    gl.render(escena, cam);
    if (visible) pide();
  }
  function pide() { if (!raf && visible) raf = requestAnimationFrame(cuadro); }

  const ro = new ResizeObserver(talla), io = new IntersectionObserver(([x]) => { visible = x.isIntersecting && !document.hidden; dentroV = x.isIntersecting; antes = performance.now(); pide(); });
  let dentroV = false;
  document.addEventListener('visibilitychange', () => { visible = dentroV && !document.hidden; antes = performance.now(); pide(); }, op);
  let quitada = false;
  function quita() {
    if (quitada) return; quitada = true;
    visible = false; cancelAnimationFrame(raf); raf = 0; corta.abort(); ro.disconnect(); io.disconnect(); sec.removeAttribute('data-lista'); delete sec.dataset.abierta;
    html.deshace(); lienzo.remove();
    escena.traverse(o => { o.geometry?.dispose(); if (o.material) o.material.dispose(); o.shadow?.dispose?.(); }); env.dispose(); gl.dispose(); gl.forceContextLoss();
  }
  lienzo.addEventListener('webglcontextlost', () => { if (!quitada) { quita(); falla(); } });
  talla(); try { await gl.compileAsync(escena, cam); } catch {}
  if (quitada) return null;
  talla(); ro.observe(escenario); io.observe(escenario); sec.setAttribute('data-lista', '');
  return {quita};
}
