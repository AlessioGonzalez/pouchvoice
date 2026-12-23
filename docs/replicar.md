# Replicar PouchVoice desde cero

Guía para montar en tu propio Mac un estudio de voz local que diseña voces, clona con permiso, lee textos, hace historias, dobla vídeos y escucha audio · Versión 1.0 · 2026-12-14 · Licencia MIT

## Antes de empezar

Esta guía explica cómo construir PouchVoice en local, pieza a pieza, sin depender de nadie. Al terminar tendrás el comando `pouchvoice` funcionando en tu Mac y sabrás qué hace cada archivo, cómo comprobar que funciona y cómo deshacerlo.

Hay dos caminos:

- **Camino rápido** (apartado 3): descargas el proyecto y ejecutas el instalador. Unos 5 minutos más la descarga de los modelos.
- **Desde cero** (apartado 4): creas tú cada archivo y cada carpeta, y entiendes por qué está. El código completo va en el apéndice, listo para copiar.

Las cifras de esta guía salen del informe técnico del proyecto: un Mac con chip M5 y 24 GB, macOS 27, el 2026-12-13. En otro equipo los tiempos cambiarán.

> Clona solo tu voz o la de alguien que te haya dado permiso expreso. No clones voces de famosos, de vídeos ajenos ni de bibliotecas de pago, y no hagas audios que se hagan pasar por una persona real.

## 1. Qué vas a construir

PouchVoice es un comando de terminal con dos módulos de Python. Todo el trabajo pesado lo hacen modelos abiertos que corren en el chip del Mac.

```text
pouchvoice (bash)  ──►  scripts/voces.py      diseñar · clonar · decir · historia · doblar · efectos
                   └►  scripts/escuchar.py   analizar · identificar · registrar · biblioteca · poblar

Modelos y herramientas que usa:
  Qwen3-TTS 1.7B en MLX (mlx-audio)      crea y lee voces
  UVR-MDX-NET en sherpa-onnx             separa la voz de la música
  CAM++ en sherpa-onnx                   huella de voz para reconocer quién habla
  PouchScribe (Whisper local)            transcripción con tiempos
  ffmpeg                                 volumen, efectos, formatos y vídeo
```

Dónde queda cada cosa en tu Mac:

| Ruta | Qué guarda |
|---|---|
| `~/.claude/skills/pouchvoice/` (o la carpeta que elijas) | El código: el comando, los dos módulos y el instalador |
| `~/.local/share/pouchvoice/venv/` | El entorno de Python con MLX y sherpa-onnx (unos 550 MB) |
| `~/.local/share/pouchvoice/models/` | Los dos modelos de escucha en ONNX (92 MB) |
| `~/.local/share/pouchvoice/voces/<nombre>/` | Cada voz: `perfil.json`, `ref.wav` y, si es diseñada, `muestra.wav` |
| `~/.local/share/pouchvoice/huellas/` | La biblioteca de huellas: `biblioteca.json` y un `.npy` por voz |
| `~/.cache/huggingface/hub/` | Los modelos de voz de Qwen3-TTS (unos 8,5 GB cada uno) |
| `~/.local/bin/pouchvoice` | Enlace al comando, para usarlo desde cualquier carpeta |

Para usar otra carpeta de datos, define la variable `POUCHVOICE_HOME` antes de instalar y de usar el comando.

## 2. Requisitos

| Necesitas | Por qué |
|---|---|
| Mac con chip de Apple (M1 o posterior) | MLX solo funciona en chips de Apple: no sirve en Intel, Windows ni Linux |
| 16 GB de RAM o más | El modelo de voz de 1.700 millones de parámetros ocupa varios GB en memoria. Se probó con 24 GB |
| Unos 18 GB libres | Dos modelos de voz de unos 8,5 GB cada uno, más el entorno y los modelos de escucha |
| Homebrew | Instala `uv`, `ffmpeg` y `yt-dlp`. Se instala desde https://brew.sh |
| PouchScribe | Transcribe el audio. Lo usan `escuchar analizar` y `clonar` |
| Internet, solo al instalar | Después, la síntesis funciona sin red |

Comprueba el chip, la memoria y el espacio:

```bash
uname -m                                          # debe decir arm64
sysctl -n hw.memsize | awk '{print $1/1073741824 " GB"}'
df -h ~ | tail -1                                 # espacio libre
```

## 3. Camino rápido

Si solo quieres usarlo, esto basta.

### 3.1 PouchScribe, el transcriptor

Todavía no es público, así que puedes seguir sin él. Funcionan diseñar voces, leer textos y contar historias. No funcionan `escuchar analizar` ni `doblar`, y para clonar tienes que escribir tú el texto de la grabación con `--texto-ref`.

**Comprobación:** si ya lo tienes, `command -v pouchscribe` muestra una ruta.

### 3.2 Descarga e instala PouchVoice

```bash
git clone https://github.com/AlessioGonzalez/pouchvoice.git ~/.claude/skills/pouchvoice
bash ~/.claude/skills/pouchvoice/instalar.sh --modelos
```

Sin `git`, descarga el ZIP desde https://github.com/AlessioGonzalez/pouchvoice/archive/refs/heads/main.zip, descomprímelo donde quieras y ejecuta `bash instalar.sh --modelos` dentro de la carpeta.

**Resultado esperado:** termina con `Listo. Prueba: pouchvoice disenar narrador …`. **Comprobación:** `pouchvoice voces` responde sin error. Si `pouchvoice` no se encuentra, añade `~/.local/bin` a tu `PATH` (apartado 7).

Salta al apartado 5 para las primeras pruebas.

## 4. Desde cero, pieza a pieza

Aquí construyes el proyecto tú. Cada paso dice por qué existe, qué hacer y cómo comprobarlo.

### 4.1 Herramientas del sistema

**Por qué:** `uv` crea el entorno de Python, `ffmpeg` hace todo el trabajo de audio y vídeo, y `yt-dlp` descarga el audio cuando le das una URL.

```bash
brew install uv ffmpeg yt-dlp
```

**Comprobación:** `uv --version`, `ffmpeg -version` y `yt-dlp --version` responden. PouchScribe es opcional (apartado 3.1).

### 4.2 Carpetas

```bash
mkdir -p ~/pouchvoice/scripts
mkdir -p ~/.local/share/pouchvoice/{models,voces,huellas} ~/.local/bin
cd ~/pouchvoice
```

`~/pouchvoice` es la carpeta del código. Puedes usar otra: el código calcula sus rutas a partir de dónde está el archivo, no de un nombre fijo.

### 4.3 Entorno de Python

**Por qué:** un entorno propio evita choques con otros proyectos. Python 3.12 es la versión probada.

```bash
uv venv --python 3.12 ~/.local/share/pouchvoice/venv
uv pip install --python ~/.local/share/pouchvoice/venv/bin/python \
  mlx==0.32.5 mlx-audio==0.6.10 sherpa-onnx==2.0.4 numpy==2.5.5 soundfile==0.14.0
```

Las versiones son las del informe. `mlx-audio` cambia a menudo, así que fijarlas evita sorpresas. Si alguna ya no existe, instala sin el `==versión` y anota la que te sale.

**Comprobación:**

```bash
~/.local/share/pouchvoice/venv/bin/python -c "import mlx_audio, sherpa_onnx, numpy, soundfile; print('ok')"
```

### 4.4 Modelos de escucha

**Por qué:** UVR-MDX-NET separa la voz de la música y CAM++ calcula la huella de voz. Son dos archivos ONNX publicados por el proyecto sherpa-onnx.

```bash
cd ~/.local/share/pouchvoice/models
curl -fL -o UVR-MDX-NET-Voc_FT.onnx \
  https://github.com/k2-fsa/sherpa-onnx/releases/download/source-separation-models/UVR-MDX-NET-Voc_FT.onnx
curl -fL -o 3dspeaker_campplus_voxceleb.onnx \
  https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx
shasum -a 256 *.onnx
cd ~/pouchvoice
```

La palabra `recongition` de la segunda dirección está mal escrita en el origen: cópiala tal cual.

**Comprobación:** las sumas deben ser exactamente estas. Si no coinciden, borra el archivo y descárgalo de nuevo.

| Archivo | SHA-256 |
|---|---|
| `UVR-MDX-NET-Voc_FT.onnx` (63,7 MB) | `e411182ce2c53541fefdcc99a8f46f2fe03978eb22038b9497c1d9d95a00fad4` |
| `3dspeaker_campplus_voxceleb.onnx` (28,2 MB) | `98daf9bcf1c8abf3db374fec4c27a5eda7c58705bb3f180d057b085a72a88bb5` |

### 4.5 Modelos de voz

**Por qué:** Qwen3-TTS hace la voz. El modelo VoiceDesign crea una voz nueva a partir de una descripción. El modelo Base lee cualquier texto imitando una muestra de voz. Se descargan solos la primera vez que se usan, pero así lo dejas hecho.

```bash
~/.local/share/pouchvoice/venv/bin/python -c "
from huggingface_hub import snapshot_download
for m in ('Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16', 'Qwen3-TTS-12Hz-1.7B-Base-bf16'):
    print('Descargando', m); snapshot_download('mlx-community/' + m)"
```

**Comprobación:** `du -sh ~/.cache/huggingface/hub/models--mlx-community--Qwen3-TTS-*` muestra unos 8,4 y 8,5 GB. Las revisiones probadas fueron `7d3824ab` (VoiceDesign) y `a6eb4f68` (Base).

Existe también un modelo pequeño, `Qwen3-TTS-12Hz-0.6B-Base-bf16`, que se usa con `--rapido`: va más rápido y suena algo peor. Se descarga solo si lo pides.

### 4.6 El comando `pouchvoice`

**Por qué:** un único punto de entrada. Busca el Python del entorno y reparte las órdenes: `pouchvoice escuchar …` va a `escuchar.py` y el resto a `voces.py`.

Crea el archivo `pouchvoice` (sin extensión) con el contenido del apéndice A.1. Fíjate en tres detalles:

- `readlink -f` resuelve el enlace de `~/.local/bin`, así el comando encuentra sus scripts aunque lo llames desde otra carpeta.
- `python -I` arranca Python en modo aislado: no carga módulos de la carpeta en la que estés.
- Si el entorno no existe, avisa de que falta instalar en lugar de fallar con un error raro.

```bash
chmod +x pouchvoice
ln -sf "$PWD/pouchvoice" ~/.local/bin/pouchvoice
```

### 4.7 El módulo de escucha: scripts/escuchar.py

**Por qué:** es la base de todo lo demás. Saca el audio, separa la voz, transcribe, mide y reconoce voces. `voces.py` lo importa y reutiliza sus funciones.

Crea `scripts/escuchar.py` con el contenido del apéndice A.3. Estas son sus piezas, en el orden en que se usan:

| Función | Qué hace |
|---|---|
| `obtener` | Convierte cualquier archivo, o una URL con `yt-dlp`, en `original.wav` a 44,1 kHz estéreo |
| `aislar` | Separa voz y música con UVR-MDX-NET y guarda `voz.wav` y `musica.wav` |
| `a_16k` | Pasa la voz a 16 kHz mono, el formato que esperan el transcriptor y la huella |
| `huella` | Calcula la huella CAM++ en ventanas de 6 s y devuelve la media normalizada |
| `tono` | Estima el tono medio (F0) por autocorrelación y lo clasifica de grave a aguda |
| `calidad` | Mide volumen (LUFS), pico real (dBTP), saturación, ruido de fondo y música frente a voz |
| `consejos` | Convierte esas medidas en consejos concretos para redes |
| `bib_añadir`, `bib_quitar`, `ranking` | La biblioteca de huellas y la comparación por coseno |

El parecido entre dos huellas es el producto escalar de dos vectores normalizados, es decir, el coseno. Los umbrales son orientativos:

| Parecido | Veredicto |
|---|---|
| 0,70 o más | Misma voz, casi seguro |
| 0,55 a 0,70 | Probablemente la misma voz |
| 0,40 a 0,55 | Voz parecida, no la misma |
| Menos de 0,40 | Voz distinta |

La orden `analizar` deja en la carpeta de trabajo `original.wav`, `voz.wav`, `musica.wav`, `voz16.wav`, la transcripción `voz16.json` y `voz16.txt`, una huella `HABLANTE_N.npy` por hablante, `informe.json` e `informe.md`.

### 4.8 El módulo de voces: scripts/voces.py

**Por qué:** aquí están las seis funciones del estudio. Crea `scripts/voces.py` con el contenido del apéndice A.4. Lo importante de cada parte:

**Perfiles de voz.** Cada voz es una carpeta con `ref.wav` (la muestra de referencia) y `perfil.json`. Al leer, el modelo Base recibe la muestra y su texto, y por eso la voz suena igual en todos los textos. Un perfil tiene esta forma (valores de ejemplo):

```text
{
 "id": "narrador",
 "nombre": "narrador",
 "fecha": "2026-01-01",
 "tipo": "diseñada",
 "descripcion": "Voz masculina adulta, cálida y clara",
 "idioma": "es",
 "ref_text": "Hola, esta es mi voz. …",
 "permiso": "voz sintética nueva"
}
```

**Diseñar** (`cmd_disenar`). Pide al modelo VoiceDesign que lea una frase de muestra con la voz descrita y guarda esa muestra como referencia. Desde ese momento la voz queda fija.

**Clonar** (`cmd_clonar`). Primero comprueba el permiso: si falta `--permiso`, `argparse` sale con el código 2; si el texto tiene menos de 8 caracteres, sale con el código 1. Después aísla la voz, la transcribe y elige un tramo continuo de 8 a 15 s. Con menos de 3 s de voz se niega. El permiso y el origen quedan guardados en el perfil.

**Leer** (`hablar` y `generar_frase`). `trozos` parte el texto en frases de hasta 220 caracteres. Cada frase lleva un tope de duración: el modelo genera 12 tokens por segundo de audio y el tope se calcula a 7 letras por segundo, con 5 s como mínimo. Si una frase llega al tope, se repite una vez, porque a veces el modelo no cierra la frase y seguiría hasta unos 170 s de audio. Entre frases se ponen 0,18 s de silencio.

**Volumen** (`normalizar`). Todo sale a −14 LUFS con el pico real por debajo de −1,5 dBTP:

- El limitador de ffmpeg trabaja a 176,4 kHz, cuatro veces la frecuencia final, para ver también los picos que caen entre muestras.
- Se mide con el filtro `ebur128` y se corrige en hasta seis pasos.
- MP3 y M4A se normalizan antes en WAV con 0,7 dB de margen, se codifican a 192 kbps y luego solo se ajusta la ganancia.
- Para M4A se usa el codificador AAC de Apple, `aac_at`, porque el propio de ffmpeg se quedaba colgado con algunos audios.

**Efectos.** Son cadenas de filtros de ffmpeg guardadas en el diccionario `EFECTOS`: `podcast`, `radio`, `telefono`, `sala`, `eco`, `grave` y `agudo`. `pouchvoice efectos` las muestra. Para añadir uno, añade una entrada al diccionario.

**Historias** (`cmd_historia`). Lee un guion línea a línea con el formato `voz: texto`. Cada línea vacía añade 0,6 s de pausa.

**Doblar** (`cmd_doblar`). Usa la carpeta que dejó `escuchar analizar`. Para cada frase del guion genera la voz, la coloca en su tiempo de inicio y, si no cabe antes de la frase siguiente, la acelera hasta 1,4x. Luego mezcla la voz con `musica.wav`, normaliza con 1 dB más de margen y sustituye el audio del vídeo sin recodificar la imagen.

**Borrar** (`cmd_borrar`). Quita la carpeta de la voz y también su huella de la biblioteca, para no seguir reconociendo una voz que ya no existe.

### 4.9 El instalador y la skill

Para que otra persona instale tu versión en un solo paso, crea `instalar.sh` con el contenido del apéndice A.2. Hace lo mismo que los apartados 4.1 a 4.6 y se puede ejecutar varias veces sin romper nada.

Si usas un agente de IA compatible con Agent Skills, como Claude Code, crea `SKILL.md` con el contenido del apéndice A.5 y deja la carpeta del proyecto en `~/.claude/skills/pouchvoice`. El agente leerá ese archivo para saber cuándo y cómo usar el comando.

### 4.10 Comprobación final de la instalación

```bash
pouchvoice voces
pouchvoice efectos
pouchvoice escuchar biblioteca
```

**Resultado esperado:** `voces` dice que aún no hay voces, `efectos` lista los siete efectos y `biblioteca` dice cuántas voces conoce (al principio, 0).

## 5. Primeras pruebas

### 5.1 Diseña una voz

```bash
pouchvoice disenar narrador "Voz masculina adulta de unos 30 años, español de España, registro medio-grave, cálida y clara"
```

**Resultado esperado:** unos 10 s con el modelo ya descargado; la primera vez tarda más porque lo carga. Escribe la ruta de `muestra.wav`: escúchala con `afplay` seguido de esa ruta. Si no te gusta, cambia la descripción y repite con el mismo nombre.

Describe edad, sexo, acento, registro, ritmo y carácter. Cuanto más concreta sea la descripción, más estable sale la voz.

### 5.2 Lee un texto y mide el volumen

```bash
pouchvoice decir narrador "Esto es una prueba de PouchVoice en mi Mac." -o prueba.wav
ffmpeg -nostdin -hide_banner -i prueba.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:"
```

**Resultado esperado:** `I:` cerca de −14 LUFS y `Peak:` por debajo de −1,5. Para textos largos usa `-f archivo.txt`; para otro formato, cambia la extensión de `-o` a `.mp3` o `.m4a`.

### 5.3 Una historia a dos voces

Diseña una segunda voz, `lucia`, y crea `guion.txt`:

```text
narrador: Aquella noche, el faro se apagó sin avisar.
lucia: ¿Quién anda ahí?

narrador: Nadie respondió.
```

```bash
pouchvoice historia guion.txt -o historia.wav
```

### 5.4 Escucha un vídeo y cámbiale la voz

```bash
pouchvoice escuchar analizar video.mp4 -o trabajo/
pouchvoice doblar trabajo/ --original --voz lucia --video video.mp4 -o nuevo.mp4
pouchvoice escuchar identificar nuevo.mp4
```

Usa un vídeo tuyo o uno que tengas permiso para usar. Para doblarlo a otro idioma, traduce cada frase de `trabajo/voz16.json` sin tocar `start`, `end` ni `speaker`, guárdalo como `trabajo/guion.json` y usa `--guion trabajo/guion.json` en lugar de `--original`.

### 5.5 Clona tu voz

Graba un minuto hablando con naturalidad en un sitio callado, por ejemplo con Notas de Voz, y exporta el archivo.

```bash
pouchvoice clonar mi-voz grabacion.m4a --permiso "Es mi voz, la grabé yo el 2026-01-01"
pouchvoice decir mi-voz "Hola, esta es mi voz clonada en local." -o mi-voz.wav
```

**Comprobación de la regla de permiso:** `pouchvoice clonar x grabacion.m4a` debe negarse sin guardar nada.

## 6. Comprobarlo todo

El proyecto trae las pruebas del informe en `scripts/pruebas.sh`. Necesitan las voces `narrador` y `lucia`, y el vídeo `docs/PouchVoice-video.mp4` del repositorio.

```bash
bash scripts/pruebas.sh ~/pruebas-pouchvoice
```

Cada línea `R|prueba|segundos|código de salida|…` es un resultado. Compáralos con los del informe:

| Prueba | Qué debe pasar | En el M5 de referencia |
|---|---|---|
| P1 diseñar | Crea la voz de prueba y luego la borra | 10,4 s |
| P2 decir | Menos de 2 s de cálculo por segundo de voz | 1,34 a 1,50 s por segundo |
| P3 permiso | Sale con el código 2 sin permiso y con el 1 con un permiso corto | No guarda ninguna voz |
| P4 historia | Un solo archivo con dos voces | 7,5 s de audio en 10,5 s |
| P5 analizar | Separa, transcribe y reconoce la voz `narrador` | 57,6 s; parecido 0,883 |
| P6 doblar | Mismo vídeo con otra voz y la música intacta | 50,4 s; reconoce `lucia` con 0,891 |
| P7 volumen | Todas las salidas a −14 ± 1 LUFS y pico real ≤ −1,5 dBTP | −13,9 a −14,2 LUFS |
| P8 sin red | `decir` funciona con la red cortada | 3,3 s de audio en 5,0 s |

La última línea debe ser `R|fin|ok`. Si repites las pruebas en otro Mac, anota el chip, la memoria y los tiempos y compártelos en una incidencia de GitHub: así el proyecto pasa de «probado por el autor» a «repetido por otra persona».

## 7. Problemas frecuentes

| Síntoma | Causa | Solución |
|---|---|---|
| `pouchvoice: command not found` | `~/.local/bin` no está en el `PATH` | Añade `export PATH="$HOME/.local/bin:$PATH"` a `~/.zshrc` y abre otra terminal |
| `PouchVoice necesita un Mac con chip de Apple` | El Mac es Intel, o la terminal corre con Rosetta | `uname -m` debe decir `arm64`. MLX no funciona en Intel |
| `Falta PouchScribe` | No está instalado el transcriptor | Mira en el apartado 3.1 qué funciona sin él |
| La primera frase tarda varios minutos | Se están descargando o cargando los modelos de voz | Es normal la primera vez. Descárgalos antes con `instalar.sh --modelos` |
| Una frase tarda mucho o se alarga | El modelo no cerró la frase | El tope de duración la repite una vez. Si persiste, acorta la frase |
| Una marca en inglés suena mal | El modelo la lee con reglas del español | Escríbela como se pronuncia solo en el texto que lees, por ejemplo «Páuch Vóis» |
| `ffmpeg` se queda colgado al crear un M4A | El codificador AAC propio de ffmpeg | El código ya usa `aac_at`, el de Apple. Si lo cambiaste, vuelve a ese |
| `Hacen falta al menos 3 s de voz limpia` | La grabación es corta o tiene mucha música | Graba más tiempo, en silencio, o usa `--sin-aislar` si no hay música |
| Memoria llena o el Mac va muy lento | 16 GB o menos con otras apps abiertas | Cierra otras apps o usa `--rapido`, que carga el modelo pequeño |
| La suma SHA-256 no coincide | Descarga cortada o archivo cambiado | Borra el archivo y descárgalo otra vez |

## 8. Deshacerlo todo

Cada paso se puede deshacer sin tocar nada más:

```bash
pouchvoice borrar narrador                               # una voz y su huella
rm -rf ~/.local/share/pouchvoice ~/.local/bin/pouchvoice  # entorno, modelos de escucha, voces y huellas
rm -rf ~/.cache/huggingface/hub/models--mlx-community--Qwen3-TTS-*   # modelos de voz, unos 17 GB
rm -rf ~/.claude/skills/pouchvoice                       # el código, si lo clonaste ahí
```

Las herramientas de Homebrew se quitan con `brew uninstall uv ffmpeg yt-dlp`, solo si no las usa nada más.

## 9. Ir más allá

- **El vídeo de la cabecera.** `bash video/generar.sh` lo rehace entero en local: narra cada línea de `video/narracion/guion.txt`, la transcribe para saber cuándo suena cada palabra, sintetiza la música y los efectos con `video/preparar.py` y renderiza el HTML a MP4 con PouchFrames (https://github.com/AlessioGonzalez/pouchframes).
- **La web y esta guía.** La web es `docs/index.html`, escrita a mano y sin dependencias. El informe técnico se genera desde `docs/informe.md`, y esta guía desde `docs/replicar.md` con `scripts/replicar.py`, que también crea el PDF.
- **Publicarlo.** Sube la carpeta a un repositorio de GitHub y activa Pages en **Settings → Pages**, rama `main` y carpeta `/docs`.

## Apéndice A. Código completo

Estos son los archivos del proyecto tal y como están en el repositorio. Cópialos con el mismo nombre y en la misma carpeta. Para copiar, lo más seguro es la versión web de esta guía o el propio repositorio: en el PDF, las pocas líneas que no caben en el ancho de la página se parten en dos, y en Python la sangría forma parte del código.
