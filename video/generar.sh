#!/usr/bin/env bash
# Genera los dos vídeos de PouchVoice (con y sin narración) solo con herramientas locales:
# PouchVoice (narración), transcribir/PouchScribe (tiempos de palabra), preparar.py (música y efectos
# sintetizados por código) y PouchFrames (HTML a MP4).
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
PY="${POUCHFRAMES_HOME:-$HOME/.local/share/pouchframes}/venv/bin/python"
TR="$(command -v pouchscribe || command -v transcribir)"
mkdir -p narracion/tr salida
i=0
while IFS= read -r linea; do
  i=$((i + 1))
  [ -f "narracion/l$i.wav" ] || pouchvoice decir narrador "$(sed 's/PouchVoice/Páuch Vóis/g' <<<"$linea")" -o "narracion/l$i.wav"
  [ -f "narracion/tr/l$i.json" ] || "$TR" "narracion/l$i.wav" --formato json --salida narracion/tr --idioma es >/dev/null
done < narracion/guion.txt
"$PY" -I preparar.py
pouchframes render sin-voz.html -o salida/pouchvoice-sin-voz.mp4
pouchframes render con-voz.html -o salida/pouchvoice-con-voz.mp4
echo "Listo: salida/pouchvoice-sin-voz.mp4 y salida/pouchvoice-con-voz.mp4"
