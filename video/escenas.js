// Escenas del vídeo de PouchVoice. Todo se dibuja por código y se mueve con PF.on(t),
// así cada fotograma depende solo del instante t (render determinista con PouchFrames).
(() => {
  const L = window.LINEA;
  const VOZ = window.MODO === 'voz';
  const E = Object.fromEntries(L.escenas.map(e => [e.id, e]));
  const { prog: P, mezcla: M, clamp: C, ease } = PF;
  const raiz = document.getElementById('raiz');
  const actualizar = [];

  // ---------- utilidades ----------
  const nodo = html => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
  const fmt = n => String(n).replace('.', ',');
  const caret = lt => (Math.floor(lt * 2.2) % 2 ? '<span class="caret"></span>' : '<span class="caret" style="opacity:0"></span>');
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const aparece = (el, lt, t0, dur = 0.5, dy = 30, curva = 'salida') => {
    const p = P(lt, t0, t0 + dur, curva);
    el.style.opacity = p;
    el.style.transform = `translateY(${(1 - p) * dy}px)`;
    return p;
  };
  const brota = (el, lt, t0, dur = 0.45) => {   // aparición con rebote
    const p = P(lt, t0, t0 + dur, 'rebote');
    el.style.opacity = C(P(lt, t0, t0 + dur * 0.5, 'lineal'));
    el.style.transform = `scale(${M(0.6, 1, p)})`;
    return p;
  };
  const canvas = (w, h, css) => {
    const c = nodo(`<canvas class="abs" width="${w * 2}" height="${h * 2}" style="width:${w}px;height:${h}px;${css}"></canvas>`);
    const ctx = c.getContext('2d'); ctx.scale(2, 2);
    return [c, ctx];
  };
  // Nivel de la voz en el instante t (0..1), sacado de la envolvente real de la narración.
  const nivelVoz = t => {
    for (const f of L.frases) {
      const k = Math.floor((t - f.s) * 30);
      if (k >= 0 && k < f.env.length) return f.env[k];
    }
    return 0;
  };
  const aleatorio = PF.semilla(7);
  const ruidoBarras = Array.from({ length: 400 }, () => aleatorio());

  // Barras simétricas tipo forma de onda.
  function barras(ctx, w, h, n, alturas, color, grosor = 0.55, alfa = 1) {
    const paso = w / n;
    ctx.fillStyle = color;
    ctx.globalAlpha = alfa;
    for (let i = 0; i < n; i++) {
      const a = Math.max(2, alturas(i) * h);
      const x = i * paso + paso * (1 - grosor) / 2;
      const r = Math.min(paso * grosor / 2, a / 2);
      ctx.beginPath();
      ctx.roundRect(x, (h - a) / 2, paso * grosor, a, r);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function escena(id, html, fn) {
    const e = E[id];
    const sec = nodo(`<section class="escena clip" id="esc-${id}" data-start="${e.s}" data-duration="${e.d}">${html}</section>`);
    raiz.appendChild(sec);
    const q = s => sec.querySelector(s);
    const qa = s => [...sec.querySelectorAll(s)];
    actualizar.push({ e, sec, fn: fn(sec, q, qa) });
  }

  const ICONOS = {
    usuario: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/><path d="M3 3l18 18" stroke="#ff6b6b"/></svg>',
    tarjeta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M3 3l18 18" stroke="#ff6b6b"/></svg>',
    portatil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="11" rx="1.5"/><path d="M2 19h20"/><path d="M12 7.5v3.5M10.2 9.3h3.6" stroke="#43d6b5"/></svg>',
    sinred: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/><path d="M3 3l18 18" stroke="#ff6b6b"/></svg>',
    onda: '<svg viewBox="0 0 24 24" fill="none" stroke="#06110e" stroke-width="2.4" stroke-linecap="round"><path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/></svg>',
  };

  // ---------- fondo: partículas lentas y un halo que se mueve entre escenas ----------
  const [fc, fctx] = canvas(1920, 1080, 'left:0;top:0');
  fc.id = 'fondo';
  raiz.prepend(fc);
  const motas = Array.from({ length: 140 }, () => ({ x: aleatorio(), y: aleatorio(), r: 0.6 + aleatorio() * 1.6,
    v: 0.004 + aleatorio() * 0.01, f: aleatorio() * 6.28 }));
  const halos = { gancho: [0.5, 0.5], local: [0.5, 0.42], escuchar: [0.3, 0.4], disenar: [0.62, 0.35], clonar: [0.4, 0.55],
    historias: [0.55, 0.45], publicar: [0.5, 0.6], final: [0.5, 0.45] };
  PF.on(t => {
    fctx.clearRect(0, 0, 1920, 1080);
    let hx = 0.5, hy = 0.5;
    for (const e of L.escenas) {
      const p = P(t, e.s - 0.6, e.s + 0.6, 'suave');
      if (p > 0) { hx = M(hx, halos[e.id][0], p); hy = M(hy, halos[e.id][1], p); }
    }
    const pulso = 0.85 + 0.25 * nivelVoz(t);
    const g = fctx.createRadialGradient(hx * 1920, hy * 1080, 0, hx * 1920, hy * 1080, 900);
    g.addColorStop(0, `rgba(67,214,181,${0.10 * pulso})`);
    g.addColorStop(0.45, 'rgba(63,140,255,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = g;
    fctx.fillRect(0, 0, 1920, 1080);
    for (const m of motas) {
      const x = ((m.x + t * m.v * 0.6) % 1) * 1920;
      const y = (m.y * 1080 + Math.sin(t * 0.4 + m.f) * 18);
      fctx.globalAlpha = 0.18 + 0.12 * Math.sin(t * 0.8 + m.f);
      fctx.fillStyle = '#9fe9d8';
      fctx.beginPath(); fctx.arc(x, y, m.r, 0, 6.28); fctx.fill();
    }
    fctx.globalAlpha = 1;
    const v = fctx.createRadialGradient(960, 540, 500, 960, 540, 1150);  // viñeta
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
    fctx.fillStyle = v; fctx.fillRect(0, 0, 1920, 1080);
  });

  // ---------- 1. gancho ----------
  const frase1 = L.palabras[0];
  const textoGancho = VOZ ? ['Esta', 'voz', 'no', 'existe.'] : ['Una', 'voz', 'que', 'no', 'existe.'];
  escena('gancho', `
    <div class="abs centro titular" id="g-tit" style="top:150px;font-size:132px">
      ${textoGancho.map((w, i) => `<span class="palabra ${i >= textoGancho.length - 2 ? 'acc' : ''}">${w}${i < textoGancho.length - 1 ? ' ' : ''}</span>`).join('')}
    </div>
    <div class="abs centro mute" id="g-sub" style="top:330px;font-size:40px;font-weight:500">Creada en este Mac a partir de una sola frase.</div>
    <div class="abs tarjeta" id="g-card" style="left:430px;top:735px;width:1060px;height:150px;padding:28px 40px">
      <div class="etiqueta">Descripción de la voz</div>
      <div id="g-desc" style="font:500 35px var(--mono);margin-top:14px;color:var(--ink)"></div>
    </div>
    <div class="abs chip" id="g-ok" style="left:1180px;top:690px;font-size:24px;padding:10px 20px;background:#0f1a18"><span class="acc">●</span> voz «narrador» creada en local</div>
  `, (sec, q, qa) => {
    const [c, ctx] = canvas(1500, 300, 'left:210px;top:410px');
    sec.appendChild(c);
    const ws = qa('#g-tit .palabra');
    const tiempos = VOZ ? frase1.map(w => w.s) : [1.25, 1.55, 1.8, 2.0, 2.2];
    const desc = 'voz grave y cálida, narrador de documental';
    return (lt, t) => {
      ws.forEach((w, i) => aparece(w, t, tiempos[i] - 0.08, 0.35, 40));
      const sube = P(lt, 3.0, 3.8, 'suave');
      const tit = q('#g-tit');
      tit.style.transform = `translateY(${-40 * sube}px) scale(${M(1, 0.72, sube)})`;
      aparece(q('#g-sub'), lt, 3.4, 0.6, 20);
      q('#g-sub').style.transform += ` translateY(${-60 * sube}px)`;
      aparece(q('#g-card'), lt, 3.9, 0.5, 40);
      const n = C(Math.floor((lt - 4.4) / 0.05), 0, desc.length);
      q('#g-desc').innerHTML = esc(desc.slice(0, n)) + (lt > 3.9 && lt < 8.2 ? caret(lt) : '');
      brota(q('#g-ok'), lt, 7.0);
      ctx.clearRect(0, 0, 1500, 300);
      const nv = nivelVoz(t);
      const vivo = P(lt, 0.2, 1.0);
      barras(ctx, 1500, 300, 96, i => {
        const centro = 1 - Math.abs(i - 48) / 48;
        const r = ruidoBarras[(i * 7 + Math.floor(t * 30) * 3) % 400];
        const base = 0.04 + 0.03 * Math.sin(t * 2 + i * 0.4);
        return vivo * (base + nv * (0.25 + 0.75 * centro) * (0.55 + 0.45 * r));
      }, '#43d6b5', 0.5, 0.95);
    };
  });

  // ---------- 2. local ----------
  escena('local', `
    <div class="abs" id="l-marca" style="left:0;right:0;top:250px;display:flex;justify-content:center;align-items:center;gap:44px">
      <div class="logo" id="l-logo">${ICONOS.onda}</div>
      <div class="titular" id="l-nom" style="font-size:150px">PouchVoice</div>
    </div>
    <div class="abs centro titular" id="l-tag" style="top:470px;font-size:64px;font-weight:650">Tu estudio de voz. <span class="acc">En local.</span></div>
    <div class="abs" style="left:0;right:0;top:650px;display:flex;justify-content:center;gap:28px">
      <div class="chip l-chip">${ICONOS.usuario}Sin cuenta</div>
      <div class="chip l-chip">${ICONOS.tarjeta}Sin suscripción</div>
      <div class="chip l-chip">${ICONOS.portatil}Tu audio no sale del Mac</div>
    </div>
    <div class="abs centro mute" id="l-red" style="top:790px;font-size:30px;display:flex;justify-content:center;align-items:center;gap:12px">
      <span style="width:30px;height:30px;display:inline-block">${ICONOS.sinred}</span> Funciona también sin conexión
    </div>
  `, (sec, q, qa) => (lt) => {
    brota(q('#l-logo'), lt, 0.15, 0.6);
    const p = P(lt, 0.35, 1.0);
    q('#l-nom').style.opacity = p;
    q('#l-nom').style.transform = `translateX(${(1 - p) * -40}px)`;
    q('#l-nom').style.clipPath = `inset(0 ${100 - p * 100}% 0 0)`;
    aparece(q('#l-tag'), lt, 1.0, 0.6, 24);
    qa('.l-chip').forEach((c, i) => brota(c, lt, 3.2 + i * 0.5));
    aparece(q('#l-red'), lt, 5.6, 0.6, 16);
  });

  // ---------- 3. escuchar ----------
  const lineasTr = [['00:01,2', 'Hablante 1', 'Bienvenidos a un nuevo episodio.'],
    ['00:03,8', 'Hablante 2', 'Hoy hablamos de voces creadas en local.']];
  escena('escuchar', `
    <div class="abs tarjeta" id="e-video" style="left:150px;top:250px;width:560px;height:315px;overflow:hidden;padding:0">
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 30% 35%,#2c5d63,#14232a 60%,#0d1418)"></div>
      <div style="position:absolute;left:120px;top:90px;width:120px;height:120px;border-radius:50%;background:#3a7c80;opacity:.6"></div>
      <div style="position:absolute;left:330px;top:110px;width:100px;height:100px;border-radius:50%;background:#355f9a;opacity:.6"></div>
      <div style="position:absolute;left:250px;top:128px;width:0;height:0;border-left:56px solid rgba(255,255,255,.9);border-top:34px solid transparent;border-bottom:34px solid transparent"></div>
      <div style="position:absolute;left:22px;bottom:18px;font:600 22px var(--mono);color:#dfe6ea">entrevista.mp4</div>
      <div style="position:absolute;right:22px;bottom:18px;font:600 22px var(--mono);color:#9fb0b8">12:40</div>
    </div>
    <div class="abs tarjeta" id="e-id" style="left:150px;top:600px;width:560px;padding:24px 30px">
      <div class="etiqueta">Voz reconocida</div>
      <div style="display:flex;align-items:baseline;gap:16px;margin-top:10px"><span style="font-size:44px;font-weight:750">narrador</span>
      <span class="acc" style="font:600 32px var(--mono)">0,83</span><span class="mute" style="font-size:24px">similitud</span></div>
    </div>
    <div class="abs etiqueta" id="e-lv" style="left:800px;top:250px">Voz</div>
    <div class="abs etiqueta" id="e-lm" style="left:800px;top:440px">Música</div>
    <div class="abs tarjeta" id="e-tr" style="left:800px;top:640px;width:970px;padding:26px 34px">
      ${lineasTr.map(([tc, h, txt], i) => `<div class="e-l" style="display:flex;gap:22px;align-items:baseline;margin:${i ? 16 : 0}px 0 0">
        <span class="acc" style="font:600 25px var(--mono)">${tc}</span><span class="mute" style="font-size:25px;width:150px">${h}</span>
        <span style="font-size:32px;font-weight:560">${txt.split(' ').map(w => `<span class="palabra e-w">${w} </span>`).join('')}</span></div>`).join('')}
    </div>
    ${VOZ ? '' : '<div class="rotulo" id="e-rot"><div><b>1</b>Escucha cualquier vídeo</div></div>'}
  `, (sec, q, qa) => {
    const [c, ctx] = canvas(980, 360, 'left:790px;top:250px');
    sec.appendChild(c);
    const palabras = qa('.e-w');
    return (lt, t) => {
      aparece(q('#e-video'), lt, 0.0, 0.4, 30);
      brota(q('#e-id'), lt, 6.2);
      const sep = P(lt, 2.0, 2.9, 'suave');
      q('#e-lv').style.opacity = sep; q('#e-lm').style.opacity = sep;
      ctx.clearRect(0, 0, 980, 360);
      const ent = P(lt, 0.15, 1.2, 'lineal');
      const n = 110, visibles = Math.floor(n * ent);
      const voz = i => 0.15 + 0.6 * Math.abs(Math.sin(i * 0.37 + t * 2.2)) * (0.5 + 0.5 * ruidoBarras[(i * 13) % 400]);
      const mus = i => 0.25 + 0.25 * Math.abs(Math.sin(i * 0.15 + t * 1.3));
      // mezcla (gris) que se separa en dos carriles
      ctx.save(); ctx.translate(0, M(130, 20, sep));
      barras(ctx, 980 * visibles / n, 120, visibles, i => voz(i) * M(0.6, 1, sep), sep > 0.05 ? '#43d6b5' : '#c9d1d9', 0.55, M(0.85, 1, sep));
      ctx.restore();
      ctx.save(); ctx.translate(0, M(130, 210, sep));
      barras(ctx, 980 * visibles / n, 120, visibles, i => mus(i) * M(0.6, 1, sep), sep > 0.05 ? '#7aa7ff' : '#c9d1d9', 0.55, M(0.5, 0.9, sep));
      ctx.restore();
      aparece(q('#e-tr'), lt, 3.4, 0.5, 30);
      palabras.forEach((w, i) => { w.style.opacity = M(0.15, 1, P(lt, 3.7 + i * 0.11, 3.9 + i * 0.11)); });
      if (!VOZ) aparece(q('#e-rot'), lt, 0.6, 0.5, 20);
    };
  });

  // ---------- 4. diseñar ----------
  const cmdDis = ['pouchvoice disenar narrador ', '"voz grave, cálida, de documental"'];
  escena('disenar', `
    <div class="tarjeta terminal" id="d-term"><div class="barra"><i></i><i></i><i></i><span>Terminal — pouchvoice</span></div>
      <pre id="d-pre"></pre>
      <div id="d-bar" style="margin:22px 40px 0;height:10px;border-radius:6px;background:rgba(255,255,255,.06);overflow:hidden">
        <div id="d-fill" style="height:100%;width:0;background:linear-gradient(90deg,#43d6b5,#3f8cff)"></div></div>
      <div id="d-res" style="margin:30px 40px 0;display:flex;gap:18px;flex-wrap:wrap">
        <div class="chip" style="font-size:27px"><span class="mute">Tono</span> 139 Hz</div>
        <div class="chip" style="font-size:27px"><span class="mute">Ritmo</span> 174 palabras/min</div>
        <div class="chip" style="font-size:27px"><span class="mute">Idioma</span> español</div>
      </div>
    </div>
    ${VOZ ? '' : '<div class="rotulo" id="d-rot"><div><b>2</b>Diseña voces describiéndolas</div></div>'}
  `, (sec, q) => {
    const [c, ctx] = canvas(1260, 90, 'left:330px;top:640px');
    q('#d-term').appendChild(c);
    c.style.left = '40px'; c.style.top = '450px';
    const env = L.frases[0].env.concat(L.frases[1].env);
    return (lt) => {
      aparece(q('#d-term'), lt, 0.0, 0.45, 40);
      const total = cmdDis.join('');
      const n = C(Math.floor((lt - 0.3) / 0.03), 0, total.length);
      const a = total.slice(0, Math.min(n, cmdDis[0].length));
      const b = n > cmdDis[0].length ? total.slice(cmdDis[0].length, n) : '';
      let html = `<span class="pr">$</span> ${esc(a)}<span class="arg">${esc(b)}</span>`;
      if (lt < 2.3) html += caret(lt);
      if (lt >= 2.3) html += `\n<span class="mute">· diseñando con Qwen3-TTS en MLX…</span>`;
      if (lt >= 3.6) html += `\n<span class="ok">✓ voz «narrador» lista</span>`;
      q('#d-pre').innerHTML = html;
      q('#d-bar').style.opacity = P(lt, 2.2, 2.4);
      q('#d-fill').style.width = `${100 * P(lt, 2.3, 3.5, 'suave')}%`;
      const r = q('#d-res');
      r.style.opacity = P(lt, 3.6, 4.0);
      r.style.transform = `translateY(${(1 - P(lt, 3.6, 4.0)) * 20}px)`;
      ctx.clearRect(0, 0, 1260, 90);
      const vis = P(lt, 3.8, 5.0, 'lineal');
      barras(ctx, 1260 * vis, 90, Math.max(1, Math.floor(120 * vis)), i => 0.08 + 0.92 * (env[Math.floor(i / 120 * env.length)] || 0), '#43d6b5', 0.5);
      if (!VOZ) aparece(q('#d-rot'), lt, 0.5, 0.5, 20);
    };
  });

  // ---------- 5. clonar ----------
  escena('clonar', `
    <div class="tarjeta terminal" id="c-term" style="top:120px;min-height:420px"><div class="barra"><i></i><i></i><i></i><span>Terminal — pouchvoice</span></div>
      <pre id="c-pre" style="font-size:26px"></pre></div>
    <div class="abs tarjeta" id="c-panel" style="left:290px;top:600px;width:1340px;padding:28px 40px">
      <div style="display:flex;justify-content:space-between"><span class="etiqueta">grabacion.m4a · 25 s</span>
      <span class="etiqueta" id="c-win" style="color:var(--acc)">ventana elegida: 12 s de voz limpia</span></div>
      <div id="c-pasos" style="display:flex;gap:34px;margin-top:150px;font-size:27px;font-weight:560">
        <span class="c-p">✓ voz aislada</span><span class="c-p">✓ transcrita</span><span class="c-p">✓ ventana elegida</span>
        <span class="c-p acc" style="margin-left:auto">✓ perfil «mi-voz» · similitud 0,86</span></div>
    </div>
    ${VOZ ? '' : '<div class="rotulo" id="c-rot"><div><b>3</b>Clona solo con permiso</div></div>'}
  `, (sec, q, qa) => {
    const [c, ctx] = canvas(1260, 110, '');
    q('#c-panel').appendChild(c);
    c.style.left = '40px'; c.style.top = '80px';
    return (lt) => {
      aparece(q('#c-term'), lt, 0.0, 0.45, 40);
      const c1 = 'pouchvoice clonar mi-voz grabacion.m4a';
      const n1 = C(Math.floor((lt - 0.3) / 0.035), 0, c1.length);
      let html = `<span class="pr">$</span> ${esc(c1.slice(0, n1))}`;
      if (lt < 1.9) html += caret(lt);
      if (lt >= 1.9) html += `\n<span class="err">✗ Falta --permiso</span>\n<span class="mute">  Solo se clonan voces con consentimiento expreso.</span>`;
      if (lt >= 2.6) {
        const c2 = '  --permiso "Es mi voz, la grabé yo"';
        const n2 = C(Math.floor((lt - 2.6) / 0.022), 0, c2.length);
        const parte = c2.slice(0, n2);
        const corte = parte.indexOf('"');
        html += `\n<span class="pr">$</span> ${esc(c1)} ` + (corte < 0 ? `<span class="arg">${esc(parte)}</span>` :
          `<span class="arg">${esc(parte.slice(0, corte))}</span><span class="ok">${esc(parte.slice(corte))}</span>`);
        if (lt < 3.5) html += caret(lt);
      }
      q('#c-pre').innerHTML = html;
      aparece(q('#c-panel'), lt, 3.4, 0.5, 30);
      ctx.clearRect(0, 0, 1260, 110);
      const sel = P(lt, 3.8, 4.6, 'suave');
      const a0 = 8 / 25 * 1260, a1 = M(a0, 20 / 25 * 1260, sel);
      if (sel > 0) { ctx.fillStyle = 'rgba(67,214,181,.14)'; ctx.fillRect(a0, 0, a1 - a0, 110);
        ctx.fillStyle = '#43d6b5'; ctx.fillRect(a0, 0, 3, 110); ctx.fillRect(a1 - 3, 0, 3, 110); }
      barras(ctx, 1260, 110, 150, i => {
        const x = i / 150 * 25;
        const habla = (x > 1 && x < 6) || (x > 8 && x < 20) || (x > 21.5 && x < 24);
        return habla ? 0.2 + 0.7 * ruidoBarras[(i * 11) % 400] : 0.04 + 0.05 * ruidoBarras[i % 400];
      }, '#c9d1d9', 0.5, 0.75);
      q('#c-win').style.opacity = sel;
      qa('.c-p').forEach((p, i) => aparece(p, lt, 4.0 + i * 0.3, 0.35, 12));
      if (!VOZ) aparece(q('#c-rot'), lt, 0.5, 0.5, 20);
    };
  });

  // ---------- 6. historias y doblaje ----------
  const pistas = [['narrador', '#43d6b5'], ['lucía', '#f5b85c'], ['música', '#7aa7ff']];
  const clipsH = [[0, 0.03, 0.3, 'Aquella noche, el faro…'], [1, 0.31, 0.52, '¿Quién anda ahí?'], [0, 0.53, 0.8, 'Nadie respondió.'],
    [1, 0.81, 0.97, 'Ya voy…'], [2, 0.0, 1.0, '']];
  const doblaje = [[0.02, 0.22, 0.25, '×1,15'], [0.27, 0.48, 0.18, '×0,92'], [0.52, 0.74, 0.26, '×1,21'], [0.78, 0.97, 0.2, '×1,05']];
  escena('historias', `
    <div class="abs tarjeta" id="h-ed" style="left:190px;top:190px;width:1540px;height:560px;padding:34px 40px">
      <div style="display:flex;justify-content:space-between"><span class="etiqueta" id="h-tit">Historia a varias voces</span>
      <span class="etiqueta" id="h-tit2" style="color:var(--acc)">Doblaje · cada frase en su hueco</span></div>
    </div>
    ${VOZ ? '' : '<div class="rotulo" id="h-rot"><div><b>4</b>Historias a varias voces y doblaje</div></div>'}
  `, (sec, q) => {
    const [c, ctx] = canvas(1460, 440, '');
    q('#h-ed').appendChild(c);
    c.style.left = '40px'; c.style.top = '96px';
    return (lt) => {
      aparece(q('#h-ed'), lt, 0.0, 0.45, 40);
      const cambio = P(lt, 4.6, 5.3, 'suave');
      q('#h-tit').style.opacity = 1 - cambio; q('#h-tit2').style.opacity = cambio;
      ctx.clearRect(0, 0, 1460, 440);
      ctx.font = '600 24px SF, sans-serif';
      const X0 = 190, W = 1460 - X0;
      if (cambio < 1) {   // editor de historia
        ctx.globalAlpha = 1 - cambio;
        pistas.forEach(([nom, col], k) => {
          const y = 20 + k * 130;
          ctx.fillStyle = col; ctx.fillText(nom, 0, y + 55);
          ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(X0, y, W, 90);
        });
        clipsH.forEach(([p, a, b, txt], k) => {
          const v = P(lt, 0.6 + k * 0.35, 0.95 + k * 0.35, 'rebote');
          if (v <= 0) return;
          const y = 20 + p * 130, x = X0 + a * W, w = (b - a) * W * Math.min(1, v);
          ctx.fillStyle = pistas[p][1]; ctx.globalAlpha = (1 - cambio) * (p === 2 ? 0.35 : 0.9);
          ctx.beginPath(); ctx.roundRect(x, y + 8, w, 74, 12); ctx.fill();
          ctx.globalAlpha = 1 - cambio;
          if (txt && v > 0.8) { ctx.fillStyle = '#06110e'; ctx.font = '600 22px SF, sans-serif'; ctx.fillText(txt, x + 16, y + 53); }
        });
        const ph = X0 + W * P(lt, 1.2, 4.6, 'lineal');
        ctx.fillStyle = '#eef1f4'; ctx.fillRect(ph, 0, 3, 400);
        ctx.globalAlpha = 1;
      }
      if (cambio > 0) {   // doblaje: original arriba, doblada abajo ajustada a cada hueco
        ctx.globalAlpha = cambio;
        ctx.font = '600 24px SF, sans-serif';
        ctx.fillStyle = '#8b95a1'; ctx.fillText('Original · EN', 0, 90);
        ctx.fillStyle = '#43d6b5'; ctx.fillText('Doblaje · ES', 0, 240);
        ctx.fillStyle = '#7aa7ff'; ctx.fillText('Música', 0, 375);
        doblaje.forEach(([a, b, natural, vel], k) => {
          ctx.fillStyle = 'rgba(201,209,217,.55)';
          ctx.beginPath(); ctx.roundRect(X0 + a * W, 40, (b - a) * W, 74, 12); ctx.fill();
          const ajuste = P(lt, 6.0 + k * 0.4, 6.7 + k * 0.4, 'suave');
          const largo = M(natural, b - a, ajuste);
          ctx.fillStyle = '#43d6b5';
          ctx.beginPath(); ctx.roundRect(X0 + a * W, 190, largo * W, 74, 12); ctx.fill();
          if (ajuste > 0.9) { ctx.fillStyle = '#06110e'; ctx.font = '700 24px SFMono, monospace'; ctx.fillText(vel, X0 + a * W + 18, 236); }
        });
        ctx.fillStyle = 'rgba(122,167,255,.3)';
        ctx.beginPath(); ctx.roundRect(X0, 330, W, 64, 12); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (!VOZ) aparece(q('#h-rot'), lt, 0.5, 0.5, 20);
    };
  });

  // ---------- 7. publicar ----------
  escena('publicar', `
    <div class="abs centro" id="p-val" style="top:520px"><div class="titular" style="font-size:130px">−14 <span class="acc">LUFS</span></div>
      <div class="mute" style="font-size:34px;margin-top:12px">pico −1,5 dBTP · listo para redes, podcast y vídeo</div></div>
    <div class="abs" id="p-chips" style="left:0;right:0;top:790px;display:flex;justify-content:center;gap:20px">
      <div class="chip">WAV</div><div class="chip">MP3</div><div class="chip">MP4</div></div>
    ${VOZ ? '' : '<div class="rotulo" id="p-rot"><div><b>5</b>Todo sale listo para publicar</div></div>'}
  `, (sec, q) => {
    const [c, ctx] = canvas(760, 400, 'left:580px;top:130px');
    sec.appendChild(c);
    return (lt) => {
      ctx.clearRect(0, 0, 760, 400);
      const cx = 380, cy = 380, r = 330;
      ctx.lineCap = 'round'; ctx.lineWidth = 26;
      ctx.strokeStyle = 'rgba(255,255,255,.07)';
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.stroke();
      // escala de −30 a −6 LUFS; aguja con rebote hasta −14
      const p = P(lt, 0.3, 2.3, 'rebote');
      const valor = M(-30, -14, p);
      const ang = Math.PI + (valor + 30) / 24 * Math.PI;
      const g = ctx.createLinearGradient(0, 0, 760, 0);
      g.addColorStop(0, '#3f8cff'); g.addColorStop(1, '#43d6b5');
      ctx.strokeStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, ang); ctx.stroke();
      ctx.fillStyle = '#eef1f4';
      ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 20, 0, 6.28); ctx.fill();
      ctx.font = '600 24px SFMono, monospace'; ctx.fillStyle = '#5a636e';
      ctx.fillText('−30', 22, 390); ctx.fillText('−6', 690, 390);
      aparece(q('#p-val'), lt, 2.2, 0.5, 30);
      [...q('#p-chips').children].forEach((ch, i) => brota(ch, lt, 2.6 + i * 0.15));
      if (!VOZ) aparece(q('#p-rot'), lt, 0.4, 0.5, 20);
    };
  });

  // ---------- 8. final ----------
  escena('final', `
    <div class="abs" style="left:0;right:0;top:230px;display:flex;justify-content:center;align-items:center;gap:44px">
      <div class="logo" id="f-logo">${ICONOS.onda}</div>
      <div class="titular" id="f-nom" style="font-size:150px">PouchVoice</div></div>
    <div class="abs centro titular" id="f-tag" style="top:440px;font-size:62px;font-weight:650">Tu estudio de voz, <span class="acc">en local.</span></div>
    <div class="abs" id="f-chips" style="left:0;right:0;top:600px;display:flex;justify-content:center;gap:18px">
      <div class="chip" style="font-size:26px">macOS · Apple Silicon</div><div class="chip" style="font-size:26px">Qwen3-TTS en MLX</div>
      <div class="chip" style="font-size:26px">Sin API ni cuenta</div><div class="chip" style="font-size:26px">Código abierto · MIT</div></div>
    <div class="abs" id="f-cmd" style="left:0;right:0;top:740px;display:flex;justify-content:center">
      <div class="tarjeta" style="padding:20px 34px;border-radius:16px;font:500 32px var(--mono)"><span class="acc">$</span> ./instalar.sh</div></div>
    <div class="abs" id="f-negro" style="inset:0;background:#000;opacity:0"></div>
  `, (sec, q) => {
    const [c, ctx] = canvas(1920, 1080, 'left:0;top:0;opacity:.55');
    sec.prepend(c);
    return (lt, t, d) => {
      brota(q('#f-logo'), lt, 0.1, 0.6);
      aparece(q('#f-nom'), lt, 0.3, 0.6, 30);
      aparece(q('#f-tag'), lt, 0.8, 0.6, 24);
      [...q('#f-chips').children].forEach((ch, i) => aparece(ch, lt, 1.4 + i * 0.15, 0.45, 18));
      aparece(q('#f-cmd'), lt, 2.3, 0.5, 18);
      q('#f-negro').style.opacity = P(lt, d - 0.9, d, 'lineal');
      // anillo de barras que respira con la voz
      ctx.clearRect(0, 0, 1920, 1080);
      const nv = nivelVoz(t);
      const n = 120;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        const largo = 20 + 60 * nv * ruidoBarras[(i * 5 + Math.floor(t * 30)) % 400] + 10 * Math.sin(t * 2 + i * 0.3);
        const r0 = 470 * P(lt, 0, 1.2);
        ctx.strokeStyle = i % 2 ? 'rgba(67,214,181,.5)' : 'rgba(63,140,255,.4)';
        ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(960 + Math.cos(a) * r0, 470 + Math.sin(a) * r0 * 0.62);
        ctx.lineTo(960 + Math.cos(a) * (r0 + largo), 470 + Math.sin(a) * (r0 + largo) * 0.62);
        ctx.stroke();
      }
    };
  });

  // ---------- subtítulos (solo versión con voz) ----------
  const subs = nodo('<div id="subs"></div>');
  raiz.appendChild(subs);
  const grupos = [];
  L.palabras.forEach((ws, fi) => {
    if (fi === 0 || fi === L.palabras.length - 1) return;   // esas frases ya salen como titular
    let g = [];
    ws.forEach((w, i) => {
      g.push(w);
      if (g.length >= 7 || /[.,:;]$/.test(w.w) && g.length >= 3 || i === ws.length - 1) { grupos.push(g); g = []; }
    });
  });
  grupos.forEach((g, i) => { g.ini = g[0].s - 0.12; g.fin = i + 1 < grupos.length ? Math.min(grupos[i + 1][0].s - 0.12, g[g.length - 1].e + 0.6) : g[g.length - 1].e + 0.6; });

  // ---------- reloj común: transiciones de escena y subtítulos ----------
  PF.on(t => {
    for (const { e, sec, fn } of actualizar) {
      if (t < e.s || t >= e.s + e.d) continue;
      const lt = t - e.s;
      const entra = P(lt, 0, 0.35, 'salida'), sale = P(lt, e.d - 0.3, e.d, 'entrada');
      sec.style.opacity = e.id === 'gancho' ? 1 - sale : entra * (1 - sale);
      sec.style.transform = `scale(${M(1.025, 1, entra) * M(1, 0.985, sale)})`;
      fn(lt, t, e.d);
    }
    if (!VOZ) { subs.style.display = 'none'; return; }
    const g = grupos.find(g => t >= g.ini && t < g.fin);
    if (!g) { subs.innerHTML = ''; return; }
    subs.innerHTML = g.map(w => {
      const color = t >= w.s && t < w.e + 0.05 ? 'var(--acc)' : t >= w.s ? 'var(--ink)' : 'rgba(238,241,244,.35)';
      return `<span class="w" style="color:${color}">${esc(w.w)}</span>`;
    }).join(' ');
    subs.style.opacity = P(t, g.ini, g.ini + 0.12) * (1 - P(t, g.fin - 0.12, g.fin));
  });

  // ---------- audio ----------
  const audio = (src, attrs) => raiz.appendChild(nodo(`<audio src="${src}" ${attrs}></audio>`));
  audio('audio/musica.wav', `data-start="0" data-duration="${L.total}" data-volume="${VOZ ? 0.62 : 0.85}" data-fade-out="1.2" ${VOZ ? 'data-duck="voz"' : ''}`);
  audio('audio/efectos.wav', `data-start="0" data-duration="${L.total}" data-volume="0.55"`);
  if (VOZ) L.frases.forEach(f => audio(f.src, `data-start="${f.s}" data-group="voz" data-volume="1"`));
})();
