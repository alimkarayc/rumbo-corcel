/*
 * Rumbo Corcel · Correos al cliente v2 (aprobados por Luis el 5-dic-2026)
 * Reemplaza en AutomatizacionPedidos.gs:
 *   - rcCorreoConfirmacion_ (función completa)
 *   - rcEntregaRetiro_, rcEntregaDelivery_, rcEntregaEnvio_ (funciones completas)
 *   - el armado del correo dentro de rcEnviarDespachoPorFila_ (pasa a usar rcCorreoDespacho_)
 * No cambia cuándo se envían los correos ni lo que se guarda en la Sheet.
 */

const RC_MAIL = Object.freeze({
  bosque: "#22302a",
  crema: "#f2e8d9",
  hueso: "#fffdf9",
  bronce: "#c49a4a",
  pampa: "#4a6741",
  gris: "#766d62",
  niebla: "#edf2ee",
  linea: "#eadfce",
  guiaCurado: "https://rumbocorcel.cl/curar-y-cuidar-mate.html",
  instagram: "@rumbocorcel.mate"
});

function rcPrimerNombre_(nombre) {
  const limpio = rcTxt_(nombre);
  return limpio ? limpio.split(/\s+/)[0] : "";
}

function rcBoton_(url, texto) {
  return `<a href="${rcAttr_(url)}" style="display:inline-block;padding:13px 18px;background:${RC_MAIL.bosque};color:${RC_MAIL.crema};text-decoration:none;border-radius:8px;font-weight:700;">${rcHtml_(texto)}</a>`;
}

function rcMarcoCorreo_(titulo, cuerpo) {
  return `
  <div style="margin:0;padding:16px 0;background:#e9e4dc;">
    <div style="max-width:600px;margin:0 auto;background:${RC_MAIL.hueso};border-radius:12px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:${RC_MAIL.bosque};font-size:15px;line-height:1.55;">
      <div style="background:${RC_MAIL.bosque};color:${RC_MAIL.crema};padding:22px 24px;">
        <div style="letter-spacing:.18em;font-size:11px;color:${RC_MAIL.bronce};font-weight:700;">RUMBO CORCEL</div>
        <h1 style="font-family:Georgia,serif;margin:8px 0 0;font-size:25px;line-height:1.2;color:${RC_MAIL.crema};">${rcHtml_(titulo)}</h1>
      </div>
      <div style="padding:20px 24px 26px;">
        ${cuerpo}
        <p style="margin:22px 0 0;color:${RC_MAIL.pampa};">Un abrazo matero,<br>El equipo de Rumbo Corcel<br><em style="font-family:Georgia,serif;">Está todo escrito.</em></p>
      </div>
    </div>
  </div>`;
}

const RC_FIRMA_TEXTO = "Un abrazo matero,\nEl equipo de Rumbo Corcel\nEstá todo escrito.";

function rcCajaEntrega_(titulo, filasHtml) {
  return `<div style="margin:22px 0;padding:18px;background:${RC_MAIL.niebla};border-radius:10px;"><h2 style="margin:0 0 10px;font-family:Georgia,serif;font-size:18px;">${rcHtml_(titulo)}</h2>${filasHtml}</div>`;
}

function rcEntregaRetiro_(cfg) {
  return {
    paso: "el punto, el día y la hora del retiro",
    texto: "Modalidad: Retiro en Rancagua (el punto exacto te lo enviamos por WhatsApp).",
    html: rcCajaEntrega_("Retiro en Rancagua", `<p style="margin:6px 0;">El punto exacto te lo enviamos por WhatsApp.</p>`)
  };
}

function rcEntregaDelivery_(p) {
  const destino = [p.direccion, p.comuna].map(rcTxt_).filter(Boolean).join(", ");
  return {
    paso: "el día y la hora de la entrega",
    texto: `Modalidad: Delivery en Rancagua y alrededores\nDirección: ${destino}`,
    html: rcCajaEntrega_("Delivery en Rancagua y alrededores", `<p style="margin:6px 0;"><strong>Dirección:</strong> ${rcHtml_(destino)}</p>`)
  };
}

function rcEntregaEnvio_(p) {
  const transportista = rcTxt_(p.transportista) || "Blue Express";
  const destino = [p.direccion, p.comuna, p.region].map(rcTxt_).filter(Boolean).join(", ");
  return {
    paso: "el despacho",
    texto: `Modalidad: Envío por pagar vía ${transportista}\nDestino: ${destino}\nEl envío lo pagas a ${transportista} al recibirlo o al retirarlo en la sucursal. Te mandamos el número de seguimiento cuando lo despachemos.`,
    html: rcCajaEntrega_(
      `Envío por pagar vía ${transportista}`,
      `<p style="margin:6px 0;"><strong>Destino:</strong> ${rcHtml_(destino)}</p><p style="margin:6px 0;">El envío lo pagas a ${rcHtml_(transportista)} al recibirlo o al retirarlo en la sucursal. Te mandamos el número de seguimiento cuando lo despachemos.</p>`
    )
  };
}

function rcLlevaMate_(pedido, items) {
  const texto = [rcTxt_(pedido.items), ...items.map(i => `${i.sku || ""} ${i.producto || ""}`)].join(" ");
  return /\b(MATE-|KIT-)/i.test(texto) || /\bmate\b/i.test(items.map(i => i.producto).join(" "));
}

function rcCorreoConfirmacion_(pedido, cliente, cfg) {
  const nombreTienda = rcCfgVal_(cfg, "nombre_tienda", "Rumbo Corcel");
  const replyTo = rcCfgVal_(cfg, "correo_respuesta", RC_AUTO.CORREO_RESPUESTA);
  const whatsapp = rcCfgVal_(cfg, "whatsapp_url", RC_AUTO.WHATSAPP_URL);
  const codigo = rcTxt_(pedido.codigoventa);
  const items = rcItems_(rcTxt_(pedido.idpedido), pedido.items);
  const total = rcNum_(pedido.totalestimado);
  const nombre = rcPrimerNombre_(pedido.nombre);

  const tipoEntrega = rcNorm_(pedido.tipoentrega);
  const entrega = tipoEntrega.includes("retiro")
    ? rcEntregaRetiro_(cfg)
    : tipoEntrega.includes("delivery")
      ? rcEntregaDelivery_(pedido)
      : rcEntregaEnvio_(pedido);

  const llevaMate = rcLlevaMate_(pedido, items);

  const filas = items.map(i => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid ${RC_MAIL.linea};">${rcHtml_(i.cantidad)} × ${rcHtml_(i.producto)}</td>
        <td style="padding:10px 0;border-bottom:1px solid ${RC_MAIL.linea};text-align:right;font-weight:700;">${rcHtml_(rcCLP_(i.total))}</td>
      </tr>`).join("");

  const cuerpo = `
    <p>Hola${nombre ? `, <strong>${rcHtml_(nombre)}</strong>` : ""}:</p>
    <p>Recibimos tu pago y tu compra ya está confirmada. ¡Gracias por elegir Rumbo Corcel!</p>

    <div style="margin:14px 0;padding:12px 14px;background:${RC_MAIL.crema};border-radius:10px;">
      <div style="font-size:12px;color:${RC_MAIL.gris};">Código de pedido</div>
      <div style="font-size:20px;font-weight:700;letter-spacing:.04em;">${rcHtml_(codigo)}</div>
    </div>

    <h2 style="font-family:Georgia,serif;font-size:18px;margin:18px 0 8px;">Detalle de tu compra</h2>
    <table style="width:100%;border-collapse:collapse;">
      ${filas}
      <tr>
        <td style="padding:12px 0 0;font-size:17px;">Total pagado</td>
        <td style="padding:12px 0 0;text-align:right;font-size:17px;font-weight:700;">${rcHtml_(rcCLP_(total))}</td>
      </tr>
    </table>

    <h2 style="font-family:Georgia,serif;font-size:18px;margin:22px 0 6px;">Qué pasa ahora</h2>
    <ol style="margin:0;padding-left:20px;">
      <li style="margin:4px 0;">Hoy te escribimos por WhatsApp.</li>
      <li style="margin:4px 0;">Coordinamos ${rcHtml_(entrega.paso)}.</li>
      <li style="margin:4px 0;">Recibes tu pedido bien envuelto y listo para la ronda.</li>
    </ol>

    ${entrega.html}

    ${llevaMate ? `
    <div style="margin:18px 0;padding:14px 16px;border-left:3px solid ${RC_MAIL.bronce};background:#f7efe2;border-radius:0 10px 10px 0;">
      <strong>¿Es tu primer mate de calabaza?</strong><br>
      Antes de usarlo hay que curarlo. <a href="${rcAttr_(RC_MAIL.guiaCurado)}" style="color:${RC_MAIL.bosque};font-weight:700;">Te dejamos la guía paso a paso</a>.
    </div>` : ""}

    <p>Cuando llegue, compártelo y etiquétanos en <strong>${rcHtml_(RC_MAIL.instagram)}</strong>. Nos encanta ver dónde anda la ronda.</p>
    <p>¿Dudas? Responde este correo o escríbenos por WhatsApp.</p>
    ${rcBoton_(whatsapp, "Escríbenos por WhatsApp")}`;

  const texto = [
    `Hola${nombre ? `, ${nombre}` : ""}:`, "",
    "Recibimos tu pago y tu compra ya está confirmada. ¡Gracias por elegir Rumbo Corcel!",
    `Código de pedido: ${codigo}`, "",
    ...items.map(i => `${i.cantidad} × ${i.producto} — ${rcCLP_(i.total)}`),
    `Total pagado: ${rcCLP_(total)}`, "",
    "Qué pasa ahora:",
    "1. Hoy te escribimos por WhatsApp.",
    `2. Coordinamos ${entrega.paso}.`,
    "3. Recibes tu pedido bien envuelto y listo para la ronda.", "",
    entrega.texto, "",
    ...(llevaMate ? [`¿Es tu primer mate de calabaza? Antes de usarlo hay que curarlo: ${RC_MAIL.guiaCurado}`, ""] : []),
    `Cuando llegue, compártelo y etiquétanos en ${RC_MAIL.instagram}.`,
    `¿Dudas? Responde este correo o escríbenos por WhatsApp: ${whatsapp}`, "",
    RC_FIRMA_TEXTO
  ].join("\n");

  rcSendMail_({
    to: rcTxt_(pedido.correo),
    subject: `¡Listo${nombre ? `, ${nombre}` : ""}! Tu compra está confirmada · ${codigo}`,
    body: texto,
    htmlBody: rcMarcoCorreo_("¡Tu compra está confirmada!", cuerpo),
    name: nombreTienda,
    replyTo
  });
}

function rcCorreoDespacho_(p, cfg) {
  const whatsapp = rcCfgVal_(cfg, "whatsapp_url", RC_AUTO.WHATSAPP_URL);
  const transportista = rcTxt_(p.transportista) || "Blue Express";
  const destino = [p.direccion, p.comuna, p.region].map(rcTxt_).filter(Boolean).join(", ");
  const nombre = rcPrimerNombre_(p.nombre);
  const codigo = rcTxt_(p.codigoventa);
  const plazo = rcTxt_(p.plazoenvio) || `según la cobertura de ${transportista}, desde que recibe el paquete`;

  const cuerpo = `
    <p>Hola${nombre ? `, <strong>${rcHtml_(nombre)}</strong>` : ""}:</p>
    <p>Tu pedido <strong>${rcHtml_(codigo)}</strong> ya está en manos de ${rcHtml_(transportista)}.</p>
    <div style="margin:18px 0;padding:18px;background:${RC_MAIL.niebla};border-radius:10px;">
      <p style="margin:6px 0;"><strong>N° de seguimiento:</strong> ${rcHtml_(p.numeroos)}</p>
      <p style="margin:6px 0;"><strong>Destino:</strong> ${rcHtml_(destino)}</p>
      <p style="margin:6px 0;"><strong>Ingresado:</strong> ${rcHtml_(rcFechaHora_(p.fechadespacho))}</p>
      <p style="margin:6px 0;"><strong>Plazo estimado:</strong> ${rcHtml_(plazo)}</p>
    </div>
    <p><strong>El envío es por pagar:</strong> lo pagas a ${rcHtml_(transportista)} al recibirlo o al retirarlo en la sucursal.</p>
    ${rcBoton_(p.urlseguimiento, "Seguir mi envío")}
    <p style="margin-top:16px;">¿Dudas? <a href="${rcAttr_(whatsapp)}" style="color:${RC_MAIL.bosque};font-weight:700;">Escríbenos por WhatsApp</a>.</p>`;

  const texto = [
    `Hola${nombre ? `, ${nombre}` : ""}:`, "",
    `Tu pedido ${codigo} ya está en manos de ${transportista}.`,
    `N° de seguimiento: ${rcTxt_(p.numeroos)}`,
    `Seguimiento: ${rcTxt_(p.urlseguimiento)}`,
    `Destino: ${destino}`,
    `Ingresado: ${rcFechaHora_(p.fechadespacho)}`,
    `Plazo estimado: ${plazo}`, "",
    `El envío es por pagar: lo pagas a ${transportista} al recibirlo o al retirarlo en la sucursal.`,
    `¿Dudas? Escríbenos por WhatsApp: ${whatsapp}`, "",
    RC_FIRMA_TEXTO
  ].join("\n");

  return {
    subject: `¡Tu pedido ${codigo} ya va en camino!`,
    body: texto,
    htmlBody: rcMarcoCorreo_("¡Tu pedido ya va en camino!", cuerpo)
  };
}
