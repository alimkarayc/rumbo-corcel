"use strict";

/* Desplazamiento suave, salvo que el teléfono pida menos movimiento. */
function rcDesplazamiento() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
}

document.addEventListener("DOMContentLoaded", () => {

  /* =======================================================
     EFECTO DE PROFUNDIDAD DE LA PORTADA
     ======================================================= */

  const hero = document.querySelector(".hero-section");

  if (hero) {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    let animationFrame = null;

    const updateHeroEffect = () => {
      animationFrame = null;

      if (reducedMotion.matches) {
        hero.style.setProperty("--hero-progress", "0");
        return;
      }

      const rect = hero.getBoundingClientRect();
      const travelled = Math.max(0, -rect.top);

      const progress = Math.min(
        1,
        travelled / (rect.height * 0.82)
      );

      hero.style.setProperty(
        "--hero-progress",
        progress.toFixed(3)
      );
    };

    const requestHeroUpdate = () => {
      if (animationFrame !== null) {
        return;
      }

      animationFrame = window.requestAnimationFrame(
        updateHeroEffect
      );
    };

    window.addEventListener(
      "scroll",
      requestHeroUpdate,
      { passive: true }
    );

    window.addEventListener(
      "resize",
      requestHeroUpdate
    );

    if (typeof reducedMotion.addEventListener === "function") {
      reducedMotion.addEventListener(
        "change",
        requestHeroUpdate
      );
    }

    updateHeroEffect();
  }


  /* =======================================================
     CARRUSELES
     ======================================================= */

  document
    .querySelectorAll("[data-carousel]")
    .forEach((carousel) => {

      const track = carousel.querySelector(".product-track");
      const previousButton = carousel.querySelector(
        ".carousel-arrow-left"
      );
      const nextButton = carousel.querySelector(
        ".carousel-arrow-right"
      );

      if (!track || !previousButton || !nextButton) {
        return;
      }

      const getScrollDistance = () => {
        const firstCard = track.querySelector(".featured-card");

        if (!firstCard) {
          return track.clientWidth * 0.85;
        }

        const styles = window.getComputedStyle(track);
        const gap = Number.parseFloat(styles.columnGap) || 24;

        return firstCard.getBoundingClientRect().width + gap;
      };

      previousButton.addEventListener("click", () => {
        track.scrollBy({
          left: -getScrollDistance(),
          behavior: rcDesplazamiento()
        });
      });

      nextButton.addEventListener("click", () => {
        track.scrollBy({
          left: getScrollDistance(),
          behavior: rcDesplazamiento()
        });
      });

    });


  /* Puntos bajo el carrusel: en el celular se ve una tarjeta
     entera a la vez y los puntos avisan que hay más al lado.
     En pantallas grandes quedan ocultos (ahí están las flechas). */

  document
    .querySelectorAll("[data-carousel]")
    .forEach((carousel) => {

      const track = carousel.querySelector(".product-track");
      const cards = track
        ? Array.from(track.querySelectorAll(".featured-card"))
        : [];

      if (cards.length < 2) {
        return;
      }

      const dots = document.createElement("div");
      dots.className = "carousel-puntos";

      const buttons = cards.map((card, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute(
          "aria-label",
          `Ver producto ${index + 1} de ${cards.length}`
        );
        button.addEventListener("click", () => {
          track.scrollTo({
            left: card.offsetLeft - track.offsetLeft,
            behavior: rcDesplazamiento()
          });
        });
        dots.appendChild(button);
        return button;
      });

      let current = -1;

      const markCurrent = () => {
        const middle = track.scrollLeft + track.clientWidth / 2;
        let closest = 0;
        let distance = Infinity;

        cards.forEach((card, index) => {
          const center =
            card.offsetLeft - track.offsetLeft + card.offsetWidth / 2;
          const gap = Math.abs(center - middle);

          if (gap < distance) {
            distance = gap;
            closest = index;
          }
        });

        if (closest === current) {
          return;
        }

        current = closest;
        buttons.forEach((button, index) => {
          button.setAttribute(
            "aria-current",
            index === closest ? "true" : "false"
          );
        });
      };

      let frame = 0;
      track.addEventListener(
        "scroll",
        () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(markCurrent);
        },
        { passive: true }
      );
      window.addEventListener("resize", markCurrent);

      track.after(dots);
      markCurrent();
    });


  /* =======================================================
     IMÁGENES FALTANTES
     ======================================================= */

  document
    .querySelectorAll(".featured-media img, .catalog-media img")
    .forEach((image) => {

      const markAsMissing = () => {
        const container = image.closest(
          ".featured-media, .catalog-media"
        );

        if (container) {
          container.classList.add("missing");
        }
      };

      image.addEventListener(
        "error",
        markAsMissing,
        { once: true }
      );

      if (
        image.complete &&
        image.naturalWidth === 0
      ) {
        markAsMissing();
      }

    });


  /* =======================================================
     FILTROS DEL CATÁLOGO
     ======================================================= */

  const filterButtons = document.querySelectorAll(
    "[data-filter]"
  );

  const catalogCards = document.querySelectorAll(
    ".catalog-card[data-category]"
  );

  filterButtons.forEach((button) => {

    button.addEventListener("click", () => {

      const selectedCategory = button.dataset.filter;

      filterButtons.forEach((currentButton) => {
        currentButton.classList.remove("is-active");
      });

      button.classList.add("is-active");

      if (button.dataset.filter === "precio") {
        const grid = document.querySelector(".catalog-grid");
        if (grid) {
          const top = grid.getBoundingClientRect().top + window.scrollY - 140;
          window.scrollTo({ top: top, behavior: rcDesplazamiento() });
        }
      }

      /* Filtro por presupuesto (regalos): usa el precio visible,
         que ya viene actualizado desde la Sheet */
      const isBudget = selectedCategory === "precio";
      const isFavoritos = selectedCategory === "favoritos";
      const minPrice = Number(button.dataset.precioMin || 0);
      const maxPrice = button.dataset.precioMax
        ? Number(button.dataset.precioMax)
        : Infinity;

      catalogCards.forEach((card) => {

        let shouldShow =
          selectedCategory === "all" ||
          card.dataset.category === selectedCategory;

        /* Favoritos: los productos marcados con el corazón (mejoras.js) */
        if (isFavoritos) {
          shouldShow = typeof window.rcEsFavorito === "function" &&
            window.rcEsFavorito(card);
        }

        if (isBudget) {
          const priceEl = card.querySelector(".catalog-price");
          const price = Number(
            (priceEl ? priceEl.textContent : "").replace(/\D/g, "")
          );
          shouldShow =
            price > 0 &&
            price >= minPrice &&
            price < maxPrice;
        }

        card.classList.toggle(
          "is-hidden",
          !shouldShow
        );

      });

      /* Títulos de categoría: solo con "Todos" o con su propia categoría */
      document
        .querySelectorAll("[data-categoria-titulo]")
        .forEach((titulo) => {
          const mostrar =
            !isBudget &&
            !isFavoritos &&
            (selectedCategory === "all" ||
              titulo.dataset.categoriaTitulo === selectedCategory);
          titulo.classList.toggle("is-hidden", !mostrar);
        });

    });

  });

});


/* =========================================================
   INVENTARIO EN VIVO — GOOGLE SHEETS + APPS SCRIPT
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {


  const INVENTORY_API_URL =
    "https://still-flower-9194rumbo-corcel-inventario.rumbocorcel.workers.dev/productos";


  /* -------------------------------------------------------
     FORMATO DE PRECIOS CHILENOS
     ------------------------------------------------------- */

  const formatCLP = new Intl.NumberFormat(
    "es-CL",
    {
      style: "currency",
      currency: "CLP",
      maximumFractionDigits: 0
    }
  );


  /* -------------------------------------------------------
     CONSULTA JSONP
     ------------------------------------------------------- */

async function loadInventory(timeoutMs = 12000) {
  if (
    !INVENTORY_API_URL ||
    INVENTORY_API_URL.includes(
      "PEGA_AQUI"
    )
  ) {
    throw new Error(
      "Falta configurar INVENTORY_API_URL."
    );
  }

  const controller =
    new AbortController();

  const timeout =
    window.setTimeout(
      () => {
        controller.abort();
      },
      timeoutMs
    );

  try {

    const response =
      await fetch(
        INVENTORY_API_URL,
        {
          method: "GET",
          mode: "cors",
          cache: "no-store",
          credentials: "omit",
          signal: controller.signal,

          headers: {
            Accept: "application/json"
          }
        }
      );

    if (!response.ok) {
      throw new Error(
        `El Worker respondió HTTP ${response.status}.`
      );
    }

    const data =
      await response.json();

    if (
      !data ||
      data.ok !== true ||
      !Array.isArray(data.productos)
    ) {
      throw new Error(
        data?.detalle ||
        data?.error ||
        "El Worker entregó una respuesta inválida."
      );
    }

    return data;
  } catch (error) {
    if (
      error?.name ===
      "AbortError"
    ) {
      throw new Error(
        "La consulta del inventario excedió el plazo."
      );
    }

    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

  /* -------------------------------------------------------
     CREAR INDICADOR DE STOCK
     ------------------------------------------------------- */

  function getOrCreateStockStatus(card) {
    const existingStatus = card.querySelector(
      "[data-stock-status]"
    );

    if (existingStatus) {
      return existingStatus;
    }

    const status = document.createElement("p");

    status.className =
      "stock-status is-loading";

    status.dataset.stockStatus = "";

    status.setAttribute(
      "aria-live",
      "polite"
    );

    status.textContent =
      "Consultando disponibilidad…";

    const price = card.querySelector(
      ".featured-price, .catalog-price"
    );

    const action = card.querySelector(
      ".product-cta"
    );

    const referenceElement =
      price || action;

    if (referenceElement) {
      referenceElement.insertAdjacentElement(
        "beforebegin",
        status
      );
    } else {
      card.appendChild(status);
    }

    return status;
  }


  /* -------------------------------------------------------
     MODIFICAR BOTÓN SEGÚN EL STOCK
     ------------------------------------------------------- */

  function enableAction(action) {
  if (!action) {
    return;
  }

  if (
    action.getAttribute("href") &&
    !action.dataset.originalHref
  ) {
    action.dataset.originalHref =
      action.getAttribute("href");
  }

  action.removeAttribute("href");

  action.classList.remove(
    "is-disabled"
  );

  action.classList.add(
    "add-to-cart"
  );

  action.removeAttribute(
    "aria-disabled"
  );

  action.setAttribute(
    "role",
    "button"
  );

  action.setAttribute(
    "tabindex",
    "0"
  );

  action.textContent =
    "Agregar al carrito";
}


  function disableAction(action) {
  if (!action) {
    return;
  }

  if (
    action.getAttribute("href") &&
    !action.dataset.originalHref
  ) {
    action.dataset.originalHref =
      action.getAttribute("href");
  }

  action.removeAttribute("href");

  action.classList.remove(
    "add-to-cart"
  );

  action.classList.add(
    "is-disabled"
  );

  action.setAttribute(
    "role",
    "button"
  );

  action.setAttribute(
    "aria-disabled",
    "true"
  );

  action.setAttribute(
    "tabindex",
    "-1"
  );

  action.textContent =
    "Sin stock";
}


  /* -------------------------------------------------------
     TEXTO DE DISPONIBILIDAD
     ------------------------------------------------------- */
function updateStockStatus(
  statusElement,
  available
) {
  statusElement.className =
    "stock-status";

  if (available <= 0) {
    statusElement.classList.add(
      "is-out"
    );

    statusElement.textContent =
      "Sin stock";

    return;
  }

  statusElement.classList.add(
    available <= 2
      ? "is-low"
      : "is-available"
  );

  statusElement.textContent =
    available === 1
      ? "1 unidad disponible"
      : `${available} unidades disponibles`;
}


  /* -------------------------------------------------------
     ACTUALIZAR UNA TARJETA
     ------------------------------------------------------- */

  function updateProductCard(
    card,
    product
  ) {
    const statusElement =
      getOrCreateStockStatus(card);

    const action = card.querySelector(
      ".product-cta"
    );

    const price = card.querySelector(
      ".featured-price, .catalog-price"
    );

    if (!product) {
  statusElement.className =
    "stock-status is-error";

  statusElement.textContent =
    "Disponibilidad no encontrada";

  disableAction(action);

  /*
   * Evita conservar información
   * de una variante anterior.
   */
  card.dataset.liveStock = "0";
  card.dataset.livePrice = "0";
  card.dataset.productName = "";

  return;
}

    const available = Math.max(
      0,
      Number(product.disponible) || 0
    );

    updateStockStatus(
      statusElement,
      available
    );

    /*
     * El precio visible también se sincroniza
     * con Google Sheets.
     */

    if (price && Number(product.precio) > 0) {
      price.textContent =
        formatCLP.format(
          Number(product.precio)
        );
    }

    /*
     * Oferta: el "Antes" y la etiqueta solo se muestran
     * cuando la planilla ya trae un precio menor al de referencia.
     * Si el precio de la planilla no cambió, no se muestra nada.
     */
    const antesEl = card.querySelector("[data-antes]");
    if (antesEl) {
      const antes = Number(antesEl.dataset.antes) || 0;
      const actual = Number(product.precio) || 0;
      const hayRebaja = actual > 0 && antes > actual;
      antesEl.textContent = hayRebaja
        ? "Antes " + formatCLP.format(antes)
        : "";
      card.querySelectorAll("[data-oferta]").forEach((el) => {
        el.hidden = !hayRebaja;
      });
    }

    if (available > 0) {
      enableAction(action);
    } else {
      disableAction(action);

      /* Agotado con texto propio (ej. "Agotada") */
      if (card.dataset.agotado) {
        statusElement.textContent = card.dataset.agotado;
        if (action) {
          action.textContent = card.dataset.agotado;
        }
      }
    }

    /* Enlace a alternativas: solo visible si está agotado */
    const alternativa = card.querySelector("[data-alternativa]");
    if (alternativa) {
      alternativa.hidden = available > 0;
    }

    card.dataset.liveStock =
      String(available);

    card.dataset.livePrice =
      String(product.precio || 0);

    /* El inventario trae el nombre en "producto" (columna Producto de
       la planilla, con la variante, ej. "· bombillón curvo"). Si no
       viene, se deja el nombre que ya tenía la tarjeta. */
    card.dataset.productName =
      product.producto ||
      product.product ||
      card.dataset.productNameBase ||
      "";
  }


  /* -------------------------------------------------------
     MOSTRAR ERROR GENERAL
     ------------------------------------------------------- */

  function showInventoryError() {
    document
      .querySelectorAll(
        "[data-product-sku]"
      )
      .forEach((card) => {

        const statusElement =
          getOrCreateStockStatus(card);

        statusElement.className =
          "stock-status is-error";

        statusElement.textContent =
          "Stock por confirmar";

      });
  }


  /* -------------------------------------------------------
     CACHÉ LOCAL DEL INVENTARIO (dic-2026)
     Muestra al tiro el último stock conocido mientras llega
     el dato fresco. El checkout igual valida el stock real
     antes de reservar.
     ------------------------------------------------------- */

  const INVENTORY_CACHE_KEY = "rumboInventarioV1";
  const INVENTORY_CACHE_MAX_MS = 12 * 60 * 60 * 1000;

  function readInventoryCache() {
    try {
      const raw = window.localStorage.getItem(INVENTORY_CACHE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (
        !data ||
        !Array.isArray(data.productos) ||
        Date.now() - Number(data.guardado || 0) > INVENTORY_CACHE_MAX_MS
      ) {
        return null;
      }
      return data.productos;
    } catch (error) {
      return null;
    }
  }

  function saveInventoryCache(productos) {
    try {
      window.localStorage.setItem(
        INVENTORY_CACHE_KEY,
        JSON.stringify({ guardado: Date.now(), productos })
      );
    } catch (error) {
      /* Sin espacio o modo privado: no pasa nada */
    }
  }

  function applyInventory(productos, productCards, fresco = false) {

    window.RUMBO_INVENTORY = productos;
    /* El carrito solo saca productos sin stock con datos recién pedidos,
       no con el inventario guardado en el teléfono. */
    window.RUMBO_INVENTORY_FRESCO = fresco === true;

    const productsBySku = new Map(
      productos.map((product) => [
        String(product.sku).trim().toUpperCase(),
        product
      ])
    );

    window.RUMBO_PRODUCT_INDEX = productsBySku;

    window.RUMBO_SELECT_PRODUCT_SKU = function (card, sku) {
      const normalizedSku = String(sku || "").trim().toUpperCase();
      card.dataset.productSku = normalizedSku;
      updateProductCard(card, productsBySku.get(normalizedSku));
    };

    productCards.forEach((card) => {
      const sku = String(card.dataset.productSku || "")
        .trim()
        .toUpperCase();
      updateProductCard(card, productsBySku.get(sku));
    });

    window.dispatchEvent(
      new CustomEvent("rumbo:inventory-ready", { detail: productos })
    );
  }


  /* -------------------------------------------------------
     INICIAR CONSULTA
     ------------------------------------------------------- */

  async function initializeInventory() {
    const productCards = [
      ...document.querySelectorAll(
        "[data-product-sku]"
      )
    ];

    if (productCards.length === 0) {
      return;
    }

    productCards.forEach((card) => {
      getOrCreateStockStatus(card);
      /* Nombre escrito en la página (data-product-name), por si el
         inventario no lo trae: así nunca queda vacío. */
      if (card.dataset.productName && !card.dataset.productNameBase) {
        card.dataset.productNameBase = card.dataset.productName;
      }
    });

    /* 1. Último stock conocido, al instante */
    const cached = readInventoryCache();
    if (cached) {
      applyInventory(cached, productCards);
    }

    /* 2. Stock fresco: un intento de 12 s y un reintento de 20 s */
    const attempts = [12000, 20000];
    let lastError = null;

    for (const timeoutMs of attempts) {
      try {
        const response = await loadInventory(timeoutMs);

        if (
          !response ||
          response.ok !== true ||
          !Array.isArray(response.productos)
        ) {
          throw new Error("La API respondió con un formato inválido.");
        }

        saveInventoryCache(response.productos);
        applyInventory(response.productos, productCards, true);

        console.info(
          `Inventario Rumbo Corcel cargado: ` +
          `${response.productos.length} productos.`
        );
        return;

      } catch (error) {
        lastError = error;
        console.warn("Reintentando inventario:", error);
      }
    }

    console.error("Error consultando inventario:", lastError);

    /* Si ya mostramos el último stock conocido, se mantiene */
    if (!cached) {
      showInventoryError();
    }
  }


  initializeInventory();

});

/* =========================================================
   CARRUSEL PRINCIPAL Y GALERÍAS DE NOVEDADES
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {

  const homeCarousel = document.querySelector("[data-home-carousel]");

  if (homeCarousel) {
    const track = homeCarousel.querySelector("[data-home-carousel-track]");
    const slides = [...homeCarousel.querySelectorAll("[data-home-slide]")];
    const dots = [...homeCarousel.querySelectorAll("[data-home-dot]")];
    const previousButton = homeCarousel.querySelector(".home-carousel-prev");
    const nextButton = homeCarousel.querySelector(".home-carousel-next");
    const currentLabel = homeCarousel.querySelector("[data-home-current]");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let currentIndex = 0;
    let autoPlayTimer = null;
    let touchStartX = 0;
    let touchStartY = 0;

    const requestedSlide = Number.parseInt(
      new URLSearchParams(window.location.search).get("slide"),
      10
    );

    if (Number.isInteger(requestedSlide) && requestedSlide >= 0 && requestedSlide < slides.length) {
      currentIndex = requestedSlide;

      const cleanUrl = `${window.location.pathname}${window.location.hash || "#inicio"}`;
      window.history.replaceState({}, "", cleanUrl);
    }

    const updateCarousel = (index, { userInitiated = false } = {}) => {
      currentIndex = (index + slides.length) % slides.length;
      track.style.transform = `translateX(-${currentIndex * 100}%)`;

      slides.forEach((slide, slideIndex) => {
        const isActive = slideIndex === currentIndex;
        slide.setAttribute("aria-hidden", String(!isActive));
        slide.toggleAttribute("inert", !isActive);
      });

      dots.forEach((dot, dotIndex) => {
        if (dotIndex === currentIndex) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });

      if (currentLabel) {
        currentLabel.textContent = String(currentIndex + 1).padStart(2, "0");
      }

      sessionStorage.setItem("rumboHomeCarouselIndex", String(currentIndex));

      if (userInitiated) {
        restartAutoPlay();
      }
    };

    const stopAutoPlay = () => {
      if (autoPlayTimer !== null) {
        window.clearInterval(autoPlayTimer);
        autoPlayTimer = null;
      }
    };

    const startAutoPlay = () => {
      stopAutoPlay();

      if (reducedMotion.matches || document.hidden) {
        return;
      }

      autoPlayTimer = window.setInterval(() => {
        updateCarousel(currentIndex + 1);
      }, 9000);
    };

    const restartAutoPlay = () => {
      stopAutoPlay();
      startAutoPlay();
    };

    previousButton?.addEventListener("click", () => {
      updateCarousel(currentIndex - 1, { userInitiated: true });
    });

    nextButton?.addEventListener("click", () => {
      updateCarousel(currentIndex + 1, { userInitiated: true });
    });

    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        updateCarousel(Number(dot.dataset.homeDot), { userInitiated: true });
      });
    });

    homeCarousel.addEventListener("mouseenter", stopAutoPlay);
    homeCarousel.addEventListener("mouseleave", startAutoPlay);
    homeCarousel.addEventListener("focusin", stopAutoPlay);
    homeCarousel.addEventListener("focusout", startAutoPlay);

    homeCarousel.addEventListener("touchstart", (event) => {
      const touch = event.changedTouches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      stopAutoPlay();
    }, { passive: true });

    homeCarousel.addEventListener("touchend", (event) => {
      const touch = event.changedTouches[0];
      const deltaX = touch.clientX - touchStartX;
      const deltaY = touch.clientY - touchStartY;

      if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY)) {
        updateCarousel(
          deltaX < 0 ? currentIndex + 1 : currentIndex - 1,
          { userInitiated: true }
        );
      } else {
        startAutoPlay();
      }
    }, { passive: true });

    homeCarousel.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        updateCarousel(currentIndex - 1, { userInitiated: true });
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        updateCarousel(currentIndex + 1, { userInitiated: true });
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAutoPlay();
      } else {
        startAutoPlay();
      }
    });

    if (typeof reducedMotion.addEventListener === "function") {
      reducedMotion.addEventListener("change", startAutoPlay);
    }

    updateCarousel(currentIndex);
    startAutoPlay();
  }

  /* Novedades: medición al abrir (fuera del carrusel desde el rediseño de dic-2026) */
  document.querySelectorAll("[data-novedad-open]").forEach((link) => {
    link.addEventListener("click", () => {
      const index = Number(link.dataset.homeSlideIndex);
      if (Number.isInteger(index)) {
        sessionStorage.setItem("rumboHomeCarouselIndex", String(index));
      }

      if (typeof window.gtag === "function") {
        window.gtag("event", "abrir_novedad", {
          novedad: link.getAttribute("href") || "",
          slide: index
        });
      }
    });
  });



  document.querySelectorAll("[data-story-gallery]").forEach((gallery) => {
    const track = gallery.querySelector("[data-story-track]");
    const slides = [...gallery.querySelectorAll("[data-story-slide]")];
    const previousButton = gallery.querySelector(".story-gallery-prev");
    const nextButton = gallery.querySelector(".story-gallery-next");
    const dots = [...gallery.querySelectorAll("[data-story-dot]")];
    const currentLabel = gallery.querySelector("[data-story-current]");

    if (!track || slides.length === 0) {
      return;
    }

    let currentIndex = 0;
    let touchStartX = 0;
    let touchStartY = 0;

    const updateGallery = (index) => {
      currentIndex = (index + slides.length) % slides.length;
      track.style.transform = `translateX(-${currentIndex * 100}%)`;

      slides.forEach((slide, slideIndex) => {
        slide.setAttribute("aria-hidden", String(slideIndex !== currentIndex));
      });

      dots.forEach((dot, dotIndex) => {
        if (dotIndex === currentIndex) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });

      if (currentLabel) {
        currentLabel.textContent = String(currentIndex + 1).padStart(2, "0");
      }
    };

    previousButton?.addEventListener("click", () => updateGallery(currentIndex - 1));
    nextButton?.addEventListener("click", () => updateGallery(currentIndex + 1));

    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        updateGallery(Number(dot.dataset.storyDot));
      });
    });

    gallery.addEventListener("touchstart", (event) => {
      const touch = event.changedTouches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
    }, { passive: true });

    gallery.addEventListener("touchend", (event) => {
      const touch = event.changedTouches[0];
      const deltaX = touch.clientX - touchStartX;
      const deltaY = touch.clientY - touchStartY;

      if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY)) {
        updateGallery(deltaX < 0 ? currentIndex + 1 : currentIndex - 1);
      }
    }, { passive: true });

    gallery.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        updateGallery(currentIndex - 1);
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        updateGallery(currentIndex + 1);
      }
    });

    updateGallery(0);
  });
});



/* =========================================================
   PREGUNTA POR WHATSAPP EN CADA PRODUCTO (dic-2026)
   El número está en un solo lugar: WHATSAPP_NUMERO.
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {

  const WHATSAPP_NUMERO = "56920861795";

  const cards = document.querySelectorAll(
    ".catalog-card[data-product-sku]"
  );

  cards.forEach((card) => {

    const body =
      card.querySelector(".catalog-body") || card;

    if (body.querySelector(".product-ask")) {
      return;
    }

    const link = document.createElement("a");
    link.className = "product-ask";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.innerHTML =
      '¿Dudas? Escríbenos<span class="product-ask-largo"> por WhatsApp</span>';

    /* Nombre con la variante elegida en este momento. Primero el de
       la planilla para el SKU actual (ej. "Kit Imperial Croco Negro ·
       bombillón curvo"); si no está, el título más la opción elegida. */
    const nombreActual = () => {
      const sku = String(card.dataset.productSku || "").trim().toUpperCase();
      const desdePlanilla =
        window.RUMBO_PRODUCT_INDEX &&
        window.RUMBO_PRODUCT_INDEX.get(sku);
      const nombrePlanilla = String(
        (desdePlanilla && (desdePlanilla.producto || desdePlanilla.product)) ||
        card.dataset.productName ||
        ""
      ).trim();

      const select = card.querySelector("[data-variant-select]");
      const opcion = select && select.selectedOptions[0];
      const activeVariant = card.querySelector(
        "[data-variant-option].is-active"
      );

      /* El nombre de la planilla ya trae la variante del SKU elegido */
      if (nombrePlanilla && (!opcion || nombrePlanilla.includes(" · "))) {
        return nombrePlanilla;
      }

      const title = card.querySelector("h1, h2, h3");
      let nombre = nombrePlanilla ||
        (title ? title.textContent.trim() : "un producto");

      if (opcion) {
        nombre += " · bombillón " +
          opcion.textContent
            .replace(/ \+\$[\d.]+/, "")
            .trim()
            .toLowerCase();
      } else if (activeVariant && !nombrePlanilla) {
        nombre += " (" + activeVariant.dataset.variantLabel + ")";
      }

      return nombre;
    };

    const buildHref = () => {
      const texto =
        "Hola, me interesa " + nombreActual() +
        " que vi en rumbocorcel.cl. ¿Me cuentas?";

      link.href =
        "https://wa.me/" + WHATSAPP_NUMERO +
        "?text=" + encodeURIComponent(texto);
    };

    buildHref();
    link.addEventListener("mousedown", buildHref);
    link.addEventListener("touchstart", buildHref, { passive: true });
    link.addEventListener("focus", buildHref);

    /* Al cambiar el bombillón o el color, el enlace queda listo al
       tiro (sin esperar el toque), también para copiarlo o compartirlo. */
    card.querySelectorAll("[data-variant-select]").forEach((select) => {
      select.addEventListener("change", buildHref);
    });
    new MutationObserver(buildHref).observe(card, {
      attributes: true,
      attributeFilter: ["data-product-sku", "data-product-name"]
    });
    window.addEventListener("rumbo:inventory-ready", buildHref);

    body.appendChild(link);
  });

  /* Packs: si la opción del bombillón trae data-image, la foto de la
     tarjeta cambia con ella. Sin data-image (o si la foto no carga),
     se queda la foto actual. */
  document.querySelectorAll("[data-variant-select]").forEach((select) => {
    const card = select.closest(".catalog-card");
    const foto = card && card.querySelector(".catalog-media img");
    if (!foto) { return; }
    const original = foto.getAttribute("src");

    select.addEventListener("change", () => {
      const opcion = select.selectedOptions[0];
      const destino = (opcion && opcion.dataset.image) || original;
      if (!destino || foto.getAttribute("src") === destino) { return; }

      const prueba = new Image();
      prueba.onload = () => { foto.src = destino; };
      prueba.src = destino;
    });
  });

});
