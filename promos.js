"use strict";

/* =========================================================
   ENVÍO GRATIS Y REGALO (dic-2026)

   Montos de la propuesta del 26-dic-2026 (cuenta en el PR):
   - Envío gratis por Blue Express desde $60.000 en productos.
     En las zonas extremas de Blue (Arica, Tarapacá, Antofagasta,
     Aysén y Magallanes) desde $90.000, porque ahí Blue cobra
     $9.500 a domicilio.
   - Desde $90.000, una bombilla de acero (BOMB-001) de regalo,
     solo si la planilla marca stock disponible.

   El regalo NO viaja como producto del pedido: el Apps Script
   pone el precio desde la planilla y lo cobraría. Va anotado en
   la dirección del pedido, igual que el tramo del delivery, para
   que Luis lo vea en la planilla y en el aviso.

   Para cambiar un monto basta con editar PROMOS. Para apagar una
   promo, poner su "activo" en false.
   ========================================================= */

(function () {

  const PROMOS = Object.freeze({
    envioGratis: Object.freeze({
      activo: true,
      desde: 60000,
      desdeZonaExtrema: 90000
    }),
    regalo: Object.freeze({
      activo: true,
      desde: 90000,
      sku: "BOMB-001",
      nombre: "Bombilla de acero",
      foto: "images/productos/nuevas/BOMB-001 (1).webp"
    })
  });

  const ZONAS_EXTREMAS =
    "Arica, Tarapacá, Antofagasta, Aysén y Magallanes";

  const formato = new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0
  });

  const plata = (valor) => formato.format(Math.max(0, Math.round(valor)));

  /* ¿Hay bombillas de regalo según la planilla? Sin inventario cargado,
     no se ofrece: mejor no prometer algo que quizás no hay. */
  function hayRegalo(carrito) {
    if (!PROMOS.regalo.activo) {
      return false;
    }
    const indice = window.RUMBO_PRODUCT_INDEX;
    const fila = indice && typeof indice.get === "function"
      ? indice.get(PROMOS.regalo.sku)
      : null;
    const disponible = fila ? Number(fila.disponible) : 0;
    if (!Number.isFinite(disponible) || disponible <= 0) {
      return false;
    }
    const enCarrito = (carrito || []).reduce(
      (suma, item) =>
        String(item && item.sku || "").toUpperCase() === PROMOS.regalo.sku
          ? suma + (Number(item.quantity) || 0)
          : suma,
      0
    );
    return disponible > enCarrito;
  }

  /* Umbral de envío gratis para una zona de Blue ("regional",
     "nacional", "extrema"). Sin zona, el general. */
  function umbralEnvio(zona) {
    return zona === "extrema"
      ? PROMOS.envioGratis.desdeZonaExtrema
      : PROMOS.envioGratis.desde;
  }

  function envioGratis(subtotal, zona) {
    return PROMOS.envioGratis.activo &&
      Number(subtotal) >= umbralEnvio(zona);
  }

  function ganaRegalo(subtotal, carrito) {
    return Number(subtotal) >= PROMOS.regalo.desde && hayRegalo(carrito);
  }

  function leerCarrito() {
    try {
      const guardado = JSON.parse(
        localStorage.getItem("rumboCorcelCartV2") || "[]"
      );
      return Array.isArray(guardado) ? guardado : [];
    } catch (_error) {
      return [];
    }
  }


  /* -------------------------------------------------------
     CARRITO: barras de avance y línea del regalo
     ------------------------------------------------------- */

  let ultimo = { subtotal: 0, carrito: [] };

  function barra(clase, porcentaje, texto, listo) {
    const ancho = Math.max(0, Math.min(100, porcentaje));
    return (
      '<div class="rc-promo ' + clase + (listo ? " is-listo" : "") + '">' +
        '<p class="rc-promo-texto">' + texto + "</p>" +
        '<div class="rc-promo-pista" role="progressbar" aria-valuemin="0" ' +
          'aria-valuemax="100" aria-valuenow="' + Math.round(ancho) + '">' +
          '<span class="rc-promo-relleno" style="width:' + ancho + '%"></span>' +
        "</div>" +
      "</div>"
    );
  }

  function pintarCarrito() {
    const pie = document.querySelector(".cart-footer");
    if (!pie) {
      return;
    }

    let caja = pie.querySelector(".rc-promos");
    if (!caja) {
      caja = document.createElement("div");
      caja.className = "rc-promos";
      pie.insertBefore(caja, pie.firstChild);
    }

    const { subtotal, carrito } = ultimo;
    const vacio = !carrito.length || subtotal <= 0;
    caja.hidden = vacio;

    const lista = document.querySelector("[data-cart-content]");
    const lineaRegalo = lista && lista.querySelector(".rc-regalo-item");

    if (vacio) {
      caja.innerHTML = "";
      if (lineaRegalo) lineaRegalo.remove();
      return;
    }

    let html = "";

    if (PROMOS.envioGratis.activo) {
      const desde = PROMOS.envioGratis.desde;
      const listo = subtotal >= desde;
      html += barra(
        "rc-promo-envio",
        (subtotal / desde) * 100,
        listo
          ? "<strong>¡Tienes envío gratis por Blue Express!</strong>" +
            (subtotal < PROMOS.envioGratis.desdeZonaExtrema
              ? " <small>En " + ZONAS_EXTREMAS + ", desde " +
                plata(PROMOS.envioGratis.desdeZonaExtrema) + ".</small>"
              : "")
          : "Te faltan <strong>" + plata(desde - subtotal) +
            "</strong> para envío gratis por Blue Express.",
        listo
      );
    }

    const regalo = hayRegalo(carrito);
    const conRegalo = regalo && subtotal >= PROMOS.regalo.desde;

    if (regalo) {
      const desde = PROMOS.regalo.desde;
      html += barra(
        "rc-promo-regalo",
        (subtotal / desde) * 100,
        conRegalo
          ? "<strong>¡Te llevas una bombilla de acero de regalo!</strong>"
          : "Te faltan <strong>" + plata(desde - subtotal) +
            "</strong> para llevarte una bombilla de acero de regalo.",
        conRegalo
      );
    }

    caja.innerHTML = html;

    if (!lista) {
      return;
    }

    if (conRegalo && !lineaRegalo) {
      const item = document.createElement("article");
      item.className = "cart-item rc-regalo-item";
      item.innerHTML =
        '<div class="cart-item-image">' +
          '<img src="' + PROMOS.regalo.foto + '" alt="" width="80" height="80">' +
        "</div>" +
        '<div class="cart-item-info">' +
          '<div class="cart-item-heading"><div>' +
            "<small>Regalo Rumbo Corcel</small>" +
            "<h3>" + PROMOS.regalo.nombre + "</h3>" +
          "</div></div>" +
          '<div class="cart-item-bottom">' +
            "<span>Va de regalo en tu pedido</span>" +
            "<strong>" + plata(0) + "</strong>" +
          "</div>" +
        "</div>";
      lista.appendChild(item);
    } else if (!conRegalo && lineaRegalo) {
      lineaRegalo.remove();
    } else if (conRegalo && lineaRegalo && lista.lastElementChild !== lineaRegalo) {
      lista.appendChild(lineaRegalo);
    }
  }

  document.addEventListener("rumbo:carrito-pintado", (evento) => {
    const detalle = evento.detail || {};
    ultimo = {
      subtotal: Number(detalle.subtotal) || 0,
      carrito: Array.isArray(detalle.carrito) ? detalle.carrito : []
    };
    pintarCarrito();
  });

  /* El stock del regalo llega después: se vuelve a revisar. */
  window.addEventListener("rumbo:inventory-ready", pintarCarrito);
  document.addEventListener("rumbo:inventory-ready", pintarCarrito);


  /* -------------------------------------------------------
     Lo que usan cart.js y checkout.js
     ------------------------------------------------------- */

  window.RC_PROMOS = Object.freeze({
    config: PROMOS,
    zonasExtremas: ZONAS_EXTREMAS,
    plata,
    umbralEnvio,
    envioGratis,
    ganaRegalo,
    leerCarrito,

    /* Líneas para el pedido por WhatsApp. */
    lineasWhatsApp(subtotal, carrito) {
      const lineas = [];
      if (envioGratis(subtotal, "")) {
        lineas.push(
          "Envío gratis por Blue Express (en " + ZONAS_EXTREMAS +
          ", desde " + plata(PROMOS.envioGratis.desdeZonaExtrema) + ")"
        );
      }
      if (ganaRegalo(subtotal, carrito)) {
        lineas.push("Regalo: 1 " + PROMOS.regalo.nombre.toLowerCase());
      }
      return lineas;
    }
  });

})();
