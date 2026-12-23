// Una cabeza que no es de nadie: 80 láminas lacadas. La mandíbula y los labios siguen el audio real,
// la onda sale de la boca y viaja lámina a lámina, y cada efecto deforma la escultura a su manera.
import * as T from 'three';
import {monta, acerca, limita, suave, mezcla, quieto, sombra} from './base.js';

const L = 80, ARRIBA = 1.4, ABAJO = -1.74, PASO = (ARRIBA - ABAJO) / (L - 1), M = 52, EJE = -.1;
const curva = s => { const p = s.split(' ').map(q => q.split(':').map(Number)); return y => {
  let i = 1; while (i < p.length - 1 && p[i][0] > y) i++;
  const a = p[i - 1], b = p[i], z = p[i - 2] || a, d = p[i + 1] || b, h = b[0] - a[0], t = limita((y - a[0]) / h);
  const m0 = (b[1] - z[1]) / (b[0] - z[0]) * h, m1 = (d[1] - a[1]) / (d[0] - a[0]) * h, t2 = t * t, t3 = t2 * t;
  return a[1] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + m1 * (t3 - t2); }; };
// altura:valor. «cara» es el perfil del eje; «mejilla», lo que queda a los lados de nariz, labios y mentón.
const VOCES = {
  narrador: {
    cara: curva('1.4:-.02 1.32:.3 1.18:.53 .98:.7 .72:.8 .52:.85 .4:.875 .31:.83 .22:.775 .1:.86 -.02:.97 -.12:1.075 -.18:1.1 -.23:1.03 -.27:.86 -.315:.85 -.37:.945 -.41:.915 -.447:.775 -.49:.915 -.535:.865 -.61:.74 -.69:.85 -.77:.89 -.84:.83 -.89:.62 -.93:.38 -1:.25 -1.2:.22 -1.45:.27 -1.6:.38 -1.74:.56'),
    nuca: curva('1.4:-.2 1.32:-.52 1.18:-.76 .9:-.99 .55:-1.09 .2:-1.05 -.1:-.9 -.35:-.66 -.55:-.5 -.8:-.45 -1.1:-.49 -1.4:-.57 -1.6:-.72 -1.74:-.9'),
    ancho: curva('1.4:.12 1.32:.34 1.18:.5 .95:.63 .65:.71 .35:.72 .05:.69 -.25:.63 -.5:.54 -.7:.44 -.86:.3 -.95:.3 -1.15:.33 -1.45:.35 -1.6:.52 -1.74:.82'), mono: 0},
  lucia: {
    cara: curva('1.4:-.08 1.32:.24 1.18:.5 .98:.68 .72:.79 .52:.82 .4:.825 .31:.8 .22:.76 .1:.825 -.02:.9 -.11:.975 -.17:1 -.22:.94 -.265:.825 -.31:.83 -.37:.94 -.41:.905 -.447:.765 -.49:.925 -.54:.85 -.61:.72 -.68:.805 -.75:.825 -.81:.75 -.86:.55 -.9:.34 -.98:.2 -1.2:.16 -1.45:.2 -1.6:.29 -1.74:.44'),
    nuca: curva('1.4:-.3 1.32:-.6 1.18:-.84 .9:-1.02 .55:-1.05 .2:-.98 -.1:-.82 -.35:-.58 -.55:-.42 -.8:-.34 -1.1:-.35 -1.4:-.42 -1.6:-.56 -1.74:-.74'),
    ancho: curva('1.4:.12 1.32:.34 1.18:.52 .95:.65 .65:.7 .35:.69 .05:.65 -.25:.58 -.5:.48 -.7:.36 -.86:.22 -.95:.22 -1.15:.24 -1.45:.26 -1.6:.4 -1.74:.64'), mono: 1},
};
const mejilla = curva('1.4:-.02 1.18:.53 .72:.77 .4:.79 .2:.69 0:.74 -.2:.77 -.45:.74 -.65:.71 -.78:.73 -.89:.55 -1:.24 -1.74:.56');
const campana = (v, c, s) => Math.exp(-(((v - c) / s) ** 2));

// Contorno de la mitad derecha de una lámina: [x, z, oclusión]. La mitad izquierda es su espejo.
function contorno(v, y) {
  const w = v.ancho(y), f = v.cara(y), b = v.nuca(y), fb = y > -.93 ? Math.min(mejilla(y), f) : f, c = (fb + b) / 2, d = (fb - b) / 2;
  const fino = y > .25 || y < -.28 ? (y < -.28 && y > -.62 ? .17 : .24) : mezcla(.075, .13, limita((-y - .1) / .14)), p = [];
  for (let i = 0; i < M; i++) {
    const a = Math.PI * (i / (M - 1)) ** 1.18, s = Math.sin(a), k = Math.cos(a), e = k > 0 ? .9 : .96;
    let x = w * Math.max(0, s) ** e * .9, z = c + Math.sign(k) * Math.abs(k) ** e * d, ao = 1;
    if (k > 0) z += (f - fb) * campana(x, 0, fino);
    const r = Math.hypot((z - EJE + .02) / .15, (y - .0) / .25); // oreja: un aro en relieve
    x += .13 * campana(r, 1, .28) - .05 * campana(r, .1, .55);
    ao -= .55 * campana(r, .25, .45) - .25 * campana(r, 1, .25);
    const ojo = campana(y, .17, .075) * campana(z, fb - .14, .1); x -= .055 * ojo; ao -= .34 * ojo;
    ao -= .4 * campana(y, -.445, .025) * limita((z - .5) * 3) + .28 * campana(y, -.98, .09) * limita(z + .2);
    p.push([i === 0 || i === M - 1 ? 0 : x, z, ao]);
  }
  return p;
}
// Moño de lucia: un disco más, por detrás. En narrador mide cero y queda escondido dentro de la cabeza.
const disco = (v, y) => { const r = v.mono * Math.sqrt(Math.max(0, .37 ** 2 - (y - .42) ** 2)), p = []; for (let i = 0; i < M; i++) { const a = Math.PI * i / (M - 1); p.push([i === 0 || i === M - 1 ? 0 : r * Math.sin(a), (r ? -1.17 : EJE) + r * Math.cos(a), .92]); } return p; };

// Extruye un contorno con bisel. La topología es idéntica para las dos voces, así se funden vértice a vértice.
function prisma(media, y, h, sal) {
  const n = 2 * M - 2, p = [];
  for (let i = 0; i < n; i++) { const q = media[i < M ? i : n - i]; p.push([i < M ? q[0] : -q[0], q[1], q[2]]); }
  const nor = p.map((_, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz); return l > 1e-6 ? [-tz / l, tx / l] : [0, i < M / 2 ? 1 : -1]; });
  const r = Math.min(.011, h * .7), aros = [[r, -h, .25, -.97], [r * .28, -h + r * .28, .72, -.7], [0, -h + r, 1, 0], [0, h - r, 1, 0], [r * .28, h - r * .28, .72, .7], [r, h, .25, .97], [r, h, 0, 1], [r, -h, 0, -1]];
  const base = sal.pos.length / 3, plano = p.every(q => Math.abs(q[0]) < 1e-4);
  aros.forEach(([ins, dy, nh, ny], k) => p.forEach((q, i) => {
    const hay = !plano && (Math.abs(q[0]) > 1e-4 || i % (M - 1) === 0), m = hay ? ins : 0;
    sal.pos.push(q[0] - nor[i][0] * m, y + dy, q[1] - nor[i][1] * m);
    const u = Math.hypot(nh, ny); sal.nor.push(nor[i][0] * nh / u, ny / u, nor[i][1] * nh / u);
    sal.ao.push(q[2] * (k > 5 ? .5 : k === 0 ? .7 : 1));
  }));
  for (let k = 0; k < 5; k++) for (let i = 0; i < n; i++) { const a = base + k * n + i, b = base + k * n + (i + 1) % n; sal.idx.push(a, b, a + n, b, b + n, a + n); }
  for (let i = 0; i < M - 1; i++) for (const [k, s] of [[6, 1], [7, -1]]) {
    const o = base + k * n, a = o + i, b = o + i + 1, c = o + (n - i - 1) % n, d = o + (n - i) % n;
    s > 0 ? sal.idx.push(a, b, c, a, c, d) : sal.idx.push(a, c, b, a, d, c);
  }
}
function esculpe() {
  const g = new T.BufferGeometry(), sal = {};
  const lam = [], alt = [];
  for (const [k, v] of Object.entries(VOCES)) {
    const s = sal[k] = {pos: [], nor: [], ao: [], idx: []};
    for (let i = 0; i < L; i++) {
      const y = ARRIBA - i * PASO, h = PASO * .34;
      prisma(contorno(v, y), y, h, s); prisma(disco(v, y), y, h, s);
      if (k === 'narrador') while (lam.length < s.pos.length / 3) { lam.push(i); alt.push(y); }
    }
  }
  const at = (n, d, k) => g.setAttribute(n, new T.Float32BufferAttribute(d, k));
  at('position', sal.narrador.pos, 3); at('normal', sal.narrador.nor, 3); at('aPosB', sal.lucia.pos, 3); at('aNorB', sal.lucia.nor, 3);
  at('aAo', sal.narrador.ao, 1); at('aLam', lam, 1); at('aY', alt, 1); g.setIndex(sal.narrador.idx);
  return g;
}

// Todo el movimiento ocurre en el vértice: un solo dibujo para las 80 láminas.
function laca(u, opacidad = 1) {
  const m = new T.MeshPhysicalMaterial({roughness: .32, metalness: .18, clearcoat: 1, clearcoatRoughness: .14, transparent: opacidad < 1, opacity: opacidad, depthWrite: opacidad === 1});
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = `attribute vec3 aPosB, aNorB; attribute float aAo, aLam, aY;
      uniform vec4 uA[${L}], uB[${L}]; uniform vec3 uBoca; varying float vAo, vLuz;
      uniform vec4 uW[${L}], uV; uniform mat4 uInv;
      mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
      mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
      mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
      vec2 gira(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
      float g(float v, float s){ return exp(-v * v / (s * s)); }\n` + s.vertexShader
      .replace('#include <beginnormal_vertex>', `int i = int(aLam + .5); vec4 A = uA[i], B = uB[i];
        vec3 objectNormal = normalize(mix(normal, aNorB, A.x)); objectNormal.xz = gira(objectNormal.xz, A.y);
        // viaje: q va de 0 (en la cabeza) a 1 (barra de la onda); a medio camino la lámina gira sobre sí
        vec4 V = uW[i]; float qv = V.x, e = qv * qv * (3. - 2. * qv), vuelo = sin(3.14159 * qv);
        mat3 R = ry(uV.z * (1. - e) + vuelo * sin(aLam * .21) * 1.2) * rz(e * 1.5708) * rx(vuelo * (1.1 + sin(aLam * .13)));
        if (qv > 0.) objectNormal = normalize(mix(objectNormal, mat3(uInv) * (R * objectNormal), smoothstep(0., .12, qv)));`)
      .replace('#include <begin_vertex>', `vec3 p = mix(position, aPosB, A.x);
        p.y = aY + (p.y - aY) * B.w;
        float labio = g(aY + .45, .09) * smoothstep(.55, .85, p.z);
        p.z += uBoca.y * .075 * labio; p.x *= 1. - uBoca.y * .2 * labio + uBoca.z * .14 * labio;
        // mandíbula: gira desde la oreja; la nuca no se mueve
        float peso = smoothstep(-.43, -.465, aY) * (1. - smoothstep(-.9, -1.04, aY)) * smoothstep(-.3, .6, p.z);
        float ang = uBoca.x * peso; vec2 q = vec2(p.z - ${EJE}, p.y - .05);
        p.z = ${EJE} + q.x * cos(ang) + q.y * sin(ang); p.y = .05 + q.y * cos(ang) - q.x * sin(ang);
        p.y += uBoca.x * .2 * g(aY + .37, .07) * smoothstep(.5, .85, p.z);
        p.x *= A.z; p.z = ${EJE} + (p.z - ${EJE}) * A.z; p.xz = gira(p.xz - vec2(0., ${EJE}), A.y) + vec2(0., ${EJE});
        p += vec3(B.x, A.w, B.y);
        if (qv > 0.) {
          vec3 o = vec3(p.x * mix(1., V.w, e), (p.y - aY - A.w) * mix(1., uV.x, e), (p.z - ${EJE}) * mix(1., uV.y, e));
          vec3 c0 = (modelMatrix * vec4(0., aY + A.w, ${EJE}, 1.)).xyz;
          vec3 c = mix(c0, vec3(V.y, V.z, 0.), e) + vuelo * vec3(sin(aLam * .19) * uV.w, 0., .5 + cos(aLam * .19) * 1.1);
          p = mix(p, (uInv * vec4(c + R * o, 1.)).xyz, smoothstep(0., .12, qv));
        }
        vec3 transformed = p; vAo = mix(aAo, 1., e * .75); vLuz = B.z;`);
    s.fragmentShader = 'uniform vec3 uViva; varying float vAo, vLuz;\n' + s.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, uViva, clamp(vLuz, 0., 1.)) * vAo * vAo;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uViva * clamp(vLuz, 0., 1.) * .22 * vAo;');
  };
  return m;
}
// Estudio propio: ventana grande arriba a la izquierda, tira de contra a la derecha y rebote cálido abajo.
function estudio(render) {
  const s = new T.Scene(); s.background = new T.Color('#4a423c');
  const caja = (w, h, x, y, z, c, f) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(c).multiplyScalar(f), side: T.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  caja(5, 5, -5, 4, 3, '#fff8ee', 4.2); caja(.9, 9, 5.5, 1, -2, '#ffffff', 5); caja(.5, 8, -6, 0, -3, '#dfe4ff', 3); caja(7, 3, 0, 7, -1, '#ffffff', 2); caja(10, 4, 0, -6, 2, '#ffd9a0', .9); caja(3, 6, 3, 0, 7, '#fff', .55);
  const pm = new T.PMREMGenerator(render), t = pm.fromScene(s, .02).texture; pm.dispose(); return t;
}

const COLOR = {narrador: {laca: new T.Color('#3a28c8'), viva: new T.Color('#f4eaff')}, lucia: {laca: new T.Color('#b4230c'), viva: new T.Color('#ffd23a')}};
const lienzo = document.getElementById('cabeza');
const escultura = lienzo && window.vozAhora && monta(lienzo, {fov: 22, crea({escena, camara, render, puntero}) {
  escena.environment = estudio(render); escena.environmentIntensity = .95;
  const luz = new T.DirectionalLight('#fff4e0', 1.5); luz.position.set(-4, 3, 4); escena.add(luz);
  const geo = esculpe(), viva = {value: COLOR.narrador.viva.clone()};
  const juego = () => ({uA: {value: Array.from({length: L}, () => new T.Vector4(0, 0, 1, 0))}, uB: {value: Array.from({length: L}, () => new T.Vector4(0, 0, 0, 1))}, uBoca: {value: new T.Vector3()}, uViva: viva, uW: {value: Array.from({length: L}, () => new T.Vector4())}, uV: {value: new T.Vector4(1, 1, 0, 1)}, uInv: {value: new T.Matrix4()}});
  const radio = Object.fromEntries(Object.keys(VOCES).map(k => [k, Array.from({length: L}, (_, i) => Math.max(.1, ...contorno(VOCES[k], ARRIBA - i * PASO).map(q => q[0])))]));
  // El viaje acaba en el hueco .destino de la sección siguiente: se mide en píxeles y se pasa al plano z = 0.
  const caja = document.querySelector('.cabeza'), meta_ = document.querySelector('.destino'), que = document.querySelector('.que');
  const onda = {x0: 0, ancho: 1, y: 0, alto: 1, desde: 0, hasta: 1}, V3 = new T.Vector3();
  let viaje = 0;
  const todo = new T.Group(), eje = new T.Group(); todo.add(eje); escena.add(todo);
  const piel = [1, .3, .16].map((o, k) => { const u = juego(), mat = laca(u, o), m = new T.Mesh(geo, mat); m.frustumCulled = false; m.visible = !k; m.renderOrder = -k; eje.add(m); return {u, mat, m}; });
  // Peana: varilla de acero, disco y sombra de contacto.
  const acero = new T.MeshStandardMaterial({color: '#cfc8bd', metalness: 1, roughness: .28});
  const varilla = new T.Mesh(new T.CylinderGeometry(.028, .028, 1.75, 20), acero); varilla.position.set(0, -1.08, EJE);
  const peana = new T.Mesh(new T.LatheGeometry([[0, 0], [.6, 0], [.62, .02], [.62, .09], [.6, .11], [0, .11]].map(p => new T.Vector2(...p)), 72), new T.MeshPhysicalMaterial({color: '#17120c', roughness: .25, clearcoat: 1})); peana.position.set(0, -2.02, EJE);
  const suelo = sombra(T, 2.8, 2.8, '#3b1d00', .5); suelo.rotation.x = -Math.PI / 2; suelo.position.set(0, -2.025, EJE);
  todo.add(varilla, peana, suelo);

  const P = Array.from({length: L}, () => 0), N = new Float32Array(L), ef = {podcast: 0, radio: 0, telefono: 0, sala: 0, eco: 0, grave: 0, agudo: 0};
  let voz = 'narrador', vel = 0, abre = 0, red = 0, sil = 0, habla = 0, gx = 0, gy = 0, arrastre = 0, iner = 0, golpe = -9, golpeY = -.45, reloj = 0, cola = 0, entra = 0;
  // Arrastrar la gira, con inercia; tocarla lanza una onda desde el punto tocado.
  let desde = null, camino = 0;
  caja.addEventListener('pointerdown', e => { desde = e.clientX; camino = 0; caja.setPointerCapture(e.pointerId); });
  caja.addEventListener('pointermove', e => { if (desde === null) return; const d = (e.clientX - desde) / caja.clientWidth * 3.2; desde = e.clientX; camino += Math.abs(d); arrastre += d; iner = d * 30; });
  const suelta = e => { if (desde === null) return; desde = null; if (camino < .05 && e.type === 'pointerup') { const r = caja.getBoundingClientRect(); golpe = reloj; golpeY = mezcla(1.6, -2, (e.clientY - r.top) / r.height); } };
  caja.addEventListener('pointerup', suelta); caja.addEventListener('pointercancel', suelta);
  document.querySelector('.ajustes')?.addEventListener('click', e => { if (e.target.closest('button')) { golpe = reloj; golpeY = -.45; } });
  const progreso = () => quieto.matches || !meta_?.offsetHeight ? 0 : limita((scrollY - onda.desde) / (onda.hasta - onda.desde));
  // Se activa solo si la escena arranca y se permite el movimiento: sin esto la sección va completa y sin hueco.
  const activa = () => document.body.toggleAttribute('data-viaje', !quieto.matches);
  activa(); quieto.addEventListener('change', activa);

  const paso = (dt, t) => {
    reloj = t; const a = window.vozAhora(0), calma = quieto.matches;
    voz = a.voz; const meta = voz === 'lucia' ? 1 : 0;
    entra = Math.min(1, entra + dt / 1.5);
    habla = acerca(habla, a.suena ? 1 : 0, 6, dt); cola = Math.max(a.nivel, cola * Math.exp(-dt * 1.6));
    for (const k in ef) ef[k] = acerca(ef[k], a.ef === k ? 1 : 0, 5, dt);
    // La boca tiene peso: muelle corto, con un pelín de rebote.
    const obj = a.abre * .25 * (1 - a.silbo * .7); vel += ((obj - abre) * 620 - vel * 34) * Math.min(dt, .033); abre = limita(abre + vel * Math.min(dt, .033), 0, .27);
    red = acerca(red, a.redondo, 16, dt); sil = acerca(sil, a.silbo, 20, dt);
    gx = acerca(gx, puntero.x, 2.6, dt); gy = acerca(gy, puntero.y, 2.6, dt);
    if (desde === null) { iner *= Math.exp(-dt * 3); arrastre += iner * dt; arrastre = acerca(arrastre, 0, .9, dt); }
    const respira = calma ? 0 : Math.sin(t * 1.35) * (1 - habla);
    eje.rotation.set(-gy * .07 + a.nivel * .025 + ef.grave * .09 - ef.agudo * .1 + respira * .008, 0, Math.sin(t * 1.9) * .018 * habla + respira * .006);
    todo.rotation.y = -1.3 + gx * .3 + arrastre + (calma ? 0 : Math.sin(t * .42) * .05);
    viva.value.lerp(COLOR[voz].viva, 1 - Math.exp(-4 * dt));
    piel[0].mat.color.lerp(COLOR[voz].laca, 1 - Math.exp(-4 * dt)); piel[1].mat.color.copy(piel[0].mat.color); piel[2].mat.color.copy(piel[0].mat.color);
    piel[1].m.visible = piel[2].m.visible = ef.eco > .02;
    piel[1].mat.opacity = .3 * ef.eco * (1 - viaje); piel[2].mat.opacity = .14 * ef.eco * (1 - viaje);

    viaje = acerca(viaje, progreso(), 14, dt || 1);
    if (viaje < .001) viaje = 0;
    que?.style.setProperty('--llega', meta_?.offsetHeight ? suave((viaje - .55) / .45).toFixed(3) : 1);
    const muestra = window.MUESTRAS.voces[voz].ondas[a.ef], W = piel[0].u.uW.value;
    todo.updateMatrixWorld(true);
    for (const p of piel) p.u.uInv.value.copy(p.m.matrixWorld).invert();
    const queda = 1 - suave(viaje * 1.6); varilla.scale.y = Math.max(.001, queda); varilla.position.y = -1.955 + .875 * queda;
    const tic = Math.floor(t * 14);
    for (let i = 0; i < L; i++) {
      const y = ARRIBA - i * PASO, lejos = Math.abs(y + .45), n = window.vozAhora(lejos * .24).nivel;
      N[i] = acerca(N[i], n, 26, dt);
      // Cambio de voz: cada lámina sale, gira y vuelve con la otra cara, escalonada desde arriba.
      if (calma) P[i] = meta; else { const paso_ = dt / .85, esp = Math.abs(meta - P[i]) > .999 ? Math.max(0, 1 - i / L * .35) : 1; P[i] += limita(meta - P[i], -paso_, paso_) * (esp < 1 ? .6 + .4 * esp : 1) * (1 - i / L * .28); }
      const m = suave(P[i]), fuera = Math.sin(Math.PI * m), lado = i % 2 ? 1 : -1;
      const llega = calma ? 0 : 1 - suave(limita(entra * 1.9 - (L - 1 - i) / L * .9)), rebote = llega * (1 + Math.sin(llega * 9) * .12);
      const toque = calma ? 0 : campana(Math.abs(y - golpeY), (t - golpe) * 3.2, .13) * Math.exp(-(t - golpe) * 2.2);
      const reposo = calma ? 0 : (Math.sin(t * 1.5 - lejos * 4.2) * .5 + .5) ** 6 * (1 - habla);
      const ola = N[i] * Math.exp(-lejos * .5);
      let escala = 1 + ola * (.09 - ef.podcast * .05) + toque * .13 + reposo * .018 + respira * .012 * campana(y, -1.6, .35);
      let giro = fuera * lado * (1.1 + i / L * 1.6) + rebote * lado * 1.7, alto = (y + .3) * (fuera * .12 + rebote * .28) + rebote * .5;
      let x = fuera * lado * .34, z = fuera * Math.sin(i * .7) * .22, grueso = 1, brillo = Math.max(0, ola - .2) * .95 + toque * 1.2 + reposo * .16 + fuera * .3;
      // podcast: compacta y pareja, como un compresor
      escala += ef.podcast * (.05 + habla * .03) * campana(y, -.5, .9); alto -= (y + .3) * ef.podcast * .06; grueso += ef.podcast * 1.05;
      // radio: interferencia, láminas que se corren a saltos y una barra de estática que baja
      const azar = Math.sin(i * 91.7 + tic * 47.3) * 43758.5; const r = azar - Math.floor(azar);
      const barra = campana(y, 1.5 - (t * 1.3) % 3.4, .16);
      x += ef.radio * (r > .62 ? (r - .81) * .8 : (r - .31) * .05) * (.6 + habla * .4); z += ef.radio * barra * .2 * lado; brillo += ef.radio * barra * .7;
      // teléfono: solo pasa la banda de en medio
      const banda = campana(y, -.3, .62); escala *= 1 - ef.telefono * .42 * (1 - banda); grueso *= 1 - ef.telefono * .6 * (1 - banda); brillo += ef.telefono * banda * habla * N[i] * .5;
      // sala: las láminas se separan y la cola de reverberación las abre en abanico
      alto += (y + .3) * ef.sala * .12; giro += ef.sala * Math.sin(t * 1.1 - i * .16) * (.2 + cola * .3); z += ef.sala * Math.sin(i * .22 - t * 2.4) * .06; escala += ef.sala * cola * .07 * (.5 + .5 * Math.sin(i * .5 - t * 6));
      // grave: pesa hacia abajo, ondas largas; agudo: se estira y vibra fino
      escala *= 1 + ef.grave * (.17 * limita((.4 - y) / 1.6) - .05 * limita(y)) + ef.grave * N[i] * .09 * Math.sin(i * .22 - t * 7);
      alto -= ef.grave * (y - ABAJO) * .065; grueso += ef.grave * .45;
      alto += ef.agudo * (y - ABAJO) * .055; grueso *= 1 - ef.agudo * .55; escala *= 1 - ef.agudo * .1 * limita(y + .4);
      x += ef.agudo * Math.sin(t * 34 + i * 1.9) * .022 * (.25 + N[i]);
      // Cada lámina se suelta de abajo arriba y va a su sitio en la onda real de la muestra elegida.
      const q = limita((viaje - (1 - i / (L - 1)) * .42) / .58), k0 = Math.floor(i * 1.5), amp = Math.max(muestra[k0] || 0, muestra[k0 + 1] || 0);
      const altoBarra = onda.alto * (.06 + .94 * amp) * (1 + habla * a.nivel * .25 * Math.sin(i * .9 + t * 9));
      W[i].set(q, onda.x0 + onda.ancho * (i + .5) / L, onda.y, altoBarra / (1.8 * mezcla(radio.narrador[i], radio.lucia[i], m)));
      if (q > 0) brillo = mezcla(brillo, a.pos > 0 && i / L <= a.pos ? 0 : brillo * .3, q);
      const boca = [abre, red, sil];
      for (let k = 0; k < 3; k++) {
        if (k && !piel[k].m.visible) continue;
        const u = piel[k].u, nk = k ? window.vozAhora(k * .24 + lejos * .24).nivel : 0;
        u.uA.value[i].set(m, giro, escala + nk * .08, alto);
        u.uB.value[i].set(x, z - ef.eco * k * .5, k ? nk * .7 : brillo, grueso);
        u.uBoca.value.fromArray(boca);
        if (k) u.uW.value[i].copy(W[i]);
        u.uV.value.set(onda.ancho / L * .56 / (PASO * .68), .035, todo.rotation.y, Math.min(1, onda.ancho * .12));
      }
    }
  };
  // El lienzo cubre portada y sección siguiente; la cámara encuadra la cabeza en su caja y el resto es margen.
  paso.talla = (w, h) => {
    const c = caja.getBoundingClientRect(), l = lienzo.getBoundingClientRect(), tg = Math.tan(T.MathUtils.degToRad(11)), d = Math.max(3.95 / 2 / tg, 2.75 / 2 / tg / (c.width / c.height));
    render.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); render.setSize(w, h, false);
    camara.position.set(0, -.28 + d * .07, d); camara.lookAt(0, -.28, 0); camara.aspect = c.width / c.height;
    camara.setViewOffset(c.width, c.height, l.left - c.left, l.top - c.top, w, h); camara.updateMatrixWorld();
    const r = meta_?.getBoundingClientRect(); if (!r?.height) return;
    const mundo = (px, py) => { V3.set((px - l.left) / w * 2 - 1, 1 - (py - l.top) / h * 2, .5).unproject(camara).sub(camara.position); return V3.multiplyScalar(-camara.position.z / V3.z).add(camara.position).clone(); };
    const izq = mundo(r.left, r.top + r.height / 2), der = mundo(r.right, r.top + r.height / 2);
    onda.x0 = izq.x; onda.ancho = der.x - izq.x; onda.y = izq.y; onda.alto = mundo(r.left, r.top).y - izq.y; onda.alto *= 1.7;
    onda.desde = Math.max(30, c.top + scrollY + c.height * .5 - innerHeight * .55); onda.hasta = Math.max(onda.desde + 200, r.top + scrollY + r.height / 2 - innerHeight * .55);
  };
  addEventListener('recoloca', () => { paso.talla(lienzo.clientWidth, lienzo.clientHeight); });
  return paso;
}});
document.fonts?.ready.then(() => dispatchEvent(new Event('recoloca')));
// Con movimiento reducido la escultura no se anima, pero sí refleja la voz y el efecto elegidos.
document.querySelector('.ajustes')?.addEventListener('click', () => { if (quieto.matches) escultura?.refresca(); });
