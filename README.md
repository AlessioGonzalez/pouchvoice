# PouchVoice

Estudio de voz **local y gratis** para Mac con chip de Apple: escucha vídeos y crea voces sin cuentas, sin créditos y sin subir nada. Funciona como comando (`pouchvoice`) y como skill para agentes de IA (Claude Code y cualquier host de Agent Skills).

**[Web del proyecto](https://alessiogonzalez.github.io/pouchvoice/)** · [informe técnico](docs/informe.md) ([versión web](https://alessiogonzalez.github.io/pouchvoice/informe.html)) · [vídeo en MP4](docs/PouchVoice-video.mp4)

**¿Quieres montarlo tú desde cero?** Sigue la guía [Replicar PouchVoice desde cero](docs/replicar.md), también en [PDF descargable](docs/PouchVoice-replicar-desde-cero.pdf) y en [versión web](https://alessiogonzalez.github.io/pouchvoice/replicar.html): requisitos, instalación pieza a pieza, pruebas, problemas frecuentes y el código completo.

| Qué hace | Orden |
|---|---|
| Diseñar una voz nueva a partir de una descripción | `pouchvoice disenar narrador "voz masculina adulta, cálida y clara"` |
| Clonar una voz con permiso de su dueño | `pouchvoice clonar mi-voz grabacion.m4a --permiso "mi propia voz"` |
| Leer textos largos | `pouchvoice decir narrador -f capitulo.txt -o capitulo.mp3` |
| Historias con varias voces | `pouchvoice historia guion.txt -o historia.wav` |
| Cambiar la voz de un vídeo o doblarlo a otro idioma | `pouchvoice doblar trabajo/ --guion guion.json --voz narrador --video video.mp4` |
| Efectos (podcast, radio, teléfono, sala, eco, grave, agudo) | `--efecto podcast` |
| Escuchar: transcripción, hablantes, tono, ritmo y sonido | `pouchvoice escuchar analizar video.mp4 -o trabajo/` |
| Separar voz y música | incluido en `escuchar analizar` |
| Identificar una voz por su huella | `pouchvoice escuchar identificar audio.wav` |

Toda salida queda cerca de -14 LUFS (±1) con el pico real por debajo de -1,5 dBTP, en WAV, MP3 y M4A, lista para Reels, TikTok y YouTube.

## Requisitos

- Mac con chip de Apple (probado en M5 con 24 GB) y unos 18 GB libres: los dos modelos de voz ocupan unos 8,5 GB cada uno.
- [Homebrew](https://brew.sh).
- PouchScribe para la transcripción. Todavía no es público. Sin él puedes diseñar voces, leer textos y contar historias, pero no analizar ni doblar vídeos, y para clonar escribes tú el texto con `--texto-ref`.

## Instalar

```bash
git clone https://github.com/AlessioGonzalez/pouchvoice.git ~/.claude/skills/pouchvoice
bash ~/.claude/skills/pouchvoice/instalar.sh            # añade --modelos para descargar ya los modelos de voz
```

El instalador instala `ffmpeg`, `yt-dlp` y `uv` si faltan, crea el entorno de Python en `~/.local/share/pouchvoice/venv`, descarga los modelos de escucha y deja el comando `pouchvoice` en `~/.local/bin`. Para usar otra carpeta de datos, define `POUCHVOICE_HOME`.

## Doblar un vídeo

```bash
pouchvoice escuchar analizar video.mp4 -o trabajo/       # separa voz y música y transcribe con tiempos
pouchvoice doblar trabajo/ --original --voz narrador --video video.mp4 -o nuevo.mp4
```

Para otro idioma, traduce `trabajo/voz16.json` a `trabajo/guion.json` (lista de `{start, end, text, speaker}`) y usa `--guion trabajo/guion.json`. Con varios hablantes, `--voz-hablante HABLANTE_1=ana --voz-hablante HABLANTE_2=luis`. La música original se mantiene debajo.

## Uso responsable

Clona solo tu propia voz o la de alguien que te haya dado permiso expreso; `clonar` exige `--permiso` y lo guarda con la voz. No clones voces de famosos, de vídeos ajenos ni de bibliotecas de pago, y no hagas audios que se hagan pasar por una persona real.

## Licencia

MIT, ver `LICENSE`.
