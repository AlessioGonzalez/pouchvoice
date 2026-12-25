/* Muestras reales de PouchVoice: suenan solo al pulsar. */
(() => {
  const {voces} = window.MUESTRAS, $ = id => document.getElementById(id), audio = new Audio(), st = {voz: 'narrador', ef: 'ninguno'};
  audio.preload = 'none';
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const palabras = voces.narrador.palabras.map(([p]) => { const i = document.createElement('i'); i.textContent = p; $('frase').append(i, ' '); return i; });
  const pinta = () => { const t = audio.currentTime; palabras.forEach((p, i) => p.classList.toggle('ya', audio.paused && !t || t >= voces[st.voz].palabras[i][1] - .03)); if (!audio.paused) requestAnimationFrame(pinta); };
  const boton = () => { $('oir').innerHTML = svg(audio.paused ? 'M7 4l14 8-14 8z' : 'M6 4h4v16H6zM14 4h4v16h-4z'); $('oir').setAttribute('aria-label', audio.paused ? 'Escuchar la muestra' : 'Pausar'); pinta(); };
  const suena = () => { $('estado').textContent = ''; audio.play().catch(e => { if (e.name !== 'AbortError') $('estado').textContent = 'No se ha podido reproducir el audio. Recarga la página y prueba otra vez.'; }); };
  const carga = toca => { audio.src = `web/voces/${st.voz}-${st.ef}.m4a`; boton(); if (toca) suena(); };
  ['play', 'pause'].forEach(e => audio.addEventListener(e, boton));
  audio.addEventListener('ended', () => { audio.currentTime = 0; boton(); });
  $('oir').onclick = () => audio.paused ? suena() : audio.pause();
  document.querySelectorAll('[data-voz]').forEach(b => { b.onclick = () => { st.voz = b.dataset.voz; document.querySelectorAll('[data-voz]').forEach(x => x.setAttribute('aria-pressed', x === b)); carga(true); }; });
  $('efecto').onchange = e => { st.ef = e.target.value; carga(true); };
  document.querySelectorAll('[data-copia]').forEach(b => { b.onclick = async () => { const c = $(b.dataset.copia); try { await navigator.clipboard.writeText(c.textContent); b.textContent = 'Copiado'; } catch { getSelection().selectAllChildren(c); b.textContent = 'Usa ⌘C'; } setTimeout(() => { b.textContent = 'Copiar'; }, 1800); }; });
  carga(false);
})();
