// Escenas del vídeo de PouchVoice. Todo se dibuja por código y se mueve con PF.on(t), así que cada
// fotograma depende solo del instante t. Los momentos clave (L.marcas) son palabras de la narración.
(() => {
  const L = window.LINEA, K = L.marcas;
  const { prog: P, mezcla: M, clamp: C } = PF;
  const raiz = document.getElementById('raiz');
  const AM = '#FFD02E', LI = '#C9B6FF', TI = '#16120A', BL = '#FFFFFF';
  // fondo y tinta de cada escena; el amarillo es la voz narrador, como en la página
  const COLOR = { gancho: [AM, TI], local: [LI, TI], escuchar: [BL, TI], disenar: [AM, TI], clonar: [TI, BL],
    historias: [LI, TI], publicar: [BL, TI], final: [AM, TI] };
  const LOGO = '../docs/web/logo.svg';
  const escenas = [];

  const nodo = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const caret = t => `<span class="caret" style="opacity:${Math.floor(t * 2.2) % 2 ? 1 : 0}"></span>`;
  const entra = (el, t, t0, dy = 40, d = .45) => { const p = P(t, t0, t0 + d, 'salida'); el.style.opacity = C(p * 1.6); el.style.transform = `translateY(${(1 - p) * dy}px)`; return p; };
  const brota = (el, t, t0, d = .5) => { el.style.opacity = C(P(t, t0, t0 + d * .4, 'lineal')); el.style.transform = `scale(${M(.7, 1, P(t, t0, t0 + d, 'rebote'))})`; };
  const lienzo = (w, h, css) => {
    const c = nodo(`<canvas class="abs" width="${w * 2}" height="${h * 2}" style="width:${w}px;height:${h}px;${css}"></canvas>`);
    const x = c.getContext('2d'); x.scale(2, 2); return [c, x];
  };
  const nivel = t => { for (const f of L.frases) { const k = Math.floor((t - f.s) * 30); if (k >= 0 && k < f.env.length) return f.env[k]; } return 0; };
  const azar = PF.semilla(7), R = Array.from({ length: 400 }, () => azar());
  function barras(x, w, h, n, alto, color, grosor = .58) {
    const paso = w / n; x.fillStyle = color;
    for (let i = 0; i < n; i++) { const a = Math.max(4, alto(i) * h), g = paso * grosor; x.beginPath(); x.roundRect(i * paso + (paso - g) / 2, (h - a) / 2, g, a, Math.min(g / 2, 5)); x.fill(); }
  }
  const bloque = (x, a, y, w, h, color) => { x.fillStyle = color; x.beginPath(); x.roundRect(a, y, Math.max(0, w), h, 12); x.fill(); };

  // ---------- fondo: el color siguiente entra como una onda de voz que crece hasta llenar el plano ----------
  const [fc, fx] = lienzo(1920, 1080, 'left:0;top:0'); fc.id = 'fondo'; raiz.append(fc);
  const CORTE = .42;
  PF.on(t => {
    let i = L.escenas.findIndex(e => t < e.s + e.d); if (i < 0) i = L.escenas.length - 1;
    const e = L.escenas[i], sig = L.escenas[i + 1];
    fx.fillStyle = COLOR[e.id][0]; fx.fillRect(0, 0, 1920, 1080);
    const q = sig ? (t - (e.s + e.d - CORTE)) / CORTE : 0;
    if (q > 0) {
      fx.fillStyle = COLOR[sig.id][0];
      for (let k = 0; k < 32; k++) { const r = .35 * R[k + i * 32], p = C((q - r) / .62), a = 1090 * p * p * (3 - 2 * p); if (a > 0) fx.fillRect(k * 60, 540 - a / 2, 60.5, a); }
    }
  });

  function escena(id, html, fn) {
    const e = L.escenas.find(x => x.id === id), sec = nodo(`<section class="escena clip" data-start="${e.s}" data-duration="${e.d}" style="--bg:${COLOR[id][0]};--fg:${COLOR[id][1]}">${html}</section>`);
    raiz.append(sec);
    escenas.push({ e, sec, fn: fn(s => sec.querySelector(s), s => [...sec.querySelectorAll(s)], sec, e.s) });
  }

  // ---------- 1. gancho ----------
  const desc = 'voz grave y cálida, narrador de documental';
  escena('gancho', `
    <div class="abs gordo" id="g-t" style="left:120px;top:60px;font-size:205px;transform-origin:0 0"><span class="w">Esta </span><span class="w">voz</span><br><span class="w">no </span><span class="w">existe.</span></div>
    <div class="abs caja" id="g-c" style="left:120px;top:700px;width:1680px;padding:30px 44px"><b class="am" style="font-size:36px">Lo único que se escribió</b><div class="mono" id="g-d" style="font-size:50px"></div></div>`,
  (q, qa, sec, s) => {
    const [c, x] = lienzo(1680, 260, 'left:120px;top:730px'); sec.append(c);
    const ws = qa('.w'), tw = L.palabras[0].map(w => w.s);
    return t => {
      const lt = t - s, sube = P(lt, K.creado - s - .3, K.creado - s + .4, 'suave');
      ws.forEach((w, i) => entra(w, t, tw[i] - .08, 60, .3));
      c.style.top = `${M(730, 440, sube)}px`; q('#g-t').style.transform = `scale(${M(1, .56, sube)})`;
      entra(q('#g-c'), t, K.creado + .1, 60);
      q('#g-d').innerHTML = esc(desc.slice(0, C(Math.floor((t - K.tecleo) / .05), 0, desc.length))) + caret(t);
      x.clearRect(0, 0, 1680, 260); const nv = nivel(t), viva = P(lt, 0, .5);
      barras(x, 1680, 260, 84, i => { const m = 1 - Math.abs(i - 42) / 42, r = R[(i * 7 + Math.floor(t * 15) * 3) % 400]; return viva * (.05 + .03 * Math.sin(t * 2 + i * .4) + nv * (.3 + .7 * m) * (.45 + .55 * r)); }, TI);
    };
  });

  // ---------- 2. local ----------
  escena('local', `
    <img class="abs" id="l-k" src="${LOGO}" style="left:130px;top:190px;width:560px;height:560px">
    <div class="abs gordo" id="l-n" style="left:790px;top:120px;font-size:118px">PouchVoice</div>
    <div class="abs" id="l-s" style="left:796px;top:310px;font-size:48px">Un estudio de voz que funciona en tu Mac</div>
    <div class="abs" style="left:796px;top:430px;width:1000px"><div class="hecho">Sin cuenta</div><div class="hecho">Sin suscripción</div><div class="hecho">Tu audio no sale del ordenador</div></div>`,
  (q, qa, sec, s) => t => {
    brota(q('#l-k'), t, s + .05); q('#l-k').style.transform += ` rotate(${Math.sin(t * 1.6) * 2}deg) translateY(${-nivel(t) * 14}px)`;
    entra(q('#l-n'), t, s + .15); entra(q('#l-s'), t, s + .5);
    qa('.hecho').forEach((h, i) => entra(h, t, [K.cuenta, K.suscripcion, K.enviar][i] - .1));
  });

  // ---------- 3. escuchar ----------
  const TR = 'Bienvenidos a un nuevo episodio. Hoy hablamos de voces creadas en local.'.split(' ');
  escena('escuchar', `
    <div class="abs gordo" id="e-t" style="left:120px;top:60px;font-size:76px">Escucha un vídeo</div>
    <div class="abs" id="e-m" style="left:120px;top:290px;font-size:40px;font-weight:700">Mezcla</div>
    <div class="abs" id="e-v" style="left:120px;top:290px;font-size:40px;font-weight:700">Voz</div>
    <div class="abs" id="e-u" style="left:120px;top:470px;font-size:40px;font-weight:700">Música</div>
    <div class="abs" id="e-x" style="left:120px;top:620px;width:1080px;font-size:48px;line-height:1.45">${TR.map(w => `<span class="w">${w} </span>`).join('')}</div>
    <div class="abs caja" id="e-i" style="left:1290px;top:620px;width:510px;padding:30px 40px"><div class="gris" style="font-size:34px">Quién habla</div><div style="font-size:60px;font-weight:700;line-height:1.2" class="am">narrador</div><div style="font-size:36px">parecido 0,883 de 1</div></div>`,
  (q, qa, sec, s) => {
    const [c, x] = lienzo(1460, 380, 'left:340px;top:230px'); sec.append(c); const ws = qa('#e-x .w');
    return t => {
      entra(q('#e-t'), t, s + .05); const sp = P(t, K.separa - .1, K.separa + .7, 'suave');
      q('#e-m').style.opacity = P(t, s + .2, s + .5) * (1 - sp); q('#e-v').style.opacity = q('#e-u').style.opacity = sp;
      x.clearRect(0, 0, 1460, 380); const n = 104, ve = P(t, s + .2, s + 1.1, 'lineal');
      const voz = i => i / n > ve ? 0 : ((i % 26) < 19 ? .25 + .75 * R[(i * 13) % 400] : .05), mus = i => i / n > ve ? 0 : .35 + .3 * Math.abs(Math.sin(i * .33 + t * 1.4));
      x.save(); x.translate(0, M(90, 180, sp)); barras(x, 1460, 170, n, mus, LI); x.restore();
      x.save(); x.translate(0, M(90, 0, sp)); barras(x, 1460, 170, n, voz, TI); x.restore();
      ws.forEach((w, i) => { w.style.opacity = P(t, K.transcribe + i * .09, K.transcribe + i * .09 + .15); });
      brota(q('#e-i'), t, K.reconoce);
    };
  });

  // ---------- 4. diseñar ----------
  const D = ['pouchvoice disenar narrador ', '"voz grave, cálida, de documental"'];
  escena('disenar', `
    <div class="abs gordo" id="d-t" style="left:120px;top:60px;font-size:76px">Diseña una voz</div>
    <div class="abs caja mono" id="d-p" style="left:120px;top:270px;width:1680px;min-height:250px;padding:40px 48px;font-size:39px"></div>`,
  (q, qa, sec, s) => {
    const [c, x] = lienzo(1680, 270, 'left:120px;top:570px'); sec.append(c); const env = L.frases[0].env, tot = D.join('');
    return t => {
      const lt = t - s; entra(q('#d-t'), t, s + .05); entra(q('#d-p'), t, s + .1);
      const n = C(Math.floor((lt - .3) / .03), 0, tot.length);
      q('#d-p').innerHTML = `$ ${esc(tot.slice(0, Math.min(n, D[0].length)))}<span class="am">${esc(tot.slice(D[0].length, n))}</span>` + (lt < 3.6 ? caret(t) : '\n<span class="am">voz «narrador» guardada</span>');
      x.clearRect(0, 0, 1680, 270); const v = P(lt, 3.6, 4.8, 'lineal'), N = Math.min(84, env.length);
      if (v > 0) barras(x, 1680, 270, N, i => i / N > v ? 0 : .04 + .96 * env[Math.floor(i / N * env.length)], TI);
    };
  });

  // ---------- 5. clonar ----------
  const C1 = 'pouchvoice clonar mi-voz nota.m4a', C2 = ' --permiso "Es mi voz, la grabé yo"';
  escena('clonar', `
    <div class="abs gordo am" id="c-t" style="left:120px;top:60px;font-size:76px">Sin permiso no hay clon</div>
    <div class="abs mono" id="c-p" style="left:120px;top:270px;width:1680px;font-size:38px"></div>
    <div class="abs" id="c-w" style="left:120px;top:800px;font-size:38px"><b class="am">12 s de voz limpia</b> como referencia</div>
    <div class="abs am" id="c-y" style="right:120px;top:800px;font-size:38px;font-weight:700">La voz que oyes está clonada con permiso</div>`,
  (q, qa, sec, s) => {
    const [c, x] = lienzo(1680, 190, 'left:120px;top:600px'); sec.append(c);
    return t => {
      entra(q('#c-t'), t, s + .05);
      const n = C(Math.floor((t - s - .3) / .035), 0, C1.length); let h = `$ ${esc(C1.slice(0, n))}`;
      if (t < K.permiso) h += caret(t); else h += '\n<span class="err">Falta --permiso. No se ha guardado nada.</span>';
      if (t >= K.con_permiso) { const m = C(Math.floor((t - K.con_permiso) / .022), 0, C2.length); h += `\n$ ${C1}<span class="am">${esc(C2.slice(0, m))}</span>`; if (t >= K.clonada) h += '\n<span class="am">voz «mi-voz» guardada</span>'; else h += caret(t); }
      q('#c-p').innerHTML = h;
      x.clearRect(0, 0, 1680, 190); const v = P(t, K.con_permiso, K.con_permiso + .5, 'lineal'), z = P(t, K.con_permiso + .5, K.clonada, 'suave');
      q('#c-w').style.opacity = z; entra(q('#c-y'), t, K.clonada);
      const N = 120, habla = i => { const g = i / N * 25; return (g > 1 && g < 6) || (g > 8 && g < 20) || (g > 21.5 && g < 24); };
      const alto = i => i / N > v ? 0 : habla(i) ? .2 + .8 * R[(i * 11) % 400] : .05;
      if (v > 0) { barras(x, 1680, 190, N, alto, '#6b6350'); x.save(); x.beginPath(); x.rect(1680 * 8 / 25, 0, 1680 * 12 / 25 * z, 190); x.clip(); x.clearRect(0, 0, 1680, 190); barras(x, 1680, 190, N, alto, AM); x.restore(); }
    };
  });

  // ---------- 6. leer, contar y doblar ----------
  const CLIPS = [[0, .02, .3, 'Aquella noche, el faro…'], [1, .32, .52, '¿Quién anda ahí?'], [0, .54, .78, 'Nadie respondió.'], [1, .8, .96, 'Ya voy.']];
  const DOB = [[.02, .22, .27], [.27, .48, .15], [.52, .74, .28], [.78, .97, .13]];
  escena('historias', `
    <div class="abs gordo" id="h-1" style="left:120px;top:60px;font-size:76px">Lee textos largos</div>
    <div class="abs gordo" id="h-2" style="left:120px;top:60px;font-size:76px">Cuenta historias</div>
    <div class="abs gordo" id="h-3" style="left:120px;top:60px;font-size:76px">Dobla vídeos</div>`,
  (q, qa, sec, s) => {
    const [c, x] = lienzo(1680, 540, 'left:120px;top:290px'); sec.append(c); const X = 250, W = 1430;
    const txt = (a, y, m, col = TI, z = 38) => { x.fillStyle = col; x.font = `700 ${z}px Instrument`; x.fillText(m, a, y); };
    return t => {
      const a = P(t, K.historias - .25, K.historias + .1, 'suave'), b = P(t, K.dobla - .25, K.dobla + .1, 'suave');
      entra(q('#h-1'), t, s + .05); q('#h-1').style.opacity *= 1 - a; q('#h-2').style.opacity = a * (1 - b); q('#h-3').style.opacity = b;
      x.clearRect(0, 0, 1680, 540);
      if (a < 1) { x.globalAlpha = 1 - a; const v = P(t, s + .3, K.historias, 'lineal'); for (let k = 0; k < 5; k++) { const w = [1, .94, .98, .9, .55][k] * 1680, r = C(v * 5 - k); bloque(x, 0, 20 + k * 98, w, 58, '#ffffff'); bloque(x, 0, 20 + k * 98, w * r, 58, TI); } }
      if (a > 0 && b < 1) { x.globalAlpha = a * (1 - b); txt(0, 130, 'narrador'); txt(0, 330, 'lucia');
        CLIPS.forEach(([p, i, f, m], k) => { const v = P(t, K.historias + k * .22, K.historias + .3 + k * .22, 'salida'); if (!v) return; const y = 50 + p * 200; bloque(x, X + i * W, y, (f - i) * W * v, 130, p ? BL : AM); if (v > .95) txt(X + i * W + 18, y + 78, m, TI, k === 3 || k === 1 ? 30 : 34); }); }
      if (b > 0) { x.globalAlpha = b; txt(0, 110, 'Original'); txt(0, 290, 'Doblaje'); txt(0, 465, 'Música');
        DOB.forEach(([i, f, nat], k) => { bloque(x, X + i * W, 40, (f - i) * W, 110, BL); const z = P(t, K.encajando + k * .3, K.encajando + .45 + k * .3, 'suave'); bloque(x, X + i * W, 220, M(nat, f - i, z) * W, 110, z > .98 ? AM : TI); });
        x.save(); x.translate(X, 400); barras(x, W, 100, 90, i => .3 + .35 * Math.abs(Math.sin(i * .4 + t)), TI); x.restore(); }
      x.globalAlpha = 1;
    };
  });

  // ---------- 7. publicar ----------
  escena('publicar', `
    <div class="abs gordo" id="p-n" style="left:120px;top:150px;font-size:230px">−14 LUFS</div>
    <div class="abs" id="p-e" style="left:126px;top:745px;font-size:46px">El volumen que piden las redes, en <b>WAV</b>, <b>MP3</b> y <b>M4A</b></div>`,
  (q, qa, sec, s) => {
    const [c, x] = lienzo(1680, 130, 'left:120px;top:580px'); sec.append(c);
    return t => {
      const p = P(t, s + .1, K.listo, 'salida'); entra(q('#p-n'), t, s + .05);
      q('#p-n').textContent = `−${Math.round(M(30, 14, p))} LUFS`; entra(q('#p-e'), t, K.listo);
      x.clearRect(0, 0, 1680, 130); for (let k = 0; k < 24; k++) bloque(x, k * 70, 0, 56, 130, k < 16 * p ? (k === 15 ? AM : TI) : '#e9e6dc');
    };
  });

  // ---------- 8. final ----------
  escena('final', `
    <img class="abs" id="f-k" src="${LOGO}" style="left:130px;top:170px;width:620px;height:620px">
    <div class="abs gordo" id="f-n" style="left:850px;top:150px;font-size:112px">PouchVoice</div>
    <div class="abs" id="f-s" style="left:856px;top:350px;font-size:58px;font-weight:700">Tu estudio de voz, en local.</div>
    <div class="abs" id="f-g" style="left:856px;top:450px;font-size:42px;width:940px">Gratis y de código abierto.<br>Para Mac con chip de Apple.</div>
    <div class="abs caja mono" id="f-u" style="left:850px;top:620px;padding:26px 36px;font-size:36px">github.com/AlessioGonzalez/pouchvoice</div>`,
  (q, qa, sec, s) => {
    const [c, x] = lienzo(1920, 200, 'left:0;top:860px'); sec.prepend(c);
    return t => {
      brota(q('#f-k'), t, s + .05); q('#f-k').style.transform += ` translateY(${-nivel(t) * 22}px)`;
      entra(q('#f-n'), t, s + .15); entra(q('#f-s'), t, K.tu); entra(q('#f-g'), t, K.local); entra(q('#f-u'), t, K.local + .3);
      x.clearRect(0, 0, 1920, 200); const nv = nivel(t), cae = 1 - P(t, L.total - 1, L.total - .1);
      barras(x, 1920, 200, 96, i => cae * P(t, s, s + .5) * (.05 + .03 * Math.sin(t * 2 + i * .4) + nv * (.3 + .7 * R[(i * 7 + Math.floor(t * 15) * 3) % 400])), TI);
    };
  });

  // ---------- subtítulos: la palabra que suena va en negativo ----------
  const subs = nodo('<div id="subs"></div>'); raiz.append(subs); const grupos = [];
  L.palabras.forEach((ws, f) => {
    if (f === 0 || f === L.palabras.length - 1) return; // esas frases ya salen como titular
    let g = []; ws.forEach((w, i) => { g.push(w); if (g.length >= 6 || (/[.,:;]$/.test(w.w) && g.length >= 3) || i === ws.length - 1) { grupos.push(g); g = []; } });
  });
  grupos.forEach((g, i) => { const n = grupos[i + 1]; g.a = g[0].s - .1; g.z = Math.min(n ? n[0].s - .1 : 1e9, g[g.length - 1].e + .5); });

  PF.on(t => {
    let act = L.escenas[0].id;
    for (const { e, sec, fn } of escenas) {
      if (t < e.s || t >= e.s + e.d) continue;
      act = e.id; fn(t); sec.style.opacity = e.id === 'final' ? 1 : 1 - P(t, e.s + e.d - CORTE, e.s + e.d - CORTE * .45, 'lineal');
    }
    const g = grupos.find(x => t >= x.a && t < x.z); if (!g) { subs.innerHTML = ''; return; }
    const [bg, fg] = COLOR[act];
    subs.innerHTML = g.map((w, i) => { const fin = g[i + 1] ? g[i + 1].s : w.e + .08, ya = t >= w.s, on = ya && t < fin; return `<span style="${on ? `background:${fg};color:${bg}` : `color:${fg};opacity:${ya ? 1 : .45}`}">${esc(w.w)}</span>`; }).join('');
  });

  const audio = (src, at) => raiz.append(nodo(`<audio src="${src}" ${at}></audio>`));
  audio('audio/musica.wav', `data-start="0" data-duration="${L.total}" data-volume="0.62" data-fade-out="1.2" data-duck="voz"`);
  audio('audio/efectos.wav', `data-start="0" data-duration="${L.total}" data-volume="0.5"`);
  L.frases.forEach(f => audio(f.src, `data-start="${f.s}" data-group="voz" data-volume="1"`));
})();
