"""Pone la portada en docs/informe.html: título corto, botones de descarga, instalación y vídeo con voz.

Uso: python3 -I scripts/portada.py
Antes: python3 -I <skill informe-cientifico>/md2html.py docs/informe.md docs/informe.html
Se puede ejecutar varias veces: cada vez sustituye la portada anterior, no la duplica.
"""
import base64
import html
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1]
page_path = root / 'docs/informe.html'
video = root / 'docs/PouchVoice-video.mp4'
poster = root / 'video/poster.jpg'
guion = root / 'video/narracion/guion.txt'
repo = 'https://github.com/AlessioGonzalez/pouchvoice'
version = '1.0.0'

page = page_path.read_text(encoding='utf-8')
title = html.unescape(re.search(r'<title>(.*?)</title>', page, re.S).group(1))

style = """/* portada:inicio */
.hero .cta{display:flex;flex-wrap:wrap;justify-content:center;gap:.8rem;margin:2rem 0 0}
.hero .download,.hero .ghost{display:inline-flex;align-items:center;gap:.7em;padding:1em 1.4em;border-radius:12px;font:700 1.05rem var(--sans);text-decoration:none}
.hero .download{background:#a5ece0;color:#09262a}
.hero .download:hover{background:#d7fff7}
.hero .ghost{color:#e6f7f4;border:1px solid #ffffff3d;background:#ffffff0a}
.hero .ghost:hover{background:#ffffff1a}
.hero .download:focus-visible,.hero .ghost:focus-visible{outline:3px solid white;outline-offset:5px}
.hero p.package{font:.92rem/1.6 var(--sans)!important}
.hero .install{max-width:39rem;margin:1.2rem auto;font:1rem/1.6 var(--sans);text-align:left;color:#c3cad1;background:#ffffff09;border:1px solid #ffffff24;padding:1rem 1.5rem;border-radius:12px}
.hero .install summary{cursor:pointer;font-weight:650;color:#f2f4f6}
.hero .install a{color:#a5ece0}
.hero .install code{font:.88em var(--mono);color:#e6f7f4;overflow-wrap:anywhere}
.hero .film{max-width:52rem;margin:2.4rem auto 0}
.hero .film video{width:100%;height:auto;display:block;border-radius:16px;background:#000;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)}
.hero .film .install{max-width:52rem}
@media print{.hero .cta,.hero .package,.hero .install,.hero .film{display:none!important}}
/* portada:fin */"""

intro = f'''<!-- portada:inicio -->
<div class="cta">
<a class="download" href="{repo}/archive/refs/heads/main.zip"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2v13m-6-6 6 6 6-6M3 16v5h18v-5"/></svg>Descargar el proyecto</a>
<a class="ghost" href="{repo}">Ver el código en GitHub</a>
<a class="ghost" href="./PouchVoice-replicar-desde-cero.pdf" download>Guía para replicarlo (PDF)</a>
<a class="ghost" href="./index.html">Volver a la web</a>
</div>
<p class="package">PouchVoice {version} · Para macOS con chip de Apple · ZIP del repositorio, sin modelos (se descargan al instalar)<br>Probado en un Mac con chip M5 y 24 GB. Sin cuenta, sin API y sin enviar audio a ningún servidor.</p>
<details class="install" open><summary>Empezar en 3 pasos</summary>
<ol><li>Instala <a href="https://brew.sh">Homebrew</a> si no lo tienes y deja unos 18 GB libres para los modelos de voz.</li>
<li>Descarga el proyecto y ejecuta <code>bash instalar.sh --modelos</code>, como explica el <a href="#3-1-instalar">apartado 3.1</a>.</li>
<li>Diseña tu primera voz: <code>pouchvoice disenar narrador "voz grave y cálida, narrador de documental"</code> y después <code>pouchvoice decir narrador "Hola" -o hola.wav</code>.</li></ol>
</details>
'''
if video.exists() and poster.exists():
    data = 'data:image/jpeg;base64,' + base64.b64encode(poster.read_bytes()).decode()
    lineas = [l.strip() for l in guion.read_text(encoding='utf-8').splitlines() if l.strip()]
    texto = '\n'.join(f'<li>{html.escape(l)}</li>' for l in lineas)
    intro += f'''<section class="film" aria-labelledby="film-title">
<p class="kicker" id="film-title">Cómo funciona · vídeo con voz</p>
<video controls preload="metadata" playsinline width="1920" height="1080" poster="{data}" aria-describedby="film-transcript">
<source src="./{video.name}" type="video/mp4">
<a href="./{video.name}">Descargar el vídeo en MP4</a>
</video>
<details class="install" id="film-transcript"><summary>Transcripción de la narración</summary>
<p>Las dos primeras frases las dice «narrador», una voz diseñada con PouchVoice a partir de una descripción: no es la voz de ninguna persona real. El resto lo dice una voz clonada con permiso.</p>
<ol>{texto}</ol>
</details>
</section>
'''
intro += '<!-- portada:fin -->\n'

# 1. estilos
page = re.sub(r'/\* portada:inicio \*/.*?/\* portada:fin \*/', '', page, flags=re.S)
page = page.replace('</style>', style + '</style>', 1)
# 2. cabecera: título corto y el largo como entradilla
head = re.compile(r'(<div class="hero-in"><p class="kicker">[^<]*</p>\n)<h1[^>]*>.*?</h1>(?:<p class="lead">.*?</p>)?\n', re.S)
if not head.search(page):
    sys.exit('No encuentro la cabecera del informe en docs/informe.html')
page = head.sub(lambda m: m.group(1) + '<h1>PouchVoice</h1><p class="lead">' + html.escape(title, quote=False) + '</p>\n', page, count=1)
# 3. botones, instalación y vídeo, justo antes de la figura de la cabecera
page = re.sub(r'<!-- portada:inicio -->.*?<!-- portada:fin -->\n', '', page, flags=re.S)
anchor = '</p>\n<figure>'
if page.count('<p class="meta">') != 1 or anchor not in page:
    sys.exit('No encuentro la figura de la cabecera en docs/informe.html')
page = page.replace(anchor, '</p>\n' + intro + '<figure>', 1)
page_path.write_text(page, encoding='utf-8')
print('Portada actualizada en', page_path.relative_to(root))
