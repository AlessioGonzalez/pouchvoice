// Las seis esculturas de la pared, hechas con las láminas de la cabeza de la portada. Cada una devuelve su grupo
// y un paso(t, dt, luz, abierta, seg): seg son los segundos desde que se entró en la hornacina.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {acerca, limita, suave, mezcla} from './base.js';
import {ARRIBA, ABAJO, EJE, VOCES, contorno, disco, prisma} from './cabeza.js';

const ANIL = '#4531e2', ROJO = '#b4230c', AMARILLO = '#ffc21a', LILA = '#a98cff', TINTA = '#17120c', PAPEL = '#fff3da';
const tramo = (s, a, b) => suave((s - a) / (b - a));
const O = new T.Object3D(), C = new T.Color();

const laca = (env, color, mas = {}) => new T.MeshPhysicalMaterial({color, envMap: env, roughness: .34, metalness: .12, clearcoat: 1, clearcoatRoughness: .16, ...mas});
// La voz recorre el busto: una ola suave de abajo arriba, en el vértice.
function lacaViva(env, color) {
  const m = laca(env, color, {vertexColors: true}), u = m.userData.u = {uT: {value: 0}, uHabla: {value: 0}};
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = 'uniform float uT, uHabla;\n' + s.vertexShader.replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
    float ola = pow(.5 + .5 * sin(abs(position.y + .45) * 7. - uT * 9.), 3.) * exp(-abs(position.y + .45) * .7); transformed.xz *= 1. + ola * uHabla * .09;`); };
  return m;
}
const geoDe = s => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(s.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(s.nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(s.ao.flatMap(a => [a * a, a * a, a * a]), 3)); g.setIndex(s.idx); return g; };
const nueva = () => ({pos: [], nor: [], ao: [], idx: []});

function busto(quien, L = 46, M = 30) {
  const s = nueva(), v = VOCES[quien], paso = (ARRIBA - ABAJO) / (L - 1);
  for (let i = 0; i < L; i++) { const y = ARRIBA - i * paso, h = paso * .34; prisma(contorno(v, y, M), y, h, s); if (v.mono && Math.abs(y - .42) < .36) prisma(disco(v, y, M), y, h, s); }
  return geoDe(s);
}
// El mismo busto saliendo de su bloque: la nuca y la coronilla aún son losas rectas. Se talla por bandas, de abajo arriba.
const BANDAS = 7;
function bloque(L = 46, M = 36) {
  const a = nueva(), b = nueva(), v = VOCES.narrador, paso = (ARRIBA - ABAJO) / (L - 1), banda = [];
  for (let i = 0; i < L; i++) {
    const y = ARRIBA - i * paso, h = paso * .34, c = contorno(v, y, M), tosco = Math.sin(i * 12.9898) * .035, cima = Math.max(0, 6 - i);
    const losa = c.map((q, j) => {
      const an = Math.PI * (j / (M - 1)) ** 1.18, sx = Math.sin(an), cz = Math.cos(an), r = Math.min((.66 + tosco) / Math.max(sx, 1e-4), (cz > 0 ? .5 : 1.04) / Math.max(Math.abs(cz), 1e-4));
      const w = cima > 1 ? 1 : suave((an / Math.PI - .46) / .1);
      return [j === 0 || j === M - 1 ? 0 : mezcla(q[0], sx * r, w), mezcla(q[1], EJE + cz * r + tosco, w), mezcla(q[2], .95, w)];
    });
    const n = a.pos.length; prisma(losa, y + cima ** 1.5 * .017, h, a); prisma(c, y, h, b);
    for (let k = n; k < a.pos.length; k += 3) banda.push(Math.min(BANDAS - 1, Math.floor((1 - i / L) * BANDAS)));
  }
  const g = geoDe(a), dif = (x, y, k) => { const d = new Float32Array(x.length); for (let i = 0; i < x.length; i++) if (banda[i / 3 | 0] === k) d[i] = y[i] - x[i]; return new T.BufferAttribute(d, 3); };
  g.morphTargetsRelative = true; g.morphAttributes.position = []; g.morphAttributes.normal = [];
  for (let k = 0; k < BANDAS; k++) { g.morphAttributes.position.push(dif(a.pos, b.pos, k)); g.morphAttributes.normal.push(dif(a.nor, b.nor, k)); }
  return g;
}
// Peana torneada con las mismas láminas.
function peana(env, r, h, color = TINTA) {
  const n = Math.max(2, Math.round(h / .075)), p = [[0, 0]], a = h / n;
  for (let i = 0; i < n; i++) p.push([r - .018, i * a], [r, i * a + .012], [r, (i + .72) * a], [r - .018, (i + .8) * a]);
  p.push([r - .03, h], [0, h]);
  return new T.Mesh(new T.LatheGeometry(p.map(q => new T.Vector2(...q)), 64), laca(env, color, {roughness: .28}));
}
const caja = (w, h, d, r = Math.min(w, h, d) * .3) => new RoundedBoxGeometry(w, h, d, 2, r);
function barras(env, n, geo, color, mas) { const m = new T.InstancedMesh(geo, laca(env, '#fff', mas), n); m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, C.set(typeof color === 'function' ? color(i) : color)); return m; }
const pon = (m, i, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => { O.position.set(x, y, z); O.scale.set(sx, sy, sz); O.rotation.set(rx, ry, rz); O.updateMatrix(); m.setMatrixAt(i, O.matrix); };
const toma = (muestra, n, i, de = 0, a = 1) => { const k = (de + (a - de) * (i + .5) / n) * muestra.length | 0; return Math.max(muestra[k] || 0, muestra[k + 1] || 0); };
const grupo = (...h) => { const g = new T.Group(); g.add(...h); return g; };

/* Diseñar: un busto a medio esculpir. Al entrar se termina solo. */
function disenar({env}) {
  const m = new T.Mesh(bloque(), lacaViva(env, ANIL)), p = peana(env, .62, .36), E = .7;
  m.scale.setScalar(E); m.position.y = .36 - ABAJO * E; const gira = grupo(m); gira.rotation.y = -1.12;
  let f = 0;
  return {g: grupo(p, gira), z: -.3, paso(t, dt, luz, si, seg) {
    f = si ? Math.max(f, limita((seg - .5) / 3)) : acerca(f, 0, 2.4, dt);
    for (let k = 0; k < BANDAS; k++) m.morphTargetInfluences[k] = suave(f * 2.2 - k / BANDAS * 1.2);
    m.material.userData.u.uHabla.value = si ? tramo(seg, 3.6, 4.2) : 0;
  }};
}
/* Clonar: dos bustos idénticos unidos por un sello. Al entrar, el sello baja y solo entonces sale la copia. */
function clonar({env}) {
  const geo = busto('narrador'), E = .47, y0 = .62, mat = [lacaViva(env, ANIL), lacaViva(env, ANIL)];
  const par = mat.map((m, i) => { const b = new T.Mesh(geo, m); b.scale.setScalar(E); b.rotation.y = -.7; b.position.set(i ? .44 : -.44, y0 - ABAJO * E, -.04); return b; });
  const base = new T.Mesh(caja(1.74, y0 - .06, .74, .03), laca(env, TINTA, {roughness: .28})); base.position.y = (y0 - .06) / 2;
  const tapa = new T.Mesh(caja(1.8, .05, .8, .02), base.material); tapa.position.y = y0 - .028;
  // sello de lacre: borde ondulado, aro y marca
  const f = new T.Shape(); for (let i = 0; i <= 144; i++) { const a = i / 144 * Math.PI * 2, r = .285 + .016 * Math.cos(a * 18); f[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)); }
  const oro = laca(env, AMARILLO, {roughness: .3}), osc = laca(env, TINTA);
  const cuerpo = new T.Mesh(new T.ExtrudeGeometry(f, {depth: .05, bevelSize: .018, bevelThickness: .018, bevelSegments: 3, curveSegments: 1}), oro), aro = new T.Mesh(new T.TorusGeometry(.215, .011, 10, 64), osc); aro.position.z = .07;
  const a = new T.Mesh(caja(.13, .042, .03, .012), osc), b = new T.Mesh(caja(.25, .042, .03, .012), osc); a.position.set(-.075, -.035, .075); a.rotation.z = -.8; b.position.set(.035, .01, .075); b.rotation.z = .87;
  const sello = grupo(cuerpo, aro, a, b), Y = .33;
  const cinta = [0, 1].map(k => { const c = new T.Mesh(caja(.6, .07, .02, .008), oro); c.position.set(k ? .5 : -.5, Y, .392); return c; });
  return {g: grupo(base, tapa, ...par, sello, ...cinta), z: -.42, ancha: true, paso(t, dt, luz, si, seg) {
    const baja = si ? tramo(seg, .5, 1.1) : 1, sale = si ? tramo(seg, 1.25, 2.6) : 1, junta = si ? 1 - tramo(seg, 0, .45) : 1;
    const dos = seg < .5 && si ? junta : sale; par[1].position.x = mezcla(-.44, .44, dos); par[1].visible = dos > .004;
    sello.position.set(0, Y, .4 + (1 - baja) * .32); sello.rotation.z = -.12 + (1 - baja) * 1.4;
    cinta.forEach((c, k) => { const q = si ? tramo(seg, 1.1, 1.8) : 1; c.scale.x = Math.max(.01, q); c.position.x = (k ? 1 : -1) * (.2 + .3 * q); });
    for (const m of mat) m.userData.u.uHabla.value = si ? tramo(seg, 2.8, 3.4) : 0;
  }};
}
/* Leer: los renglones se levantan de la página y se ponen en pie como onda. */
function leer({env, muestra}) {
  const pag = laca(env, PAPEL, {roughness: .7, clearcoat: .15, side: T.DoubleSide}), tapaM = laca(env, ROJO), A = .74, LARGO = 1.02, libro = new T.Group();
  const alto = x => .1 + .1 * Math.sin(Math.PI * limita(x / A) ** .55) * (1 - .35 * x / A); // perfil de la hoja abierta
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const e = k / 6, w = A - .012 * (6 - k), f = new T.Shape(), n = 18, y = x => alto(x) * (.25 + .75 * e);
      for (let i = 0; i <= n; i++) f[i ? 'lineTo' : 'moveTo'](s * w * i / n, y(w * i / n)); for (let i = n; i >= 0; i--) f.lineTo(s * w * i / n, y(w * i / n) - .011);
      const h = new T.Mesh(new T.ExtrudeGeometry(f, {depth: LARGO, bevelEnabled: false, curveSegments: 1}), pag); h.position.z = -LARGO / 2; libro.add(h);
    }
    const t = new T.Mesh(caja(A + .05, .03, LARGO + .1, .012), tapaM); t.position.set(s * (A + .03) / 2, .008, 0); t.rotation.z = s * .03; libro.add(t);
  }
  const FIJAS = 13, fijas = barras(env, FIJAS, caja(1, .008, .022, .003), TINTA), N = 40, onda = barras(env, N, caja(.024, 1, .05, .009), AMARILLO); libro.add(fijas);
  for (let i = 0; i < FIJAS; i++) pon(fijas, i, -.4, alto(.4) + .012, -.42 + i * .07, i === FIJAS - 1 ? .3 : i % 4 === 3 ? .44 : .52);
  const Y = .98, RX = .82; libro.position.set(0, Y, .1); libro.rotation.x = RX; libro.updateMatrix();
  const p = peana(env, .4, .72), brazo = new T.Mesh(caja(.5, .06, .5, .02), p.material); brazo.position.set(0, .8, 0); brazo.rotation.x = RX;
  const v = new T.Vector3(), q0 = new T.Quaternion(), q1 = new T.Quaternion(), qz = new T.Quaternion().setFromEuler(new T.Euler(0, 0, Math.PI / 2)), v1 = new T.Vector3(); q0.copy(libro.quaternion).multiply(qz);
  let f = .8;
  return {g: grupo(p, brazo, libro, onda), z: -.34, paso(t, dt, luz, si, seg) {
    f = si ? tramo(seg, .3, 4.2) : acerca(f, .8, 2, dt);
    for (let i = 0; i < N; i++) {
      const u = limita(f * 1.75 - (N - 1 - i) / N * .75), e = suave(u), x = -.8 + 1.6 * (i + .5) / N, am = toma(muestra, N, i, .02, .98);
      v.set(.4, alto(.4) + .02, -.44 + (N - 1 - i) * .0222).applyMatrix4(libro.matrix); v1.set(x, 2.02 + .16 * (1 - (x / .8) ** 2), -.12);
      const arco = Math.sin(Math.PI * e); v.lerp(v1, e); v.z += arco * .3; v.y += arco * .1;
      O.position.copy(v); O.quaternion.slerpQuaternions(q0, q1, e); const h = .05 + am * .92;
      O.scale.set(1, mezcla(.5, h * (1 + .12 * Math.sin(t * 5 - i * .45) * luz), e), 1); O.updateMatrix(); onda.setMatrixAt(i, O.matrix);
    }
    O.rotation.set(0, 0, 0); onda.instanceMatrix.needsUpdate = true;
  }};
}
/* Contar historias: dos voces enfrentadas. Entre ellas, la línea vacía del guion: una pausa. */
function contar({env}) {
  const E = .4, y0 = .94, mats = [lacaViva(env, ANIL), lacaViva(env, ROJO)];
  const dos = ['narrador', 'lucia'].map((q, i) => { const s = i ? 1 : -1, b = new T.Mesh(busto(q), mats[i]), p = peana(env, .3, y0 + (i ? -.03 : 0)); b.scale.setScalar(E); b.rotation.y = -s * 1.36; b.position.set(s * .55, y0 - ABAJO * E - (i ? .03 : 0), 0); p.position.x = s * .55; return grupo(b, p); });
  const L = 13, pausa = barras(env, L * 2, caja(.085, .03, .12, .009), PAPEL, {roughness: .4});
  for (let i = 0; i < L * 2; i++) pon(pausa, i, i < L ? -.075 : .075, 1.4 + (i % L) * .043, .02);
  const pie = peana(env, .16, .1), poste = new T.Mesh(new T.CylinderGeometry(.018, .018, 1.3, 16), laca(env, TINTA)); poste.position.y = .68;
  return {g: grupo(...dos, pausa, pie, poste), z: -.24, ancha: true, paso(t, dt, luz, si, seg) {
    // turno del narrador, pausa, turno de lucia, pausa
    const c = (si ? seg - .8 : t) % 6.4, turno = (a, b) => c > a && c < b ? Math.min(tramo(c, a, a + .3), 1 - tramo(c, b - .3, b)) : 0, v = [turno(0, 2.3), turno(3.2, 5.5)], calla = Math.max(turno(2.2, 3.3), turno(5.4, 6.4));
    dos.forEach((d, i) => { mats[i].userData.u.uHabla.value = v[i] * (.35 + .65 * luz); d.children[0].rotation.x = 0; d.children[0].rotation.z = 0; d.children[0].position.y = y0 - ABAJO * E - (i ? .03 : 0) + v[i] * Math.sin(t * 7) * .004; });
    pausa.material.emissive.set(PAPEL); pausa.material.emissiveIntensity = calla * .5 * luz;
  }};
}
/* Doblar: la onda del fotograma cambia de voz y de color; el número de barras y su ancho no se mueven. La música sigue debajo. */
function doblar({env, muestra}) {
  const g = new T.Group(), W = 1.66, H = 1.06, Y = 1.62, tinta = laca(env, TINTA, {roughness: .26});
  const f = new T.Shape(), rr = (s, w, h, r) => { s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5); return s; };
  rr(f, W / 2, H / 2, .08); f.holes.push(rr(new T.Path(), W / 2 - .09, H / 2 - .09, .03));
  const marco = new T.ExtrudeGeometry(f, {depth: .045, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 10});
  const marcos = [0, 1, 2, 3].map(k => { const m = new T.Mesh(marco, tinta); m.position.set(0, Y, .06 - k * .1); g.add(m); return m; });
  const fondo = new T.Mesh(new T.BoxGeometry(W - .16, H - .16, .02), laca(env, PAPEL, {roughness: .8, clearcoat: 0})); fondo.position.set(0, Y, -.27); g.add(fondo);
  const N = 34, voz = barras(env, N, caja(.026, 1, .07, .01), ANIL), mus = barras(env, N, caja(.026, 1, .05, .01), TINTA), aguja = new T.Mesh(caja(.014, H - .1, .02, .005), laca(env, AMARILLO, {emissive: AMARILLO, emissiveIntensity: .25})); g.add(voz, mus, aguja);
  for (let i = 0; i < N; i++) pon(mus, i, -.7 + 1.4 * (i + .5) / N, Y - .31, .0, 1, .04 + .1 * (.5 + .5 * Math.sin(i * .55)));
  const p = peana(env, .56, .3), palo = new T.Mesh(new T.CylinderGeometry(.05, .07, .8, 24), tinta); palo.position.y = .68; g.add(p, palo);
  const c0 = new T.Color(ANIL), c1 = new T.Color(ROJO); let f0 = .55;
  return {g, z: -.28, paso(t, dt, luz, si, seg) {
    const c = (seg - .8) % 7, meta = si ? (seg < .8 ? 0 : c < 3.2 ? limita(c / 2.8) : 1 - limita((c - 3.8) / 2.8)) : .55; f0 = acerca(f0, meta, si ? 14 : 3, dt || 1);
    for (let i = 0; i < N; i++) {
      const u = (i + .5) / N, k = suave((f0 - u) * 14 + .5), a = toma(muestra, N, i, .02, .98), b = toma(muestra, N, N - 1 - i, .1, .9);
      pon(voz, i, -.7 + 1.4 * u, Y + .1, .01, 1, .05 + .52 * mezcla(a, b, k) * (1 + .1 * luz * Math.sin(t * 6 - i * .5))); voz.setColorAt(i, C.copy(c0).lerp(c1, k));
    }
    voz.instanceMatrix.needsUpdate = voz.instanceColor.needsUpdate = true; aguja.position.set(-.7 + 1.4 * limita(f0), Y, .1);
    marcos.forEach((m, k) => { m.position.z = .06 - k * .1 * (1 + .25 * Math.sin(t * .8) * luz); });
  }};
}
/* Escuchar: un bloque macizo de láminas mezcladas que se separa en dos capas, voz arriba y música abajo. */
function escuchar({env, muestra}) {
  const N = 22, geo = caja(1, .031, .62, .01), voz = barras(env, N, geo, AMARILLO), mus = barras(env, N, geo, LILA), p = peana(env, .74, .34);
  let f = 1;
  return {g: grupo(p, voz, mus), z: -.36, paso(t, dt, luz, si, seg) {
    f = si ? (seg < .7 ? acerca(f, 0, 8, dt) : tramo(seg, .9, 2.8)) : acerca(f, 1, 2, dt);
    for (let i = 0; i < N; i++) {
      const e = suave(f * 1.5 - (1 - i / N) * .5), e2 = suave(f * 1.5 - i / N * .5), vive = luz * (si ? tramo(seg, 2.6, 3.2) : .6);
      const a = toma(muestra, N, i, .5, .82), b = .5 + .5 * Math.sin(i * .62 + .6 - t * 1.4 * vive);
      pon(voz, i, .06 * e, mezcla(.42 + i * .078, 1.55 + i * .046, e), 0, mezcla(1.08, .1 + 1.25 * a * (1 + .14 * vive * Math.sin(t * 7 - i * .7)), e), 1, 1, 0, .22 * e);
      pon(mus, i, -.06 * e2, mezcla(.459 + i * .078, .38 + i * .042, e2), 0, mezcla(1.08, .62 + .5 * b, e2), 1, 1, 0, -.12 * e2);
    }
    voz.instanceMatrix.needsUpdate = mus.instanceMatrix.needsUpdate = true;
  }};
}
export const ESCULTURAS = [disenar, clonar, leer, contar, doblar, escuchar];
