"""Muestras de audio de la portada: dos voces diseñadas y los siete efectos de voces.py.

Uso: python muestras.py CARPETA, con narrador.wav, narrador.json, lucia.wav y lucia.json
(audio de `pouchvoice decir` y su transcripción de PouchScribe). Escribe docs/web/voces/*.m4a y docs/web/muestras.js.
"""
import ast
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
EFECTOS = ast.literal_eval(re.search(r'EFECTOS = (\{.*?\n\})', (RAIZ / 'scripts/voces.py').read_text(encoding='utf-8'), re.S)[1])
BARRAS = 120


def onda(archivo):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', archivo, '-f', 'f32le', '-ac', '1', '-ar', '24000', '-'], capture_output=True, check=True).stdout, np.float32)
    rms = np.array([np.sqrt((b ** 2).mean()) for b in np.array_split(x, BARRAS)])
    return [round(float(v), 3) for v in rms / rms.max()], round(len(x) / 24000, 3)


def mide(archivo):
    """Sonoridad (LUFS) y pico real (dBTP)."""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', archivo, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r)[-1])


def main(carpeta):
    carpeta, sale, datos = Path(carpeta), RAIZ / 'docs/web/voces', {}
    sale.mkdir(parents=True, exist_ok=True)
    for voz in ('narrador', 'lucia'):
        tr = json.loads((carpeta / f'{voz}.json').read_text(encoding='utf-8'))
        d = datos[voz] = {'palabras': [[w['word'].strip(), round(w['start'], 2), round(w['end'], 2)] for s in tr['segments'] for w in s['words']], 'ondas': {}}
        for efecto, filtro in {'ninguno': '', **EFECTOS}.items():
            f = sale / f'{voz}-{efecto}.m4a'
            ganancia, limite = 0.0, 0.7
            for _ in range(6):  # sube hasta -14 LUFS; si el AAC pasa de -1,5 dBTP, baja el limitador
                cadena = ','.join(x for x in ('aresample=24000', filtro, 'aresample=44100', f'volume={ganancia:.2f}dB', f'alimiter=limit={limite:.3f}:level=0') if x)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(carpeta / f'{voz}.wav'), '-af', cadena, '-ac', '1', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', str(f)], check=True)
                sonoridad, pico = mide(str(f))
                if pico > -1.5:
                    limite *= 10 ** ((-1.8 - pico) / 20)
                elif abs(sonoridad + 14) < 0.3:
                    break
                else:
                    ganancia += -14 - sonoridad
            print(f'{f.name}: {sonoridad} LUFS, {pico} dBTP')
            d['ondas'][efecto], d['dura'] = onda(str(f))
    (RAIZ / 'docs/web/muestras.js').write_text('window.MUESTRAS = ' + json.dumps({'voces': datos, 'filtros': EFECTOS}, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')


if __name__ == '__main__':
    main(sys.argv[1])
