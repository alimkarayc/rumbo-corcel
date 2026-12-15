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
6. **Probar la página** en el celular con una compra real y con un código equivocado.
7. **Publicar la web** (este PR) solo con "publica el N".

## Decisiones para Luis

- **30 días mínimos:** decidido (15-dic): sin mínimo. La racha nueva no usa `dias_minimos_beneficio` (sigue en 30 en la planilla, del sistema viejo); usa `racha_dias_minimos`, que vale 0 si falta.
- **Casilla de regalo** (`racha_sello_bienvenida`): decidido (15-dic): prendida. La primera compra desde $10.000 marca dos casillas, así la primera yerba llega con 4 compras; desde la segunda racha son 5. Va ligada a la primera compra real de cada WhatsApp: un número sin compras que cuenten no la ve marcada, y no se repite. Viene prendida aunque la clave no exista; para apagarla, escribir FALSO.
  Números (yerba 1 kg: costo $7.500, venta $11.990): en el peor caso, 4 compras de justo $10.000 = $40.000 y el regalo es 18,8 % de esas ventas (sin la casilla, 5 × $10.000 = 15 %). Con compras de $30.000, 4 compras = $120.000 y el regalo es 6,3 %. La casilla adelanta la primera yerba una compra; solo pasa una vez por cliente.
- **Una casilla por día** (`racha_una_por_dia`): decidido (15-dic): prendida. Viene prendida aunque la clave no exista; para apagarla, escribir FALSO.
- **Monto:** se cuenta el `Subtotal` (productos, sin envío). Si prefieres el total con envío, se cambia en una línea.
- **Clave repetida:** `origen_comuna` y `origen_region` aparecen dos veces en Configuracion (Rancagua y O'Higgins, y más abajo Quilicura y Región Metropolitana). `racha.gs` no las usa, pero conviene revisar cuál lee el código de envíos y dejar una sola.
