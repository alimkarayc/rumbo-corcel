/**
 * CORREOS DE LA RACHA (propuesta dic 2026, NO publicada)
 * ------------------------------------------------------
 * Va como archivo nuevo "Correos.gs" en el proyecto "Rumbo Corcel - API Inventario",
 * junto a "Racha.gs" (usa sus funciones: leerConfigRacha_, leerPedidosDelNumero_,
 * calcularRacha_, nombreDePila_, normalizarWspRacha_, aFecha_, leerContador_, sumarContador_).
 *
 * Decidido por Luis el 15-dic ("Las dos"):
 *
 * 1) LÍNEA DE RACHA EN EL CORREO DE CONFIRMACIÓN (a todos los que compran).
 *    textoRachaParaCorreo_(whatsapp) devuelve { texto, html } con el avance de la racha
 *    y el link a Mi racha. Se pega en el correo de confirmación que ya se envía cuando
 *    se confirma el pago (después de escribir FechaPagoConfirmado y CodigoVenta, para
 *    que la compra recién confirmada ya cuente).
 *
 * 2) RECORDATORIOS SOLO A QUIEN ACEPTA (casilla en el checkout, sin marcar por defecto).
 *    - El checkout manda cliente.aceptaNovedades = true solo si la persona marcó la casilla.
 *    - registrarNovedades_(cliente, idPedido) guarda el permiso con fecha en la pestaña
 *      nueva "Novedades" (la crea sola la primera vez). Se llama dentro de crearReserva.
 *    - Cada correo trae un link para darse de baja que lleva a rumbocorcel.cl/baja-novedades.html.
 *      Esa página manda {"action":"bajaNovedades","token":"..."} y la baja queda con fecha.
 *    - enviarRecordatoriosRacha() corre una vez al día (activador) y NO envía nada mientras
 *      la clave recordatorios_activos no sea VERDADERO en Configuracion.
 *
 * Reglas de los recordatorios (todas en Configuracion; entre paréntesis el valor si falta):
 *   recordatorios_activos              VERDADERO para enviar (FALSO: apagado)
 *   recordatorios_dias_sin_compra      días desde la última compra confirmada (30)
 *   recordatorios_dias_entre           días mínimos entre dos recordatorios a la misma persona (30)
 *   recordatorios_max_sin_compra       recordatorios seguidos sin que vuelva a comprar; después
 *                                      se detienen hasta su próxima compra (3)
 *   recordatorios_max_por_dia          tope de correos por ejecución (40)
 *   recordatorios_aviso_telegram       VERDADERO = al terminar cada día, aviso por Telegram con
 *                                      enviados, fallidos y bajas, solo conteos (VERDADERO)
 *   Además: nunca se ocupa la cuota de Gmail que queda para las confirmaciones (se reservan 30),
 *   solo a personas con al menos una compra confirmada, uno por WhatsApp aunque tenga
 *   varios correos, y nunca si la persona está de baja.
 *
 * Pestaña "Novedades" (una fila por correo):
 *   Correo | WhatsApp | Estado | FechaAlta | IDPedido | Token | FechaBaja | UltimoEnvio | EnviosSinCompra
 *   Estado: "Activo" o "Baja". Token: identificador al azar para el link de baja.
 *
 * Cómo se conecta (ver LEEME.md, pasos en orden):
 *   doPost(e), al principio, junto a la línea de la racha:
 *     const respuestaNovedades = intentarNovedades_(e);
 *     if (respuestaNovedades) return respuestaNovedades;
 *   crearReserva, después de crear la reserva (con el IDPedido ya asignado):
 *     if (cliente && cliente.aceptaNovedades === true) registrarNovedades_(cliente, idPedido);
 *   Correo de confirmación de pago, al armar el cuerpo:
 *     const racha = textoRachaParaCorreo_(whatsappDelPedido);
 *     // texto plano: cuerpo += "\n\n" + racha.texto;   html: html += racha.html;
 */

const NOVEDADES_ = Object.freeze({
  HOJA: "Novedades",
  COLUMNAS: ["Correo", "WhatsApp", "Estado", "FechaAlta", "IDPedido", "Token", "FechaBaja", "UltimoEnvio", "EnviosSinCompra"],
  WEB: "https://rumbocorcel.cl",
  MAX_CUERPO: 500,
  MAX_FALLOS_GLOBAL: 30,
  VENTANA_GLOBAL_SEG: 600,
  CUOTA_RESERVADA: 30,
  REMITENTE: "Rumbo Corcel",
  // Nombres de las Propiedades del script donde AvisoTelegram.gs ya guarda el bot.
  // Revisar en AvisoTelegram.gs que sean estos y corregir aquí si se llaman distinto.
  PROP_TOKEN: "TELEGRAM_TOKEN",
  PROP_CHAT: "TELEGRAM_CHAT_ID"
});

/* ======================= 1) Línea en el correo de confirmación ======================= */

/**
 * Devuelve { texto, html } para sumar al correo de confirmación.
 * Si algo falla, devuelve textos vacíos: el correo de confirmación sale igual.
 */
function textoRachaParaCorreo_(whatsapp) {
  try {
    const numero = normalizarWspRacha_(whatsapp);
    if (!numero) return { texto: "", html: "" };
    const cfg = leerConfigRacha_();
    const pedidos = leerPedidosDelNumero_(numero, cfg);
    if (!pedidos.some(function (p) { return p.valido; })) return { texto: "", html: "" };
    const racha = calcularRacha_(pedidos, cfg, new Date());
    const frase = fraseRacha_(racha, cfg);
    const link = linkNovedades_("/mi-racha.html", "racha_confirmacion");
    const ver = "Mira tu tarjeta con tu WhatsApp y el código de venta de este correo:";
    return {
      texto: "Tu racha matera\n" + frase + "\n" + ver + " " + link,
      html:
        '<div style="margin:24px 0;padding:16px 18px;border:1px solid #c49a4a;border-radius:12px;background:#fffdf9;color:#22302a">' +
        '<p style="margin:0 0 6px;font-weight:700">Tu racha matera</p>' +
        '<p style="margin:0 0 10px">' + escaparHtml_(frase) + "</p>" +
        '<p style="margin:0">' + escaparHtml_(ver) + ' <a href="' + escaparHtml_(link) +
        '" style="color:#4a6741;font-weight:700">ver mi racha</a></p></div>'
    };
  } catch (err) {
    console.error("textoRachaParaCorreo_: " + (err && err.message));
    return { texto: "", html: "" };
  }
}

/** Una frase con el avance, en la voz de la marca. */
function fraseRacha_(racha, cfg) {
  const meta = cfg.meta;
  if (racha.premio === "listo") {
    return "¡Completaste tu racha! Tu próximo pedido lleva 1 kg de yerba mate de regalo, por cuenta nuestra.";
  }
  if (racha.premio === "en_espera") {
    return "¡Completaste tu racha! Escríbenos por WhatsApp y te contamos desde cuándo va tu yerba de regalo.";
  }
  const minimo = pesos_(cfg.montoMinimo);
  const faltan = meta - racha.sellos;
  if (racha.sellos === 0) {
    return "Tu tarjeta de racha está lista. Con cada compra desde " + minimo +
      " marcas una casilla y, al completar " + meta + ", te llevas 1 kg de yerba mate de regalo.";
  }
  if (faltan === 1) {
    return "Llevas " + racha.sellos + " de " + meta + " casillas. Con tu próxima compra desde " +
      minimo + " te llevas 1 kg de yerba mate de regalo.";
  }
  return "Llevas " + racha.sellos + " de " + meta + " casillas. Te faltan " + faltan +
    " compras desde " + minimo + " para tu 1 kg de yerba mate de regalo.";
}

/* ======================= 2) Permiso para recibir novedades ======================= */

/**
 * Guarda el permiso del checkout. Solo se llama si cliente.aceptaNovedades === true.
 * Si el correo ya está: lo deja Activo (si estaba de Baja, esta casilla marcada es un
 * permiso nuevo y se reactiva con fecha nueva) y actualiza el WhatsApp.
 */
function registrarNovedades_(cliente, idPedido) {
  const correo = normalizarCorreo_(cliente && cliente.correo);
  if (!correo) return;
  const whatsapp = normalizarWspRacha_(cliente.whatsapp);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const hoja = hojaNovedades_();
    const valores = hoja.getDataRange().getValues();
    const ahora = new Date();
    for (let f = 1; f < valores.length; f += 1) {
      if (normalizarCorreo_(valores[f][0]) !== correo) continue;
      const fila = f + 1;
      hoja.getRange(fila, 2).setValue(whatsapp ? "'" + whatsapp : valores[f][1]);
      if (String(valores[f][2]) !== "Activo") {
        hoja.getRange(fila, 3, 1, 3).setValues([["Activo", ahora, String(idPedido || "")]]);
        hoja.getRange(fila, 7).setValue("");
      }
      return;
    }
    hoja.appendRow([correo, whatsapp ? "'" + whatsapp : "", "Activo", ahora, String(idPedido || ""),
      Utilities.getUuid(), "", "", 0]);
  } finally {
    lock.releaseLock();
  }
}

/** Devuelve la respuesta si el POST es una baja; si no, null (doPost sigue igual). */
function intentarNovedades_(e) {
  if (!e || !e.postData || typeof e.postData.contents !== "string") return null;
  const tipo = String(e.postData.type || "").toLowerCase();
  if (tipo.indexOf("text/plain") !== 0) return null;
  const crudo = e.postData.contents;
  if (crudo.length > NOVEDADES_.MAX_CUERPO || crudo.indexOf("bajaNovedades") === -1) return null;

  let datos;
  try {
    datos = JSON.parse(crudo);
  } catch (err) {
    return null;
  }
  if (!datos || typeof datos !== "object" || datos.action !== "bajaNovedades") return null;

  let resultado;
  try {
    resultado = darDeBaja_(datos.token);
  } catch (err) {
    console.error("darDeBaja_: " + (err && err.message));
    resultado = { ok: false, motivo: "error" };
  }
  return ContentService.createTextOutput(JSON.stringify(resultado))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Marca la baja con fecha. Responde ok también si el link ya se había usado,
 * y no dice a qué correo corresponde.
 */
function darDeBaja_(tokenCrudo) {
  const cache = CacheService.getScriptCache();
  const claveGlobal = "nov_g_" + Math.floor(Date.now() / (NOVEDADES_.VENTANA_GLOBAL_SEG * 1000));
  if (leerContador_(cache, claveGlobal) >= NOVEDADES_.MAX_FALLOS_GLOBAL) {
    return { ok: false, motivo: "espera" };
  }
  const token = String(tokenCrudo || "").trim().toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(token)) {
    sumarContador_(cache, claveGlobal, NOVEDADES_.VENTANA_GLOBAL_SEG);
    return { ok: false, motivo: "no_valido" };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const hoja = hojaNovedades_();
    const valores = hoja.getDataRange().getValues();
    for (let f = 1; f < valores.length; f += 1) {
      if (String(valores[f][5]).toLowerCase() !== token) continue;
      if (String(valores[f][2]) !== "Baja") {
        hoja.getRange(f + 1, 3).setValue("Baja");
        hoja.getRange(f + 1, 7).setValue(new Date());
      }
      return { ok: true };
    }
  } finally {
    lock.releaseLock();
  }
  sumarContador_(cache, claveGlobal, NOVEDADES_.VENTANA_GLOBAL_SEG);
  return { ok: false, motivo: "no_valido" };
}

/* ======================= 3) Recordatorios ======================= */

/**
 * La ejecuta el activador diario. Con recordatorios_activos en FALSO (o sin la clave)
 * no hace nada. modoPrueba = true: no envía ni escribe; solo anota en el registro a quién
 * le llegaría y qué diría.
 */
function enviarRecordatoriosRacha(modoPrueba) {
  const prueba = modoPrueba === true;
  const cfgNov = leerConfigNovedades_();
  if (!cfgNov.activos && !prueba) {
    console.log("Recordatorios apagados (recordatorios_activos no es VERDADERO).");
    return;
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  const resumen = { enviados: 0, fallidos: 0, bajas: 0, cortado: false, error: false };
  try {
    const cfg = leerConfigRacha_();
    const hoja = hojaNovedades_();
    const valores = hoja.getDataRange().getValues();
    const ahora = new Date();
    const dia = 86400000;
    const yaEnviados = {};

    // Bajas de las últimas 24 horas (solo se cuentan, para el aviso).
    for (let f = 1; f < valores.length; f += 1) {
      const fechaBaja = aFecha_(valores[f][6]);
      if (String(valores[f][2]) === "Baja" && fechaBaja && ahora - fechaBaja <= dia) resumen.bajas += 1;
    }

    for (let f = 1; f < valores.length; f += 1) {
      const fila = valores[f];
      const correo = normalizarCorreo_(fila[0]);
      const whatsapp = normalizarWspRacha_(fila[1]);
      if (!correo || !whatsapp || String(fila[2]) !== "Activo" || !fila[5]) continue;
      if (yaEnviados[whatsapp]) continue;

      const pedidos = leerPedidosDelNumero_(whatsapp, cfg);
      const compras = pedidos.filter(function (p) { return p.valido; });
      if (!compras.length) continue;
      const ultimaCompra = compras.reduce(function (m, p) { return p.fecha > m ? p.fecha : m; }, new Date(0));

      const ultimoEnvio = aFecha_(fila[7]);
      let sinCompra = Number(fila[8]) || 0;
      if (ultimoEnvio && ultimaCompra > ultimoEnvio) sinCompra = 0; // volvió a comprar

      if (ahora - ultimaCompra < cfgNov.diasSinCompra * dia) continue;
      if (ultimoEnvio && ahora - ultimoEnvio < cfgNov.diasEntre * dia) continue;
      if (sinCompra >= cfgNov.maxSinCompra) continue;

      const racha = calcularRacha_(pedidos, cfg, ahora);
      if (racha.premio === "en_espera") continue;

      // Le corresponde uno: si ya no hay cupo hoy, queda para mañana.
      if (resumen.enviados + resumen.fallidos >= cfgNov.maxPorDia ||
          (!prueba && MailApp.getRemainingDailyQuota() <= NOVEDADES_.CUOTA_RESERVADA)) {
        resumen.cortado = true;
        break;
      }

      const correoArmado = armarRecordatorio_(nombreDePila_(pedidos), racha, cfg, String(fila[5]));
      yaEnviados[whatsapp] = true;
      if (prueba) {
        console.log("[prueba] " + correo + " | " + correoArmado.asunto + "\n" + correoArmado.texto);
        resumen.enviados += 1;
        continue;
      }
      try {
        MailApp.sendEmail({
          to: correo,
          subject: correoArmado.asunto,
          body: correoArmado.texto,
          htmlBody: correoArmado.html,
          name: NOVEDADES_.REMITENTE
        });
        hoja.getRange(f + 1, 8, 1, 2).setValues([[ahora, sinCompra + 1]]);
        resumen.enviados += 1;
      } catch (err) {
        // No se anota el envío: se vuelve a intentar mañana.
        console.error("Recordatorio fila " + (f + 1) + ": " + (err && err.message));
        resumen.fallidos += 1;
      }
    }
  } catch (err) {
    console.error("enviarRecordatoriosRacha: " + (err && err.message));
    resumen.error = true;
  } finally {
    lock.releaseLock();
  }

  console.log((prueba ? "[prueba] " : "") + JSON.stringify(resumen));
  if (prueba) {
    console.log("[prueba] Aviso de Telegram que saldría:\n" + textoAvisoTelegram_(resumen, new Date()));
  } else if (cfgNov.avisoTelegram) {
    avisarTelegram_(textoAvisoTelegram_(resumen, new Date()));
  }
}

/* ======================= Aviso diario por Telegram ======================= */

/** Solo conteos: nunca nombres, correos ni teléfonos de clientes. */
function textoAvisoTelegram_(resumen, fecha) {
  const hoy = Utilities.formatDate(fecha, Session.getScriptTimeZone() || "America/Santiago", "dd-MM");
  const lineas = ["Recordatorios de la racha (" + hoy + ")"];
  if (resumen.error) {
    lineas.push("La revisión de hoy falló antes de terminar. Revisa las ejecuciones del Apps Script.");
  }
  lineas.push("Enviados: " + resumen.enviados);
  lineas.push("Fallidos: " + resumen.fallidos + (resumen.fallidos ? " (se reintentan mañana)" : ""));
  lineas.push("Bajas en las últimas 24 horas: " + resumen.bajas);
  if (resumen.cortado) lineas.push("Se llegó al tope del día; los que faltan salen mañana.");
  return lineas.join("\n");
}

/**
 * Envía el aviso por el mismo bot que ya avisa las reservas. El token y el chat se leen
 * de las Propiedades del script (los mismos que usa AvisoTelegram.gs); aquí no se escribe
 * ninguna clave. Si el envío falla, solo queda en el registro (sin el token).
 */
function avisarTelegram_(texto) {
  try {
    const props = PropertiesService.getScriptProperties();
    const token = props.getProperty(NOVEDADES_.PROP_TOKEN);
    const chat = props.getProperty(NOVEDADES_.PROP_CHAT);
    if (!token || !chat) {
      console.error("Aviso Telegram: faltan las propiedades " + NOVEDADES_.PROP_TOKEN + " o " + NOVEDADES_.PROP_CHAT);
      return false;
    }
    const respuesta = UrlFetchApp.fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ chat_id: chat, text: texto, disable_web_page_preview: true }),
      muteHttpExceptions: true
    });
    const codigo = respuesta.getResponseCode();
    if (codigo !== 200) console.error("Aviso Telegram: respuesta " + codigo);
    return codigo === 200;
  } catch (err) {
    console.error("Aviso Telegram: no se pudo enviar");
    return false;
  }
}

/** Asunto, texto plano y HTML del recordatorio. Sin apuro inventado: solo dónde va su racha. */
function armarRecordatorio_(nombre, racha, cfg, token) {
  const saludo = nombre ? "Hola, " + nombre + "." : "Hola.";
  const meta = cfg.meta;
  const faltan = meta - racha.sellos;
  let asunto;
  let parrafo;
  if (racha.premio === "listo") {
    asunto = "Tu yerba de regalo te está esperando";
    parrafo = "Completaste tu racha y tu próximo pedido lleva 1 kg de yerba mate de regalo, por cuenta nuestra. Cuando quieras pedir, la yerba va incluida.";
  } else if (racha.sellos > 0 && faltan === 1) {
    asunto = "Te falta una sola casilla para tu yerba";
    parrafo = fraseRacha_(racha, cfg) + " Tu tarjeta te espera cuando quieras volver a matear con nosotros.";
  } else if (racha.sellos > 0) {
    asunto = "Tu racha matera va en " + racha.sellos + " de " + meta;
    parrafo = fraseRacha_(racha, cfg);
  } else {
    asunto = "Tu racha matera te espera";
    parrafo = fraseRacha_(racha, cfg);
  }

  const linkRacha = linkNovedades_("/mi-racha.html", "racha_recordatorio");
  const linkCatalogo = linkNovedades_("/catalogo.html", "racha_recordatorio");
  const linkBaja = NOVEDADES_.WEB + "/baja-novedades.html#t=" + encodeURIComponent(token);
  const pie = "Te escribimos porque al comprar en rumbocorcel.cl aceptaste recibir novedades por correo. " +
    "Te enviamos como máximo uno al mes.";

  const texto = [
    saludo,
    "",
    parrafo,
    "",
    "Ver mi racha: " + linkRacha,
    "Ver el catálogo: " + linkCatalogo,
    "",
    "Un abrazo matero,",
    "Rumbo Corcel",
    "",
    "--",
    pie,
    "Si ya no quieres recibirlos, date de baja aquí: " + linkBaja
  ].join("\n");

  const boton = function (href, etiqueta, principal) {
    return '<a href="' + escaparHtml_(href) + '" style="display:inline-block;margin:0 8px 10px 0;padding:12px 18px;border-radius:8px;' +
      "font-weight:700;letter-spacing:.04em;text-transform:uppercase;text-decoration:none;" +
      (principal ? "background:#c49a4a;color:#1b2621;" : "border:1px solid #22302a;color:#22302a;") +
      '">' + escaparHtml_(etiqueta) + "</a>";
  };
  const html =
    '<div style="max-width:560px;margin:0 auto;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#22302a;background:#fffdf9">' +
    '<p style="margin:0 0 6px;font-family:Georgia,serif;font-style:italic;color:#4a6741;font-size:18px">' + escaparHtml_(saludo) + "</p>" +
    '<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:24px;color:#22302a">' + escaparHtml_(asunto) + "</h1>" +
    '<p style="margin:0 0 18px;font-size:16px;line-height:1.5">' + escaparHtml_(parrafo) + "</p>" +
    "<p>" + boton(linkRacha, "Ver mi racha", true) + boton(linkCatalogo, "Ver el catálogo", false) + "</p>" +
    '<p style="margin:18px 0 0">Un abrazo matero,<br>Rumbo Corcel</p>' +
    '<p style="margin:28px 0 0;font-size:12px;line-height:1.5;color:#6b665c">' + escaparHtml_(pie) +
    ' Si ya no quieres recibirlos, <a href="' + escaparHtml_(linkBaja) + '" style="color:#6b665c">date de baja aquí</a>.</p>' +
    "</div>";

  return { asunto: asunto, texto: texto, html: html };
}

/* ======================= Activador (solo cuando Luis lo diga) ======================= */

/** Crea el activador diario (11:00 aprox.). Ejecutar una vez, a mano, cuando Luis lo apruebe. */
function instalarRecordatorios() {
  quitarRecordatorios();
  ScriptApp.newTrigger("enviarRecordatoriosRacha").timeBased().everyDays(1).atHour(11).create();
}

/** Quita el activador diario. */
function quitarRecordatorios() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "enviarRecordatoriosRacha") ScriptApp.deleteTrigger(t);
  });
}

/** Muestra en el registro a quién le llegaría un recordatorio hoy. No envía ni escribe nada. */
function probarRecordatorios() {
  enviarRecordatoriosRacha(true);
}

/**
 * Envía un recordatorio de muestra SOLO al correo que escribas aquí (el tuyo), con datos
 * de ejemplo y un link de baja que no sirve para nadie. No lee ni escribe la planilla.
 */
function enviarMuestraRecordatorio() {
  const paraMi = ""; // escribe aquí tu correo antes de ejecutar
  if (!paraMi) throw new Error("Escribe tu correo en la variable paraMi");
  const cfg = leerConfigRacha_();
  const muestra = armarRecordatorio_("Camila", { sellos: 3, premio: "ninguno" }, cfg, "00000000-0000-0000-0000-000000000000");
  MailApp.sendEmail({ to: paraMi, subject: "[Muestra] " + muestra.asunto, body: muestra.texto,
    htmlBody: muestra.html, name: NOVEDADES_.REMITENTE });
}

/* ======================= Ayudantes ======================= */

function hojaNovedades_() {
  const libro = SpreadsheetApp.getActive();
  let hoja = libro.getSheetByName(NOVEDADES_.HOJA);
  if (!hoja) {
    hoja = libro.insertSheet(NOVEDADES_.HOJA);
    hoja.appendRow(NOVEDADES_.COLUMNAS);
    hoja.setFrozenRows(1);
  }
  return hoja;
}

function leerConfigNovedades_() {
  const hoja = SpreadsheetApp.getActive().getSheetByName("Configuracion");
  const mapa = {};
  if (hoja) {
    hoja.getDataRange().getValues().slice(1).forEach(function (fila) {
      const clave = String(fila[0] || "").trim();
      if (clave) mapa[clave] = fila[1];
    });
  }
  const entero = function (v, porDefecto, min, max) {
    if (v === undefined || v === null || String(v).trim() === "") return porDefecto;
    const n = Math.floor(aNumero_(v));
    return Number.isFinite(n) && n >= min && n <= max ? n : porDefecto;
  };
  const activo = mapa.recordatorios_activos;
  const t = String(activo === undefined || activo === null ? "" : activo).trim().toLowerCase();
  return {
    activos: activo === true || t === "verdadero" || t === "true" || t === "si" || t === "sí",
    diasSinCompra: entero(mapa.recordatorios_dias_sin_compra, 30, 7, 365),
    diasEntre: entero(mapa.recordatorios_dias_entre, 30, 14, 365),
    maxSinCompra: entero(mapa.recordatorios_max_sin_compra, 3, 1, 12),
    maxPorDia: entero(mapa.recordatorios_max_por_dia, 40, 1, 80),
    avisoTelegram: !/^(falso|false|no)$/i.test(String(mapa.recordatorios_aviso_telegram === undefined || mapa.recordatorios_aviso_telegram === null ? "" : mapa.recordatorios_aviso_telegram).trim()) &&
      mapa.recordatorios_aviso_telegram !== false
  };
}

/** 10000 -> "$10.000" (sin depender de toLocaleString). */
function pesos_(n) {
  return "$" + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function linkNovedades_(ruta, campana) {
  return NOVEDADES_.WEB + ruta + "?utm_source=correo&utm_medium=email&utm_campaign=" + campana;
}

function normalizarCorreo_(valor) {
  const c = String(valor === undefined || valor === null ? "" : valor).trim().toLowerCase();
  return c.length <= 160 && /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/.test(c) ? c : "";
}

function escaparHtml_(t) {
  return String(t === undefined || t === null ? "" : t)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
