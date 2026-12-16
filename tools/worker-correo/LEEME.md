# Worker `rumbo-corcel-correo`: caja de seguimiento como imagen

Dibuja la caja "Número de seguimiento" del correo **"Tu pedido ya va en camino"** como imagen PNG, con los datos de cada pedido.

## Por qué

Gmail en iPhone y Android, con modo oscuro, cambia los colores del texto y de los fondos de un correo y los deja opacos. Las imágenes no las toca. Luis eligió el 16-dic la **muestra 4**: la caja de seguimiento y la racha van como imagen, con los colores de la web. La racha tiene pocas variantes y sus imágenes son fijas (`docs/images/correo/`). La caja cambia con cada pedido, por eso la dibuja este Worker.

El número de seguimiento también va en texto debajo de la imagen, para poder copiarlo, y el botón "Seguir mi envío" no depende de este Worker.

## Cómo funciona

```
GET /seguimiento.png?s=<número>&t=<transportista>&d=<destino>&i=<ingresado>&k=<firma>
```

- `k` es la firma HMAC-SHA256 (en hexadecimal) de `"v1\n" + s + "\n" + t + "\n" + d + "\n" + i` con el secreto `CORREO_SECRETO`. El Apps Script la calcula con el mismo secreto (`Despacho.gs`). Sin firma válida responde 403, así nadie más puede generar cajas con la marca.
- Destino muy largo: deja solo la comuna. Si aún no cabe, corta con "…". Un carácter que la fuente no tiene (un emoji) se omite.
- La imagen queda guardada en la caché de Cloudflare y Gmail también la guarda: cada correo la pide pocas veces.
- No usa librerías: el fondo fijo y las letras (Lato) vienen dibujados dentro de `worker.js`.

## Archivos

- `plantilla.js`: el código del Worker.
- `generar.py`: dibuja el fondo y las letras y escribe `worker.js`. Uso: `python3 tools/worker-correo/generar.py <carpeta con las .ttf>` (las .ttf salen de `docs/fonts/*.woff2` con fontTools).
- `worker.js`: archivo generado, es el que se pega en Cloudflare. No editar a mano.
- `prueba.mjs`: prueba local, `node tools/worker-correo/prueba.mjs` (escribe muestras en `/tmp/caja-*.png`).
- `wrangler.toml`: solo si se publica con wrangler.

## Publicarlo (cuando Luis diga)

No toca el Worker del inventario: es uno nuevo y aparte.

1. En el Apps Script, ejecutar `crearSecretoCorreo` (está en `Despacho.gs`, PR #43). Guarda el secreto en las propiedades del script y lo muestra una vez en el registro.
2. Cloudflare → Workers → Crear → Worker llamado `rumbo-corcel-correo` → Implementar → Editar código → pegar todo `worker.js` → Implementar.
3. En ese Worker: Configuración → Variables y secretos → Agregar, tipo **Secreto**, nombre `CORREO_SECRETO`, valor: el del paso 1.
4. Abrir `https://rumbo-corcel-correo.rumbocorcel.workers.dev/seguimiento.png`. Debe decir "Falta el número de seguimiento" (eso confirma que está vivo y con el secreto).
5. En el Apps Script → Configuración del proyecto → Propiedades de la secuencia de comandos: `RC_CORREO_CAJA_URL` = `https://rumbo-corcel-correo.rumbocorcel.workers.dev/seguimiento.png`.

Mientras falte el paso 5 (o el secreto), el correo sale con la caja en HTML como la muestra 2. No se rompe nada.

## Costo

El plan gratis de Workers da 100.000 pedidos al día; con la caché, cada correo usa muy pocos. En local, dibujar una caja toma unos 5 ms (la primera, unos 60 ms mientras carga). El plan gratis permite 10 ms de proceso por pedido: si Cloudflare muestra el error 1102 al abrir la imagen, la caja no se verá en ese correo (el número en texto y el botón sí). En ese caso se puede pasar al plan pagado de Workers o dejar la propiedad `RC_CORREO_CAJA_URL` vacía para volver a la caja en HTML.
