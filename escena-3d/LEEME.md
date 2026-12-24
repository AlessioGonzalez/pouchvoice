# Escenas 3D de la web

Código fuente de `docs/web/escena.js` (la cabeza de la portada), de `docs/web/galeria.js` (la pared de hornacinas de «Seis órdenes») y de `docs/web/familia*.js` (la baraja de cristal del final, común a las cuatro webs).

```bash
cd escena-3d
npm install --ignore-scripts
npm run build
```

- `src/voz.js`: la cabeza de la portada y su viaje a la onda.
- `src/cabeza.js`: perfiles, láminas y luz de estudio que comparten la portada y la galería.
- `src/galeria.js`: pared, cámara, luces, textos y mandos. `docs/web/voz.js` la carga al acercarse a la sección y la libera lejos.
- `src/piezas.js`: las seis esculturas.

Las tres escenas se compilan juntas y comparten three en un `docs/web/trozo-*.js`. Si cambia su nombre, borra los trozos viejos.

Usa [three.js](https://threejs.org) 0.188.0, con licencia MIT (`LICENCIA-three.txt`). La web sirve los archivos ya compilados, sin CDN. Con `prefers-reduced-motion` la escena queda quieta y la galería no se carga: se lee la lista de órdenes. Sin WebGL o sin JavaScript, la página muestra su versión en HTML y SVG.
