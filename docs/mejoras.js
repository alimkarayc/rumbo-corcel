"use strict";

/* =========================================================
   MEJORAS DE COMPRA (dic-2026)

   Siete mejoras que se suman al catálogo y a las páginas de
   producto sin cambiar cómo se cargan el precio y el stock.
   Todo lee lo que script.js ya deja en cada tarjeta:
   data-product-sku, data-live-stock, el precio visible, el
   texto de disponibilidad y el botón .product-cta.
   No hay precios ni stock escritos aquí. Sin librerías.

   1. Barra fija de compra en la ficha (solo celular)
   2. La foto vuela al carrito al agregar (la llama cart.js)
   3. Corazón de favoritos (se guarda en el teléfono)
   4. Zoom en las fotos de la ficha (toque, pellizco, doble toque)
   5. Miniaturas en el selector de color y de bombillón
   6. "Avísame cuando vuelva" por WhatsApp cuando no hay stock
   7. Fecha estimada de entrega en la ficha
   8. El botón Ayuda no tapa el botón de compra
   ========================================================= */

(function () {

  const WHATSAPP_NUMERO = "56920861795";
  const FAVORITOS_KEY = "rumboFavoritosV1";
  const ZONA_HORARIA = "America/Santiago";

  /* Feriados de Chile en días hábiles (AAAA-MM-DD). Revisar cada año:
     un feriado que falte solo adelanta un día la fecha estimada. */
  const FERIADOS = [
    "2026-12-25",
    "2027-01-01", "2027-03-26", "2027-05-21", "2027-06-21",
    "2027-06-28", "2027-07-16", "2027-10-11", "2027-11-01",
    "2027-12-08"
  ];

  /* Días hábiles de viaje de Blue Express (los mismos del checkout):
     1 en la Región Metropolitana, 2 en la mayoría de las regiones. */
  const BLUE_DIAS_MIN = 1;
  const BLUE_DIAS_MAX = 2;

  const movimientoReducido = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  const celular = window.matchMedia("(max-width: 991.98px)");


  /* -------------------------------------------------------
     AYUDAS
     ------------------------------------------------------- */

  const normalizar = (valor) =>
    String(valor || "").trim().toUpperCase();

  function productoEnPlanilla(card) {
    const indice = window.RUMBO_PRODUCT_INDEX;
    return indice && typeof indice.get === "function"
      ? indice.get(normalizar(card.dataset.productSku))
      : null;
  }

  /* Nombre con la variante elegida: el de la planilla para el SKU
     actual; si no está, el título más el color o el bombillón. */
  function nombreActual(card) {
    const desdePlanilla = productoEnPlanilla(card);
    const nombre = desdePlanilla &&
      (desdePlanilla.producto || desdePlanilla.product);
    if (nombre) {
      return String(nombre).trim();
    }

    const titulo = card.querySelector("h1, h2, h3");
    let texto = titulo ? titulo.textContent.trim() : "un producto";

    const select = card.querySelector("[data-variant-select]");
    const opcion = select && select.selectedOptions[0];
    const color = card.querySelector("[data-variant-option].is-active");

    if (opcion) {
      texto += " · bombillón " +
        opcion.textContent.replace(/ \+\$[\d.]+/, "").trim().toLowerCase();
    } else if (color) {
      texto += " (" + (color.dataset.variantLabel || "").trim() + ")";
    }

    return texto.replace(/\s+/g, " ");
  }

  function precioVisible(card) {
    const precio = card.querySelector(".catalog-price, .featured-price");
    return precio ? precio.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function fotoPrincipal(card) {
    return card.querySelector(".catalog-gallery-main") ||
      card.querySelector(".catalog-media img, .featured-media img");
  }

  /* Sin stock = script.js marcó la disponibilidad como agotada. No se
     usa cuando el inventario no respondió (ahí dice "Stock por
     confirmar" y no se muestra el aviso). */
  function estaAgotado(card) {
    const estado = card.querySelector("[data-stock-status]");
    return Boolean(estado && estado.classList.contains("is-out"));
  }

  /* Llama a fn cuando cambia algo de la tarjeta (SKU, stock, precio,
     botón o foto). Una vez por cuadro para no repetir trabajo. */
  function alCambiar(card, fn) {
    let pendiente = false;
    const correr = () => {
      pendiente = false;
      fn();
    };
    new MutationObserver(() => {
      if (!pendiente) {
        pendiente = true;
        window.requestAnimationFrame(correr);
      }
    }).observe(card, {
      attributes: true,
      attributeFilter: [
        "data-product-sku", "data-live-stock", "data-live-price",
        "class", "src"
      ],
      subtree: true,
      childList: true,
      characterData: true
    });
    window.addEventListener("rumbo:inventory-ready", correr);
    fn();
  }

  function enlaceWhatsApp(texto) {
    return "https://wa.me/" + WHATSAPP_NUMERO +
      "?text=" + encodeURIComponent(texto);
  }

  function medir(evento, datos) {
    if (typeof window.rcMedir === "function") {
      try {
        window.rcMedir(evento, datos);
      } catch (error) {
        /* La medición nunca debe romper la compra */
      }
    }
  }

  function crear(etiqueta, clase, html) {
    const el = document.createElement(etiqueta);
    if (clase) {
      el.className = clase;
    }
    if (html) {
      el.innerHTML = html;
    }
    return el;
  }

  const ICONO_CORAZON =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<path d="M12 20.5s-7.5-4.6-9.3-9.6C1.6 7.7 3.6 4.5 6.9 4.5c2 0 3.4 1.1 4.1 2.4.2.3.6.3.8 0 .7-1.3 2.1-2.4 4.1-2.4 3.3 0 5.3 3.2 4.2 6.4-1.8 5-8.1 9.6-8.1 9.6z"/></svg>';

  const ICONO_LUPA =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M15 15l5 5M10.5 7.5v6M7.5 10.5h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  const ICONO_CAMION =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
    '<circle cx="6.5" cy="17" r="1.8" fill="var(--rc-hueso, #fff)" stroke="currentColor" stroke-width="1.7"/>' +
    '<circle cx="17" cy="17" r="1.8" fill="var(--rc-hueso, #fff)" stroke="currentColor" stroke-width="1.7"/></svg>';

  const ICONO_PIN =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
    '<circle cx="12" cy="10" r="2.3" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>';


  /* =======================================================
     6. AVÍSAME CUANDO VUELVA
     Sin stock: el botón gris se cambia por uno que abre
     WhatsApp con el producto y la variante ya escritos.
     El cliente lo manda desde su teléfono, así que te llega
     con su número. No guarda nada en el servidor.
     ======================================================= */

  function prepararAviso(card) {
    const cta = card.querySelector(".product-cta");
    if (!cta || card.querySelector(".rc-aviso")) {
      return;
    }

    const aviso = crear("a", "rc-aviso product-cta");
    aviso.target = "_blank";
    aviso.rel = "noopener noreferrer";
    aviso.textContent = "Avísame cuando vuelva";
    aviso.hidden = true;
    cta.insertAdjacentElement("afterend", aviso);

    const armarEnlace = () => {
      aviso.href = enlaceWhatsApp(
        "Hola! Me gustaría que me avisen cuando vuelva a haber stock de " +
        nombreActual(card) + ". Lo vi en rumbocorcel.cl."
      );
    };

    // Con href desde el inicio, para que sea un enlace de verdad (buscadores
    // y lectores de pantalla); se rearma con el nombre al tocarlo.
    armarEnlace();
    aviso.addEventListener("pointerdown", armarEnlace);
    aviso.addEventListener("focus", armarEnlace);
    aviso.addEventListener("click", () => {
      armarEnlace();
      medir("aviso_stock", { sku: normalizar(card.dataset.productSku) });
    });

    alCambiar(card, () => {
      const agotado = estaAgotado(card);
      if (aviso.hidden === agotado) {
        aviso.hidden = !agotado;
      }
      if (card.classList.contains("rc-sin-stock") !== agotado) {
        card.classList.toggle("rc-sin-stock", agotado);
      }
      if (agotado) {
        armarEnlace();
      }
    });
  }


  /* =======================================================
     3. CORAZÓN DE FAVORITOS
     Se guarda en este teléfono (sin cuenta ni registro).
     En el catálogo aparece el filtro "Tus favoritos".
     ======================================================= */

  function leerFavoritos() {
    try {
      const lista = JSON.parse(
        window.localStorage.getItem(FAVORITOS_KEY) || "[]"
      );
      return new Set(Array.isArray(lista) ? lista : []);
    } catch (error) {
      return new Set();
    }
  }

  function guardarFavoritos(favoritos) {
    try {
      window.localStorage.setItem(
        FAVORITOS_KEY,
        JSON.stringify([...favoritos])
      );
    } catch (error) {
      /* Modo privado o sin espacio: el corazón igual cambia en pantalla */
    }
  }

  /* Cada producto se reconoce por su página (producto-xxx.html), así
     el mismo corazón vale en el catálogo y en la ficha. */
  function claveFavorito(card) {
    const enlace = card.querySelector(".producto-enlace, .producto-foto-enlace");
    if (enlace) {
      return enlace.getAttribute("href").split("/").pop();
    }
    if (card.classList.contains("producto-card")) {
      return window.location.pathname.split("/").pop();
    }
    return "";
  }

  window.rcEsFavorito = (card) => {
    const clave = claveFavorito(card);
    return Boolean(clave) && leerFavoritos().has(clave);
  };

  function pintarFavoritos() {
    const favoritos = leerFavoritos();

    document.querySelectorAll(".rc-favorito").forEach((boton) => {
      const activo = favoritos.has(boton.dataset.favorito);
      boton.classList.toggle("is-activo", activo);
      boton.setAttribute("aria-pressed", activo ? "true" : "false");
      boton.setAttribute(
        "aria-label",
        activo ? "Quitar de tus favoritos" : "Guardar en tus favoritos"
      );
    });

    const filtro = document.querySelector("[data-filter='favoritos']");
    if (filtro) {
      const cuantos = [...document.querySelectorAll(".catalog-card[data-category]")]
        .filter((card) => favoritos.has(claveFavorito(card))).length;
      filtro.hidden = cuantos === 0 && !filtro.classList.contains("is-active");
      const contador = filtro.querySelector("[data-favoritos-cuantos]");
      if (contador) {
        contador.textContent = cuantos ? String(cuantos) : "";
      }
    }
  }

  function prepararFavorito(card) {
    const clave = claveFavorito(card);
    const lugar = (card.querySelector(".catalog-gallery-stage") || card.querySelector(".catalog-media"));
    if (!clave || !lugar || lugar.querySelector(".rc-favorito")) {
      return;
    }

    const boton = crear("button", "rc-favorito", ICONO_CORAZON);
    boton.type = "button";
    boton.dataset.favorito = clave;
    lugar.appendChild(boton);

    boton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();

      const favoritos = leerFavoritos();
      const activo = !favoritos.has(clave);
      if (activo) {
        favoritos.add(clave);
      } else {
        favoritos.delete(clave);
      }
      guardarFavoritos(favoritos);
      pintarFavoritos();

      if (activo && !movimientoReducido.matches) {
        boton.classList.remove("is-latido");
        void boton.offsetWidth;
        boton.classList.add("is-latido");
      }

      medir(activo ? "favorito_agregado" : "favorito_quitado", { pagina: clave });
    });

    boton.addEventListener("animationend", () => {
      boton.classList.remove("is-latido");
    });
  }

  window.addEventListener("storage", (event) => {
    if (event.key === FAVORITOS_KEY) {
      pintarFavoritos();
    }
  });


  /* =======================================================
     5. MINIATURAS EN EL SELECTOR DE COLOR Y DE BOMBILLÓN
     El cambio de foto, precio y stock lo sigue haciendo el
     catálogo con el inventario en vivo: aquí solo se agrega
     la foto chica y se marca la opción sin stock.
     ======================================================= */

  const FOTOS_BOMBILLON = [
    [/recto/i, "images/miniaturas/productos/agosto-bombillones-recto-0-160.webp"],
    [/loro/i, "images/miniaturas/productos/agosto-bombillones-pico-loro-0-160.webp"],
    [/curv/i, "images/miniaturas/productos/agosto-bombillones-curva-0-160.webp"]
  ];

  function marcarAgotada(boton, sku) {
    const indice = window.RUMBO_PRODUCT_INDEX;
    const producto = indice && indice.get(normalizar(sku));
    const agotada = Boolean(producto) &&
      !(Number(producto.disponible) > 0);
    boton.classList.toggle("rc-variante-agotada", agotada);
    let nota = boton.querySelector(".rc-variante-nota");
    if (agotada && !nota) {
      nota = crear("span", "rc-variante-nota");
      nota.textContent = "Sin stock";
      boton.appendChild(nota);
    } else if (!agotada && nota) {
      nota.remove();
    }
  }

  function prepararMiniaturas(card) {
    /* Botones de color (ej. Rojizo / Borravino) */
    const opciones = [...card.querySelectorAll("[data-variant-option]")];
    opciones.forEach((boton) => {
      if (boton.querySelector(".rc-variante-mini")) {
        return;
      }
      const sku = normalizar(boton.dataset.variantSku);
      const miniatura = [...card.querySelectorAll("[data-gallery-image]")]
        .find((thumb) => normalizar(thumb.dataset.variantSku) === sku);
      if (!miniatura) {
        return;
      }
      const img = crear("img", "rc-variante-mini");
      // La foto chica de la miniatura (160 px), no la grande de 700 px.
      const chica = miniatura.querySelector("img");
      img.src = (chica && chica.getAttribute("src")) || miniatura.dataset.galleryImage;
      img.alt = "";
      img.width = 32;
      img.height = 32;
      img.loading = "lazy";
      img.decoding = "async";
      boton.prepend(img);
      boton.classList.add("rc-variante-con-foto");
    });

    /* Menú de bombillón (kits): botones con foto que mueven el menú */
    card.querySelectorAll("[data-variant-select]").forEach((select) => {
      if (select.dataset.rcConFotos) {
        return;
      }
      select.dataset.rcConFotos = "1";

      const grupo = crear("div", "rc-variante-fotos");
      grupo.setAttribute("role", "group");
      const etiqueta = card.querySelector("label[for='" + select.id + "']");
      grupo.setAttribute(
        "aria-label",
        etiqueta ? etiqueta.textContent.trim() : "Bombillón"
      );

      const botones = [...select.options].map((opcion) => {
        const boton = crear("button", "variant-option rc-variante-con-foto");
        boton.type = "button";
        boton.dataset.rcSku = opcion.value;
        const foto = FOTOS_BOMBILLON.find(([patron]) => patron.test(opcion.textContent));
        if (foto) {
          const img = crear("img", "rc-variante-mini");
          img.src = foto[1];
          img.alt = "";
          img.width = 32;
          img.height = 32;
          img.loading = "lazy";
          img.decoding = "async";
          boton.appendChild(img);
        }
        const texto = crear("span", "rc-variante-texto");
        texto.textContent = opcion.textContent.trim();
        boton.appendChild(texto);
        boton.addEventListener("click", () => {
          if (select.value !== opcion.value) {
            select.value = opcion.value;
            select.dispatchEvent(new Event("change", { bubbles: true }));
          }
          sincronizar();
        });
        grupo.appendChild(boton);
        return boton;
      });

      const sincronizar = () => {
        botones.forEach((boton) => {
          const activo = boton.dataset.rcSku === select.value;
          boton.classList.toggle("is-active", activo);
          boton.setAttribute("aria-pressed", activo ? "true" : "false");
          marcarAgotada(boton, boton.dataset.rcSku);
        });
      };

      select.insertAdjacentElement("afterend", grupo);
      /* El menú sigue ahí (lo leen el carrito y WhatsApp), pero oculto */
      select.classList.add("rc-select-oculto");
      select.setAttribute("tabindex", "-1");
      select.setAttribute("aria-hidden", "true");
      if (etiqueta) {
        etiqueta.removeAttribute("for");
      }

      select.addEventListener("change", sincronizar);
      window.addEventListener("rumbo:inventory-ready", sincronizar);
      sincronizar();
    });

    if (opciones.length) {
      const marcar = () => opciones.forEach((boton) =>
        marcarAgotada(boton, boton.dataset.variantSku));
      window.addEventListener("rumbo:inventory-ready", marcar);
      marcar();
    }
  }


  /* =======================================================
     7. FECHA ESTIMADA DE ENTREGA (ficha)
     Despacho dentro de 24 h desde el pago (próximo día hábil)
     y Blue Express en 1 a 2 días hábiles (los mismos del
     checkout). Siempre dice "aprox.".
     ======================================================= */

  function hoyEnChile() {
    const partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONA_HORARIA,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const valor = (tipo) => Number(partes.find((p) => p.type === tipo).value);
    /* Mediodía UTC: así sumar días nunca cruza un cambio de hora */
    return new Date(Date.UTC(valor("year"), valor("month") - 1, valor("day"), 12));
  }

  function esHabil(fecha) {
    const dia = fecha.getUTCDay();
    const iso = fecha.toISOString().slice(0, 10);
    return dia !== 0 && dia !== 6 && !FERIADOS.includes(iso);
  }

  function sumarHabiles(fecha, dias) {
    const resultado = new Date(fecha.getTime());
    let faltan = dias;
    while (faltan > 0) {
      resultado.setUTCDate(resultado.getUTCDate() + 1);
      if (esHabil(resultado)) {
        faltan -= 1;
      }
    }
    return resultado;
  }

  function textoFecha(fecha, conMes) {
    const opciones = { weekday: "long", day: "numeric", timeZone: "UTC" };
    if (conMes) {
      opciones.month = "long";
    }
    return new Intl.DateTimeFormat("es-CL", opciones)
      .format(fecha)
      .replace(",", "");
  }

  function rangoEntrega() {
    const despacho = sumarHabiles(hoyEnChile(), 1);
    const desde = sumarHabiles(despacho, BLUE_DIAS_MIN);
    const hasta = sumarHabiles(despacho, BLUE_DIAS_MAX);
    const mismoMes = desde.getUTCMonth() === hasta.getUTCMonth();
    return {
      desde: textoFecha(desde, !mismoMes),
      hasta: textoFecha(hasta, true)
    };
  }

  function prepararEntrega(card) {
    const cuerpo = card.querySelector(".catalog-body");
    if (!cuerpo || cuerpo.querySelector(".rc-entrega")) {
      return;
    }

    const rango = rangoEntrega();
    const bloque = crear(
      "div",
      "rc-entrega",
      '<p class="rc-entrega-linea">' + ICONO_CAMION +
        "<span>Si pagas hoy, llega aprox. entre el <strong>" +
        rango.desde + "</strong> y el <strong>" + rango.hasta +
        "</strong> por Blue Express. Zonas extremas: unos días más.</span></p>" +
      '<p class="rc-entrega-linea">' + ICONO_PIN +
        "<span>Retiro en Rancagua sin costo, o delivery en Rancagua y alrededores.</span></p>"
    );

    const despuesDe =
      cuerpo.querySelector(".product-ask") ||
      cuerpo.querySelector(".rc-aviso") ||
      cuerpo.querySelector(".product-cta");
    if (despuesDe) {
      despuesDe.insertAdjacentElement("afterend", bloque);
    } else {
      cuerpo.appendChild(bloque);
    }

    alCambiar(card, () => {
      const agotado = estaAgotado(card);
      if (bloque.hidden !== agotado) {
        bloque.hidden = agotado;
      }
    });
  }


  /* =======================================================
     4. ZOOM EN LAS FOTOS (ficha)
     Toca la foto: se abre a pantalla completa. Pellizca o
     toca dos veces para acercar, arrastra para mirar el
     cuero, la virola y las costuras. Desliza para cambiar
     de foto.
     ======================================================= */

  let zoom = null;

  function fotosDeLaFicha(card) {
    const thumbs = [...card.querySelectorAll("[data-gallery-image]")]
      .filter((thumb) => !thumb.hidden);
    if (thumbs.length) {
      const activa = Math.max(0, thumbs.findIndex((t) => t.classList.contains("is-active")));
      return {
        fotos: thumbs.map((t) => ({
          src: t.dataset.galleryImage,
          alt: (t.querySelector("img") || {}).alt || ""
        })),
        inicio: activa
      };
    }
    const img = fotoPrincipal(card);
    return img
      ? { fotos: [{ src: img.currentSrc || img.src, alt: img.alt }], inicio: 0 }
      : { fotos: [], inicio: 0 };
  }

  function crearZoom() {
    const caja = crear(
      "div",
      "rc-zoom",
      '<button type="button" class="rc-zoom-cerrar" aria-label="Cerrar foto">×</button>' +
      '<div class="rc-zoom-lienzo"><img class="rc-zoom-img" alt="" draggable="false"></div>' +
      '<button type="button" class="rc-zoom-nav rc-zoom-ant" aria-label="Foto anterior">‹</button>' +
      '<button type="button" class="rc-zoom-nav rc-zoom-sig" aria-label="Foto siguiente">›</button>' +
      '<p class="rc-zoom-pie"><span class="rc-zoom-cuenta"></span>' +
      '<span class="rc-zoom-ayuda">Pellizca o toca dos veces para acercar</span></p>'
    );
    caja.setAttribute("role", "dialog");
    caja.setAttribute("aria-modal", "true");
    caja.setAttribute("aria-label", "Foto ampliada");
    caja.hidden = true;
    document.body.appendChild(caja);

    const lienzo = caja.querySelector(".rc-zoom-lienzo");
    const img = caja.querySelector(".rc-zoom-img");
    const cuenta = caja.querySelector(".rc-zoom-cuenta");
    const anterior = caja.querySelector(".rc-zoom-ant");
    const siguiente = caja.querySelector(".rc-zoom-sig");

    const estado = {
      fotos: [], indice: 0, escala: 1, x: 0, y: 0,
      punteros: new Map(), gesto: null, ultimoToque: 0, foco: null
    };

    const MAX = 4;

    const limitar = () => {
      const ancho = img.offsetWidth;
      const alto = img.offsetHeight;
      const maxX = Math.max(0, (ancho * estado.escala - lienzo.clientWidth) / 2);
      const maxY = Math.max(0, (alto * estado.escala - lienzo.clientHeight) / 2);
      estado.x = Math.min(maxX, Math.max(-maxX, estado.x));
      estado.y = Math.min(maxY, Math.max(-maxY, estado.y));
    };

    const aplicar = (suave) => {
      limitar();
      img.style.transition = suave ? "transform 0.22s ease" : "none";
      img.style.transform =
        "translate(" + estado.x + "px, " + estado.y + "px) scale(" + estado.escala + ")";
      caja.classList.toggle("is-acercado", estado.escala > 1.01);
    };

    const reiniciar = () => {
      estado.escala = 1;
      estado.x = 0;
      estado.y = 0;
      aplicar(false);
    };

    const mostrar = (indice) => {
      const total = estado.fotos.length;
      estado.indice = (indice + total) % total;
      const foto = estado.fotos[estado.indice];
      img.src = foto.src;
      img.alt = foto.alt;
      cuenta.textContent = total > 1 ? (estado.indice + 1) + " / " + total : "";
      anterior.hidden = total < 2;
      siguiente.hidden = total < 2;
      reiniciar();
    };

    /* Punto relativo al centro del lienzo */
    const relativo = (event) => {
      const caja2 = lienzo.getBoundingClientRect();
      return {
        x: event.clientX - (caja2.left + caja2.width / 2),
        y: event.clientY - (caja2.top + caja2.height / 2)
      };
    };

    /* Acerca o aleja dejando fijo el punto p de la foto */
    const escalarEn = (p, nuevaEscala) => {
      const escala = Math.min(MAX, Math.max(1, nuevaEscala));
      const factor = escala / estado.escala;
      estado.x = p.x - (p.x - estado.x) * factor;
      estado.y = p.y - (p.y - estado.y) * factor;
      estado.escala = escala;
    };

    const iniciarGesto = () => {
      const puntos = [...estado.punteros.values()];
      if (puntos.length >= 2) {
        const [a, b] = puntos;
        estado.gesto = {
          tipo: "pellizco",
          distancia: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          medio: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          escala: estado.escala, x: estado.x, y: estado.y
        };
      } else if (puntos.length === 1) {
        estado.gesto = {
          tipo: "arrastre",
          inicio: { ...puntos[0] },
          x: estado.x, y: estado.y, movio: false
        };
      } else {
        estado.gesto = null;
      }
    };

    lienzo.addEventListener("pointerdown", (event) => {
      try {
        lienzo.setPointerCapture(event.pointerId);
      } catch (error) {
        /* Algunos navegadores no lo permiten: el gesto sigue igual */
      }
      estado.punteros.set(event.pointerId, relativo(event));
      iniciarGesto();
    });

    lienzo.addEventListener("pointermove", (event) => {
      if (!estado.punteros.has(event.pointerId) || !estado.gesto) {
        return;
      }
      estado.punteros.set(event.pointerId, relativo(event));
      const puntos = [...estado.punteros.values()];
      const g = estado.gesto;

      if (g.tipo === "pellizco" && puntos.length >= 2) {
        const [a, b] = puntos;
        const distancia = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const escala = Math.min(MAX, Math.max(1, g.escala * distancia / g.distancia));
        const factor = escala / g.escala;
        estado.escala = escala;
        estado.x = medio.x - (g.medio.x - g.x) * factor;
        estado.y = medio.y - (g.medio.y - g.y) * factor;
        aplicar(false);
      } else if (g.tipo === "arrastre") {
        const p = puntos[0];
        const dx = p.x - g.inicio.x;
        const dy = p.y - g.inicio.y;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
          g.movio = true;
        }
        if (estado.escala > 1.01) {
          estado.x = g.x + dx;
          estado.y = g.y + dy;
          aplicar(false);
        } else {
          img.style.transition = "none";
          img.style.transform = "translate(" + dx + "px, 0)";
        }
      }
    });

    const soltar = (event) => {
      if (!estado.punteros.has(event.pointerId)) {
        return;
      }
      const g = estado.gesto;
      const p = estado.punteros.get(event.pointerId);
      estado.punteros.delete(event.pointerId);

      if (g && g.tipo === "arrastre" && estado.punteros.size === 0) {
        const dx = p.x - g.inicio.x;
        if (estado.escala <= 1.01 && g.movio && Math.abs(dx) > 50 && estado.fotos.length > 1) {
          mostrar(estado.indice + (dx < 0 ? 1 : -1));
        } else if (!g.movio) {
          /* Doble toque: acerca al punto tocado, o vuelve a la foto entera */
          const ahora = Date.now();
          if (ahora - estado.ultimoToque < 320) {
            if (estado.escala > 1.01) {
              estado.escala = 1;
              estado.x = 0;
              estado.y = 0;
            } else {
              escalarEn(p, 2.5);
            }
            aplicar(true);
            estado.ultimoToque = 0;
          } else {
            estado.ultimoToque = ahora;
          }
        } else if (estado.escala <= 1.01) {
          aplicar(true);
        }
      }
      iniciarGesto();
    };

    lienzo.addEventListener("pointerup", soltar);
    lienzo.addEventListener("pointercancel", soltar);

    /* Computador: rueda del mouse para acercar */
    lienzo.addEventListener("wheel", (event) => {
      event.preventDefault();
      escalarEn(relativo(event), estado.escala * Math.exp(-event.deltaY * 0.002));
      aplicar(false);
    }, { passive: false });

    const cerrar = () => {
      caja.hidden = true;
      document.documentElement.classList.remove("rc-zoom-abierto");
      estado.punteros.clear();
      estado.gesto = null;
      if (estado.foco && typeof estado.foco.focus === "function") {
        estado.foco.focus({ preventScroll: true });
      }
    };

    caja.querySelector(".rc-zoom-cerrar").addEventListener("click", cerrar);
    anterior.addEventListener("click", () => mostrar(estado.indice - 1));
    siguiente.addEventListener("click", () => mostrar(estado.indice + 1));

    document.addEventListener("keydown", (event) => {
      if (caja.hidden) {
        return;
      }
      if (event.key === "Escape") {
        cerrar();
      } else if (event.key === "Tab") {
        /* El foco da vueltas dentro de la foto ampliada */
        const botones = [...caja.querySelectorAll("button")].filter(
          (b) => !b.hidden && !b.disabled && b.offsetParent !== null
        );
        if (botones.length) {
          const i = botones.indexOf(document.activeElement);
          const siguienteFoco = event.shiftKey
            ? botones[(i <= 0 ? botones.length : i) - 1]
            : botones[(i + 1) % botones.length];
          event.preventDefault();
          siguienteFoco.focus();
        }
      } else if (event.key === "ArrowRight") {
        mostrar(estado.indice + 1);
      } else if (event.key === "ArrowLeft") {
        mostrar(estado.indice - 1);
      }
    });

    return {
      abrir(card) {
        const { fotos, inicio } = fotosDeLaFicha(card);
        if (!fotos.length) {
          return;
        }
        estado.fotos = fotos;
        estado.foco = document.activeElement;
        caja.hidden = false;
        document.documentElement.classList.add("rc-zoom-abierto");
        mostrar(inicio);
        caja.querySelector(".rc-zoom-cerrar").focus({ preventScroll: true });
        medir("zoom_foto", { sku: normalizar(card.dataset.productSku) });
      }
    };
  }

  function prepararZoom(card) {
    const escenario = (card.querySelector(".catalog-gallery-stage") || card.querySelector(".catalog-media"));
    const foto = fotoPrincipal(card);
    if (!escenario || !foto || escenario.querySelector(".rc-lupa")) {
      return;
    }

    const lupa = crear("button", "rc-lupa", ICONO_LUPA);
    lupa.type = "button";
    lupa.setAttribute("aria-label", "Ampliar foto");
    escenario.appendChild(lupa);
    escenario.classList.add("rc-ampliable");

    const abrir = () => {
      zoom = zoom || crearZoom();
      zoom.abrir(card);
    };

    lupa.addEventListener("click", abrir);
    foto.addEventListener("click", abrir);
  }


  /* =======================================================
     1. BARRA FIJA DE COMPRA (ficha, celular)
     Aparece cuando el botón de compra sale de la pantalla.
     Muestra la foto, el precio y el mismo botón de la ficha
     (agrega la variante elegida, o avisa si no hay stock).
     ======================================================= */

  let barra = null;

  function prepararBarra(card) {
    const cta = card.querySelector(".product-cta:not(.rc-aviso)");
    if (!cta || barra) {
      return;
    }

    barra = crear(
      "div",
      "rc-barra-compra",
      '<img class="rc-barra-foto" alt="" width="48" height="48">' +
      '<div class="rc-barra-info">' +
        '<span class="rc-barra-nombre"></span>' +
        '<strong class="rc-barra-precio"></strong>' +
      "</div>" +
      '<button type="button" class="rc-barra-boton"></button>'
    );
    barra.setAttribute("aria-label", "Comprar este producto");
    barra.setAttribute("role", "region");
    barra.hidden = true;
    document.body.appendChild(barra);

    const foto = barra.querySelector(".rc-barra-foto");
    const nombre = barra.querySelector(".rc-barra-nombre");
    const precio = barra.querySelector(".rc-barra-precio");
    const boton = barra.querySelector(".rc-barra-boton");

    const pintar = () => {
      const principal = fotoPrincipal(card);
      const src = principal ? principal.getAttribute("src") : "";
      if (src && foto.getAttribute("src") !== src) {
        foto.setAttribute("src", src);
      }
      const titulo = card.querySelector(".producto-nombre, h1");
      const textoNombre = titulo ? titulo.textContent.replace(/\s+/g, " ").trim() : "";
      if (nombre.textContent !== textoNombre) {
        nombre.textContent = textoNombre;
      }
      const textoPrecio = precioVisible(card);
      if (precio.textContent !== textoPrecio) {
        precio.textContent = textoPrecio;
      }

      const aviso = card.querySelector(".rc-aviso");
      const conAviso = aviso && !aviso.hidden;
      const desactivado = !conAviso && cta.classList.contains("is-disabled");
      const texto = conAviso
        ? "Avísame cuando vuelva"
        : cta.textContent.replace(/\s+/g, " ").trim();
      if (boton.textContent !== texto) {
        boton.textContent = texto;
      }
      boton.disabled = desactivado;
      boton.classList.toggle("is-aviso", Boolean(conAviso));
    };

    boton.addEventListener("click", () => {
      const aviso = card.querySelector(".rc-aviso");
      if (aviso && !aviso.hidden) {
        aviso.click();
        return;
      }
      cta.click();
      /* El texto "✓ Agregado" llega solo (pintar copia el del botón de la
         ficha); el pulso se da también acá, que es donde se tocó. */
      if (cta.classList.contains("rc-agregado-pulso")) {
        boton.classList.remove("rc-agregado-pulso");
        void boton.offsetWidth;
        boton.classList.add("rc-agregado-pulso");
      }
    });

    alCambiar(card, pintar);

    /* Aparece cuando el botón de la ficha ya quedó arriba (lo pasaste
       al bajar) y se queda mientras siga arriba. Se mide contra el
       borde de arriba de la pantalla, que no se mueve cuando Safari
       achica o agranda su barra, y con un margen entre aparecer y
       desaparecer para que no parpadee. */
    const APARECE = 56;      /* el botón terminó a menos de 56 px del borde de arriba */
    const DESAPARECE = 160;  /* el botón volvió a bajar más de 160 px */
    let pasado = false;
    let pendiente = false;

    const observado = () => {
      const aviso = card.querySelector(".rc-aviso");
      return aviso && !aviso.hidden ? aviso : cta;
    };

    const actualizar = () => {
      pendiente = false;
      const r = observado().getBoundingClientRect();
      if (r.height > 0) {
        if (!pasado && r.bottom < APARECE) {
          pasado = true;
        } else if (pasado && r.top > DESAPARECE) {
          pasado = false;
        }
      }
      const mostrar = celular.matches && pasado;
      if (barra.hidden === mostrar) {
        barra.hidden = !mostrar;
        document.body.classList.toggle("rc-barra-visible", mostrar);
      }
    };

    const pedir = () => {
      if (!pendiente) {
        pendiente = true;
        window.requestAnimationFrame(actualizar);
      }
    };

    alCambiar(card, pedir);
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    window.addEventListener("orientationchange", pedir);
    celular.addEventListener("change", pedir);
  }


  /* =======================================================
     2. VUELA AL CARRITO
     cart.js la llama al agregar un producto; abre el carrito
     cuando la foto llega al ícono. Sin animaciones si el
     teléfono las tiene desactivadas.
     ======================================================= */

  function iconoCarritoVisible() {
    return [...document.querySelectorAll("[data-cart-open]")]
      .find((boton) => {
        const r = boton.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
      });
  }

  window.rcVolarAlCarrito = function (card, listo) {
    let terminado = false;
    const terminar = () => {
      if (!terminado) {
        terminado = true;
        listo();
      }
    };

    try {
      const destino = iconoCarritoVisible();
      let origen = null;

      /* Si la foto de la ficha ya no se ve, sale desde la barra fija */
      if (barra && !barra.hidden) {
        origen = barra.querySelector(".rc-barra-foto");
      }
      if (!origen) {
        origen = fotoPrincipal(card);
      }

      const r = origen && origen.getBoundingClientRect();
      const visible = r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;

      if (movimientoReducido.matches || !destino || !visible ||
          typeof document.body.animate !== "function") {
        terminar();
        return;
      }

      const d = destino.getBoundingClientRect();
      const lado = Math.min(r.width, r.height, 220);
      const vuelo = crear("img", "rc-vuelo");
      vuelo.src = origen.currentSrc || origen.src;
      vuelo.alt = "";
      vuelo.style.width = lado + "px";
      vuelo.style.height = lado + "px";
      vuelo.style.left = (r.left + r.width / 2 - lado / 2) + "px";
      vuelo.style.top = (r.top + r.height / 2 - lado / 2) + "px";
      document.body.appendChild(vuelo);

      const dx = d.left + d.width / 2 - (r.left + r.width / 2);
      const dy = d.top + d.height / 2 - (r.top + r.height / 2);
      const fin = 28 / lado;

      const animacion = vuelo.animate([
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        { transform: "translate(" + dx * 0.45 + "px, " + (dy * 0.45 - 60) + "px) scale(" + (fin + (1 - fin) * 0.45) + ")", opacity: 1, offset: 0.55 },
        { transform: "translate(" + dx + "px, " + dy + "px) scale(" + fin + ")", opacity: 0.35 }
      ], { duration: 650, easing: "cubic-bezier(0.45, 0, 0.55, 1)" });

      const aterrizar = () => {
        vuelo.remove();
        destino.classList.remove("rc-carrito-salta");
        void destino.offsetWidth;
        destino.classList.add("rc-carrito-salta");
        window.setTimeout(terminar, 180);
      };

      animacion.onfinish = aterrizar;
      animacion.oncancel = aterrizar;
      /* Por si el navegador no termina la animación */
      window.setTimeout(() => {
        vuelo.remove();
        terminar();
      }, 1200);
    } catch (error) {
      terminar();
    }
  };


  /* =======================================================
     8. EL BOTÓN AYUDA NO TAPA EL BOTÓN DE COMPRA
     Si la píldora "Ayuda" queda encima de un botón de compra,
     se achica a solo el ícono; si aun así lo tapa, se aparta
     hasta que el botón de compra sale de esa esquina.
     ======================================================= */

  function prepararAyuda() {
    const ayuda = document.getElementById("rc-ayuda-boton");
    if (!ayuda) {
      return;
    }

    const COMPRA = ".product-cta, .add-to-cart, .rc-barra-boton";
    const MARGEN = 6;
    let anchoCompleto = 0;
    let pendiente = false;

    const choca = (rect, botones) => botones.some((b) =>
      rect.left - MARGEN < b.right && rect.right + MARGEN > b.left &&
      rect.top - MARGEN < b.bottom && rect.bottom + MARGEN > b.top);

    const revisar = () => {
      pendiente = false;
      const abierto = ayuda.getAttribute("aria-expanded") === "true";
      const actual = ayuda.getBoundingClientRect();

      if (ayuda.hidden || actual.width === 0 || abierto) {
        ayuda.classList.remove("rc-ayuda-chica", "rc-ayuda-apartada");
        return;
      }

      if (!ayuda.classList.contains("rc-ayuda-chica") &&
          !ayuda.classList.contains("rc-ayuda-apartada")) {
        anchoCompleto = actual.width;
      }

      const alto = window.innerHeight;
      const botones = [...document.querySelectorAll(COMPRA)]
        .filter((b) => !b.closest("[hidden]"))
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.bottom > 0 && r.top < alto);

      const completo = {
        left: actual.right - (anchoCompleto || actual.width),
        right: actual.right, top: actual.top, bottom: actual.bottom
      };
      const chico = {
        left: actual.right - actual.height,
        right: actual.right, top: actual.top, bottom: actual.bottom
      };

      const tapaCompleto = choca(completo, botones);
      const tapaChico = tapaCompleto && choca(chico, botones);

      ayuda.classList.toggle("rc-ayuda-chica", tapaCompleto && !tapaChico);
      ayuda.classList.toggle("rc-ayuda-apartada", tapaChico);
    };

    const pedir = () => {
      if (!pendiente) {
        pendiente = true;
        window.requestAnimationFrame(revisar);
      }
    };

    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    window.addEventListener("rumbo:inventory-ready", pedir);
    new MutationObserver(pedir).observe(ayuda, {
      attributes: true, attributeFilter: ["hidden", "aria-expanded"]
    });
    new MutationObserver(pedir).observe(document.body, {
      attributes: true, attributeFilter: ["class"]
    });
    pedir();
  }


  /* -------------------------------------------------------
     INICIO
     ------------------------------------------------------- */

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-product-sku]").forEach((card) => {
      prepararAviso(card);
      prepararMiniaturas(card);
      if (card.classList.contains("catalog-card")) {
        prepararFavorito(card);
      }
    });

    const ficha = document.querySelector(".producto-card");
    if (ficha) {
      prepararZoom(ficha);
      prepararEntrega(ficha);
      prepararBarra(ficha);
    }

    pintarFavoritos();
    prepararAyuda();

    document.addEventListener("animationend", (event) => {
      if (event.target.classList &&
          event.target.classList.contains("rc-carrito-salta")) {
        event.target.classList.remove("rc-carrito-salta");
      }
    });
  });

})();
