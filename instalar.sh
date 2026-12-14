#!/usr/bin/env bash
# Instala PouchVoice: entorno de Python con MLX, modelos de escucha y el comando `pouchvoice`.
#   ./instalar.sh            instala o repara
#   ./instalar.sh --modelos  además descarga ya los modelos de voz (unos 17 GB)
set -euo pipefail
REPO="$(cd "$(dirname "$0")" && pwd)"
BASE="${POUCHVOICE_HOME:-$HOME/.local/share/pouchvoice}"
export PATH="/opt/homebrew/bin:$HOME/.local/bin:$PATH"

[ "$(uname -m)" = "arm64" ] || { echo "PouchVoice necesita un Mac con chip de Apple." >&2; exit 1; }
command -v brew >/dev/null || { echo "Falta Homebrew (https://brew.sh)." >&2; exit 1; }
command -v uv >/dev/null || brew install uv
brew list ffmpeg >/dev/null 2>&1 || brew install ffmpeg
brew list yt-dlp >/dev/null 2>&1 || brew install yt-dlp
command -v pouchscribe >/dev/null || echo "Aviso: sin PouchScribe no funcionan 'escuchar analizar' ni 'clonar' sin --texto-ref."

mkdir -p "$BASE/models" "$BASE/voces" "$BASE/huellas" "$HOME/.local/bin"
descargar() {  # url nombre
  [ -s "$BASE/models/$2" ] && return
  echo "Descargando $2"
  curl -fsSL --retry 3 -o "$BASE/models/$2.part" "$1" && mv "$BASE/models/$2.part" "$BASE/models/$2"
}
descargar https://github.com/k2-fsa/sherpa-onnx/releases/download/source-separation-models/UVR-MDX-NET-Voc_FT.onnx UVR-MDX-NET-Voc_FT.onnx
descargar https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx 3dspeaker_campplus_voxceleb.onnx

[ -x "$BASE/venv/bin/python" ] || uv venv -q --python 3.12 "$BASE/venv"
uv pip install -q --python "$BASE/venv/bin/python" mlx-audio sherpa-onnx numpy soundfile

chmod +x "$REPO/pouchvoice"
ln -sf "$REPO/pouchvoice" "$HOME/.local/bin/pouchvoice"

if [ "${1:-}" = "--modelos" ]; then
  "$BASE/venv/bin/python" -I -c "
from huggingface_hub import snapshot_download
for m in ('Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16', 'Qwen3-TTS-12Hz-1.7B-Base-bf16'):
    print('Descargando', m); snapshot_download('mlx-community/' + m)"
fi
echo "Listo. Prueba: pouchvoice disenar narrador \"Voz masculina adulta, cálida y clara\""
