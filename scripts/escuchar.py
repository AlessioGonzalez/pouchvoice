"""PouchVoice · escuchar: "oír" un vídeo o audio, analizar sus voces e identificarlas.

Se usa con el comando `pouchvoice escuchar <orden> ...` (entorno de PouchVoice: numpy + sherpa-onnx).

Órdenes:
  analizar <url|archivo> [-o DIR] [--sin-aislar] [--hablantes N]
  identificar <url|archivo|DIR_de_analizar> [--top N]
  registrar <nombre> <url|archivo> [--origen TEXTO] [--sin-aislar]
  biblioteca
  poblar [--edge] [--eleven] [--mac]      (sin opciones: las tres)
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import os

import numpy as np
import sherpa_onnx

HOME = Path(os.environ.get('POUCHVOICE_HOME', Path.home() / '.local/share/pouchvoice')).expanduser()
BIB = HOME / 'huellas'
PY_VENV = HOME / 'venv/bin/python'


def modelo(nombre: str) -> Path:
    """Busca un modelo en PouchVoice y, si no está, en la carpeta de PouchScribe."""
    for d in (HOME / 'models', Path.home() / '.local/share/pouchscribe/models',
              Path.home() / '.local/share/transcribir/models'):
        if (d / nombre).is_file():
            return d / nombre
    return HOME / 'models' / nombre


EMB_MODELO = modelo('3dspeaker_campplus_voxceleb.onnx')
UVR_MODELO = modelo('UVR-MDX-NET-Voc_FT.onnx')
TEXTO_MUESTRA = ('¿Cómo se hace un vídeo corto que la gente vea hasta el final? Con ocho piezas, siempre en el '
                 'mismo orden. Si te saltas una, se bajan a mitad. Primero, el gancho: algo que rompe con todo '
                 'lo que venían viendo y les hace frenar.')
# Parecido de huella (coseno, CAM++). Orientativo: la misma voz en dos tramos del mismo audio da ~0,95.
UMBRALES = [(0.70, 'misma voz (casi seguro)'), (0.55, 'probablemente la misma voz'),
            (0.40, 'voz parecida, no la misma'), (-1, 'voz distinta')]


def aviso(t: str) -> None:
    print(f'[pouchvoice] {t}', file=sys.stderr, flush=True)


def herramienta(n: str) -> str:
    for r in (shutil.which(n), f'/opt/homebrew/bin/{n}', str(Path.home() / '.local/bin' / n)):
        if r and Path(r).exists():
            return r
    raise SystemExit(f'Falta {n}')


def transcriptor() -> str:
    for n in ('pouchscribe', 'transcribir'):
        try:
            return herramienta(n)
        except SystemExit:
            pass
    raise SystemExit('Falta PouchScribe (comando pouchscribe): instálalo primero.')


def correr(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        raise SystemExit(f'Falló {Path(cmd[0]).name}:\n{(r.stderr or r.stdout).strip()[-2000:]}')
    return r


# ---------- audio ----------

def obtener(fuente: str, carpeta: Path) -> Path:
    """Guarda el audio original como WAV 44,1 kHz estéreo."""
    destino = carpeta / 'original.wav'
    entrada = fuente
    if re.match(r'https?://', fuente):
        correr([herramienta('yt-dlp'), '-q', '--no-warnings', '--no-playlist', '-x', '--audio-format', 'wav',
                '-o', str(carpeta / 'descarga.%(ext)s'), fuente])
        entrada = str(next(carpeta.glob('descarga.*')))
    correr([herramienta('ffmpeg'), '-nostdin', '-v', 'error', '-y', '-i', entrada, '-vn', '-ac', '2', '-ar', '44100',
            '-c:a', 'pcm_s16le', str(destino)])
    for f in carpeta.glob('descarga.*'):
        f.unlink()
    return destino


def leer(p: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(p)) as f:
        canales, sr = f.getnchannels(), f.getframerate()
        x = np.frombuffer(f.readframes(f.getnframes()), np.int16).astype(np.float32) / 32768
    return x.reshape(-1, canales).T, sr  # (canales, muestras)


def escribir(p: Path, x: np.ndarray, sr: int) -> None:
    x = np.atleast_2d(x)
    with wave.open(str(p), 'wb') as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(sr)
        f.writeframes((np.clip(x.T, -1, 1) * 32767).astype(np.int16).tobytes())


def a_16k(origen: Path, destino: Path) -> Path:
    correr([herramienta('ffmpeg'), '-nostdin', '-v', 'error', '-y', '-i', str(origen), '-ac', '1', '-ar', '16000',
            '-c:a', 'pcm_s16le', str(destino)])
    return destino


def aislar(original: Path, carpeta: Path) -> tuple[Path, Path]:
    """Separa voz y música con UVR MDX-Net (sherpa-onnx). Devuelve (voz, música) a 44,1 kHz."""
    cfg = sherpa_onnx.OfflineSourceSeparationConfig(model=sherpa_onnx.OfflineSourceSeparationModelConfig(
        uvr=sherpa_onnx.OfflineSourceSeparationUvrModelConfig(model=str(UVR_MODELO)), num_threads=4, provider='cpu'))
    if not cfg.validate():
        raise SystemExit(f'Falta el modelo de separación {UVR_MODELO}')
    x, sr = leer(original)
    salida = sherpa_onnx.OfflineSourceSeparation(cfg).process(sample_rate=sr, samples=np.ascontiguousarray(x))
    voz, musica = carpeta / 'voz.wav', carpeta / 'musica.wav'
    escribir(voz, np.asarray(salida.stems[0].data), salida.sample_rate)
    escribir(musica, np.asarray(salida.stems[1].data), salida.sample_rate)
    return voz, musica


# ---------- medidas ----------

_extractor = None


def huella(x: np.ndarray) -> np.ndarray:
    """Huella de voz media sobre ventanas de 6 s (x: mono 16 kHz)."""
    global _extractor
    if _extractor is None:
        _extractor = sherpa_onnx.SpeakerEmbeddingExtractor(
            sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=str(EMB_MODELO)))
    n = 6 * 16000
    es = []
    for i in range(0, max(len(x) - n // 2, 1), n):
        t = x[i:i + n]
        if len(t) < 16000:
            continue
        s = _extractor.create_stream(); s.accept_waveform(16000, t); s.input_finished()
        e = np.array(_extractor.compute(s)); es.append(e / np.linalg.norm(e))
    if not es:
        raise SystemExit('Audio demasiado corto para sacar la huella (mínimo 1 s de voz)')
    m = np.mean(es, 0)
    return m / np.linalg.norm(m)


def tono(x: np.ndarray) -> dict:
    """F0 por autocorrelación en tramos con voz (mono 16 kHz)."""
    n, f0 = 640, []
    for i in range(0, len(x) - n, 320):
        w = x[i:i + n]
        if np.sqrt((w ** 2).mean()) < 0.02:
            continue
        w = w - w.mean(); c = np.correlate(w, w, 'full')[n - 1:]
        lo, hi = 16000 // 400, 16000 // 65
        k = lo + int(np.argmax(c[lo:hi]))
        if c[0] > 0 and c[k] > 0.45 * c[0]:
            f0.append(16000 / k)
    if len(f0) < 20:
        return {}
    f0 = np.array(f0)
    med = float(np.median(f0))
    registro = 'grave' if med < 120 else 'media-grave' if med < 165 else 'media-aguda' if med < 210 else 'aguda'
    return {'f0_mediana_hz': round(med), 'f0_p10_hz': round(float(np.percentile(f0, 10))),
            'f0_p90_hz': round(float(np.percentile(f0, 90))), 'registro': registro,
            'variacion_semitonos': round(float(12 * np.log2(np.percentile(f0, 90) / np.percentile(f0, 10))), 1)}


def db(v: float) -> float:
    return round(float(20 * np.log10(max(v, 1e-9))), 1)


def calidad(original: Path, voz16: np.ndarray | None, musica: Path | None, voz: Path | None) -> dict:
    r = subprocess.run([herramienta('ffmpeg'), '-nostdin', '-hide_banner', '-i', str(original),
                        '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    txt = r.stderr.split('Summary:')[-1]
    lufs = re.search(r'I:\s+(-?[\d.]+) LUFS', txt)
    pico = re.search(r'Peak:\s+(-?[\d.]+|-inf) dBFS', txt)
    x, _ = leer(original)
    q = {'volumen_lufs': float(lufs.group(1)) if lufs else None,
         'pico_dbtp': float(pico.group(1)) if pico and pico.group(1) != '-inf' else None,
         'muestras_saturadas': int((np.abs(x) >= 0.999).sum())}
    if voz16 is not None and len(voz16) > 3200:
        rms = np.sqrt(np.convolve(voz16 ** 2, np.ones(1600) / 1600, 'valid')[::800])
        q['ruido_fondo_voz_db'] = db(float(np.percentile(rms, 10)))
    if musica and voz:
        m, _ = leer(musica); v, _ = leer(voz)
        q['musica_respecto_voz_db'] = round(db(float(np.sqrt((m ** 2).mean()))) - db(float(np.sqrt((v ** 2).mean()))), 1)
    return q


def consejos(q: dict, hablantes: list[dict]) -> list[str]:
    c = []
    if q.get('volumen_lufs') is not None:
        if q['volumen_lufs'] < -16:
            c.append(f"Volumen bajo ({q['volumen_lufs']} LUFS): para Reels/TikTok/YouTube apunta a -14 LUFS.")
        elif q['volumen_lufs'] > -12:
            c.append(f"Volumen muy alto ({q['volumen_lufs']} LUFS): las plataformas lo bajarán; apunta a -14 LUFS.")
    if (q.get('pico_dbtp') or -99) > -1:
        c.append(f"Picos de {q['pico_dbtp']} dBTP: deja margen hasta -1 dBTP con un limitador.")
    if q.get('muestras_saturadas', 0) > 100:
        c.append(f"{q['muestras_saturadas']} muestras saturadas: hay distorsión; graba o mezcla más bajo.")
    if q.get('musica_respecto_voz_db') is not None and q['musica_respecto_voz_db'] > -12:
        c.append(f"La música va solo {-q['musica_respecto_voz_db']} dB por debajo de la voz: bájala a -15/-20 dB "
                 'o usa ducking para que la voz se entienda.')
    if q.get('ruido_fondo_voz_db') is not None and q['ruido_fondo_voz_db'] > -45:
        c.append(f"Ruido de fondo alto bajo la voz ({q['ruido_fondo_voz_db']} dB): reduce ruido o graba en sitio más callado.")
    for h in hablantes:
        ppm = h.get('palabras_por_minuto')
        if ppm and ppm > 185:
            c.append(f"{h['hablante']} habla a {ppm} ppm: ritmo de vídeo corto; para explicar, 150-170 ppm se entiende mejor.")
        elif ppm and ppm < 120:
            c.append(f"{h['hablante']} habla a {ppm} ppm: lento para redes; recorta pausas o sube a 150+ ppm.")
        if h.get('variacion_semitonos') is not None and h['variacion_semitonos'] < 4:
            c.append(f"{h['hablante']} tiene poca variación de tono ({h['variacion_semitonos']} semitonos): suena monótono.")
    return c or ['Sin problemas claros de sonido.']


# ---------- biblioteca ----------

def bib_cargar() -> list[dict]:
    f = BIB / 'biblioteca.json'
    return json.loads(f.read_text(encoding='utf-8')) if f.is_file() else []


def bib_añadir(nombre: str, emb: np.ndarray, origen: str) -> str:
    BIB.mkdir(parents=True, exist_ok=True)
    vid = re.sub(r'[^a-z0-9]+', '-', nombre.lower()).strip('-')
    np.save(BIB / f'{vid}.npy', emb.astype(np.float32))
    lista = [v for v in bib_cargar() if v['id'] != vid]
    lista.append({'id': vid, 'nombre': nombre, 'origen': origen, 'fecha': dt.date.today().isoformat()})
    (BIB / 'biblioteca.json').write_text(json.dumps(sorted(lista, key=lambda v: v['id']), ensure_ascii=False, indent=1),
                                         encoding='utf-8')
    return vid


def bib_quitar(nombre: str) -> bool:
    """Quita una huella de la biblioteca. Devuelve True si existía."""
    vid = re.sub(r'[^a-z0-9]+', '-', nombre.lower()).strip('-')
    lista = bib_cargar()
    resto = [v for v in lista if v['id'] != vid]
    (BIB / f'{vid}.npy').unlink(missing_ok=True)
    if len(resto) == len(lista):
        return False
    (BIB / 'biblioteca.json').write_text(json.dumps(resto, ensure_ascii=False, indent=1), encoding='utf-8')
    return True


def veredicto(s: float) -> str:
    return next(t for u, t in UMBRALES if s >= u)


def ranking(emb: np.ndarray, top: int) -> list[dict]:
    res = []
    for v in bib_cargar():
        f = BIB / f"{v['id']}.npy"
        if f.is_file():
            s = float(emb @ np.load(f))
            res.append({**v, 'parecido': round(s, 3), 'veredicto': veredicto(s)})
    return sorted(res, key=lambda r: -r['parecido'])[:top]


# ---------- órdenes ----------

def preparar(fuente: str, carpeta: Path, sin_aislar: bool) -> tuple[Path, Path, Path | None, Path | None]:
    carpeta.mkdir(parents=True, exist_ok=True)
    aviso('obteniendo audio')
    original = obtener(fuente, carpeta)
    voz = musica = None
    if not sin_aislar:
        aviso('separando voz y música (UVR MDX-Net)')
        voz, musica = aislar(original, carpeta)
    voz16 = a_16k(voz or original, carpeta / 'voz16.wav')
    return original, voz16, voz, musica


def cmd_analizar(a) -> None:
    carpeta = Path(a.o or tempfile.mkdtemp(prefix='pouchvoice-')).expanduser()
    original, voz16p, voz, musica = preparar(a.fuente, carpeta, a.sin_aislar)
    aviso('transcribiendo y separando hablantes')
    cmd = [transcriptor(), str(voz16p), '--formato', 'json,txt', '--salida', str(carpeta), '--hablantes']
    if a.hablantes:
        cmd.append(str(a.hablantes))
    correr(cmd)
    trans = json.loads((carpeta / 'voz16.json').read_text(encoding='utf-8'))
    x16 = leer(voz16p)[0][0]
    hablantes = []
    for h in sorted({s.get('speaker') or 'HABLANTE_1' for s in trans['segments']}):
        segs = [s for s in trans['segments'] if (s.get('speaker') or 'HABLANTE_1') == h]
        audio = np.concatenate([x16[int(s['start'] * 16000):int(s['end'] * 16000)] for s in segs])
        palabras = sum(len(s.get('words') or s['text'].split()) for s in segs)
        dur = sum(s['end'] - s['start'] for s in segs)
        info = {'hablante': h, 'segundos': round(dur, 1), 'palabras': palabras,
                'palabras_por_minuto': round(palabras / dur * 60) if dur else None, **tono(audio)}
        try:
            e = huella(audio)
            np.save(carpeta / f'{h}.npy', e)
            info['parecidas'] = ranking(e, 5)
        except SystemExit as err:
            info['huella'] = str(err)
        hablantes.append(info)
    q = calidad(original, x16, musica, voz)
    informe = {'fuente': a.fuente, 'idioma': trans.get('language'), 'aislada': not a.sin_aislar,
               'calidad': q, 'hablantes': hablantes, 'consejos': consejos(q, hablantes)}
    (carpeta / 'informe.json').write_text(json.dumps(informe, ensure_ascii=False, indent=1), encoding='utf-8')
    md = [f"# Escucha de {a.fuente}", '', f"Idioma: {informe['idioma']} · voz aislada de la música: "
          f"{'sí' if informe['aislada'] else 'no'}", '', '## Hablantes']
    for h in hablantes:
        md.append(f"- **{h['hablante']}**: {h['segundos']} s, {h['palabras_por_minuto']} ppm, "
                  f"tono {h.get('f0_mediana_hz', '?')} Hz ({h.get('registro', '?')}), "
                  f"variación {h.get('variacion_semitonos', '?')} semitonos")
        for p in h.get('parecidas', []):
            md.append(f"  - {p['parecido']:.3f} {p['nombre']} ({p['origen']}): {p['veredicto']}")
    md += ['', '## Sonido'] + [f'- {k}: {v}' for k, v in q.items()]
    md += ['', '## Cómo mejorarlo'] + [f'- {c}' for c in informe['consejos']]
    md += ['', '## Transcripción', '', (carpeta / 'voz16.txt').read_text(encoding='utf-8')]
    (carpeta / 'informe.md').write_text('\n'.join(md), encoding='utf-8')
    print(carpeta / 'informe.md')


def huellas_de(fuente: str, sin_aislar: bool) -> dict[str, np.ndarray]:
    p = Path(fuente).expanduser()
    if p.is_dir() and list(p.glob('HABLANTE_*.npy')):
        return {f.stem: np.load(f) for f in sorted(p.glob('HABLANTE_*.npy'))}
    with tempfile.TemporaryDirectory(prefix='pouchvoice-') as t:
        _, voz16p, _, _ = preparar(fuente, Path(t), sin_aislar)
        return {'VOZ': huella(leer(voz16p)[0][0])}


def cmd_identificar(a) -> None:
    if not bib_cargar():
        raise SystemExit('La biblioteca está vacía: ejecuta "poblar" o "registrar" primero.')
    for h, e in huellas_de(a.fuente, a.sin_aislar).items():
        print(f'== {h}')
        for r in ranking(e, a.top):
            print(f"{r['parecido']:.3f}  {r['nombre']:<42} {r['origen']:<30} {r['veredicto']}")


def cmd_registrar(a) -> None:
    e = next(iter(huellas_de(a.fuente, a.sin_aislar).values()))
    print('registrada:', bib_añadir(a.nombre, e, a.origen or a.fuente))


def cmd_biblioteca(_a) -> None:
    lista = bib_cargar()
    for v in lista:
        print(f"{v['id']:<45} {v['origen']:<30} {v['fecha']}")
    print(f'{len(lista)} voces en {BIB}')


def registrar_archivo(nombre: str, archivo: Path, origen: str) -> None:
    with tempfile.TemporaryDirectory() as t:
        bib_añadir(nombre, huella(leer(a_16k(archivo, Path(t) / 'm.wav'))[0][0]), origen)


def cmd_poblar(a) -> None:
    todas = not (a.edge or a.eleven or a.mac)
    with tempfile.TemporaryDirectory(prefix='pouchvoice-poblar-') as t:
        t = Path(t)
        if todas or a.eleven:
            import urllib.request
            datos = json.load(urllib.request.urlopen('https://api.elevenlabs.io/v1/voices', timeout=30))
            for v in datos.get('voices', []):
                if v.get('preview_url'):
                    f = t / f"{v['voice_id']}.mp3"
                    urllib.request.urlretrieve(v['preview_url'], f)
                    registrar_archivo(f"ElevenLabs {v['name'].split(' - ')[0]}", f, 'ElevenLabs (voz de serie)')
            aviso(f"ElevenLabs: {len(datos.get('voices', []))} voces de serie")
        if todas or a.edge:
            subprocess.run([herramienta('uv'), 'pip', 'install', '-q', '--python', str(PY_VENV), 'edge-tts'], check=True)
            edge = str(PY_VENV.parent / 'edge-tts')
            lista = correr([edge, '--list-voices']).stdout.split('\n')
            voces = [l.split()[0] for l in lista if l.startswith('es-') or 'Multilingual' in l]
            for v in voces:
                f = t / f'{v}.mp3'
                if subprocess.run([edge, '--voice', v, '--text', TEXTO_MUESTRA, '--write-media', str(f)],
                                  capture_output=True).returncode == 0:
                    registrar_archivo(f'Edge {v}', f, 'Microsoft Edge TTS (gratis)')
            aviso(f'Edge: {len(voces)} voces')
        if todas or a.mac:
            lista = subprocess.run(['say', '-v', '?'], capture_output=True, text=True).stdout.splitlines()
            voces = [re.split(r'\s{2,}', l)[0].strip() for l in lista if re.search(r'\bes_[A-Z]{2}\b', l)]
            for v in voces:
                f = t / 'mac.aiff'
                if subprocess.run(['say', '-v', v, '-o', str(f), TEXTO_MUESTRA], capture_output=True).returncode == 0:
                    registrar_archivo(f'macOS {v}', f, 'macOS (say)')
            aviso(f'macOS: {len(voces)} voces')
    cmd_biblioteca(a)


def main() -> None:
    p = argparse.ArgumentParser(prog='pouchvoice escuchar')
    s = p.add_subparsers(dest='orden', required=True)
    x = s.add_parser('analizar'); x.add_argument('fuente'); x.add_argument('-o')
    x.add_argument('--sin-aislar', action='store_true'); x.add_argument('--hablantes', type=int)
    x.set_defaults(f=cmd_analizar)
    x = s.add_parser('identificar'); x.add_argument('fuente'); x.add_argument('--top', type=int, default=10)
    x.add_argument('--sin-aislar', action='store_true'); x.set_defaults(f=cmd_identificar)
    x = s.add_parser('registrar'); x.add_argument('nombre'); x.add_argument('fuente'); x.add_argument('--origen')
    x.add_argument('--sin-aislar', action='store_true'); x.set_defaults(f=cmd_registrar)
    s.add_parser('biblioteca').set_defaults(f=cmd_biblioteca)
    x = s.add_parser('poblar'); x.add_argument('--edge', action='store_true'); x.add_argument('--eleven', action='store_true')
    x.add_argument('--mac', action='store_true'); x.set_defaults(f=cmd_poblar)
    a = p.parse_args()
    a.f(a)


if __name__ == '__main__':
    main()
