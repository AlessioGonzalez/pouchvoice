#!/usr/bin/env bash
# Pruebas del informe (docs/informe.md, apartado 4). Cada línea "R|prueba|segundos|código|…" es un resultado.
# Uso: scripts/pruebas.sh [carpeta de salida]   (por defecto, una carpeta temporal)
set -uo pipefail
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
VIDEO="$REPO/docs/PouchVoice-video.mp4"
OUT="${1:-$(mktemp -d)}"; mkdir -p "$OUT"; cd "$OUT"
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
lufs() { ffmpeg -nostdin -hide_banner -i "$1" -af ebur128=peak=true -f null - 2>&1 | grep -E '^\s+(I:|Peak:)' | tr -s ' ' | tr '\n' ' '; }
cron() { local a; a=$(date +%s.%N); "$@" >ultimo.log 2>&1; local rc=$?; echo "$(echo "$(date +%s.%N) - $a" | bc)|$rc"; }
FRASE="PouchVoice lee cualquier texto con una voz diseñada en este Mac, sin enviar el audio a ningún servidor y sin pagar por cada minuto."
# P1: diseñar
echo "R|P1 disenar|$(cron pouchvoice disenar prueba-informe 'Voz femenina adulta, española, serena y clara, ritmo pausado')"
pouchvoice voces | grep -q prueba-informe && echo "R|P1 guardada|si"
pouchvoice borrar prueba-informe >/dev/null 2>&1
# P2: decir, tres veces
for i in 1 2 3; do echo "R|P2 decir$i|$(cron pouchvoice decir narrador "$FRASE" -o decir$i.wav)|$(dur decir$i.wav)"; done
# P3: clonar sin permiso y con un permiso que no dice nada
echo "R|P3 sin permiso|$(cron pouchvoice clonar x decir1.wav)|$(tail -1 ultimo.log)"
echo "R|P3 permiso corto|$(cron pouchvoice clonar x decir1.wav --permiso si)|$(tail -1 ultimo.log)"
# P4: historia a dos voces
printf 'narrador: Aquella noche, el faro se apagó sin avisar.\nlucia: ¿Quién anda ahí?\n\nnarrador: Nadie respondió.\n' > guion.txt
echo "R|P4 historia|$(cron pouchvoice historia guion.txt -o historia.wav)|$(dur historia.wav)"
# P5 y P6: analizar el vídeo y cambiarle la voz
echo "R|P5 analizar|$(cron pouchvoice escuchar analizar "$VIDEO" -o trabajo)|$(grep -m1 -E '^  - ' trabajo/informe.md)"
echo "R|P6 doblar|$(cron pouchvoice doblar trabajo --original --voz lucia --video "$VIDEO" -o doblado.mp4)|$(dur doblado.mp4)"
echo "R|P6 identificar|$(pouchvoice escuchar identificar doblado.mp4 2>/dev/null | grep -m1 -E '^[0-9]')"
# P7: volumen y pico real de las salidas, en cada formato y con cada efecto
for f in decir1.wav decir2.wav decir3.wav historia.wav doblado.mp4; do echo "R|P7 $f|$(lufs $f)"; done
for e in ninguno podcast radio telefono sala eco grave agudo; do
  for x in wav mp3 m4a; do
    op=(); [ $e = ninguno ] || op=(--efecto $e)
    pouchvoice decir narrador "$FRASE" -o "p7-$e.$x" ${op[@]+"${op[@]}"} >/dev/null 2>&1
    echo "R|P7 $e.$x|$(lufs "p7-$e.$x")"
  done
done
# P8: sin red
echo "R|P8 sin red|$(HF_HUB_OFFLINE=1 HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9 \
  cron pouchvoice decir narrador 'Esta frase se genera sin conexión a internet.' -o sinred.wav)|$(dur sinred.wav)"
echo "R|fin|ok"
