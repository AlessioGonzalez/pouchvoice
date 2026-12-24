// Una cabeza que no es de nadie: 80 láminas lacadas. La mandíbula y los labios siguen el audio real,
// la onda sale de la boca y viaja lámina a lámina, y cada efecto deforma la escultura a su manera.
import * as T from 'three';
import {monta, acerca, limita, suave, mezcla, quieto, sombra} from './base.js';
import {ARRIBA, ABAJO, EJE, VOCES, campana, contorno, disco, prisma, estudio} from './cabeza.js';

const L = 80, PASO = (ARRIBA - ABAJO) / (L - 1);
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
