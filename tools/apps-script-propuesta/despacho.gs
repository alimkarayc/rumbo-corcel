/**
 * CORREO "TU PEDIDO YA VA EN CAMINO" (propuesta 15-dic-2026, NO publicada)
 * -----------------------------------------------------------------------
 * Va como archivo nuevo "Despacho.gs" en el proyecto "Rumbo Corcel - API Inventario".
 *
 * Qué cambia: solo el CONTENIDO del correo de despacho. El momento en que sale sigue
 * igual que hoy: cuando en Pedidos se anota el NumeroOS (número de seguimiento) y
 * EstadoEnvio pasa a "Ingresado en Blue Express" o "Despachado", el código actual
 * llama a rcEnviarDespachoPorFila_. Ahí se cambia el armado del correo por:
 *
 *     const correo = correoEnCamino_(datosEnCaminoDesdePedido_(p, items));
 *     rcSendMail_({ to, subject: correo.subject, body: correo.body,
 *                   htmlBody: correo.htmlBody, name, replyTo });
 *
 * (p es el pedido con los encabezados en minúscula, como lo arma el código actual;
 *  items es rcItems_(p.idpedido, p.items). Revisar los nombres antes de pegar.)
 *
 * Así no se agrega un activador nuevo y no hay riesgo de que el correo salga dos veces.
 *
 * Qué trae el correo (estilo de los correos de la web, sin precios inventados):
 *   - Número de seguimiento destacado, transportista, destino y fecha de ingreso.
 *   - Botón "Seguir mi envío" a la página oficial de seguimiento de Blue Express.
 *   - Envío por pagar, con el monto si está en la columna MontoPorPagar (opcional).
 *   - Detalle de la compra y total pagado.
 *   - Guía de curado si el pedido lleva un mate o un kit.
 *   - Avance de la racha (casillas) solo si Racha.gs ya está en el proyecto.
 *   - Solo tres emojis, pedido de Luis: 🧉 🚚 🇨🇱.
 *
 * La racha muestra la casilla de regalo de la primera compra (Luis, 15-dic: "2 de 5").
 *
 * Para mirarlo antes de activarlo: en enviarMuestraEnCamino escribir el correo de Luis
 * en paraMi y ejecutarla. Solo le llega a ese correo, con datos de ejemplo.
 */

const EN_CAMINO_ = Object.freeze({
  WEB: "https://rumbocorcel.cl",
  LOGO: "https://rumbocorcel.cl/images/logo.png",
  GUIA_CURADO: "https://rumbocorcel.cl/curar-y-cuidar-mate.html",
  INSTAGRAM: "@rumbocorcel.mate",
  WHATSAPP: "https://wa.me/56920861795",
  // Página oficial de seguimiento de Blue Express (la persona ingresa su número ahí).
  SEGUIMIENTO_BLUE: "https://www.blue.cl/enviar/seguimiento",
  REMITENTE: "Rumbo Corcel",
  C: {
    bosque: "#22302a",
    crema: "#f2e8d9",
    hueso: "#fffdf9",
    bronce: "#c49a4a",
    bronceOscuro: "#8a6a2c", // bronce legible sobre fondo claro
    arena: "#f7efe2",
    pampa: "#4a6741",
    gris: "#766d62",
    niebla: "#edf2ee",
    linea: "#eadfce",
    fondo: "#e9e4dc"
  }
});

/**
 * Arma el correo. d = {
 *   nombre, codigo, items: [{ producto, cantidad, total }], totalPagado, medioPago, fechaPago,
 *   transportista, seguimiento, urlSeguimiento, destino, ingresado,
 *   porPagar (número o vacío), llevaMate (bool), racha: { casillas, meta, minimo } o null,
 *   whatsapp
 * }
 * Devuelve { subject, body, htmlBody }.
 */
function correoEnCamino_(d) {
  const C = EN_CAMINO_.C;
  const nombre = primerNombreEc_(d.nombre);
  const transportista = txtEc_(d.transportista) || "Blue Express";
  const seguimiento = txtEc_(d.seguimiento);
  const urlSeguimiento = txtEc_(d.urlSeguimiento) || EN_CAMINO_.SEGUIMIENTO_BLUE;
  const whatsapp = txtEc_(d.whatsapp) || EN_CAMINO_.WHATSAPP;
  const codigo = txtEc_(d.codigo);
  const destino = txtEc_(d.destino);
  const ingresado = txtEc_(d.ingresado);
  const porPagar = Number(d.porPagar) > 0 ? Number(d.porPagar) : 0;
  const items = Array.isArray(d.items) ? d.items : [];
  const total = Number(d.totalPagado) || items.reduce(function (s, i) { return s + (Number(i.total) || 0); }, 0);
  const pago = [txtEc_(d.medioPago), txtEc_(d.fechaPago)].filter(Boolean).join(", ");
  const racha = d.racha && Number(d.racha.meta) > 0 ? d.racha : null;

  const subject = (nombre ? nombre + ", tu pedido" : "Tu pedido") + " ya va en camino 🚚" +
    (codigo ? " · " + codigo : "");

  const fraseIngreso = "Tu pedido" + (codigo ? " <strong>" + htmlEc_(codigo) + "</strong>" : "") +
    " ya está en manos de " + htmlEc_(transportista) + ". Aquí tienes todo para seguirlo.";
  const fraseIngresoTxt = "Tu pedido" + (codigo ? " " + codigo : "") + " ya está en manos de " +
    transportista + ". Aquí tienes todo para seguirlo.";

  const filaDato = function (etiqueta, valor) {
    if (!valor) return "";
    return '<tr><td class="rc-suave" style="padding:5px 0;color:' + C.gris + ';font-size:14px;width:38%;vertical-align:top;">' +
      htmlEc_(etiqueta) + '</td><td class="rc-txt" style="padding:5px 0;font-size:15px;color:' + C.bosque + ';vertical-align:top;">' + htmlEc_(valor) + "</td></tr>";
  };

  const detallePorPagar = (porPagar ? "Son " + pesosEc_(porPagar) + ", que pagas a " : "Lo pagas a ") +
    transportista + " al recibirlo o al retirarlo en la sucursal.";
  const textoPorPagar = "Envío por pagar. " + detallePorPagar;

  const filasItems = items.map(function (i) {
    return '<tr><td class="rc-txt rc-borde" style="padding:10px 0;color:' + C.bosque + ';border-bottom:1px solid ' + C.linea + ';">' +
      htmlEc_(i.cantidad || 1) + " × " + htmlEc_(i.producto) +
      '</td><td class="rc-txt rc-borde" style="padding:10px 0 10px 12px;color:' + C.bosque + ';border-bottom:1px solid ' + C.linea +
      ';text-align:right;font-weight:700;white-space:nowrap;">' + htmlEc_(pesosEc_(i.total)) + "</td></tr>";
  }).join("");

  const bloqueRacha = racha ? rachaHtmlEc_(racha) : "";

  const cuerpo =
    '<p class="rc-txt" style="margin:0 0 12px;color:' + C.bosque + ';">Hola' + (nombre ? ", <strong>" + htmlEc_(nombre) + "</strong>" : "") + ":</p>" +
    '<p class="rc-txt" style="margin:0 0 18px;color:' + C.bosque + ';">' + fraseIngreso + "</p>" +

    // Seguimiento
    '<div class="rc-caja" style="margin:0 0 18px;padding:18px 18px 20px;background:' + C.niebla + ';border:1px solid #d6e0d9;border-radius:10px;">' +
      '<div class="rc-suave" style="font-size:12px;letter-spacing:.08em;color:' + C.gris + ';">NÚMERO DE SEGUIMIENTO</div>' +
      '<div class="rc-tit" style="font-family:Georgia,serif;font-size:28px;font-weight:700;letter-spacing:.06em;margin:4px 0 12px;color:' + C.bosque + ';">' +
        htmlEc_(seguimiento) + "</div>" +
      '<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 16px;">' +
        filaDato("Transportista", transportista) +
        filaDato("Destino", destino) +
        filaDato("Ingresado", ingresado) +
      "</table>" +
      botonEc_(urlSeguimiento, "Seguir mi envío") +
      '<p class="rc-suave" style="margin:10px 0 0;font-size:13px;color:' + C.gris + ';">Ingresa tu número de seguimiento en la página de ' +
        htmlEc_(transportista) + ".</p>" +
    "</div>" +

    // Por pagar
    '<div class="rc-aviso rc-txt" style="margin:0 0 22px;padding:14px 16px;border-left:3px solid ' + C.bronce +
      ';background:' + C.arena + ';color:' + C.bosque + ';border-radius:0 10px 10px 0;">' +
      "<strong>Envío por pagar.</strong> " + htmlEc_(detallePorPagar) +
    "</div>" +

    // Detalle
    '<h2 class="rc-tit" style="font-family:Georgia,serif;font-size:18px;font-weight:700;margin:0 0 6px;color:' + C.bosque + ';">Detalle de tu compra</h2>' +
    '<table role="presentation" style="width:100%;border-collapse:collapse;">' + filasItems +
      '<tr><td class="rc-txt" style="padding:12px 0 0;font-size:16px;color:' + C.bosque + ';">Total pagado' +
        (pago ? '<div class="rc-suave" style="font-size:13px;color:' + C.gris + ';">' + htmlEc_(pago) + "</div>" : "") +
      '</td><td class="rc-txt" style="padding:12px 0 0 12px;color:' + C.bosque + ';text-align:right;font-size:17px;font-weight:700;white-space:nowrap;vertical-align:top;">' +
        htmlEc_(pesosEc_(total)) + "</td></tr>" +
    "</table>" +

    // Curado
    (d.llevaMate ?
      '<div class="rc-borde" style="margin:24px 0 0;padding:16px 18px;border:1px solid ' + C.linea + ';border-radius:10px;">' +
        '<div class="rc-tit" style="font-family:Georgia,serif;font-size:17px;font-weight:700;margin:0 0 4px;color:' + C.bosque + ';">Antes de tu primera ronda 🧉</div>' +
        '<div class="rc-txt" style="color:' + C.bosque + ';">Un mate de calabaza se cura antes de usarlo. <a href="' + htmlEc_(EN_CAMINO_.GUIA_CURADO) +
          '" class="rc-link" style="color:' + C.pampa + ';font-weight:700;">Te dejamos la guía paso a paso</a>.</div>' +
      "</div>" : "") +

    bloqueRacha +

    '<p class="rc-txt" style="margin:24px 0 8px;color:' + C.bosque + ';">Cuando llegue, compártelo y etiquétanos en <strong>' + htmlEc_(EN_CAMINO_.INSTAGRAM) +
      "</strong>. Nos encanta ver dónde anda la ronda.</p>" +
    '<p class="rc-txt" style="margin:0;color:' + C.bosque + ';">¿Dudas? Responde este correo o <a href="' + htmlEc_(whatsapp) +
      '" class="rc-link" style="color:' + C.pampa + ';font-weight:700;">escríbenos por WhatsApp</a>.</p>';

  const texto = [
    "Hola" + (nombre ? ", " + nombre : "") + ":", "",
    fraseIngresoTxt, "",
    "Número de seguimiento: " + seguimiento,
    "Transportista: " + transportista,
    destino ? "Destino: " + destino : "",
    ingresado ? "Ingresado: " + ingresado : "",
    "Sigue tu envío en la página de " + transportista + ": " + urlSeguimiento, "",
    textoPorPagar, "",
    "Detalle de tu compra:",
    items.map(function (i) { return (i.cantidad || 1) + " × " + txtEc_(i.producto) + ": " + pesosEc_(i.total); }).join("\n"),
    "Total pagado: " + pesosEc_(total) + (pago ? " (" + pago + ")" : ""), "",
    d.llevaMate ? "Antes de tu primera ronda 🧉\nUn mate de calabaza se cura antes de usarlo. Te dejamos la guía paso a paso: " + EN_CAMINO_.GUIA_CURADO + "\n" : "",
    racha ? rachaTextoEc_(racha) + "\n" : "",
    "Cuando llegue, compártelo y etiquétanos en " + EN_CAMINO_.INSTAGRAM + ". Nos encanta ver dónde anda la ronda.",
    "¿Dudas? Responde este correo o escríbenos por WhatsApp: " + whatsapp, "",
    "Un abrazo matero,", "El equipo de Rumbo Corcel", "Está todo escrito.", "",
    "rumbocorcel.cl · Mates y yerba para todo Chile 🇨🇱"
  ].filter(function (l, i, a) { return l !== "" || a[i - 1] !== ""; }).join("\n");

  return { subject: subject, body: texto, htmlBody: marcoEc_("Tu pedido ya va en camino", cuerpo) };
}

/* ----------------------------- Racha ----------------------------- */

function rachaHtmlEc_(r) {
  // Fondo claro y texto oscuro: Gmail en modo oscuro invierte los colores y,
  // con texto claro sobre fondo oscuro, el bloque quedaba casi ilegible.
  const C = EN_CAMINO_.C;
  const meta = Number(r.meta);
  const casillas = Math.max(0, Math.min(meta, Number(r.casillas) || 0));
  let fila = "";
  for (let n = 1; n <= meta; n++) {
    const llena = n <= casillas;
    fila += '<td style="padding:0 8px 0 0;"><div class="' + (llena ? "rc-llena" : "rc-vacia") +
      '" style="width:34px;height:34px;line-height:34px;border-radius:50%;text-align:center;font-weight:700;font-size:14px;' +
      (llena ? "background:" + C.bronce + ";color:" + C.bosque + ";border:2px solid " + C.bosque + ";"
             : "background:" + C.hueso + ";color:" + C.gris + ";border:2px dashed #b9ab95;") +
      '">' + n + "</div></td>";
  }
  return '<div class="rc-aviso" style="margin:24px 0 0;padding:18px;background:' + C.arena + ';border:1px solid ' + C.bronce + ';border-radius:10px;">' +
    '<div class="rc-tit" style="font-family:Georgia,serif;font-size:18px;font-weight:700;margin:0 0 4px;color:' + C.bosque + ';">Tu racha matera</div>' +
    '<div class="rc-txt" style="margin:0 0 12px;color:' + C.bosque + ';">' + htmlEc_(rachaFraseEc_(r)) + "</div>" +
    '<table role="presentation" style="border-collapse:collapse;margin:0 0 12px;"><tr>' + fila + "</tr></table>" +
    '<div class="rc-suave" style="font-size:13px;color:' + C.gris + ';">' + htmlEc_(rachaReglaEc_(r)) + "</div>" +
  "</div>";
}

function rachaFraseEc_(r) {
  const meta = Number(r.meta), c = Number(r.casillas) || 0;
  if (c >= meta) return "¡Completaste tu racha! Tu próximo pedido lleva 1 kg de yerba mate de regalo.";
  if (r.bienvenida && c === 2) {
    return "Con tu primera compra marcaste 2 casillas: una de regalo y la de esta compra. Llevas 2 de " + meta + ".";
  }
  if (c === 1) return "Con esta compra marcaste tu primera casilla: llevas 1 de " + meta + ".";
  return "Con esta compra llevas " + c + " de " + meta + " casillas.";
}

function rachaReglaEc_(r) {
  return "Cada compra desde " + pesosEc_(r.minimo || 10000) + " marca una casilla. Al completar las " +
    r.meta + ", tu siguiente pedido lleva 1 kg de yerba mate de regalo.";
}

function rachaTextoEc_(r) {
  return "Tu racha matera\n" + rachaFraseEc_(r) + "\n" + rachaReglaEc_(r);
}

/**
 * Avance de la racha para el pedido, solo si Racha.gs está en el proyecto.
 * Si no está o algo falla, devuelve null y el correo sale sin el bloque.
 */
function rachaParaEnCamino_(whatsapp) {
  try {
    if (typeof calcularRacha_ !== "function" || typeof leerConfigRacha_ !== "function") return null;
    const numero = normalizarWspRacha_(whatsapp);
    if (!numero) return null;
    const cfg = leerConfigRacha_();
    const pedidos = leerPedidosDelNumero_(numero, cfg);
    if (!pedidos.some(function (p) { return p.valido; })) return null;
    const r = calcularRacha_(pedidos, cfg, new Date());
    // bienvenida: la primera compra marcó también la casilla de regalo (racha_sello_bienvenida).
    return { casillas: r.sellos, meta: cfg.meta, minimo: cfg.montoMinimo,
      bienvenida: Boolean(r.casillaRegalo) && r.sellos === 2 };
  } catch (err) {
    console.error("rachaParaEnCamino_: " + (err && err.message));
    return null;
  }
}

/* ------------------- Datos desde el pedido de la planilla ------------------- */

/**
 * p: pedido de Pedidos con encabezados en minúscula (como lo arma el código actual).
 * items: rcItems_(p.idpedido, p.items) → [{ sku, producto, cantidad, total }].
 * Columna opcional nueva: MontoPorPagar (lo que el cliente le paga a Blue al recibir).
 */
function datosEnCaminoDesdePedido_(p, items) {
  items = Array.isArray(items) ? items : [];
  const skus = items.map(function (i) { return (i.sku || "") + " " + (i.producto || ""); }).join(" ");
  return {
    nombre: p.nombre,
    codigo: p.codigoventa,
    items: items,
    totalPagado: p.totalestimado,
    medioPago: "",
    fechaPago: p.fechapagoconfirmado ? fechaEc_(p.fechapagoconfirmado) : "",
    transportista: p.transportista || "Blue Express",
    seguimiento: p.numeroos,
    urlSeguimiento: EN_CAMINO_.SEGUIMIENTO_BLUE,
    destino: [p.comuna, p.region].map(txtEc_).filter(Boolean).join(", "),
    ingresado: p.fechadespacho ? fechaEc_(p.fechadespacho) : "",
    porPagar: p.montoporpagar,
    llevaMate: /\b(MATE-|KIT-)/i.test(skus) || /\bmate\b/i.test(skus),
    racha: rachaParaEnCamino_(p.whatsapp),
    whatsapp: ""
  };
}

/** Manda una muestra con datos de ejemplo SOLO al correo que se escriba en paraMi. */
function enviarMuestraEnCamino() {
  const paraMi = ""; // ← escribir aquí el correo de Luis antes de ejecutar
  if (!paraMi) throw new Error("Escribe tu correo en paraMi antes de ejecutar.");
  const correo = correoEnCamino_(datosDeEjemploEnCamino_());
  MailApp.sendEmail({
    to: paraMi, subject: "[MUESTRA] " + correo.subject, body: correo.body,
    htmlBody: correo.htmlBody, name: EN_CAMINO_.REMITENTE
  });
}

function datosDeEjemploEnCamino_() {
  return {
    nombre: "Camila Pérez", codigo: "RC-0000",
    items: [{ producto: "Mate de ejemplo", cantidad: 1, total: 30000 }],
    totalPagado: 30000, medioPago: "transferencia", fechaPago: "1 de diciembre",
    transportista: "Blue Express", seguimiento: "0000000000",
    destino: "Concepción", ingresado: "2 de diciembre, en un Punto Blue",
    porPagar: 4300, llevaMate: true, racha: { casillas: 3, meta: 5, minimo: 10000 }
  };
}

/* ----------------------------- Utilidades ----------------------------- */

/*
 * Modo claro y oscuro:
 * - Ningún texto claro sobre fondo oscuro: Gmail en iPhone y Android invierte los colores
 *   a su manera y ese texto quedaba café sobre negro.
 * - color-scheme "light dark" y una hoja de estilos para modo oscuro, que usan Apple Mail,
 *   iOS Mail y Outlook.com/Hotmail ([data-ogsc]). Gmail ignora esa hoja y aplica su
 *   inversión, que con fondos claros y texto oscuro se lee bien.
 * - El botón lleva borde además del fondo, así se ve aunque el cliente quite el fondo.
 */
const EN_CAMINO_OSCURO_ = [
  ".rc-fondo{background:#121714 !important}",
  ".rc-card{background:#1b2420 !important}",
  ".rc-cab{background:#1b2420 !important;border-color:#c49a4a !important}",
  ".rc-tit{color:#f2e8d9 !important}",
  ".rc-txt{color:#ece3d4 !important}",
  ".rc-suave{color:#b9ae9e !important}",
  ".rc-marca{color:#d4ab5c !important}",
  ".rc-caja{background:#24302a !important;border-color:#3a463f !important}",
  ".rc-aviso{background:#2a261d !important}",
  ".rc-borde{border-color:#3a463f !important}",
  ".rc-link{color:#a9c79a !important}",
  ".rc-btn{background:#c49a4a !important;border-color:#c49a4a !important;color:#1b2420 !important}",
  ".rc-llena{background:#c49a4a !important;border-color:#c49a4a !important;color:#1b2420 !important}",
  ".rc-vacia{background:transparent !important;border-color:#6b6253 !important;color:#b9ae9e !important}"
];

function marcoEc_(titulo, cuerpo) {
  const C = EN_CAMINO_.C;
  const oscuroMedia = "@media (prefers-color-scheme: dark){" + EN_CAMINO_OSCURO_.join("") + "}";
  const oscuroOutlook = EN_CAMINO_OSCURO_.map(function (r) { return "[data-ogsc] " + r; }).join("");
  return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">' +
    "<style>:root{color-scheme:light dark;supported-color-schemes:light dark}" + oscuroMedia + oscuroOutlook + "</style>" +
    "</head><body style=\"margin:0;padding:0;\">" +
    '<div class="rc-fondo" style="margin:0;padding:16px 0;background:' + C.fondo + ';">' +
    '<div class="rc-card" style="max-width:600px;margin:0 auto;background:' + C.hueso + ';border-radius:12px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:' + C.bosque + ';font-size:15px;line-height:1.55;">' +
      '<div class="rc-cab" style="background:' + C.crema + ';padding:20px 24px;border-bottom:3px solid ' + C.bronce + ';">' +
        '<table role="presentation" style="border-collapse:collapse;"><tr>' +
          '<td style="padding:0 14px 0 0;vertical-align:middle;"><img src="' + htmlEc_(EN_CAMINO_.LOGO) + '" width="52" height="52" alt="Rumbo Corcel" style="display:block;border-radius:8px;"></td>' +
          '<td style="vertical-align:middle;"><div class="rc-marca" style="letter-spacing:.18em;font-size:11px;color:' + C.bronceOscuro + ';font-weight:700;">RUMBO CORCEL</div>' +
          '<h1 class="rc-tit" style="font-family:Georgia,serif;margin:6px 0 0;font-size:25px;line-height:1.2;color:' + C.bosque + ';font-weight:700;">' + htmlEc_(titulo) + "</h1></td>" +
        "</tr></table>" +
      "</div>" +
      '<div style="padding:22px 24px 26px;">' + cuerpo +
        '<p class="rc-link" style="margin:24px 0 0;color:' + C.pampa + ';">Un abrazo matero,<br>El equipo de Rumbo Corcel<br><em style="font-family:Georgia,serif;">Está todo escrito.</em></p>' +
      "</div>" +
      '<div class="rc-borde rc-suave" style="padding:14px 24px;border-top:1px solid ' + C.linea + ';font-size:12px;color:' + C.gris + ';text-align:center;">' +
        '<a href="' + EN_CAMINO_.WEB + '" class="rc-suave" style="color:' + C.gris + ';">rumbocorcel.cl</a> · Mates y yerba para todo Chile 🇨🇱' +
      "</div>" +
    "</div></div></body></html>";
}

function botonEc_(url, texto) {
  // Botón dorado con texto verde y borde: se lee con o sin fondo, en modo claro u oscuro.
  const C = EN_CAMINO_.C;
  return '<table role="presentation" style="border-collapse:separate;"><tr><td class="rc-btn" bgcolor="' + C.bronce +
    '" style="background:' + C.bronce + ';border:2px solid ' + C.bosque + ';border-radius:8px;">' +
    '<a href="' + htmlEc_(url) + '" class="rc-btn" style="display:inline-block;padding:12px 20px;background:' + C.bronce +
    ';color:' + C.bosque + ';text-decoration:none;border-radius:6px;font-weight:700;">' + htmlEc_(texto) + "</a></td></tr></table>";
}

function primerNombreEc_(nombre) {
  const limpio = txtEc_(nombre);
  return limpio ? limpio.split(/\s+/)[0] : "";
}

function txtEc_(v) { return v == null ? "" : String(v).trim(); }

function htmlEc_(v) {
  return txtEc_(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function pesosEc_(n) {
  const v = Math.round(Number(n) || 0);
  return "$" + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function fechaEc_(v) {
  const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
    "septiembre", "octubre", "noviembre", "diciembre"];
  const f = v instanceof Date ? v : new Date(v);
  if (isNaN(f.getTime())) return txtEc_(v);
  return f.getDate() + " de " + meses[f.getMonth()];
}
