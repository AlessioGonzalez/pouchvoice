// La cabeza de láminas: perfiles de cada voz, extrusión de una lámina y luz de estudio.
// La usan la portada (voz.js) y las esculturas de la pared (galeria.js).
import * as T from 'three';
import {limita, mezcla} from './base.js';

export const ARRIBA = 1.4, ABAJO = -1.74, EJE = -.1;
export const curva = s => { const p = s.split(' ').map(q => q.split(':').map(Number)); return y => {
  let i = 1; while (i < p.length - 1 && p[i][0] > y) i++;
  const a = p[i - 1], b = p[i], z = p[i - 2] || a, d = p[i + 1] || b, h = b[0] - a[0], t = limita((y - a[0]) / h);
  const m0 = (b[1] - z[1]) / (b[0] - z[0]) * h, m1 = (d[1] - a[1]) / (d[0] - a[0]) * h, t2 = t * t, t3 = t2 * t;
  return a[1] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + m1 * (t3 - t2); }; };
// altura:valor. «cara» es el perfil del eje; «mejilla», lo que queda a los lados de nariz, labios y mentón.
export const VOCES = {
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
export const campana = (v, c, s) => Math.exp(-(((v - c) / s) ** 2));

// Contorno de la mitad derecha de una lámina: [x, z, oclusión]. La mitad izquierda es su espejo.
export function contorno(v, y, M = 52) {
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
export const disco = (v, y, M = 52) => { const r = v.mono * Math.sqrt(Math.max(0, .37 ** 2 - (y - .42) ** 2)), p = []; for (let i = 0; i < M; i++) { const a = Math.PI * i / (M - 1); p.push([i === 0 || i === M - 1 ? 0 : r * Math.sin(a), (r ? -1.17 : EJE) + r * Math.cos(a), .92]); } return p; };

// Extruye un contorno con bisel. La topología es idéntica para las dos voces, así se funden vértice a vértice.
export function prisma(media, y, h, sal) {
  const M = media.length, n = 2 * M - 2, p = [];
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
// Estudio propio: ventana grande arriba a la izquierda, tira de contra a la derecha y rebote cálido abajo.
export function estudio(render) {
  const s = new T.Scene(); s.background = new T.Color('#4a423c');
  const caja = (w, h, x, y, z, c, f) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(c).multiplyScalar(f), side: T.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  caja(5, 5, -5, 4, 3, '#fff8ee', 4.2); caja(.9, 9, 5.5, 1, -2, '#ffffff', 5); caja(.5, 8, -6, 0, -3, '#dfe4ff', 3); caja(7, 3, 0, 7, -1, '#ffffff', 2); caja(10, 4, 0, -6, 2, '#ffd9a0', .9); caja(3, 6, 3, 0, 7, '#fff', .55);
  const pm = new T.PMREMGenerator(render), t = pm.fromScene(s, .02).texture; pm.dispose(); return t;
}
