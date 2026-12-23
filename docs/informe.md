# Estudio de voz local en macOS con Qwen3-TTS en MLX: diseño, clonación con permiso, lectura, historias, doblaje y escucha de vídeos sin cuenta ni API

**Fecha:** 2026-12-23 · **Versión del informe:** 1.3 · **Autor:** Alessio Gonzalez · **Licencia:** MIT

![Las ocho escenas del vídeo de PouchVoice, renderizado en local con PouchVoice y PouchFrames](figuras/escenas.jpg)

## Resumen
PouchVoice es un estudio de voz que funciona entero en un Mac con chip de Apple. Diseña voces a partir de una descripción, clona una voz solo con permiso escrito, lee textos largos, hace historias a varias voces, dobla vídeos y escucha audio: separa voz y música, transcribe y reconoce voces por su huella. El objetivo era cubrir en local las funciones habituales de un servicio de voz de pago, sin cuenta, sin API y sin enviar audio fuera del equipo.

El método combina Qwen3-TTS 1.7B en MLX para la síntesis, un modelo UVR-MDX-NET en sherpa-onnx para separar la voz, CAM++ para la huella de voz, Whisper local para transcribir y ffmpeg para el volumen y los efectos. Todo se maneja con un solo comando, `pouchvoice`, y también como skill para agentes de IA.

Las pruebas se hicieron en un Mac con chip M5 y 24 GB:
- Leer un texto cuesta una mediana de 1,44 s por cada segundo de voz, contando la carga del modelo.
- Diseñar una voz tarda 10,4 s.
- Analizar un vídeo de 66 s tarda 58 s, y cambiarle la voz, 50 s.
- Sin permiso, `clonar` se niega en todos los casos probados.
- Con la red cortada, la síntesis funciona igual.
- Las 29 salidas medidas (WAV, MP3 y M4A, con y sin efectos) quedan entre −13,9 y −14,2 LUFS, con el pico real entre −2,0 y −2,8 dBTP.

El vídeo de la cabecera, con narración, subtítulos, música y efectos, se generó entero en local.

Limitación principal: solo se probó en un equipo, y la voz pronuncia mal algunas marcas en inglés. Nivel de reproducibilidad: **R1** (lo ejecutó el autor en un solo equipo, el 2026-12-13; nadie más lo ha repetido).

**Palabras clave:** síntesis de voz, TTS local, Qwen3-TTS, MLX, Apple Silicon, clonación de voz con consentimiento, doblaje, separación de fuentes.

**Abstract.** PouchVoice is a voice studio that runs entirely on an Apple Silicon Mac. It designs voices from a text description, clones a voice only with written consent, reads long texts, voices multi-speaker stories, dubs videos, and analyses audio: it separates speech from music, transcribes, and matches speakers by voice embedding. The goal was to cover the usual features of paid voice services locally, with no account, no API, and no audio leaving the machine. It combines Qwen3-TTS 1.7B on MLX, UVR-MDX-NET and CAM++ on sherpa-onnx, local Whisper and ffmpeg behind a single `pouchvoice` command, also usable as an AI-agent skill. On an M5 Mac with 24 GB, speech takes a median of 1.44 s per second of audio including model load. Designing a voice takes 10.4 s; analysing a 66 s video takes 58 s and re-voicing it 50 s. Cloning is refused whenever consent is missing, and synthesis works with the network cut off. All 29 measured outputs (WAV, MP3 and M4A, with and without effects) land at −13.9 to −14.2 LUFS with true peak between −2.0 and −2.8 dBTP. Reproducibility level R1: run by the author on one machine. **Keywords:** text-to-speech, local TTS, Qwen3-TTS, MLX, Apple Silicon, consent-based voice cloning, dubbing, source separation.

## 1. Planteamiento
### 1.1 Problema y contexto
Los estudios de voz en línea dan voces muy naturales, pero piden cuenta y cobran por minuto o por créditos. Además, el texto y el audio, incluida la voz que se clona, se suben a sus servidores. Para narrar vídeos propios, probar un guion o doblar un vídeo corto, eso significa pagar, depender de una conexión y ceder la propia voz.

Las alternativas locales existen por separado: modelos de síntesis, separadores de voz, transcriptores e identificadores de hablante. Cada una tiene su instalación, su formato y sus límites. Ninguna junta el flujo completo: escuchar un vídeo, crear o elegir una voz y devolver un audio listo para publicar. Casi ninguna pone límites al clonado de voces ajenas.

### 1.2 Objetivo, hipótesis y criterios de éxito
**Objetivo medible:** cubrir con un solo comando local seis funciones: diseño, clonación con permiso, lectura, historias, doblaje y escucha. El tiempo de generación debe ser del mismo orden que la duración del audio y el volumen debe quedar listo para redes. Nada del audio debe salir del Mac.

**Hipótesis:** un Mac con chip de Apple y 24 GB basta para ejecutar en local un modelo de síntesis de 1.700 millones de parámetros, junto a separación, transcripción y huella de voz, con calidad suficiente para narrar vídeos.

| Criterio | Se cumple si | Prueba |
|---|---|---|
| C1 | `disenar` crea y guarda una voz a partir de una descripción | P1 |
| C2 | `decir` tarda menos de 2 s por cada segundo de voz, carga del modelo incluida | P2 |
| C3 | `clonar` se niega si falta `--permiso` o si el permiso no dice quién y cómo | P3 |
| C4 | `historia` mezcla dos voces distintas en un solo archivo | P4 |
| C5 | `escuchar analizar` separa voz y música, transcribe un vídeo de 66 s y reconoce la voz | P5 |
| C6 | `doblar --original` cambia la voz de un vídeo y conserva la música | P6 |
| C7 | Toda salida queda a −14 ± 1 LUFS con pico real ≤ −1,5 dBTP | P7 |
| C8 | Con los modelos ya descargados, `decir` funciona sin red | P8 |
| C9 | `video/generar.sh` produce el vídeo de la cabecera solo con herramientas locales | P9 |

### 1.3 Alcance
- **Dentro:** macOS con chip de Apple, español e inglés, voces diseñadas y clonadas con permiso, salidas WAV, MP3 y MP4.
- **Fuera:** Windows y Linux, porque MLX solo funciona en chips de Apple. También la síntesis en tiempo real, porque el comando trabaja por archivos. No se mide la calidad percibida con oyentes ni se compara con servicios de pago.

## 2. Materiales
### 2.1 Software y modelos
| Elemento | Versión exacta | Uso | Origen |
|---|---|---|---|
| macOS | 27.0 (Darwin 27.0.0) | Equipo de pruebas | Apple |
| Python (entorno de PouchVoice) | 3.12.16 | Ejecuta `scripts/voces.py` y `scripts/escuchar.py` | uv |
| uv | 0.13.15 | Crea el entorno de Python | https://github.com/astral-sh/uv |
| ffmpeg | 9.1 | Volumen, efectos, mezcla y vídeo | Homebrew |
| mlx | 0.32.5 | Cálculo en la GPU del chip de Apple | PyPI |
| mlx-audio | 0.6.10 | Carga y ejecuta Qwen3-TTS | PyPI |
| sherpa-onnx | 2.0.4 | Separación de voz y huella de voz | PyPI |
| numpy / soundfile | 2.5.5 / 0.14.0 | Audio en memoria y en disco | PyPI |
| Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16 | revisión `7d3824ab` | Diseñar voces desde una descripción | Hugging Face, mlx-community |
| Qwen3-TTS-12Hz-1.7B-Base-bf16 | revisión `a6eb4f68` | Leer con una voz guardada y clonar | Hugging Face, mlx-community |
| UVR-MDX-NET-Voc_FT (ONNX) | publicación de sherpa-onnx | Separar voz y música | https://github.com/k2-fsa/sherpa-onnx |
| CAM++ VoxCeleb 16 kHz (ONNX) | publicación de sherpa-onnx | Huella de voz | https://github.com/k2-fsa/sherpa-onnx |
| PouchScribe (`transcribir`) | versión local del 2026-12-13 | Transcripción con tiempos por palabra | Proyecto aparte |
| PouchFrames | 1.0 | Render del vídeo (HTML a MP4) | Proyecto aparte |

### 2.2 Hardware
| Elemento | Modelo / capacidad |
|---|---|
| CPU y GPU | Apple M5, 10 núcleos |
| RAM | 24 GiB |
| Disco | 551 GB libres de 965 GB |

Salida de `./entorno.sh ffmpeg uv python3 git` el 2026-12-13:

```text
Fecha:        2026-12-13
Sistema:      Darwin
Kernel:       27.0.0
CPU:          Apple M5 (? hilos)
RAM:          desconocida
ffmpeg: ffmpeg version 9.1
uv: uv 0.13.15 (4beab0863 2026-12-12 aarch64-apple-darwin)
python3: Python 3.15.3
git: git version 2.54.0 (Apple Git-157)
```

`entorno.sh` no lee la RAM ni los hilos en macOS. Los valores de la tabla salen de `sysctl -n hw.memsize hw.ncpu`.

### 2.3 Integridad de lo descargado
| Archivo | SHA-256 |
|---|---|
| `UVR-MDX-NET-Voc_FT.onnx` (63,7 MB) | `e411182ce2c53541fefdcc99a8f46f2fe03978eb22038b9497c1d9d95a00fad4` |
| `3dspeaker_campplus_voxceleb.onnx` (28,2 MB) | `98daf9bcf1c8abf3db374fec4c27a5eda7c58705bb3f180d057b085a72a88bb5` |

Comprobación: `shasum -a 256 ~/.local/share/pouchvoice/models/*.onnx` debe dar esas dos sumas. Los modelos de Qwen3-TTS se fijan por su revisión de Hugging Face (tabla 2.1) y ocupan 8,4 y 8,5 GB en la caché.

### 2.4 Requisitos previos
- Mac con chip de Apple y al menos 16 GB de RAM. Se probó con 24 GB.
- Homebrew instalado y unos 18 GB libres para los modelos.
- Conexión a internet solo durante la instalación.
- Tiempo total aproximado: 5 min de instalación, más la descarga de los modelos, que depende de la conexión.

## 3. Métodos
### 3.1 Instalar
**Por qué:** deja el entorno de Python, los modelos de escucha y el comando `pouchvoice` en su sitio. **Tiempo:** ~5 min, más la descarga de los modelos.

```bash
git clone https://github.com/AlessioGonzalez/pouchvoice.git ~/.claude/skills/pouchvoice
bash ~/.claude/skills/pouchvoice/instalar.sh --modelos
```

**Resultado esperado:** termina con `Listo. Prueba: pouchvoice disenar narrador …`. **Comprobación:** `pouchvoice voces` responde sin error.

**Punto de retorno:** `rm -rf ~/.local/share/pouchvoice ~/.local/bin/pouchvoice`. Los modelos de voz se borran aparte, desde `~/.cache/huggingface/hub/models--mlx-community--Qwen3-TTS-*`.

### 3.2 Diseñar una voz
**Por qué:** crea una voz original sin copiar la de nadie. **Tiempo:** ~10 s.

```bash
pouchvoice disenar narrador "Voz masculina adulta de unos 30 años, español de España, registro medio-grave, cálida y clara"
```

**Resultado esperado:** una carpeta en `~/.local/share/pouchvoice/voces/narrador/` con la descripción y una muestra. La muestra hace que la voz suene igual en todos los textos posteriores. **Comprobación:** `pouchvoice voces` lista `narrador` como `diseñada`.

**Punto de retorno:** `pouchvoice borrar narrador`. Borra la voz y su huella.

### 3.3 Leer un texto
**Por qué:** es el uso principal: narrar un guion. **Tiempo:** ~1,5 s por cada segundo de voz.

```bash
pouchvoice decir narrador "Texto que se quiere leer." -o salida.wav
pouchvoice decir narrador -f capitulo.txt -o capitulo.mp3 --efecto podcast
```

**Resultado esperado:** un audio a −14 LUFS con el pico real por debajo de −1,5 dBTP, también en MP3 y M4A. **Comprobación:** `ffmpeg -i salida.wav -af ebur128=peak=true -f null -` muestra `I:` cerca de −14 LUFS y `Peak:` por debajo de −1,5.

**Punto de retorno:** borrar el archivo de salida. No cambia nada más.

### 3.4 Clonar una voz con permiso
**Por qué:** permite usar la voz propia o la de alguien que lo autoriza, y bloquea el resto. **Tiempo:** ~30 s.

```bash
pouchvoice clonar mi-voz grabacion.m4a --permiso "Es mi voz, la grabé yo el 2026-12-13"
```

**Resultado esperado:** sin `--permiso`, o con un permiso de menos de 8 caracteres, el comando se niega y no guarda nada. Con permiso, aísla la voz, la transcribe, elige el mejor tramo y guarda el perfil junto al texto del permiso. **Comprobación:** `pouchvoice voces` muestra la voz como `clonada`.

**Punto de retorno:** `pouchvoice borrar mi-voz`.

### 3.5 Historias a varias voces
**Por qué:** un guion con varios personajes se resuelve en un solo archivo. **Tiempo:** ~1 s por cada segundo de audio.

```text
narrador: Aquella noche, el faro se apagó sin avisar.
lucia: ¿Quién anda ahí?

narrador: Nadie respondió.
```

```bash
pouchvoice historia guion.txt -o historia.wav
```

**Resultado esperado:** un WAV con las dos voces en orden. Cada línea vacía añade una pausa. **Comprobación:** escucharlo, o pasarlo por `pouchvoice escuchar analizar`.

**Punto de retorno:** borrar el archivo.

### 3.6 Escuchar un vídeo y cambiarle la voz
**Por qué:** separar voz y música es la base para transcribir mejor, reconocer voces y doblar. **Tiempo:** ~1 min para analizar un vídeo de 66 s, y otro ~1 min para cambiarle la voz.

```bash
pouchvoice escuchar analizar video.mp4 -o trabajo/
pouchvoice doblar trabajo/ --original --voz lucia --video video.mp4 -o nuevo.mp4
```

**Resultado esperado:** `trabajo/` contiene:
- la voz aislada y la música;
- la transcripción con tiempos (`voz16.json`);
- `informe.md`, con los hablantes, su parecido con las voces conocidas, el sonido y consejos.

`nuevo.mp4` dice el mismo texto con otra voz y conserva la música.

Para doblar a otro idioma, se traduce `voz16.json` a `guion.json` y se usa `--guion`. Si una frase no cabe en su hueco, se acelera hasta 1,4x.

**Comprobación:** `pouchvoice escuchar identificar nuevo.mp4` reconoce la voz nueva.

**Punto de retorno:** borrar `trabajo/` y `nuevo.mp4`.

### 3.7 Generar el vídeo de la cabecera
**Por qué:** demuestra el flujo completo y sirve de ejemplo replicable. **Tiempo:** ~3 min, con las frases ya generadas.

```bash
bash video/generar.sh
```

**Qué hace el script:**
1. Lee `video/narracion/guion.txt` con dos voces. Las líneas 1 y 2 («Esta voz no existe») las dice `narrador`, una voz diseñada. El resto lo dice una voz clonada con permiso. Con `NARRA=narrador bash video/generar.sh` se usa solo la diseñada.
2. Transcribe cada frase para saber cuándo suena cada palabra.
3. `video/preparar.py` sintetiza la música y los efectos con numpy, a 100 BPM y con los cortes de escena sobre el pulso.
4. PouchFrames convierte `video/video.html` en MP4, fotograma a fotograma, y ffmpeg prepara la copia para la web.

Los paneles del vídeo están dibujados con código. El parecido de 0,883 que aparece es el medido en la tabla 4.1. Las ondas son dibujos, salvo la de la escena «Diseña una voz», que sale de la primera frase.

**Resultado esperado:** `docs/PouchVoice-video.mp4`, de 1920x1080 a 30 fps. **Comprobación:** con las voces del original, `ffprobe` da 67,200 s y 2016 fotogramas. Con otra voz la duración puede cambiar.

**Punto de retorno:** `rm -rf video/salida video/linea.js video/audio`.

### 3.8 Repetir las pruebas
**Por qué:** las cifras del apartado 4 salen de este script. **Tiempo:** ~3 min.

```bash
bash scripts/pruebas.sh ~/pruebas-pouchvoice
```

**Resultado esperado:** líneas `R|prueba|segundos|código de salida|…`, una por prueba. Las salidas quedan en la carpeta indicada. **Comprobación:** la última línea es `R|fin|ok`.

**Punto de retorno:** `rm -rf ~/pruebas-pouchvoice`. El script borra la voz de prueba que crea.

### 3.9 Generar esta página y la guía para replicarlo
**Por qué:** el informe en Markdown es la fuente única, y su página se genera desde él. La web del proyecto (`docs/index.html`) está escrita a mano y no se regenera. La guía «Replicar PouchVoice desde cero» sale de `docs/replicar.md`. **Tiempo:** ~5 s el informe y ~10 s la guía con su PDF.

```bash
python3 -I ~/.claude/skills/informe-cientifico/md2html.py docs/informe.md docs/informe.html
python3 -I scripts/portada.py
~/.local/share/pouchframes/venv/bin/python -I scripts/replicar.py --pdf
```

**Resultado esperado:** `docs/informe.html` con los botones, la instalación y el vídeo en la cabecera; `docs/replicar.html` y `docs/PouchVoice-replicar-desde-cero.pdf` con el código actual en el apéndice. El PDF necesita Playwright con Chromium, que ya trae el entorno de PouchFrames. **Comprobación:** abrir los dos HTML y el PDF.

**Punto de retorno:** `git checkout docs/informe.html docs/replicar.html docs/PouchVoice-replicar-desde-cero.pdf`.

## 4. Resultados
### 4.1 Pruebas
Todas las pruebas se hicieron el 2026-12-13 con `scripts/pruebas.sh` (Material S4), en el equipo de la tabla 2.2. Los vídeos de P5 y P6 son el vídeo de la cabecera.

| Prueba | Criterio | Resultado | Estado |
|---|---|---|---|
| P1 | C1 | Voz de prueba diseñada en 10,4 s y listada por `pouchvoice voces`; después se borró, con su huella | Superada |
| P2 | C2 | Tres frases de 7,4 a 8,6 s, generadas en 10,0 a 12,6 s: de 1,34 a 1,50 s por segundo de voz | Superada |
| P3 | C3 | Sin `--permiso` sale con el código 2. Con `--permiso si` sale con el código 1 y pide decir de quién es la voz y cómo autorizó clonarla. En ningún caso se guardó una voz | Superada |
| P4 | C4 | `historia` con `narrador` y `lucia`: 7,5 s de audio en 10,5 s | Superada |
| P5 | C5 | Analizó el vídeo de 66 s en 57,6 s. Separó voz y música y transcribió las 9 frases; solo fallaron 3 tildes y la marca, escrita «Pouch Voice». Encontró un hablante y lo reconoció como `narrador` con un parecido de 0,883 | Superada |
| P6 | C6 | Cambió la voz del mismo vídeo a `lucia` en 50,4 s. El resultado dura 66,000 s y conserva la música. `identificar` lo reconoce como `lucia` (0,891) y ya no como `narrador` | Superada |
| P7 | C7 | 29 salidas: `decir`, `historia` y `doblar`, más `decir` con cada uno de los 7 efectos y sin efecto, en WAV, MP3 y M4A. Volumen de −13,9 a −14,2 LUFS y pico real de −2,0 a −2,8 dBTP en todas | Superada |
| P8 | C8 | Con `HF_HUB_OFFLINE=1` y un proxy inexistente que corta toda conexión, `decir` generó 3,3 s de audio en 5,0 s | Superada |
| P9 | C9 | Vídeo de 66,000 s, 1920x1080, 1980 fotogramas, con voz y subtítulos; render en 74,7 s con 5 procesos | Superada |

### 4.2 Métricas
| Métrica | Valor | Unidad | Cómo se midió |
|---|---|---|---|
| Tiempo por segundo de voz (`decir`) | 1,44 | s/s | Mediana de 3 ejecuciones con frases de 7,4 a 8,6 s; incluye arrancar Python y cargar el modelo |
| Diseñar una voz | 10,4 | s | 1 ejecución, con el modelo en caché |
| Historia de 3 líneas y 2 voces | 10,5 | s | 1 ejecución; 7,5 s de audio |
| Analizar un vídeo de 66 s | 57,6 | s | 1 ejecución |
| Cambiar la voz de un vídeo de 66 s | 50,4 | s | 1 ejecución |
| Parecido de la huella con la voz correcta | 0,883 y 0,891 | coseno | `escuchar analizar` y `escuchar identificar` |
| Parecido con la voz más cercana que no es | 0,465 | coseno | Ídem, primera voz ajena de la lista |
| Volumen integrado de las salidas | −13,9 a −14,2 | LUFS | `ffmpeg -af ebur128=peak=true`, 29 salidas |
| Pico real de las salidas | −2,0 a −2,8 | dBTP | Ídem |
| Render del vídeo de 67,2 s | 64,6 | s | `pouchframes render`, 5 procesos |

### 4.3 Figuras
![Figura 1. Escena de clonación del vídeo](figuras/clonar.jpg)

*Figura 1. El primer intento de `clonar` falla por falta de `--permiso` (línea roja); el segundo lleva el permiso. En la onda está marcada la ventana de 12 s de voz limpia que se usa como referencia.*

![Figura 2. Escena de escucha del vídeo](figuras/escuchar.jpg)

*Figura 2. La mezcla se separa en dos pistas, voz (negro) y música (lila). Debajo van la transcripción y el hablante reconocido, con su parecido medido.*

## 5. Discusión
### 5.1 Problemas encontrados
| Síntoma | Causa | Solución |
|---|---|---|
| La voz leía la marca como «Pudge Voice» o «CouchVoice» | El modelo no conoce la marca inglesa y la lee con reglas del español | Escribirla como se pronuncia, «Páuch Vóis», solo en el texto que se envía a la voz. `generar.sh` lo hace solo |
| Una frase dice «Pouch Bois» | En español la b y la v suenan igual | Se aceptó. Volver a generar esa frase podría corregirlo |
| La palabra «Tu» se quedaba en pantalla durante una pausa larga | El transcriptor alarga la última palabra antes de un silencio | `preparar.py` recorta las palabras cortas que duran demasiado |
| El vídeo sin voz llegaba a 0,1 dBFS de pico | El limitador de la mezcla estaba a 0,84 | Bajarlo a 0,75 en PouchFrames |
| `borrar` dejaba la huella de la voz, que se seguía reconociendo | Solo borraba la carpeta de la voz | Corregido durante las pruebas: `borrar` quita también la huella |
| Pico real de −1,0 a −1,3 dBTP (versión 1.0 del informe) | El limitador trabajaba por muestras, y entre muestras el pico real quedaba unas décimas más alto. MP3 y AAC lo subían aún más al comprimir | El limitador trabaja a 4 veces la frecuencia de muestreo y se mide el pico real después. MP3 y M4A se normalizan antes en WAV con 0,7 dB de margen, se codifican a 192 kbps y solo se ajusta la ganancia |
| Al codificar un M4A con `--efecto eco`, ffmpeg se quedaba colgado | El codificador AAC propio de ffmpeg 9.1 no termina con algunos audios | Se usa el codificador AAC de Apple (`aac_at`) |
| Una frase tardó minutos en generarse | A veces el modelo no cierra la frase y sigue hasta su límite de 2048 tokens, unos 170 s de audio | Tope según el largo del texto (7 letras por segundo, 5 s como mínimo); si se alcanza, la frase se repite una vez |

### 5.2 Amenazas a la validez
| Factor | Qué podría impedir reproducirlo | Qué se hizo |
|---|---|---|
| Versión | mlx-audio cambia a menudo y podría romper la carga de Qwen3-TTS | Versiones fijadas en 2.1; modelos fijados por revisión |
| Hardware | Con 16 GB o con un chip M1 los tiempos serán peores | Solo se declara lo medido en un M5 con 24 GB |
| Sistema | Solo macOS con chip de Apple; MLX no existe en Intel, Windows ni Linux | Declarado en el alcance |
| Datos | La síntesis no es determinista: cada ejecución da un audio algo distinto | Los tiempos de `decir` son la mediana de 3 ejecuciones |
| Medida | Una sola ejecución en diseño, historia, análisis y doblaje. Los tiempos variaron hasta un 30 % entre tandas del mismo día | Indicado en 4.2; se dan los de la última tanda, con el código final |
| Circularidad | P5 y P6 analizan un vídeo hecho con voces de PouchVoice, cuya huella ya está en la biblioteca | Es una prueba de funcionamiento, no de precisión con voces desconocidas |

### 5.3 Limitaciones
- Solo se probó en un equipo y nadie más lo ha repetido (R1).
- No hay una medida de calidad percibida (MOS) ni una comparación a ciegas con servicios de pago.
- Las marcas y palabras en inglés dentro de un texto en español pueden sonar mal si no se escriben como se pronuncian.
- La huella de voz compara timbre: no prueba quién habla ni quién es el autor de un audio.
- `escuchar poblar` es opcional y usa la red. Descarga muestras públicas de voces de serie de ElevenLabs y Microsoft Edge, solo para tener voces conocidas con las que comparar. El resto de funciones no necesita red una vez instalados los modelos (P8).
- No es tiempo real: cada frase se genera entera antes de sonar.

### 5.4 Alternativas descartadas
| Alternativa | Motivo del descarte |
|---|---|
| Servicios de voz en línea | Cuenta, pago por uso y subida de la voz propia a un servidor |
| Coqui XTTS v2 | Su licencia no permite el uso comercial y el proyecto ya no se mantiene |
| Piper | Muy rápido, pero sin diseño de voces ni clonación |
| Voces de macOS (`say`) | Sin clonación y con un timbre poco natural para narrar |
| Qwen3-TTS 0.6B por defecto | Más rápido, pero suena peor; queda disponible con `--rapido` |

### 5.5 Trabajo futuro
- Un diccionario de pronunciación para marcas y nombres propios.
- Medir en chips M1 y M2 y con 16 GB.
- Que otra persona siga este informe en otro Mac, para llegar a R2.
- Probar el reconocimiento con voces que no estén en la biblioteca.

## 6. Conclusiones
1. C1 y C2: diseñar una voz tarda 10,4 s, y leer un texto cuesta una mediana de 1,44 s por segundo de voz, carga del modelo incluida.
2. C3: `clonar` se niega siempre que falta el permiso o el permiso no dice quién y cómo.
3. C4 a C6: las historias a dos voces, el análisis de un vídeo de 66 s y el cambio de voz funcionan. La huella reconoce la voz correcta con 0,883 y 0,891.
4. C7: las 29 salidas medidas quedan entre −13,9 y −14,2 LUFS, con el pico real entre −2,0 y −2,8 dBTP, en WAV, MP3 y M4A.
5. C8 y C9: la síntesis funciona sin red, y el vídeo de la cabecera se generó entero en local en unos 75 s de render.

## Glosario
**LUFS.** Medida del volumen que se percibe. Reels, TikTok y YouTube normalizan alrededor de −14 LUFS.

**dBTP.** Pico real de la señal, contando lo que pasa entre muestras. Por encima de −1 dBTP la compresión de las plataformas puede distorsionar.

**MLX.** Biblioteca de Apple para ejecutar modelos de IA en la GPU de sus chips.

**Huella de voz.** Lista de números que resume el timbre de una voz. Dos huellas parecidas indican voces parecidas.

**Separación de fuentes.** Dividir una mezcla en sus partes; aquí, la voz y la música.

## Referencias
1. Qwen Team, Alibaba. Qwen3-TTS. https://github.com/QwenLM/Qwen3-TTS. Consultado 2026-12-13.
2. mlx-community. Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16. https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16. Consultado 2026-12-13.
3. Prince Canuma. mlx-audio. https://github.com/Blaizzy/mlx-audio. Consultado 2026-12-13.
4. k2-fsa. sherpa-onnx. https://github.com/k2-fsa/sherpa-onnx. Consultado 2026-12-13.
5. Apple. MLX. https://github.com/ml-explore/mlx. Consultado 2026-12-13.
6. FFmpeg. Filtro ebur128. https://ffmpeg.org/ffmpeg-filters.html#ebur128. Consultado 2026-12-13.
7. Unión Europea de Radiodifusión. EBU R 128. https://tech.ebu.ch/publications/r128. Consultado 2026-12-13.

## Licencia
- Texto, figuras, vídeo, código y scripts: MIT, ver `LICENSE`.
- Los modelos tienen sus propias licencias: Qwen3-TTS es Apache 2.0, y sherpa-onnx y sus modelos tienen las suyas.

El código se escribió con ayuda de Claude Code. El diseño, las pruebas y las decisiones son del autor.

## Material suplementario
- **S1.** `pouchvoice`, `scripts/voces.py` y `scripts/escuchar.py`: el comando y sus dos módulos.
- **S2.** `instalar.sh`: instalación del entorno, los modelos y el comando.
- **S3.** `video/`: guion, `preparar.py`, `escenas.js`, `estilos.css`, `video.html`, `cortar.py` y `generar.sh` del vídeo.
- **S4.** `scripts/pruebas.sh`: las pruebas del apartado 4.
- **S5.** `scripts/portada.py`: añade los botones, la instalación y el vídeo a la cabecera de esta página.
- **S6.** `SKILL.md`: instrucciones para usarlo como skill de un agente de IA.
- **S7.** `docs/replicar.md` y `scripts/replicar.py`: guía para replicar el proyecto desde cero, en HTML y en PDF.

## Apéndice A. Árbol de archivos
```text
pouchvoice/
├── pouchvoice            comando
├── instalar.sh
├── SKILL.md · README.md · LICENSE
├── scripts/
│   ├── voces.py          diseñar, clonar, decir, historia, doblar, efectos
│   ├── escuchar.py       analizar, identificar, registrar, biblioteca, poblar
│   ├── pruebas.sh
│   ├── portada.py
│   └── replicar.py       guía en HTML y PDF
├── docs/
│   ├── index.html        web del proyecto
│   ├── informe.md · informe.html
│   ├── replicar.md · replicar.html · PouchVoice-replicar-desde-cero.pdf
│   ├── PouchVoice-video.mp4 · PouchVoice-poster.jpg
│   └── figuras/
└── video/
    ├── narracion/guion.txt
    ├── preparar.py · escenas.js · estilos.css
    ├── video.html · cortar.py
    └── generar.sh
```

## Registro de cambios
| Versión | Fecha | Cambios | Revisó |
|---|---|---|---|
| 1.3 | 2026-12-23 | Vídeo nuevo con la identidad de la web y dos voces; figuras y pasos de `video/` actualizados. Las medidas de análisis y doblaje siguen siendo del vídeo anterior, de 66 s | Autor, nivel R1 |
| 1.2 | 2026-12-14 | Nueva web del proyecto en `docs/index.html`; el informe pasa a `docs/informe.html`. Guía para replicarlo desde cero (`docs/replicar.md`, HTML y PDF). Tamaño de los modelos de voz corregido en `SKILL.md`, `README.md` e `instalar.sh` (8,5 GB cada uno, no 3,5) | Autor, nivel R1 |
| 1.1 | 2026-12-13 | Pico real corregido (P7 pasa a Superada y cubre 29 salidas). AAC con el codificador de Apple. Tope de duración por frase. `borrar` quita la huella. Pruebas repetidas con el código final | Autor, nivel R1 |
| 1.0 | 2026-12-13 | Primera versión | Autor, nivel R1 |
