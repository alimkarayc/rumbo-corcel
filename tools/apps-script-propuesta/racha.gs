/**
 * RACHA DE COMPRAS (propuesta dic 2026, NO publicada)
 * --------------------------------------------------
 * Va como archivo nuevo "Racha.gs" en el proyecto "Rumbo Corcel - API Inventario".
 * Solo LEE la planilla: no escribe nada en ninguna pestaña.
 *
 * Regla de Luis (14-dic): cada compra desde $10.000 suma una casilla; con la quinta,
 * 1 kg de yerba mate de regalo en el pedido siguiente. Reemplaza el descuento del
 * programa de sellos (descuento_beneficio) por este regalo.
 *
 * De dónde salen los datos: pestaña Pedidos, que es donde ya queda cada compra.
 *   Compra válida = tiene FechaPagoConfirmado y CodigoVenta, y su Estado no está
 *   en la lista de excluidos (vencido, cancelado, etc.).
 *   Monto = Subtotal (solo productos, sin envío). Si Subtotal está vacío, TotalEstimado.
 *   Regalo entregado = la columna Regalo de ese pedido contiene la palabra "racha"
 *   (Luis escribe, por ejemplo, "Yerba 1 kg racha" en el pedido que lleva la yerba).
 * Así no hace falta llevar la cuenta aparte en Clientes ni MovimientosSellos.
 *
 * Configuracion (claves nuevas, todas opcionales; si faltan se usan los valores entre paréntesis):
 *   sellos_para_beneficio       compras para el regalo (5). Ya existe.
 *   racha_monto_minimo          monto mínimo por compra (10000)
 *   racha_dias_minimos          días mínimos entre la primera compra de la racha y el regalo (0 = sin mínimo)
 *   racha_sello_bienvenida      VERDADERO = casilla de regalo: la primera compra que cuenta marca dos
 *                               casillas, una sola vez por cliente (VERDADERO)
 *   racha_una_por_dia           VERDADERO = varias compras el mismo día cuentan como una (VERDADERO)
 *   racha_estados_excluidos     estados que no cuentan, separados por coma
 *                               (vencido, vencida, cancelado, cancelada, anulado, anulada, rechazado, rechazada, devuelto, devuelta)
 *
 * Cómo se llama: la página mi-racha.html manda un POST con Content-Type text/plain y
 * el cuerpo {"action":"consultarRacha","whatsapp":"9XXXXXXXX","codigo":"RC-..."}.
 * En doPost(e), como PRIMERA línea:
 *
 *   const respuestaRacha = intentarRacha_(e);
 *   if (respuestaRacha) return respuestaRacha;
 *
 * Si el POST no es de la racha, intentarRacha_ devuelve null y doPost sigue igual que hoy
 * (crearReserva e informarTransferencia no cambian).
 *
 * Seguridad:
 *   - Pide WhatsApp + código de venta de una compra confirmada de ese mismo número.
 *     Sin los dos no se ve nada, y la respuesta no dice cuál de los dos falló.
 *   - Límite de intentos: 5 fallidos por número = 15 min bloqueado; 5 fallidos por código
 *     = 15 min; 40 fallidos en total cada 10 min = todos esperan (frena a quien prueba al azar).
 *   - Responde solo el nombre de pila (limpio, máx. 30 letras) y números. Nada de correo,
 *     dirección, montos ni productos. La página lo muestra como texto, nunca como HTML.
 *   - Entradas con formato estricto y cuerpo de máx. 1.000 caracteres.
 */

const RACHA_ = Object.freeze({
  HOJA_PEDIDOS: "Pedidos",
  HOJA_CONFIG: "Configuracion",
  MAX_CUERPO: 1000,
  MAX_FALLOS_NUMERO: 5,
  MAX_FALLOS_CODIGO: 5,
  BLOQUEO_SEG: 900,
  MAX_FALLOS_GLOBAL: 40,
  VENTANA_GLOBAL_SEG: 600,
  MARCA_REGALO: "racha",
  ESTADOS_EXCLUIDOS: [
    "vencido", "vencida", "cancelado", "cancelada", "anulado", "anulada",
    "rechazado", "rechazada", "devuelto", "devuelta"
  ]
});

/** Devuelve la respuesta si el POST es de la racha; si no, null. */
function intentarRacha_(e) {
  if (!e || !e.postData || typeof e.postData.contents !== "string") return null;
  const tipo = String(e.postData.type || "").toLowerCase();
  if (tipo.indexOf("text/plain") !== 0) return null;
  const crudo = e.postData.contents;
  if (crudo.length > RACHA_.MAX_CUERPO || crudo.indexOf("consultarRacha") === -1) return null;

  let datos;
  try {
    datos = JSON.parse(crudo);
  } catch (err) {
    return null;
  }
  if (!datos || typeof datos !== "object" || datos.action !== "consultarRacha") return null;

  let resultado;
  try {
    resultado = consultarRacha_(datos);
  } catch (err) {
    console.error("consultarRacha_: " + (err && err.message));
    resultado = { ok: false, motivo: "error" };
  }
  return ContentService.createTextOutput(JSON.stringify(resultado))
    .setMimeType(ContentService.MimeType.JSON);
}

function consultarRacha_(datos) {
  const cache = CacheService.getScriptCache();
  const claveGlobal = "racha_g_" + Math.floor(Date.now() / (RACHA_.VENTANA_GLOBAL_SEG * 1000));
  if (leerContador_(cache, claveGlobal) >= RACHA_.MAX_FALLOS_GLOBAL) {
    return { ok: false, motivo: "espera" };
  }

  const whatsapp = normalizarWspRacha_(datos.whatsapp);
  const codigo = normalizarCodigoRacha_(datos.codigo);
  if (!whatsapp || !codigo) {
    sumarContador_(cache, claveGlobal, RACHA_.VENTANA_GLOBAL_SEG);
    return { ok: false, motivo: "no_encontrado" };
  }

  const claveNumero = "racha_n_" + whatsapp;
  const claveCodigo = "racha_c_" + codigo;
  if (leerContador_(cache, claveNumero) >= RACHA_.MAX_FALLOS_NUMERO ||
      leerContador_(cache, claveCodigo) >= RACHA_.MAX_FALLOS_CODIGO) {
    return { ok: false, motivo: "espera" };
  }

  const cfg = leerConfigRacha_();
  const pedidos = leerPedidosDelNumero_(whatsapp, cfg);

  const codigoValido = pedidos.some(function (p) { return p.valido && p.codigo === codigo; });
  if (!codigoValido) {
    sumarContador_(cache, claveNumero, RACHA_.BLOQUEO_SEG);
    sumarContador_(cache, claveCodigo, RACHA_.BLOQUEO_SEG);
    sumarContador_(cache, claveGlobal, RACHA_.VENTANA_GLOBAL_SEG);
    return { ok: false, motivo: "no_encontrado" };
  }

  const racha = calcularRacha_(pedidos, cfg, new Date());
  return {
    ok: true,
    nombre: nombreDePila_(pedidos),
    meta: cfg.meta,
    sellos: racha.sellos,
    premio: racha.premio,
    premioDesde: racha.premioDesde,
    rachasCompletas: racha.rachasCompletas,
    casillaRegalo: racha.casillaRegalo
  };
}

/**
 * Recorre las compras válidas en orden y arma la tarjeta.
 * Casilla de regalo (racha_sello_bienvenida): una sola vez por número de WhatsApp, y solo
 * cuando llega su primera compra que cuenta (desde el monto mínimo). Esa compra marca dos casillas.
 * Devuelve { sellos, premio: "ninguno" | "listo" | "en_espera", premioDesde, rachasCompletas, casillaRegalo }.
 */
function calcularRacha_(pedidos, cfg, ahora) {
  const compras = pedidos
    .filter(function (p) { return p.valido; })
    .sort(function (a, b) { return a.fecha - b.fecha; });

  let sellos = 0;
  let inicioCiclo = null;
  let ultimoDia = "";
  let rachasCompletas = 0;
  let regaloPorDar = cfg.selloBienvenida;
  let regaloEnCiclo = false;
  const premiosPendientes = []; // { desde, conRegalo } por cada yerba sin entregar

  compras.forEach(function (c) {
    // El pedido que llevó la yerba descuenta el regalo más antiguo.
    if (c.regaloRacha && premiosPendientes.length) premiosPendientes.shift();

    if (c.monto < cfg.montoMinimo) return;
    if (cfg.unaPorDia && c.dia === ultimoDia) return;
    ultimoDia = c.dia;

    if (!inicioCiclo) inicioCiclo = c.fecha;
    sellos += 1;
    if (regaloPorDar) {
      sellos += 1;
      regaloPorDar = false;
      regaloEnCiclo = true;
    }

    if (sellos >= cfg.meta) {
      const desde = new Date(Math.max(
        c.fecha.getTime(),
        inicioCiclo.getTime() + cfg.diasMinimos * 86400000
      ));
      premiosPendientes.push({ desde: desde, conRegalo: regaloEnCiclo });
      rachasCompletas += 1;
      sellos = 0;
      inicioCiclo = null;
      regaloEnCiclo = false;
    }
  });

  if (premiosPendientes.length) {
    const desde = premiosPendientes[0].desde;
    const listo = desde.getTime() <= ahora.getTime();
    return {
      sellos: cfg.meta,
      premio: listo ? "listo" : "en_espera",
      premioDesde: listo ? "" : Utilities.formatDate(desde, cfg.zona, "yyyy-MM-dd"),
      rachasCompletas: rachasCompletas,
      casillaRegalo: premiosPendientes[0].conRegalo
    };
  }
  return {
    sellos: sellos,
    premio: "ninguno",
    premioDesde: "",
    rachasCompletas: rachasCompletas,
    // true si la casilla de regalo está en esta tarjeta o llega con la próxima compra
    casillaRegalo: regaloEnCiclo || regaloPorDar
  };
}

function leerPedidosDelNumero_(whatsapp, cfg) {
  const hoja = SpreadsheetApp.getActive().getSheetByName(RACHA_.HOJA_PEDIDOS);
  if (!hoja) throw new Error("No existe la pestaña Pedidos");
  const valores = hoja.getDataRange().getValues();
  if (valores.length < 2) return [];

  const col = {};
  valores[0].forEach(function (titulo, i) { col[String(titulo).trim()] = i; });
  const requeridas = ["WhatsApp", "Nombre", "Estado", "CodigoVenta", "FechaPagoConfirmado", "Subtotal"];
  requeridas.forEach(function (n) {
    if (col[n] === undefined) throw new Error("Falta la columna " + n + " en Pedidos");
  });

  const pedidos = [];
  for (let f = 1; f < valores.length; f += 1) {
    const fila = valores[f];
    if (normalizarWspRacha_(fila[col.WhatsApp]) !== whatsapp) continue;

    const estado = String(fila[col.Estado] || "").trim().toLowerCase();
    const codigo = normalizarCodigoRacha_(fila[col.CodigoVenta]);
    const fechaPago = aFecha_(fila[col.FechaPagoConfirmado]);
    const fecha = fechaPago || aFecha_(col.Fecha !== undefined ? fila[col.Fecha] : "");
    let monto = aNumero_(fila[col.Subtotal]);
    if (!monto && col.TotalEstimado !== undefined) monto = aNumero_(fila[col.TotalEstimado]);
    const regalo = col.Regalo !== undefined ? String(fila[col.Regalo] || "").toLowerCase() : "";

    pedidos.push({
      nombre: String(fila[col.Nombre] || ""),
      codigo: codigo,
      fecha: fecha || new Date(0),
      dia: fecha ? Utilities.formatDate(fecha, cfg.zona, "yyyy-MM-dd") : "",
      monto: monto,
      regaloRacha: regalo.indexOf(RACHA_.MARCA_REGALO) !== -1,
      valido: Boolean(fechaPago && codigo && cfg.estadosExcluidos.indexOf(estado) === -1)
    });
  }
  return pedidos;
}

function leerConfigRacha_() {
  const hoja = SpreadsheetApp.getActive().getSheetByName(RACHA_.HOJA_CONFIG);
  const mapa = {};
  if (hoja) {
    hoja.getDataRange().getValues().slice(1).forEach(function (fila) {
      const clave = String(fila[0] || "").trim();
      if (clave) mapa[clave] = fila[1]; // si una clave se repite, vale la última
    });
  }
  const entero = function (v, porDefecto, min, max) {
    if (v === undefined || v === null || String(v).trim() === "") return porDefecto;
    const n = Math.floor(aNumero_(v));
    return Number.isFinite(n) && n >= min && n <= max ? n : porDefecto;
  };
  const sino = function (v, porDefecto) {
    if (v === undefined || v === null || String(v).trim() === "") return Boolean(porDefecto);
    const t = String(v === undefined ? "" : v).trim().toLowerCase();
    return v === true || t === "verdadero" || t === "true" || t === "si" || t === "sí";
  };
  const excluidos = mapa.racha_estados_excluidos
    ? String(mapa.racha_estados_excluidos).split(",").map(function (s) { return s.trim().toLowerCase(); }).filter(String)
    : RACHA_.ESTADOS_EXCLUIDOS;

  return {
    meta: entero(mapa.sellos_para_beneficio, 5, 2, 10),
    montoMinimo: entero(mapa.racha_monto_minimo, 10000, 0, 10000000),
    diasMinimos: entero(mapa.racha_dias_minimos, 0, 0, 365),
    selloBienvenida: sino(mapa.racha_sello_bienvenida, true),
    unaPorDia: sino(mapa.racha_una_por_dia, true),
    estadosExcluidos: excluidos,
    zona: Session.getScriptTimeZone() || "America/Santiago"
  };
}

/* ---------- Ayudantes ---------- */

/** 9 dígitos de un celular chileno, o "" si no lo es. */
function normalizarWspRacha_(valor) {
  let d = String(valor === undefined || valor === null ? "" : valor).replace(/\D/g, "");
  if (d.length === 11 && d.indexOf("56") === 0) d = d.slice(2);
  return /^9\d{8}$/.test(d) ? d : "";
}

function normalizarCodigoRacha_(valor) {
  const c = String(valor === undefined || valor === null ? "" : valor).toUpperCase().replace(/\s+/g, "");
  return /^[A-Z0-9-]{4,24}$/.test(c) ? c : "";
}

/** Primer nombre del pedido más reciente, solo letras, máx. 30. */
function nombreDePila_(pedidos) {
  const ordenados = pedidos.slice().sort(function (a, b) { return b.fecha - a.fecha; });
  for (let i = 0; i < ordenados.length; i += 1) {
    const primero = ordenados[i].nombre.trim().split(/\s+/)[0] || "";
    const limpio = primero.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ'-]/g, "").slice(0, 30);
    if (limpio) return limpio.charAt(0).toUpperCase() + limpio.slice(1).toLowerCase();
  }
  return "";
}

function aFecha_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return v;
  if (v === "" || v === null || v === undefined) return null;
  const f = new Date(v);
  return isNaN(f.getTime()) ? null : f;
}

function aNumero_(v) {
  if (typeof v === "number") return v;
  const n = Number(String(v === undefined || v === null ? "" : v).replace(/[^\d-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function leerContador_(cache, clave) {
  return Number(cache.get(clave)) || 0;
}

function sumarContador_(cache, clave, segundos) {
  cache.put(clave, String(leerContador_(cache, clave) + 1), segundos);
}

/* ---------- Prueba desde el editor (no toca nada) ----------
   Cambia los datos y ejecuta probarRacha: escribe el resultado en el registro. */
function probarRacha() {
  const resultado = consultarRacha_({ whatsapp: "9 1234 5678", codigo: "RC-XXXX" });
  console.log(JSON.stringify(resultado));
}
