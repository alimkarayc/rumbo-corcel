# Racha de compras: lo que falta en el Apps Script y la planilla

Propuesta del 15-dic-2026. **Nada de esto está publicado**: el Apps Script y la planilla siguen igual que hoy. La página `mi-racha.html` funciona en modo ejemplo (`mi-racha.html?ejemplo=3`) y, sin estos pasos, a una consulta real le responde "No pudimos revisar tu racha en este momento".

## Qué hace `racha.gs`

- Agrega una sola acción nueva de **solo lectura**: `consultarRacha`. No escribe en ninguna pestaña.
- Calcula la racha directo desde **Pedidos** (compras con `FechaPagoConfirmado` y `CodigoVenta`, estado no vencido ni anulado, `Subtotal` desde $10.000). Así la tarjeta siempre cuadra con lo que ya está en la planilla, sin llevar la cuenta dos veces.
- El regalo entregado se marca escribiendo **"racha"** en la columna `Regalo` del pedido que lleva la yerba (por ejemplo, "Yerba 1 kg racha"). Con eso la tarjeta del cliente parte de nuevo.
- Pide WhatsApp + código de venta, limita intentos (5 fallidos por número o por código = 15 min; 40 fallidos en total cada 10 min = pausa para todos) y responde solo el nombre de pila y las casillas.

## Orden seguro para aplicarlo (desde el Chrome del PC)

1. **Leer antes de tocar.** En el editor, buscar dónde se usan `descuento_beneficio`, `dias_minimos_beneficio`, `sellos_para_beneficio`, `SelloOtorgado`, `CodigoBeneficioAplicado` y `Descuento` en Código.gs y Admin.gs, y anotar qué hace hoy el programa de sellos (si da descuento solo, si escribe en Clientes y MovimientosSellos).
2. **Agregar `Racha.gs`** con el contenido de `racha.gs` y poner como primera línea de `doPost(e)`:
   ```js
   const respuestaRacha = intentarRacha_(e);
   if (respuestaRacha) return respuestaRacha;
   ```
   Guardar y ejecutar `probarRacha` con un WhatsApp y un código reales de una compra confirmada (mira el resultado en el registro).
3. **Publicar una versión nueva** de la implementación del checkout (la `AKfycbw4cUPvEG…`, hoy v27): Implementar → Administrar implementaciones → lápiz → Nueva versión. La URL no cambia. Probar después un pedido de prueba de Luis para confirmar que crearReserva e informarTransferencia siguen bien. Si algo falla, volver a la v27.
4. **Apagar el descuento del programa de sellos** para que no se junte con el regalo. En Configuracion: dejar **una sola** fila `descuento_beneficio` (hoy está dos veces, con 5 y 10) con valor **0**. Va en 0 y no vacía, porque el código espera un número. Hacerlo después del paso 1, para confirmar que 0 no rompe nada.
5. **Agregar las claves nuevas** en Configuracion (las que no se agreguen usan el valor entre paréntesis):
   | Clave | Valor sugerido | Qué hace |
   |---|---|---|
   | `racha_monto_minimo` | 10000 | Monto mínimo por compra (solo productos, sin envío) |
   | `racha_dias_minimos` | 0 | Días mínimos entre la primera compra de la racha y el regalo (sin mínimo, decidido por Luis el 15-dic) |
   | `racha_sello_bienvenida` | VERDADERO | Casilla de regalo: la primera compra que cuenta marca dos casillas, una sola vez por cliente (decidido por Luis el 15-dic) |
   | `racha_una_por_dia` | VERDADERO | Dos compras el mismo día cuentan como una (decidido por Luis el 15-dic) |
   `sellos_para_beneficio` (5) ya existe y se reutiliza.
6. **Encender la página:** la web se publicó (15-dic) con `RACHA_ACTIVA = false` en `mi-racha.js`, así muestra "Muy pronto vas a poder revisar tu racha aquí" y no llama al Apps Script. Después de los pasos 2 y 3, cambiarlo a `true` en un PR chico y publicarlo con "publica el N".
7. **Probar la página** en el celular con una compra real y con un código equivocado.

## Decisiones para Luis

- **30 días mínimos:** decidido (15-dic): sin mínimo. La racha nueva no usa `dias_minimos_beneficio` (sigue en 30 en la planilla, del sistema viejo); usa `racha_dias_minimos`, que vale 0 si falta.
- **Casilla de regalo** (`racha_sello_bienvenida`): decidido (15-dic): prendida. La primera compra desde $10.000 marca dos casillas, así la primera yerba llega con 4 compras; desde la segunda racha son 5. Va ligada a la primera compra real de cada WhatsApp: un número sin compras que cuenten no la ve marcada, y no se repite. Viene prendida aunque la clave no exista; para apagarla, escribir FALSO.
  Números (yerba 1 kg: costo $7.500, venta $11.990): en el peor caso, 4 compras de justo $10.000 = $40.000 y el regalo es 18,8 % de esas ventas (sin la casilla, 5 × $10.000 = 15 %). Con compras de $30.000, 4 compras = $120.000 y el regalo es 6,3 %. La casilla adelanta la primera yerba una compra; solo pasa una vez por cliente.
- **Una casilla por día** (`racha_una_por_dia`): decidido (15-dic): prendida. Viene prendida aunque la clave no exista; para apagarla, escribir FALSO.
- **Monto:** se cuenta el `Subtotal` (productos, sin envío). Si prefieres el total con envío, se cambia en una línea.
- **Clave repetida:** `origen_comuna` y `origen_region` aparecen dos veces en Configuracion (Rancagua y O'Higgins, y más abajo Quilicura y Región Metropolitana). `racha.gs` no las usa, pero conviene revisar cuál lee el código de envíos y dejar una sola.

# Correos de la racha (`correos.gs`)

Decidido por Luis el 15-dic ("Las dos"). **Nada de esto está publicado** y los recordatorios no se activan hasta que Luis lo diga.

## Qué hace

1. **Línea de racha en el correo de confirmación** (a todos los que compran): "Llevas 3 de 5 casillas. Te faltan 2 compras desde $10.000 para tu 1 kg de yerba mate de regalo." más el link a Mi racha. Va pegada a una compra, así que es parte del correo del pedido.
2. **Recordatorios solo a quien acepta.** En el checkout aparece una casilla **sin marcar**: "Quiero recibir por correo novedades y recordatorios de mi racha. Máximo uno al mes y te puedes dar de baja cuando quieras." Si la marca, el permiso queda con fecha en la pestaña nueva **Novedades**. Cada recordatorio trae un link de baja que lleva a `rumbocorcel.cl/baja-novedades.html`; la baja se confirma con un botón y queda con fecha.

## Reglas de los recordatorios

- Solo a quien marcó la casilla, tiene al menos una compra confirmada y no está de baja.
- Primer recordatorio a los **30 días** sin comprar; entre dos recordatorios, **30 días** como mínimo (máximo uno al mes).
- Después de **3** recordatorios seguidos sin que vuelva a comprar, se detienen hasta su próxima compra.
- Uno por WhatsApp aunque haya dejado dos correos. Máximo 40 por día y siempre quedan 30 correos de la cuota diaria de Gmail para las confirmaciones.
- Si su yerba está lista, el asunto es "Tu yerba de regalo te está esperando"; si le falta una, "Te falta una sola casilla para tu yerba"; si no, "Tu racha matera va en 3 de 5". Sin apuro inventado ni descuentos.

## Orden seguro para aplicarlo (después de los pasos de `racha.gs`)

1. **Agregar `Correos.gs`** con el contenido de `correos.gs` (usa funciones de `Racha.gs`, que tiene que estar antes).
2. **En `doPost(e)`**, junto a las líneas de la racha:
   ```js
   const respuestaNovedades = intentarNovedades_(e);
   if (respuestaNovedades) return respuestaNovedades;
   ```
3. **En `crearReserva`**, después de crear la reserva (con el IDPedido ya asignado):
   ```js
   if (cliente && cliente.aceptaNovedades === true) registrarNovedades_(cliente, idPedido);
   ```
   (`cliente` es `payload.cliente`; el nombre de la variable puede ser otro en el código actual: revisar antes).
4. **En el correo de confirmación de pago**, al armar el cuerpo, después de guardar `FechaPagoConfirmado` y `CodigoVenta`:
   ```js
   const racha = textoRachaParaCorreo_(whatsappDelPedido);
   // texto plano: cuerpo += "\n\n" + racha.texto;   HTML: html += racha.html;
   ```
   Si algo falla, devuelve textos vacíos y el correo sale igual que hoy.
5. **Publicar una versión nueva** de la implementación (la URL no cambia) y hacer un pedido de prueba de Luis **marcando la casilla**: revisar que aparece la fila en Novedades con fecha, y que al confirmar el pago el correo trae la línea de la racha.
6. **Ver un recordatorio de muestra:** en `enviarMuestraRecordatorio` escribir el correo de Luis en `paraMi` y ejecutarla. Solo le llega a ese correo.
7. **Ver a quién le llegaría hoy, sin enviar nada:** ejecutar `probarRecordatorios` y mirar el registro.
8. **Encender la casilla del checkout:** la web se publicó (15-dic) con `NOVEDADES_ACTIVAS = false` en `checkout.js`, así el checkout es igual al de antes y no manda nada nuevo. Después del paso 5, cambiarlo a `true` en un PR chico y publicarlo con "publica el N", para que ninguna casilla marcada se pierda.
9. **Activar los recordatorios, solo cuando Luis lo diga:** en Configuracion agregar `recordatorios_activos` = VERDADERO y ejecutar una vez `instalarRecordatorios` (corre todos los días cerca de las 11:00). Para apagarlos: `recordatorios_activos` = FALSO, o ejecutar `quitarRecordatorios`.

Claves opcionales en Configuracion (si faltan, valen lo que está entre paréntesis): `recordatorios_dias_sin_compra` (30), `recordatorios_dias_entre` (30), `recordatorios_max_sin_compra` (3), `recordatorios_max_por_dia` (40), `recordatorios_aviso_telegram` (VERDADERO).

## Aviso diario por Telegram (Luis, 15-dic: "Sí, aviso por Telegram")

Cada día, al terminar la revisión de recordatorios, llega un mensaje por **el mismo bot que avisa las reservas** (AvisoTelegram.gs, desde el 4-dic). Solo conteos, sin nombres, correos ni teléfonos:

```
Recordatorios de la racha (15-12)
Enviados: 3
Fallidos: 0
Bajas en las últimas 24 horas: 1
```

Si se llega al tope del día, agrega "los que faltan salen mañana". Si la revisión falla, lo dice. Llega todos los días mientras los recordatorios estén activos, aunque ese día no salga ninguno. Para apagar solo el aviso: `recordatorios_aviso_telegram` = FALSO.

**El token no va en el código.** `correos.gs` lee el token y el chat de las **Propiedades del script**, igual que AvisoTelegram.gs:

- Antes del paso 1 de arriba, abrir AvisoTelegram.gs y anotar cómo se llaman esas dos propiedades. `correos.gs` usa `TELEGRAM_TOKEN` y `TELEGRAM_CHAT_ID`; si se llaman distinto, cambiar solo `PROP_TOKEN` y `PROP_CHAT` al inicio de `correos.gs`.
- **Token pendiente de renovar:** cuando Luis lo renueve en @BotFather (/revoke), basta con pegar el token nuevo en esa misma propiedad (Configuración del proyecto → Propiedades del script). Los avisos de reservas y el de recordatorios siguen funcionando sin tocar código. Conviene renovarlo antes de activar los recordatorios.
- Si faltan las propiedades o Telegram no responde, los correos salen igual y el problema queda solo en el registro de ejecuciones (sin el token).
- `probarRecordatorios` muestra en el registro el aviso que saldría, sin enviarlo.
- Al aplicar `correos.gs`, el editor puede pedir un permiso nuevo para "conectarse a un servicio externo" (Telegram). Es el mismo que ya usa AvisoTelegram.gs.

## Cuidado de los datos

- La casilla viene **sin marcar** y no condiciona la compra. La política de privacidad dice para qué es, cada cuánto escribimos y cómo darse de baja.
- La baja se hace con un botón en la web y no al abrir el link, para que el revisor automático de algunos correos no dé de baja a nadie. El link usa `#t=...`, que no viaja a ningún servidor, y la página lo borra de la barra antes de que cargue la medición.
- La pestaña Novedades guarda solo correo, WhatsApp, fechas y el identificador del link de baja.

# Correo "Tu pedido ya va en camino" (`despacho.gs`)

Propuesta del 15-dic-2026 (pedido de Luis: un correo más formal cuando el pedido sale, con el número de seguimiento). **Nada de esto está publicado**: el Apps Script y la planilla siguen igual.

## Qué hace

- Cambia solo el **contenido** del correo de despacho. Cuándo sale no cambia: el código actual ya lo manda cuando se anota el `NumeroOS` y `EstadoEnvio` pasa a "Ingresado en Blue Express" o "Despachado" (`rcEnviarDespachoPorFila_`). No se agrega un activador nuevo, así no sale dos veces.
- Trae: número de seguimiento destacado, transportista, destino y fecha de ingreso; botón **Seguir mi envío** a la página oficial de seguimiento de Blue Express; el envío por pagar (con el monto si está anotado); detalle de la compra y total pagado; la guía de curado si lleva un mate o un kit; y el avance de la racha (casillas) solo si `Racha.gs` ya está en el proyecto.
- Solo tres emojis, como pidió Luis: 🧉 🚚 🇨🇱.
- **Se lee bien en modo claro y oscuro** (ajuste del 15-dic, tras ver el correo de Antonia en Gmail para iPhone en modo oscuro: el título, el botón y la racha quedaban casi ilegibles):
  - Ningún texto claro sobre fondo oscuro. El encabezado y la racha van en crema y arena con texto verde; Gmail invierte esos colores y quedan legibles.
  - El botón "Seguir mi envío" es dorado con texto verde y borde, así se ve aunque el cliente le quite el fondo.
  - `color-scheme: light dark` y una hoja para modo oscuro que usan Apple Mail, Mail de iPhone y Outlook/Hotmail (`[data-ogsc]`), con la paleta de la marca de noche.

- **Diseño de la muestra 4** (elegido por Luis el 16-dic, tras ver en Gmail de iPhone en modo oscuro que el cuerpo del correo igual queda opaco): el encabezado, el botón, la caja de seguimiento y la racha van como imagen, porque Gmail no les cambia los colores.
  - Racha: imágenes fijas `docs/images/correo/racha-5-0.png` a `racha-5-5.png` y `racha-5-2-bienvenida.png` (meta de 5 casillas, compras desde $10.000). Con otra meta u otro monto, la racha sale en HTML.
  - Caja de seguimiento: la dibuja con los datos de cada pedido el Worker de Cloudflare `rumbo-corcel-correo` (`tools/worker-correo`, PR aparte), con una URL firmada. Debajo va el número en texto, para copiarlo.
  - Mientras no estén las propiedades `RC_CORREO_CAJA_URL` y `RC_CORREO_SECRETO`, la caja sale en HTML (como la muestra 2). Así `despacho.gs` se puede pegar antes de que el Worker exista.
  - Lo que se pierde: si el teléfono del cliente bloquea las imágenes, ve el texto alternativo de la caja y de la racha (con todos los datos), más el número en texto y el enlace del botón.

## Cómo aplicarlo (desde el Chrome del PC)

1. **Agregar `Despacho.gs`** con el contenido de `despacho.gs`.
2. **En `rcEnviarDespachoPorFila_`**, cambiar el armado del correo por:
   ```js
   const correo = correoEnCamino_(datosEnCaminoDesdePedido_(p, rcItems_(p.idpedido, p.items)));
   rcSendMail_({ to, subject: correo.subject, body: correo.body, htmlBody: correo.htmlBody, name, replyTo });
   ```
   Revisar antes que `p` tenga los encabezados en minúscula (`nombre`, `codigoventa`, `numeroos`, `comuna`, `region`, `fechadespacho`, `totalestimado`, `whatsapp`). Si se llaman distinto, corregir solo `datosEnCaminoDesdePedido_`.
3. **Opcional:** columna nueva `MontoPorPagar` en Pedidos, para que el correo diga cuánto se le paga a Blue al recibir. Si está vacía, el correo lo dice sin monto.
4. **Ver una muestra:** en `enviarMuestraEnCamino` escribir el correo de Luis en `paraMi` y ejecutarla. Solo le llega a ese correo, con datos de ejemplo.
5. **Publicar una versión nueva** de la implementación del panel admin y del checkout (la URL no cambia) y probar con un pedido de prueba de Luis.
6. **Caja de seguimiento como imagen** (cuando el Worker esté publicado, ver `tools/worker-correo/LEEME.md`): ejecutar `crearSecretoCorreo` una vez, copiar el secreto en Cloudflare y agregar la propiedad `RC_CORREO_CAJA_URL`. No hace falta publicar otra versión: el correo la toma al enviarse.

## Para revisar con Luis

- El link de seguimiento lleva a la página oficial de Blue Express sin el número cargado; la persona lo copia del correo. No se encontró en el sitio de Blue una dirección confirmada que abra el envío directo.
- Racha: con la casilla de regalo (`racha_sello_bienvenida`), la primera compra marca dos casillas y el correo dice "Con tu primera compra marcaste 2 casillas: una de regalo y la de esta compra. Llevas 2 de 5." (confirmado por Luis el 15-dic: "2 de 5").

Prueba local sin Apps Script: `node tools/apps-script-propuesta/prueba_despacho.js` escribe `despacho_muestra.html` (caja como imagen, con URL firmada) y `despacho_muestra_sin_worker.html` (caja en HTML), con datos de ejemplo.
