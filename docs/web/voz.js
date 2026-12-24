/* Reproduce las muestras reales y sigue la voz: palabras, onda y orden. Tiempos medidos con PouchScribe. */
(() => {
  const {voces} = window.MUESTRAS, $ = id => document.getElementById(id);
  const audio = new Audio(), onda = $('onda'), marco = $('portada');
  audio.preload = 'none';
  const st = {voz: 'narrador', ef: 'ninguno'};
  const barras = Array.from({length: 120}, () => onda.appendChild(document.createElement('i')));
  const palabras = [...document.querySelectorAll('[data-p]')];
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l14 8-14 8z"/></svg>';
  const PAUSA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
  let raf = 0;

  function pinta() {
    const v = voces[st.voz], t = audio.currentTime, d = audio.duration || v.dura;
    palabras.forEach((p, i) => p.classList.toggle('ya', t >= v.palabras[i][1] - .03));
    barras.forEach((b, i) => b.classList.toggle('ya', t > 0 && i / 120 <= t / d));
    onda.setAttribute('aria-valuenow', Math.round(t / d * 100));
    if (!audio.paused) raf = requestAnimationFrame(pinta);
  }
  function boton() {
    const s = !audio.paused;
    $('oir').innerHTML = s ? PAUSA : PLAY;
    $('oir').setAttribute('aria-label', s ? 'Pausar' : 'Escuchar la frase');
    marco.classList.toggle('sonando', s);
    cancelAnimationFrame(raf); pinta();
  }
  function suena() {
    audio.play().catch(e => { if (e.name !== 'AbortError') $('estado').textContent = 'No se ha podido reproducir el audio. Recarga la página y prueba otra vez.'; });
  }
  function carga(toca) {
    audio.src = `web/voces/${st.voz}-${st.ef}.m4a`;
    document.body.dataset.voz = st.voz;
    voces[st.voz].ondas[st.ef].forEach((a, i) => barras[i].style.setProperty('--a', a));
    $('orden').textContent = `pouchvoice decir ${st.voz} "Esta voz no existe. …"${st.ef === 'ninguno' ? '' : ' --efecto ' + st.ef} -o frase.wav`;
    boton();
    if (toca) suena();
  }
  ['play', 'pause'].forEach(e => audio.addEventListener(e, boton));
  audio.addEventListener('ended', () => { audio.currentTime = 0; boton(); });
  $('oir').onclick = () => audio.paused ? suena() : audio.pause();
  onda.onclick = e => { const r = onda.getBoundingClientRect(); audio.currentTime = (e.clientX - r.left) / r.width * (audio.duration || voces[st.voz].dura); suena(); };
  onda.onkeydown = e => { const k = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (k) { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime + k); pinta(); } };
  for (const g of document.querySelectorAll('[data-k]')) g.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    st[g.dataset.k] = b.dataset.v;
    g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    carga(true);
  };
  for (const b of document.querySelectorAll('[data-copia]')) b.onclick = async () => {
    const c = $(b.dataset.copia);
    try { await navigator.clipboard.writeText(c.textContent); b.textContent = 'Copiado'; }
    catch { getSelection().selectAllChildren(c); b.textContent = 'Usa ⌘C'; }
    setTimeout(() => { b.textContent = 'Copiar'; }, 1800);
  };
  // Lo que suena ahora mismo, para la cabeza 3D: energía, apertura, silbido y redondez en el instante pedido.
  const habla = {};
  for (const k in window.HABLA) habla[k] = Uint8Array.from(atob(window.HABLA[k]), c => c.charCodeAt(0));
  window.vozAhora = atras => {
    const o = habla[`${st.voz}-${st.ef}`], x = (audio.currentTime - atras) * 40, k = Math.floor(x), f = x - k;
    const lee = j => audio.paused || x < 0 || !o ? 0 : ((o[k * 4 + j] || 0) * (1 - f) + (o[k * 4 + 4 + j] || 0) * f) / 255;
    return {voz: st.voz, ef: st.ef, suena: !audio.paused, pos: audio.currentTime / (audio.duration || voces[st.voz].dura), nivel: lee(0), abre: lee(1), silbo: lee(2), redondo: lee(3)};
  };
  carga(false);
})();

/* El vídeo enseña su carátula limpia con un botón. Los controles del navegador salen al reproducir. */
for (const v of document.querySelectorAll('video[controls]')) {
  const m = document.createElement('div'), b = document.createElement('button');
  m.className = 'marco'; b.type = 'button'; b.className = 'ver'; b.setAttribute('aria-label', 'Reproducir el vídeo');
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4l14 8-14 8z"/></svg>';
  v.replaceWith(m); m.append(v, b); v.controls = false;
  const abre = () => { v.controls = true; b.remove(); };
  b.onclick = () => { abre(); v.focus(); v.play().catch(() => {}); };
  v.addEventListener('play', abre, {once: true});
}

/* La firma del pie espera apagada y se enciende una vez, al llegar a ella. */
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
  const f = document.querySelector('.firma'); f.classList.add('espera');
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { f.classList.replace('espera', 'suena'); o.disconnect(); } }, {threshold: .5}).observe(f);
}

/* «Seis órdenes»: la pared de hornacinas llega cuando la sección se acerca. Sin WebGL o con movimiento reducido queda la lista. */
(() => {
  const sec = document.getElementById('funciones'), raiz = document.documentElement, calma = matchMedia('(prefers-reduced-motion:reduce)');
  if (!raiz.classList.contains('con-pared')) return;
  const prueba = document.createElement('canvas').getContext('webgl2');
  if (!prueba) { raiz.classList.remove('con-pared'); return; }
  prueba.getExtension('WEBGL_lose_context')?.loseContext();
  let pared = null, pidiendo = false, cerca = false, rota = false;
  const lista = () => { rota = true; pared = null; raiz.classList.remove('con-pared'); };
  const trae = async () => {
    if (!cerca || pared || pidiendo || rota) return;
    pidiendo = true;
    try { const m = await import('./galeria.js'); pared = await m.monta(sec, lista); if (!pared && !rota) lista(); }
    catch (e) { lista(); console.warn('Pared: se queda la lista', e); }
    pidiendo = false;
    if (!cerca && pared) { pared.quita(); pared = null; }
  };
  new IntersectionObserver(es => { cerca = es.at(-1).isIntersecting; trae(); }, {rootMargin: '100% 0px'}).observe(sec);
  // Lejos se libera el contexto WebGL.
  new IntersectionObserver(es => { if (!es.at(-1).isIntersecting && pared) { pared.quita(); pared = null; } }, {rootMargin: '160% 0px'}).observe(sec);
  calma.addEventListener('change', () => { if (calma.matches) { pared?.quita(); lista(); } });
})();
