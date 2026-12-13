"""PouchVoice · voces: crear y usar voces en local (Mac con chip de Apple, MLX). Sin cuentas ni pagos.

Órdenes (con el comando `pouchvoice`):
  disenar <nombre> "<descripción>" [--idioma es] [--muestra TEXTO]
  clonar <nombre> <audio|url> --permiso "<quién la autoriza y cómo>" [--texto-ref T] [--sin-aislar]
  decir <voz> ("texto" | -f archivo.txt) [-o salida.wav] [--velocidad 1.0] [--efecto NOMBRE] [--rapido]
  historia <guion.txt> [-o salida.wav]          líneas "voz: texto"; línea vacía = pausa
  doblar <carpeta> (--guion guion.json | --original) --voz V [--voz-hablante HABLANTE_1=V ...]
         [--video archivo] [-o salida] [--sin-musica]
  voces | borrar <nombre> | efectos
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
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import escuchar as oir  # noqa: E402

HOME = oir.HOME
VOCES = HOME / 'voces'
M_DISENO = 'mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16'
M_CLON = 'mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16'
M_RAPIDO = 'mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16'
SR = 24000
IDIOMAS = {'es': 'Spanish', 'en': 'English', 'fr': 'French', 'de': 'German', 'it': 'Italian', 'pt': 'Portuguese',
           'ja': 'Japanese', 'ko': 'Korean', 'zh': 'Chinese', 'ru': 'Russian'}
MUESTRAS = {
    'es': 'Hola, esta es mi voz. Puedo leer textos largos, contar historias y explicar cualquier cosa con calma y claridad.',
    'en': 'Hello, this is my voice. I can read long texts, tell stories and explain anything calmly and clearly.',
}
EFECTOS = {
    'podcast': 'highpass=f=80,acompressor=threshold=-18dB:ratio=3:attack=5:release=100,equalizer=f=3000:t=q:w=1:g=3',
    'radio': 'highpass=f=300,lowpass=f=3400,acompressor=threshold=-20dB:ratio=4',
    'telefono': 'highpass=f=400,lowpass=f=3000,aresample=8000,aresample=24000',
    'sala': 'aecho=0.8:0.85:40|70|110:0.25|0.18|0.12',
    'eco': 'aecho=0.8:0.7:250:0.3',
    'grave': 'asetrate=24000*0.9,aresample=24000,atempo=1.1111',
    'agudo': 'asetrate=24000*1.1,aresample=24000,atempo=0.9091',
}

_modelos: dict = {}


def aviso(t: str) -> None:
    oir.aviso(t)


def slug(nombre: str) -> str:
    s = re.sub(r'[^a-z0-9]+', '-', nombre.lower()).strip('-')
    if not s:
        raise SystemExit('Nombre de voz no válido')
    return s


def modelo(nombre: str):
    if nombre not in _modelos:
        from mlx_audio.tts.utils import load_model
        aviso(f'cargando {nombre.split("/")[-1]} (la primera vez se descarga)')
        _modelos[nombre] = load_model(nombre)
    return _modelos[nombre]


def juntar(resultados) -> np.ndarray:
    return np.concatenate([np.array(r.audio, dtype=np.float32).reshape(-1) for r in resultados])


def suavizar(x: np.ndarray, ms: int = 10) -> np.ndarray:
    n = min(len(x) // 2, SR * ms // 1000)
    if n:
        x = x.copy(); r = np.linspace(0, 1, n, dtype=np.float32)
        x[:n] *= r; x[-n:] *= r[::-1]
    return x


def silencio(seg: float) -> np.ndarray:
    return np.zeros(int(SR * seg), np.float32)


def trozos(texto: str, maximo: int = 220) -> list[str]:
    """Parte un texto largo en frases de hasta `maximo` caracteres."""
    frases = re.split(r'(?<=[.!?…;])\s+', ' '.join(texto.split()))
    out, cur = [], ''
    for f in frases:
        while len(f) > maximo:  # frase enorme: corta por comas o espacios
            corte = max(f.rfind(', ', 0, maximo), f.rfind(' ', 0, maximo))
            corte = corte if corte > 0 else maximo
            out.append(f[:corte + 1].strip()); f = f[corte + 1:].strip()
        if cur and len(cur) + len(f) + 1 > maximo:
            out.append(cur); cur = f
        else:
            cur = f'{cur} {f}'.strip()
    if cur:
        out.append(cur)
    return [t for t in out if t]


def ffmpeg(*args: str) -> None:
    oir.correr([oir.herramienta('ffmpeg'), '-nostdin', '-v', 'error', '-y', *args])


def filtro(x: np.ndarray, af: str) -> np.ndarray:
    with tempfile.TemporaryDirectory() as t:
        a, b = Path(t) / 'a.wav', Path(t) / 'b.wav'
        sf.write(a, x, SR); ffmpeg('-i', str(a), '-af', af, '-ar', str(SR), '-ac', '1', str(b))
        return sf.read(b, dtype='float32')[0]


def atempo(factor: float) -> str:
    partes = []
    while factor > 2.0:
        partes.append('atempo=2.0'); factor /= 2.0
    while factor < 0.5:
        partes.append('atempo=0.5'); factor /= 0.5
    return ','.join(partes + [f'atempo={factor:.4f}'])


def guardar(x: np.ndarray, salida: Path, velocidad: float = 1.0, efecto: str | None = None) -> Path:
    cadena = []
    if abs(velocidad - 1.0) > 1e-3:
        cadena.append(atempo(velocidad))
    if efecto:
        if efecto not in EFECTOS:
            raise SystemExit(f'Efecto desconocido: {efecto}. Disponibles: {", ".join(EFECTOS)}')
        cadena.append(EFECTOS[efecto])
    salida.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as t:
        a = Path(t) / 'a.wav'; sf.write(a, x, SR)
        if cadena:
            b = Path(t) / 'b.wav'; ffmpeg('-i', str(a), '-af', ','.join(cadena), str(b)); a = b
        normalizar(a, salida)
    return salida


def lufs(archivo: Path) -> float:
    r = subprocess.run([oir.herramienta('ffmpeg'), '-nostdin', '-hide_banner', '-i', str(archivo), '-af',
                        'ebur128', '-f', 'null', '-'], capture_output=True, text=True)
    m = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)
    return float(m[-1]) if m else -70.0


def medir(archivo: Path) -> tuple[float, float]:
    """Volumen integrado (LUFS) y pico real (dBTP, contando lo que pasa entre muestras)."""
    r = subprocess.run([oir.herramienta('ffmpeg'), '-nostdin', '-hide_banner', '-i', str(archivo), '-af',
                        'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    i = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)
    tp = re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', r.stderr)
    return (float(i[-1]) if i else -70.0, float(tp[-1]) if tp and tp[-1] != '-inf' else -99.0)


# AAC con el codificador de Apple: el nativo de ffmpeg 9.1 se queda colgado con algunos audios (visto con --efecto eco)
AAC = ['-c:a', 'aac_at', '-b:a', '192k']


def _normalizar_pcm(entrada: Path, salida: Path, objetivo: float, pico: float) -> None:
    """WAV a `objetivo` LUFS (±0,3) con el pico real por debajo de `pico` dBTP.

    El limitador trabaja a 4 veces la frecuencia de muestreo, así ve también los picos que aparecen
    entre muestras. Cuando el limitador recorta mucho, subir 1 dB de ganancia sube menos de 1 dB el
    volumen: el paso siguiente se corrige con lo que rindió el anterior.
    """
    ganancia, techo, previo = objetivo - lufs(entrada), pico - 0.5, None
    for _ in range(6):
        ffmpeg('-i', str(entrada), '-af', f'aresample=176400,volume={ganancia:.2f}dB,'
               f'alimiter=limit={10 ** (techo / 20):.4f}:attack=5:release=50:level=false,aresample=44100',
               '-ar', '44100', '-c:a', 'pcm_s16le', str(salida))
        vol, tp = medir(salida)
        if abs(objetivo - vol) < 0.3 and tp <= pico:
            return
        if tp > pico:
            techo -= tp - pico + 0.2
            previo = None
        rinde = 1.0
        if previo and abs(previo[1]) > 0.05:
            rinde = min(1.0, max(0.25, (vol - previo[0]) / previo[1]))
        paso = (objetivo - vol) / rinde
        previo = (vol, paso)
        ganancia += paso


def normalizar(entrada: Path, salida: Path, objetivo: float = -14.0, pico: float = -1.5) -> None:
    """Lleva el volumen a -14 LUFS con el pico real por debajo de -1,5 dBTP, en cualquier formato de salida."""
    if salida.suffix.lower() in ('.wav', '.flac', '.aif', '.aiff'):
        _normalizar_pcm(entrada, salida, objetivo, pico)
        return
    # MP3, AAC y OGG cambian el volumen y el pico real al comprimir. Se normaliza en WAV con margen,
    # se codifica y se ajusta solo la ganancia: se baja si el pico se pasa y se sube si queda margen.
    with tempfile.TemporaryDirectory() as t:
        w = Path(t) / 'n.wav'
        _normalizar_pcm(entrada, w, objetivo, pico - 0.7)
        codec = {'.mp3': ['-c:a', 'libmp3lame', '-b:a', '192k'], '.m4a': AAC, '.aac': AAC}.get(salida.suffix.lower(), [])
        ganancia = 0.0
        for _ in range(4):
            ffmpeg('-i', str(w), '-af', f'volume={ganancia:.2f}dB', *codec, str(salida))
            vol, tp = medir(salida)
            if tp > pico:
                ganancia -= tp - pico + 0.1
            elif objetivo - vol > 0.3 and tp < pico - 0.15:
                ganancia += min(objetivo - vol, pico - 0.1 - tp)
            else:
                return


# ---------- perfiles de voz ----------

def perfil(nombre: str) -> dict:
    d = VOCES / slug(nombre)
    if not (d / 'perfil.json').is_file():
        raise SystemExit(f'No existe la voz "{nombre}". Mira "pouchvoice voces".')
    p = json.loads((d / 'perfil.json').read_text(encoding='utf-8'))
    p['ref'] = str(d / 'ref.wav')
    return p


def guardar_perfil(nombre: str, ref: np.ndarray, datos: dict) -> Path:
    d = VOCES / slug(nombre)
    d.mkdir(parents=True, exist_ok=True)
    sf.write(d / 'ref.wav', ref, SR)
    datos = {'id': slug(nombre), 'nombre': nombre, 'fecha': dt.date.today().isoformat(), **datos}
    (d / 'perfil.json').write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding='utf-8')
    try:  # su huella entra en la biblioteca de escucha, para reconocerla después
        oir.registrar_archivo(f'PouchVoice {nombre}', d / 'ref.wav', f"PouchVoice ({datos['tipo']})")
    except SystemExit as e:
        aviso(f'sin huella: {e}')
    return d


def generar_frase(m, t: str, p: dict, lang: str) -> np.ndarray:
    """Una frase con tope de duración. A veces el modelo no cierra la frase y sigue hasta su límite
    (unos 170 s de audio): el tope sale del largo del texto (7 letras por segundo, 5 s como mínimo)
    y, si se alcanza, la frase se repite una vez."""
    tope = int(12 * max(5.0, len(t) / 7))  # el modelo genera 12 tokens por segundo de audio
    for intento in range(2):
        x = juntar(m.generate(text=t, ref_audio=p['ref'], ref_text=p['ref_text'], lang_code=lang, max_tokens=tope))
        if len(x) / SR < tope / 12 * 0.9:
            return x
        aviso('la frase no terminó a tiempo; se repite' if intento == 0 else 'la frase sigue sin terminar; se corta')
    return x


def hablar(p: dict, texto: str, rapido: bool = False) -> np.ndarray:
    m = modelo(M_RAPIDO if rapido else M_CLON)
    lang = IDIOMAS.get(p.get('idioma', 'es'), 'auto').lower()
    partes = []
    for i, t in enumerate(trozos(texto)):
        aviso(f'frase {i + 1}: {t[:60]}')
        partes += [suavizar(generar_frase(m, t, p, lang)), silencio(0.18)]
    return np.concatenate(partes[:-1]) if partes else silencio(0.1)


# ---------- órdenes ----------

def cmd_disenar(a) -> None:
    idioma = a.idioma
    muestra = a.muestra or MUESTRAS.get(idioma, MUESTRAS['en'])
    m = modelo(M_DISENO)
    aviso('diseñando la voz')
    x = suavizar(juntar(m.generate_voice_design(text=muestra, instruct=a.descripcion,
                                                language=IDIOMAS.get(idioma, 'auto'))))
    d = guardar_perfil(a.nombre, x, {'tipo': 'diseñada', 'descripcion': a.descripcion, 'idioma': idioma,
                                     'ref_text': muestra, 'permiso': 'voz sintética nueva'})
    guardar(x, d / 'muestra.wav')
    print(d / 'muestra.wav')


def cmd_clonar(a) -> None:
    if len(a.permiso.strip()) < 8:
        raise SystemExit('Indica en --permiso de quién es la voz y cómo autorizó clonarla.')
    with tempfile.TemporaryDirectory(prefix='pouchvoice-') as t:
        t = Path(t)
        original = oir.obtener(a.fuente, t)
        voz = original if a.sin_aislar else oir.aislar(original, t)[0]
        v16 = oir.a_16k(voz, t / 'v16.wav')
        x24 = t / 'v24.wav'
        ffmpeg('-i', str(voz), '-ac', '1', '-ar', str(SR), str(x24))
        x = sf.read(x24, dtype='float32')[0]
        if a.texto_ref:
            ini, fin, texto = 0.0, min(len(x) / SR, 20.0), a.texto_ref
        else:
            aviso('transcribiendo la referencia')
            oir.correr([oir.transcriptor(), str(v16), '--formato', 'json', '--salida', str(t), '--sin-palabras'])
            segs = json.loads((t / 'v16.json').read_text(encoding='utf-8'))['segments']
            if not segs:
                raise SystemExit('No se oye voz en el audio.')
            elegidos = []
            for s in segs:  # tramo continuo de 8 a 15 s
                if elegidos and s['end'] - elegidos[0]['start'] > 15:
                    break
                elegidos.append(s)
                if s['end'] - elegidos[0]['start'] >= 8:
                    break
            ini, fin = elegidos[0]['start'], elegidos[-1]['end']
            texto = ' '.join(s['text'].strip() for s in elegidos)
        ref = suavizar(x[int(ini * SR):int(fin * SR)])
        if len(ref) < 3 * SR:
            raise SystemExit('Hacen falta al menos 3 s de voz limpia para clonar.')
    d = guardar_perfil(a.nombre, ref, {'tipo': 'clonada', 'idioma': a.idioma, 'ref_text': texto,
                                       'permiso': a.permiso.strip(), 'fuente': a.fuente})
    print(f'voz guardada en {d} ({len(ref) / SR:.1f} s de referencia): «{texto}»')


def cmd_decir(a) -> None:
    texto = Path(a.archivo).read_text(encoding='utf-8') if a.archivo else a.texto
    if not texto or not texto.strip():
        raise SystemExit('Falta el texto (entre comillas o con -f archivo).')
    x = hablar(perfil(a.voz), texto, a.rapido)
    print(guardar(x, Path(a.o).expanduser(), a.velocidad, a.efecto))


def cmd_historia(a) -> None:
    partes = []
    for linea in Path(a.guion).read_text(encoding='utf-8').splitlines():
        if not linea.strip():
            partes.append(silencio(0.6)); continue
        voz, _, texto = linea.partition(':')
        if not texto.strip():
            raise SystemExit(f'Línea sin "voz: texto": {linea}')
        partes += [hablar(perfil(voz.strip()), texto.strip(), a.rapido), silencio(0.35)]
    print(guardar(np.concatenate(partes), Path(a.o).expanduser()))


def cmd_doblar(a) -> None:
    carpeta = Path(a.carpeta).expanduser()
    if a.original:
        guion = json.loads((carpeta / 'voz16.json').read_text(encoding='utf-8'))['segments']
    else:
        guion = json.loads(Path(a.guion).read_text(encoding='utf-8'))
        guion = guion.get('segments', guion) if isinstance(guion, dict) else guion
    mapa = dict(v.split('=', 1) for v in a.voz_hablante or [])
    perfiles = {}
    duracion = sf.info(carpeta / 'original.wav').duration if (carpeta / 'original.wav').is_file() else 0
    pista = np.zeros(int(SR * (duracion + 5)), np.float32)
    cursor = 0.0
    for i, s in enumerate(guion):
        voz = mapa.get(s.get('speaker', ''), a.voz)
        perfiles.setdefault(voz, perfil(voz))
        x = hablar(perfiles[voz], s['text'], a.rapido)
        hueco = (guion[i + 1]['start'] if i + 1 < len(guion) else s['end'] + 1.5) - s['start']
        if hueco > 0 and len(x) / SR > hueco * 1.03:  # no cabe: se acelera hasta 1,4x
            x = filtro(x, atempo(min(len(x) / SR / hueco, 1.4)))
        ini = max(s['start'], cursor)
        n0 = int(ini * SR)
        if n0 + len(x) > len(pista):
            pista = np.concatenate([pista, np.zeros(n0 + len(x) - len(pista) + SR, np.float32)])
        pista[n0:n0 + len(x)] += x
        cursor = ini + len(x) / SR
    pista = pista[:int(SR * max(duracion, cursor + 0.3))]
    salida = Path(a.o or carpeta / ('doblaje.mp4' if a.video else 'doblaje.wav')).expanduser()
    with tempfile.TemporaryDirectory() as t:
        voz = Path(t) / 'voz.wav'; sf.write(voz, pista, SR)
        musica = carpeta / 'musica.wav'
        bruta, mezcla = Path(t) / 'bruta.wav', Path(t) / 'mezcla.wav'
        if musica.is_file() and not a.sin_musica:
            ffmpeg('-i', str(voz), '-i', str(musica), '-filter_complex',
                   '[0:a]aresample=44100,pan=stereo|c0=c0|c1=c0[v];[v][1:a]amix=inputs=2:duration=longest:normalize=0',
                   str(bruta))
        else:
            bruta = voz
        if a.video:  # el audio del vídeo va en AAC, que sube el pico real: 1 dB de margen
            normalizar(bruta, mezcla, pico=-2.5)
            ffmpeg('-i', str(Path(a.video).expanduser()), '-i', str(mezcla), '-map', '0:v:0', '-map', '1:a:0',
                   '-c:v', 'copy', *AAC, '-shortest', str(salida))
        else:
            normalizar(bruta, salida)
    print(salida)


def cmd_voces(_a) -> None:
    filas = []
    for f in sorted(VOCES.glob('*/perfil.json')):
        p = json.loads(f.read_text(encoding='utf-8'))
        filas.append(f"{p['id']:<24} {p['tipo']:<9} {p.get('idioma', '?'):<3} {p.get('descripcion') or p.get('permiso', '')}"[:150])
    print('\n'.join(filas) if filas else 'Aún no hay voces: crea una con "pouchvoice disenar" o "pouchvoice clonar".')


def cmd_borrar(a) -> None:
    d = VOCES / slug(a.nombre)
    if not d.is_dir():
        raise SystemExit(f'No existe la voz "{a.nombre}".')
    shutil.rmtree(d)
    oir.bib_quitar(f'PouchVoice {a.nombre}')  # y su huella, para no reconocer una voz que ya no existe
    print(f'borrada {d}')


def cmd_efectos(_a) -> None:
    for k, v in EFECTOS.items():
        print(f'{k:<9} {v}')


def main() -> None:
    p = argparse.ArgumentParser(prog='pouchvoice')
    s = p.add_subparsers(dest='orden', required=True)
    x = s.add_parser('disenar', help='crea una voz nueva a partir de una descripción')
    x.add_argument('nombre'); x.add_argument('descripcion'); x.add_argument('--idioma', default='es')
    x.add_argument('--muestra'); x.set_defaults(fn=cmd_disenar)
    x = s.add_parser('clonar', help='guarda una voz real con permiso de su dueño')
    x.add_argument('nombre'); x.add_argument('fuente'); x.add_argument('--permiso', required=True)
    x.add_argument('--texto-ref'); x.add_argument('--idioma', default='es')
    x.add_argument('--sin-aislar', action='store_true'); x.set_defaults(fn=cmd_clonar)
    x = s.add_parser('decir', help='lee un texto con una voz guardada')
    x.add_argument('voz'); x.add_argument('texto', nargs='?'); x.add_argument('-f', dest='archivo'); x.add_argument('-o', default='voz.wav')
    x.add_argument('--velocidad', type=float, default=1.0); x.add_argument('--efecto')
    x.add_argument('--rapido', action='store_true'); x.set_defaults(fn=cmd_decir)
    x = s.add_parser('historia', help='guion con varias voces ("voz: texto" por línea)')
    x.add_argument('guion'); x.add_argument('-o', default='historia.wav'); x.add_argument('--rapido', action='store_true')
    x.set_defaults(fn=cmd_historia)
    x = s.add_parser('doblar', help='pone voz nueva a un audio o vídeo analizado con "escuchar analizar"')
    x.add_argument('carpeta'); g = x.add_mutually_exclusive_group(required=True)
    g.add_argument('--guion'); g.add_argument('--original', action='store_true')
    x.add_argument('--voz', required=True); x.add_argument('--voz-hablante', action='append')
    x.add_argument('--video'); x.add_argument('-o'); x.add_argument('--sin-musica', action='store_true')
    x.add_argument('--rapido', action='store_true'); x.set_defaults(fn=cmd_doblar)
    s.add_parser('voces', help='lista las voces guardadas').set_defaults(fn=cmd_voces)
    x = s.add_parser('borrar'); x.add_argument('nombre'); x.set_defaults(fn=cmd_borrar)
    s.add_parser('efectos', help='lista los efectos de sonido').set_defaults(fn=cmd_efectos)
    a = p.parse_args()
    a.fn(a)


if __name__ == '__main__':
    main()
