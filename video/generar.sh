#!/usr/bin/env bash
# Genera el vídeo de PouchVoice solo con herramientas locales (macOS):
# PouchVoice (voces), PouchScribe (tiempos de palabra), PouchMix (limpieza de voz), preparar.py (música y
# efectos sintetizados por código) y PouchFrames (HTML a MP4). Salida: docs/PouchVoice-video.mp4.
#
# Suenan dos voces. PRESENTA dice las líneas 1 y 2 ("Esta voz no existe"), así que tiene que ser una voz
# diseñada. NARRA dice el resto. Si no tienes esa voz, usa otra tuya: NARRA=narrador bash generar.sh
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
PY="${POUCHFRAMES_HOME:-$HOME/.local/share/pouchframes}/venv/bin/python"
PRESENTA="${PRESENTA:-narrador}"
NARRA="${NARRA:-voz-proyecto-costan}"
mkdir -p narracion/tr salida

# 1. Voz: una toma continua por voz, para que el tono no cambie entre frases. Para rehacerla, borra salida/toma-*.
toma() {  # voz primera ultima
  local t="salida/toma-$1"
  [ -f "$t.wav" ] && return
  sed -n "$2,$3p" narracion/guion.txt | sed 's/PouchVoice/Páuch Vóis/g' > "$t.txt"
  pouchvoice decir "$1" -f "$t.txt" -o "$t.wav" </dev/null
  pouchscribe "$t.wav" --formato json --salida salida --idioma es </dev/null
  pouchmix voz "$t.wav" -o "$t-tratada.wav"
  "$PY" -I cortar.py "$t-tratada.wav" "$t.json" "$2" "$3"
}
toma "$PRESENTA" 1 2
toma "$NARRA" 3 9
for f in narracion/l*.wav; do
  [ "narracion/tr/$(basename "$f" .wav).json" -nt "$f" ] || pouchscribe "$f" --formato json --salida narracion/tr --idioma es </dev/null
done
[ "${1:-}" = voz ] && exit

# 2. Línea de tiempo, música y efectos.
"$PY" -I preparar.py

# 3. Imagen y mezcla.
pouchframes render video.html -o salida/video.mp4 --calidad final --sin-tratar-voz

# 4. Copia para la web, con los colores etiquetados como BT.709.
filtro="scale=in_color_matrix=bt601:in_range=tv:out_color_matrix=bt709:out_range=tv,format=yuv420p"
ffmpeg -v error -y -i salida/video.mp4 -vf "$filtro" -c:v libx264 -preset slow -crf 21 -tune animation \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv \
  -c:a aac -b:a 160k -movflags +faststart ../docs/PouchVoice-video.mp4
