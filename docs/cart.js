"use strict";

/* =========================================================
   CAPAS (carrito, checkout): una sola forma de abrirlas.
   Bloquea el desplazamiento del fondo, lleva el foco adentro,
   lo mantiene adentro con Tab y lo devuelve al cerrar.
   Escape lo maneja cada capa, pero solo la de más arriba.
   ========================================================= */
window.rcCapa = window.rcCapa || (() => {
  const pila = [];
  const ENFOCABLES =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
    'select:not([disabled]), textarea:not([disabled]), summary, iframe, ' +
    '[tabindex]:not([tabindex="-1"])';

  const visibles = (capa) =>
    [...capa.querySelectorAll(ENFOCABLES)].filter(
      (el) =>
        !el.closest("[hidden], [inert]") &&
        (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0)
    );

  document.addEventListener("keydown", (event) => {
    const arriba = pila[pila.length - 1];
    if (event.key !== "Tab" || !arriba) {
      return;
    }
    const lista = visibles(arriba.capa);
    if (!lista.length) {
      event.preventDefault();
      arriba.capa.focus({ preventScroll: true });
      return;
    }
    const primero = lista[0];
    const ultimo = lista[lista.length - 1];
    const activo = document.activeElement;
    const fuera = !arriba.capa.contains(activo);
    if (event.shiftKey && (activo === primero || activo === arriba.capa || fuera)) {
      event.preventDefault();
      ultimo.focus();
    } else if (!event.shiftKey && (activo === ultimo || fuera)) {
      event.preventDefault();
      primero.focus();
    }
  }, true);

  return {
    abrir(capa) {
      if (!capa || pila.some((c) => c.capa === capa)) {
        return;
      }
      const activo = document.activeElement;
      pila.push({
        capa,
        volverA: activo && activo !== document.body ? activo : null
      });
      document.documentElement.classList.add("rc-capa-abierta");
      if (!capa.hasAttribute("tabindex")) {
        capa.setAttribute("tabindex", "-1");
      }
      /* Al panel mismo, no a un campo: así no se abre el teclado del celular. */
      /* Reintenta unos cuadros: algunos paneles se hacen visibles con transición. */
      let intentos = 0;
      const enfocar = () => {
        if (!pila.length || pila[pila.length - 1].capa !== capa) {
          return;
        }
        if (!capa.contains(document.activeElement)) {
          capa.focus({ preventScroll: true });
        }
        if (!capa.contains(document.activeElement) && intentos++ < 20) {
          window.requestAnimationFrame(enfocar);
        }
      };
      window.requestAnimationFrame(enfocar);
    },
    cerrar(capa) {
      const i = pila.findIndex((c) => c.capa === capa);
      if (i === -1) {
        return;
      }
      const [{ volverA }] = pila.splice(i, 1);
      if (!pila.length) {
        document.documentElement.classList.remove("rc-capa-abierta");
      }
      if (volverA && volverA.isConnected && volverA.offsetParent !== null) {
        volverA.focus({ preventScroll: true });
      } else if (pila.length) {
        pila[pila.length - 1].capa.focus({ preventScroll: true });
      }
    },
    arriba() {
      return pila.length ? pila[pila.length - 1].capa : null;
    }
  };
})();

/* "✓ Agregado" por 1 segundo en el botón que se tocó. Aguanta toques
   seguidos: el texto original se guarda una sola vez. */
window.rcMarcarAgregado = window.rcMarcarAgregado || function (boton) {
  if (!boton) {
    return;
  }
  if (!boton.classList.contains("rc-agregado")) {
    boton.dataset.rcTextoOriginal = boton.innerHTML;
    boton.style.minWidth = boton.getBoundingClientRect().width + "px";
    boton.innerHTML = "✓ Agregado";
  }
  boton.classList.remove("rc-agregado-pulso");
  void boton.offsetWidth;
  boton.classList.add("rc-agregado", "rc-agregado-pulso");
  window.clearTimeout(boton._rcAgregadoTimer);
  boton._rcAgregadoTimer = window.setTimeout(() => {
    /* Si el stock cambió el botón mientras tanto, se deja lo nuevo. */
    if (boton.innerHTML === "✓ Agregado" && boton.dataset.rcTextoOriginal) {
      boton.innerHTML = boton.dataset.rcTextoOriginal;
    }
    delete boton.dataset.rcTextoOriginal;
    boton.style.minWidth = "";
    boton.classList.remove("rc-agregado", "rc-agregado-pulso");
  }, 1000);
};

document.addEventListener(
  "DOMContentLoaded",
  () => {

    const CART_CONFIG = Object.freeze({
      storageKey: "rumboCorcelCartV2",
      whatsapp: "56920861795",
      currency: "CLP",
      locale: "es-CL"
    });

    let cart = loadCart();
    let inventory = new Map();

    createCartInterface();
    renderCart();

    if (
      Array.isArray(
        window.RUMBO_INVENTORY
      )
    ) {
      synchronizeInventory(
        window.RUMBO_INVENTORY,
        window.RUMBO_INVENTORY_FRESCO === true
      );
    }

    window.addEventListener(
      "rumbo:inventory-ready",
      (event) => {
        synchronizeInventory(
          event.detail,
          window.RUMBO_INVENTORY_FRESCO === true
        );
      }
    );

    /* Al volver con el botón Atrás (el iPhone guarda la página entera) o
       al comprar en otra pestaña, el carrito en memoria quedaba viejo y
       al tocar algo pisaba el guardado. Se vuelve a leer. */
    window.addEventListener(
      "pageshow",
      (event) => {
        if (event.persisted) {
          cart = loadCart();
          renderCart();
        }
      }
    );

    window.addEventListener(
      "storage",
      (event) => {
        if (
          event.key === CART_CONFIG.storageKey ||
          event.key === "rumboCorcelReservaV1"
        ) {
          cart = loadCart();
          renderCart();
        }
      }
    );

    /* checkout.js devuelve al carrito los productos de una reserva
       vencida: se vuelve a leer lo guardado. */
    window.addEventListener(
      "rumbo:carrito-recargar",
      () => {
        cart = loadCart();
        renderCart();
      }
    );


    /* =====================================================
       AGREGAR PRODUCTOS
       ===================================================== */

    document.addEventListener(
      "click",
      (event) => {

        const button =
          event.target.closest(
            ".add-to-cart"
          );

        if (!button) {
          return;
        }

        event.preventDefault();

        const card =
          button.closest(
            "[data-product-sku]"
          );

        if (!card) {
          return;
        }

        if (addProductFromCard(card)) {
          window.rcMarcarAgregado(button);
          window.dispatchEvent(
            new CustomEvent("rumbo:agregado", { detail: { boton: button } })
          );
        }
      }
    );


    document.addEventListener(
      "keydown",
      (event) => {

        const button =
          event.target.closest(
            ".add-to-cart"
          );

        if (!button) {
          return;
        }

        if (
          event.key !== "Enter" &&
          event.key !== " "
        ) {
          return;
        }

        event.preventDefault();
        button.click();
      }
    );


    /* =====================================================
       CREAR INTERFAZ
       ===================================================== */

    function createCartInterface() {
      createCartButton();

      document.body.insertAdjacentHTML(
        "beforeend",
        `
        <div
          class="cart-overlay"
          data-cart-overlay
          aria-hidden="true">
        </div>

        <aside
          class="cart-drawer"
          data-clarity-mask="true"
          data-cart-drawer
          aria-hidden="true"
          role="dialog"
          aria-modal="true"
          aria-label="Carrito de compras">

          <header class="cart-header">

            <div>
              <span class="cart-eyebrow">
                RUMBO CORCEL
              </span>

              <h2>Tu carrito</h2>
            </div>

            <button
              class="cart-close"
              type="button"
              data-cart-close
              aria-label="Cerrar carrito">
              ×
            </button>

          </header>

          <div
            class="cart-content"
            data-cart-content>
          </div>

          <footer class="cart-footer">

            <div class="cart-summary">

              <span>Subtotal</span>

              <strong data-cart-subtotal>
                $0
              </strong>

            </div>

            <p class="cart-shipping-note">
              Retiro en Rancagua sin costo.
              Delivery en Rancagua desde $2.000.
              Regiones: envío por pagar con Blue Express,
              gratis desde $60.000.
            </p>
            
            <div
  class="cart-personalization-notice"
  data-cart-personalization-notice
  hidden>
  <strong>Productos personalizados</strong>
  <p>
    Producto personalizado, <b>sin derecho a retracto</b>.
    La garantía legal se mantiene.
    <a href="/cambios-devoluciones.html">
      Ver Cambios y Devoluciones
    </a>
  </p>
</div>

            <button
              class="cart-checkout"
              type="button"
              data-cart-checkout>
              Continuar al pago
            </button>

            <button
              class="cart-clear"
              type="button"
              data-cart-clear>
              Vaciar carrito
            </button>

          </footer>

        </aside>

        <div
          class="cart-toast"
          data-cart-toast
          role="status"
          aria-live="polite">
        </div>
        `
      );

      document
        .querySelector(
          "[data-cart-overlay]"
        )
        ?.addEventListener(
          "click",
          closeCart
        );

      document
        .querySelector(
          "[data-cart-close]"
        )
        ?.addEventListener(
          "click",
          closeCart
        );

      document
        .querySelector(
          "[data-cart-clear]"
        )
        ?.addEventListener(
          "click",
          clearCart
        );

      document
        .querySelector(
          "[data-cart-content]"
        )
        ?.addEventListener(
          "click",
          handleCartAction
        );
        
      document
        .querySelector(
          "[data-cart-content]"
        )
        ?.addEventListener(
        "input",
          handlePersonalizationInput_
        );

      /* Teclados con texto predictivo (Android): se limpia al
         terminar de escribir la palabra para no duplicar letras. */
      document
        .querySelector(
          "[data-cart-content]"
        )
        ?.addEventListener(
          "compositionend",
          handlePersonalizationInput_
        );

      document.addEventListener(
        "keydown",
        (event) => {
          /* Solo si el carrito es la capa de arriba: con el checkout
             abierto encima, Escape cierra el checkout y nada más. */
          if (
            event.key === "Escape" &&
            document.body.classList.contains("cart-is-open") &&
            window.rcCapa.arriba() ===
              document.querySelector("[data-cart-drawer]")
          ) {
            closeCart();
          }
        }
      );
    }


    function createCartButton() {
      const rightNavbar =
        document.querySelector(
          ".navbar .navbar-nav.ms-auto"
        );

      const wrapper =
        document.createElement("li");

      wrapper.className =
        "nav-item cart-nav-item";

      wrapper.innerHTML = `
        <button
          class="cart-nav-button"
          type="button"
          data-cart-open
          aria-label="Abrir carrito">

          <i class="bi bi-cart3" aria-hidden="true"></i>

          <span
            class="cart-count"
            data-cart-count>
            0
          </span>

        </button>
      `;

      // En celular el menú se colapsa: el carrito sale del menú y queda
      // siempre visible en la barra, junto a la lupa.
      const navbarContainer =
        document.querySelector(".navbar .navbar-container");

      const mobileQuery =
        window.matchMedia("(max-width: 991.98px)");

      const placeCartButton = () => {
        if (mobileQuery.matches && navbarContainer) {
          wrapper.classList.add("cart-nav-mobile");

          const search =
            navbarContainer.querySelector("#quarto-search");

          /* El <li> va dentro de su propia lista (accesibilidad). */
          let lista = navbarContainer.querySelector(".cart-nav-mobile-lista");
          if (!lista) {
            lista = document.createElement("ul");
            lista.className = "cart-nav-mobile-lista";
          }
          lista.appendChild(wrapper);
          navbarContainer.insertBefore(
            lista,
            search || navbarContainer.querySelector(".navbar-toggler")
          );
        } else if (rightNavbar) {
          wrapper.classList.remove("cart-nav-mobile");
          rightNavbar.prepend(wrapper);
          const listaVacia = navbarContainer &&
            navbarContainer.querySelector(".cart-nav-mobile-lista");
          if (listaVacia) { listaVacia.remove(); }
        }
      };

      if (rightNavbar || navbarContainer) {
        placeCartButton();
        mobileQuery.addEventListener("change", placeCartButton);
      } else {
        wrapper.classList.add(
          "cart-nav-fallback"
        );

        document.body.appendChild(
          wrapper
        );
      }

      wrapper
        .querySelector(
          "[data-cart-open]"
        )
        ?.addEventListener(
          "click",
          openCart
        );
    }


    /* =====================================================
       LEER PRODUCTO DESDE LA TARJETA
       ===================================================== */

    function nombreDesdeInventario_(producto) {
      return String(
        producto?.producto ||
        producto?.product ||
        ""
      ).trim();
    }

    function addProductFromCard(card) {
      const sku = String(
        card.dataset.productSku || ""
      )
        .trim()
        .toUpperCase();
        
      const inventoryProduct =
        inventory.get(sku) || null;

      /* Nombre: primero el de la planilla para este SKU (trae la
         variante, ej. "Kit Imperial Croco Negro · bombillón curvo"),
         después el de la tarjeta y su título (h1 en las páginas de
         producto, h2/h3 en portada y catálogo). */
      const name =
        nombreDesdeInventario_(inventoryProduct) ||
        card.dataset.productName ||
        card.querySelector("h1, h2, h3")
          ?.textContent
          ?.trim() ||
        "Producto Rumbo Corcel";

      const price = Number(
        card.dataset.livePrice
      ) || readPriceFromCard(card);

      const stock = Math.max(
        0,
        Number(
          card.dataset.liveStock
        ) || 0
      );

      const image =
        card.querySelector("img")
          ?.getAttribute("src") || "";

      if (!sku) {
        showToast(
          "No se pudo identificar el producto."
        );

        return;
      }

      if (stock <= 0) {
        showToast(
          "Este producto está sin stock."
        );

        return;
      }

      const existingProduct =
        cart.find(
          (item) => item.sku === sku
        );

      if (existingProduct) {
        if (
          existingProduct.quantity >=
          stock
        ) {
          showToast(
            "Ya agregaste todas las unidades disponibles."
          );

          openCart();
          return;
        }

        existingProduct.quantity += 1;
        existingProduct.stock = stock;
        existingProduct.price = price;
        
        asegurarPersonalizaciones_(
          existingProduct
        );
      } else {
        const newItem = {
  sku,
  name,
  price,
  image,
  stock,
  quantity: 1,

  personalizacion:
    Boolean(
      inventoryProduct?.personalizacion
    ),

  minCaracteres:
    Math.max(
      0,
      Number(
        inventoryProduct?.minCaracteres
      ) || 0
    ),

  maxCaracteres:
    Number(
      inventoryProduct?.maxCaracteres
    ) > 0
      ? Number(
          inventoryProduct.maxCaracteres
        )
      : null,

  componentesPersonalizables:
    Array.isArray(
      inventoryProduct
        ?.componentesPersonalizables
    )
      ? inventoryProduct
          .componentesPersonalizables
      : [],

  esKitVirtual:
    Boolean(
      inventoryProduct?.esKitVirtual
    ),

  personalizaciones: []
};

asegurarPersonalizaciones_(newItem);

cart.push(newItem);
      }

      saveCart();
      renderCart();

      if (typeof window.rcMedir === "function") {
        window.rcMedir("agregar_carrito", {
          items: [{ sku, name, price, quantity: 1 }]
        });
      }

      showToast(
        `${name} agregado al carrito.`
      );

      /* La foto vuela al ícono del carrito (mejoras.js) y el carrito
         se abre al segundo, para que alcance a verse "✓ Agregado". */
      const inicio = Date.now();
      const abrirAlSegundo = () => {
        window.setTimeout(
          openCart,
          Math.max(0, 1000 - (Date.now() - inicio))
        );
      };
      if (typeof window.rcVolarAlCarrito === "function") {
        window.rcVolarAlCarrito(card, abrirAlSegundo);
      } else {
        abrirAlSegundo();
      }

      return true;
    }


    function readPriceFromCard(card) {
      const priceText =
        card.querySelector(
          ".featured-price, .catalog-price"
        )?.textContent || "";

      const numeric = priceText
        .replace(/[^\d]/g, "");

      return Number(numeric) || 0;
    }


    /* =====================================================
       SINCRONIZAR INVENTARIO
       ===================================================== */

    /* fresco = true solo con el inventario recién pedido. Con el guardado
       en el teléfono (puede tener horas) se actualizan nombres y precios,
       pero no se saca nada del carrito: ese stock puede estar viejo. */
    function synchronizeInventory(
      products,
      fresco = false
    ) {
      if (!Array.isArray(products)) {
        return;
      }

      inventory = new Map(
        products.map(
          (product) => [
            String(product.sku)
              .trim()
              .toUpperCase(),
            product
          ]
        )
      );

      let cartWasModified = false;

      cart = cart.filter(
        (item) => {

          const product =
            inventory.get(item.sku);

          if (!product) {
            /* Producto que ya no está en la tienda (por ejemplo, un color
               que se vendió y se sacó): no se puede reservar, así que se
               quita en vez de hacer fallar la compra completa. */
            if (fresco && products.length > 0) {
              cartWasModified = true;
              return false;
            }

            return true;
          }

          const available =
            Math.max(
              0,
              Number(
                product.disponible
              ) || 0
            );

          if (available <= 0) {
            if (!fresco) {
              return true;
            }

            cartWasModified = true;
            return false;
          }

          item.name =
            nombreDesdeInventario_(product) ||
            item.name;

          item.price =
            Number(product.precio) ||
            item.price;

          item.stock =
            available;
            
          item.personalizacion =
              Boolean(product.personalizacion);

          item.minCaracteres =
              Math.max(
                0,
                Number(product.minCaracteres) || 0
              );

          item.maxCaracteres =
              Number(product.maxCaracteres) > 0
                  ? Number(product.maxCaracteres)
                  : null;

          item.componentesPersonalizables =
            Array.isArray(
              product.componentesPersonalizables
            )
            ? product.componentesPersonalizables
          : [];

          item.esKitVirtual =
            Boolean(product.esKitVirtual);

            asegurarPersonalizaciones_(item);

          if (
            fresco &&
            item.quantity >
            available
          ) {
            item.quantity =
              available;

            cartWasModified = true;
          }

          return true;
        }
      );

      saveCart();
      renderCart();

      if (cartWasModified) {
        showToast(
          "El carrito fue actualizado según el stock disponible."
        );
      }
    }


    /* =====================================================
       ACCIONES DEL CARRITO
       ===================================================== */

    function handleCartAction(event) {
      const control =
        event.target.closest(
          "[data-cart-action]"
        );

      if (!control) {
        return;
      }

      const sku =
        control.dataset.sku;

      const action =
        control.dataset.cartAction;

      if (!sku) {
        return;
      }

      if (action === "increase") {
        increaseQuantity(sku);
      }

      if (action === "decrease") {
        decreaseQuantity(sku);
      }

      if (action === "remove") {
        removeProduct(sku);
      }
    }


    function increaseQuantity(sku) {
      const product =
        cart.find(
          (item) => item.sku === sku
        );

      if (!product) {
        return;
      }

      if (
        product.quantity >=
        product.stock
      ) {
        showToast(
          "No hay más unidades disponibles."
        );

        return;
      }

      product.quantity += 1;
      
      asegurarPersonalizaciones_(product);

      saveCart();
      renderCart();
    }


    function decreaseQuantity(sku) {
      const product =
        cart.find(
          (item) => item.sku === sku
        );

      if (!product) {
        return;
      }

      product.quantity -= 1;
      
      asegurarPersonalizaciones_(product);

      if (product.quantity <= 0) {
        removeProduct(sku);
        return;
      }

      saveCart();
      renderCart();
    }


    function removeProduct(sku) {
      cart = cart.filter(
        (item) => item.sku !== sku
      );

      saveCart();
      renderCart();
    }


    function clearCart() {
      if (cart.length === 0) {
        return;
      }

      cart = [];

      saveCart();
      renderCart();

      showToast(
        "El carrito quedó vacío."
      );
    }


function asegurarPersonalizaciones_(item) {
  if (!Array.isArray(item.personalizaciones)) {
    item.personalizaciones = [];
  }

  while (
    item.personalizaciones.length <
    item.quantity
  ) {
    item.personalizaciones.push({});
  }

  if (
    item.personalizaciones.length >
    item.quantity
  ) {
    item.personalizaciones =
      item.personalizaciones.slice(
        0,
        item.quantity
      );
  }
}


function obtenerCamposPersonalizacion_(item) {
  if (!item.personalizacion) {
    return [];
  }

  if (
    item.esKitVirtual &&
    Array.isArray(
      item.componentesPersonalizables
    ) &&
    item.componentesPersonalizables.length
  ) {
    return item.componentesPersonalizables;
  }

  return [
    {
      sku: item.sku,
      producto: item.name,
      cantidad: 1,
      minCaracteres:
        item.minCaracteres || 3,
      maxCaracteres:
        item.maxCaracteres || null
    }
  ];
}


function renderPersonalizacion_(item) {
  if (!item.personalizacion) {
    return "";
  }

  asegurarPersonalizaciones_(item);

  const campos =
    obtenerCamposPersonalizacion_(item);

  if (!campos.length) {
    return "";
  }

  return `
    <div class="cart-personalization">
      <strong class="cart-personalization-title">
        Personalización (opcional)
      </strong>

      <small class="cart-personalization-help">
        ${
          item.esKitVirtual &&
          campos.length > 1
            ? "Si quieres, escribe un nombre o iniciales para grabar en los productos de cuero que elijas. Puedes dejarlo en blanco."
            : "Si quieres, escribe un nombre o iniciales para grabarlo. Puedes dejarlo en blanco."
        }
      </small>

      ${Array.from(
        { length: item.quantity },
        (_, unidadIndex) => {
          const unidad =
            item.personalizaciones[
              unidadIndex
            ] || {};

          return `
            <div
              class="cart-personalization-unit">

              ${
                item.quantity > 1
                  ? `
                    <span
                      class="cart-personalization-unit-title">
                      Unidad ${unidadIndex + 1}
                    </span>
                  `
                  : ""
              }

              ${campos
                .map((campo) => {
                  const key =
                    String(campo.sku)
                      .trim()
                      .toUpperCase();

                  const valor =
                    String(
                      unidad[key] || ""
                    );

                  const min =
                    Math.max(
                      1,
                      Number(
                        campo.minCaracteres
                      ) || 3
                    );

                  const max =
                    Number(
                      campo.maxCaracteres
                    ) > 0
                      ? Number(
                          campo.maxCaracteres
                        )
                      : null;

                  return `
                    <label
                      class="cart-personalization-field">

                      <span>
                        ${escapeHtml(
                          campo.producto
                        )}
                      </span>

                      <input
                        type="text"
                        value="${escapeHtml(valor)}"
                        data-personalization-input
                        data-sku="${escapeHtml(
                          item.sku
                        )}"
                        data-unit="${unidadIndex}"
                        data-component="${escapeHtml(
                          key
                        )}"
                        data-min="${min}"
                        ${
                          max
                            ? `maxlength="${max}"`
                            : ""
                        }
                        placeholder="Ej.: CYL"
                        autocapitalize="characters"
                        autocorrect="off"
                        spellcheck="false"
                        autocomplete="off">

                      <small>
                        Si lo escribes: mínimo ${min} caracteres
                        · A-Z · 0-9
                        · sin Ñ, tildes ni símbolos
                        ${
                          max
                            ? ` · máximo ${max}`
                            : ""
                        }
                      </small>
                    </label>
                  `;
                })
                .join("")}
            </div>
          `;
        }
      ).join("")}
    </div>
  `;
}


function handlePersonalizationInput_(event) {
  const input =
    event.target.closest(
      "[data-personalization-input]"
    );

  if (!input) {
    return;
  }

  if (event.isComposing) {
    return;
  }

  const sku =
    String(input.dataset.sku || "")
      .trim()
      .toUpperCase();

  const component =
    String(
      input.dataset.component || ""
    )
      .trim()
      .toUpperCase();

  const unit =
    Math.max(
      0,
      Number(input.dataset.unit) || 0
    );

  const item =
    cart.find(
      (product) =>
        product.sku === sku
    );

  if (!item) {
    return;
  }

  asegurarPersonalizaciones_(item);

  /*
   * Mayúsculas y solamente A-Z / 0-9.
   */
  const limpio =
    String(input.value || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

  input.value = limpio;

  item.personalizaciones[unit] =
    item.personalizaciones[unit] || {};

  item.personalizaciones[unit][
    component
  ] = limpio;

  saveCart();
  actualizarAvisoPersonalizacion_();
}


/*
 * La personalización es opcional.
 * Un producto cuenta como personalizado
 * solo si la persona escribió algo.
 */
function tienePersonalizacionEscrita_(item) {
  if (
    !item?.personalizacion ||
    !Array.isArray(item.personalizaciones)
  ) {
    return false;
  }

  return item.personalizaciones.some(
    (unidad) =>
      Object.values(unidad || {}).some(
        (valor) =>
          String(valor || "").trim() !== ""
      )
  );
}


/*
 * El aviso "sin derecho a retracto"
 * aparece solo cuando hay un grabado escrito.
 */
function actualizarAvisoPersonalizacion_(
  aviso = document.querySelector(
    "[data-cart-personalization-notice]"
  )
) {
  if (!aviso) {
    return;
  }

  aviso.hidden =
    !cart.some(tienePersonalizacionEscrita_);
}


    /* =====================================================
       MOSTRAR CARRITO
       ===================================================== */

    function renderCart() {
      const content =
        document.querySelector(
          "[data-cart-content]"
        );

      const subtotalElement =
        document.querySelector(
          "[data-cart-subtotal]"
        );

      const countElement =
        document.querySelector(
          "[data-cart-count]"
        );

      const checkoutButton =
        document.querySelector(
          "[data-cart-checkout]"
        );

      const clearButton =
        document.querySelector(
          "[data-cart-clear]"
        );
        
      const personalizationNotice =
        document.querySelector(
          "[data-cart-personalization-notice]"
        );
        
      actualizarAvisoPersonalizacion_(
        personalizationNotice
      );

      if (
        !content ||
        !subtotalElement ||
        !countElement
      ) {
        return;
      }

      const totalUnits =
        cart.reduce(
          (total, item) =>
            total + item.quantity,
          0
        );

      const subtotal =
        cart.reduce(
          (total, item) =>
            total +
            item.price *
            item.quantity,
          0
        );

      countElement.textContent =
        String(totalUnits);

      countElement.classList.toggle(
        "is-empty",
        totalUnits === 0
      );

      subtotalElement.textContent =
        formatMoney(subtotal);

      /* Con el carrito vacío pero una reserva pendiente (se vacía al
         reservar), el botón sigue activo y lleva a los datos de
         transferencia. Antes quedaba gris y la persona perdía la cuenta
         y el monto si cerraba la ventana. */
      const reservaPendiente =
        cart.length === 0
          ? reservaPendiente_()
          : "";

      if (checkoutButton) {
        checkoutButton.disabled =
          cart.length === 0 &&
          !reservaPendiente;

        checkoutButton.textContent =
          reservaPendiente === "transferencia"
            ? "Ver datos de transferencia"
            : reservaPendiente === "informada"
              ? "Ver estado de tu pedido"
              : "Continuar al pago";
      }

      if (clearButton) {
        clearButton.disabled =
          cart.length === 0;
      }

      if (cart.length === 0) {
        /* promos.js esconde las barras de envío gratis y de regalo. */
        document.dispatchEvent(
          new CustomEvent("rumbo:carrito-pintado", {
            detail: { subtotal: 0, carrito: [] }
          })
        );

        content.innerHTML = `
          <div class="cart-empty">

            <span class="cart-empty-icon">
              ◇
            </span>

            <h3>${
              reservaPendiente === "transferencia"
                ? "Tienes una reserva pendiente"
                : "Tu carrito está vacío"
            }</h3>

            <p>
              ${
                reservaPendiente === "transferencia"
                  ? "Tus productos están apartados. Toca “Ver datos de transferencia” para ver el monto y la cuenta."
                  : "Agrega productos y aparecerán guardados aquí."
              }
            </p>

          </div>
        `;

        return;
      }

      content.innerHTML =
        cart.map(
          (item) => `
          <article class="cart-item">

            <div class="cart-item-image">

              ${
                item.image
                  ? `
                    <img
                      src="${escapeHtml(item.image)}"
                      alt="${escapeHtml(item.name)}">
                  `
                  : `
                    <span>RC</span>
                  `
              }

            </div>

            <div class="cart-item-info">

              <div class="cart-item-heading">

                <div>
                  <small>
                    ${escapeHtml(item.sku)}
                  </small>

                  <h3>
                    ${escapeHtml(item.name)}
                  </h3>
                </div>

                <button
                  class="cart-remove"
                  type="button"
                  data-cart-action="remove"
                  data-sku="${escapeHtml(item.sku)}"
                  aria-label="Eliminar ${escapeHtml(item.name)}">
                  ×
                </button>

              </div>

              <div class="cart-item-bottom">

                <div class="cart-quantity">

                  <button
                    type="button"
                    data-cart-action="decrease"
                    data-sku="${escapeHtml(item.sku)}"
                    aria-label="Disminuir cantidad">
                    −
                  </button>

                  <span>
                    ${item.quantity}
                  </span>

                  <button
                    type="button"
                    data-cart-action="increase"
                    data-sku="${escapeHtml(item.sku)}"
                    aria-label="Aumentar cantidad"
                    ${
                      item.quantity >=
                      item.stock
                        ? "disabled"
                        : ""
                    }>
                    +
                  </button>

                </div>

                <strong>
                  ${formatMoney(
                    item.price *
                    item.quantity
                  )}
                </strong>

              </div>

              <small class="cart-item-stock">
  Máximo disponible:
  ${item.stock}
</small>

${renderPersonalizacion_(item)}

</div>

</article>
          `
        )
        .join("");

      /* promos.js pinta las barras de envío gratis y de regalo, y la
         línea del regalo (se borra al repintar, así que se vuelve a poner). */
      document.dispatchEvent(
        new CustomEvent("rumbo:carrito-pintado", {
          detail: { subtotal, carrito: cart.slice() }
        })
      );
    }


    /* =====================================================
       WHATSAPP
       ===================================================== */

    function checkoutByWhatsApp() {
      if (cart.length === 0) {
        return;
      }

      const subtotal =
        cart.reduce(
          (total, item) =>
            total +
            item.price *
            item.quantity,
          0
        );

      const productLines =
        cart.map(
          (item) =>
            `${item.quantity} × ` +
            `${item.name} — ` +
            `${formatMoney(
              item.price *
              item.quantity
            )}`
        );

      const message = [
        "Hola Rumbo Corcel 👋",
        "",
        "Quiero confirmar el siguiente pedido:",
        "",
        ...productLines,
        "",
        `Subtotal: ${formatMoney(subtotal)}`,
        ...(window.RC_PROMOS
          ? window.RC_PROMOS.lineasWhatsApp(subtotal, cart)
          : []),
        "Envío: por cotizar",
        "",
        "Nombre:",
        "Región:",
        "Comuna:",
        "Dirección o sucursal:",
        "",
        "¿Me pueden confirmar el stock y el total final?"
      ].join("\n");

      const url =
        `https://wa.me/message/5PEO6Z2GUZLNP1` +
        `${CART_CONFIG.whatsapp}` +
        `?text=${encodeURIComponent(message)}`;

      window.open(
        url,
        "_blank",
        "noopener,noreferrer"
      );
    }


    /* =====================================================
       GUARDAR Y LEER
       ===================================================== */

    function saveCart() {
      try {
        localStorage.setItem(
          CART_CONFIG.storageKey,
          JSON.stringify(cart)
        );
      } catch (error) {
        console.warn(
          "No fue posible guardar el carrito:",
          error
        );
      }
    }


    /* Lee la reserva que guarda checkout.js. Devuelve "transferencia" si
       sigue esperando el pago, "informada" si ya avisó la transferencia
       (se muestra 24 horas) o "" si no hay nada pendiente. */
    function reservaPendiente_() {
      try {
        const guardada = JSON.parse(
          localStorage.getItem("rumboCorcelReservaV1") || "null"
        );

        if (!guardada || typeof guardada !== "object") {
          return "";
        }

        if (
          String(guardada.estado || "").toLowerCase() ===
          "pago informado"
        ) {
          const informada = new Date(guardada.savedAt).getTime();
          return Number.isFinite(informada) &&
            Date.now() - informada <= 24 * 60 * 60 * 1000
            ? "informada"
            : "";
        }

        const vence = new Date(guardada.reservaHasta).getTime();
        return Number.isFinite(vence) && vence > Date.now()
          ? "transferencia"
          : "";
      } catch (error) {
        return "";
      }
    }


    function loadCart() {
      try {
        const stored =
          localStorage.getItem(
            CART_CONFIG.storageKey
          );

        if (!stored) {
          return [];
        }

        const parsed =
          JSON.parse(stored);

        if (!Array.isArray(parsed)) {
          return [];
        }

        return parsed
          .filter(
            (item) =>
              item &&
              item.sku &&
              Number(item.quantity) > 0
          )
          .map(
            (item) => ({
              sku: String(item.sku)
                .trim()
                .toUpperCase(),

              name:
                String(item.name || ""),

              price:
                Number(item.price) || 0,

              image:
                String(item.image || ""),

              stock:
                Math.max(
                  1,
                  Number(item.stock) || 1
                ),

              quantity:
  Math.max(
    1,
    Number(item.quantity) || 1
  ),

personalizacion:
  Boolean(item.personalizacion),

minCaracteres:
  Math.max(
    0,
    Number(item.minCaracteres) || 0
  ),

maxCaracteres:
  Number(item.maxCaracteres) > 0
    ? Number(item.maxCaracteres)
    : null,

componentesPersonalizables:
  Array.isArray(
    item.componentesPersonalizables
  )
    ? item.componentesPersonalizables
    : [],

esKitVirtual:
  Boolean(item.esKitVirtual),

personalizaciones:
  Array.isArray(item.personalizaciones)
    ? item.personalizaciones
    : []
            })
          );

      } catch (error) {
        console.warn(
          "No fue posible leer el carrito:",
          error
        );

        return [];
      }
    }


    /* =====================================================
       UTILIDADES
       ===================================================== */

    function openCart() {
      /* La reserva pudo cambiar (vencer o informarse) con el carrito
         cerrado: se vuelve a dibujar antes de mostrarlo. */
      renderCart();

      document.body.classList.add(
        "cart-is-open"
      );

      window.rcCapa.abrir(
        document.querySelector("[data-cart-drawer]")
      );

      document
        .querySelector(
          "[data-cart-drawer]"
        )
        ?.setAttribute(
          "aria-hidden",
          "false"
        );

      document
        .querySelector(
          "[data-cart-overlay]"
        )
        ?.setAttribute(
          "aria-hidden",
          "false"
        );
    }


    function closeCart() {
      document.body.classList.remove(
        "cart-is-open"
      );

      window.rcCapa.cerrar(
        document.querySelector("[data-cart-drawer]")
      );

      document
        .querySelector(
          "[data-cart-drawer]"
        )
        ?.setAttribute(
          "aria-hidden",
          "true"
        );

      document
        .querySelector(
          "[data-cart-overlay]"
        )
        ?.setAttribute(
          "aria-hidden",
          "true"
        );
    }


    function formatMoney(value) {
      return new Intl.NumberFormat(
        CART_CONFIG.locale,
        {
          style: "currency",
          currency:
            CART_CONFIG.currency,
          maximumFractionDigits: 0
        }
      ).format(value);
    }


    function escapeHtml(value) {
      return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }


    let toastTimer = null;

    function showToast(message) {
      const toast =
        document.querySelector(
          "[data-cart-toast]"
        );

      if (!toast) {
        return;
      }

      window.clearTimeout(
        toastTimer
      );

      toast.textContent = message;

      toast.classList.add(
        "is-visible"
      );

      toastTimer =
        window.setTimeout(
          () => {
            toast.classList.remove(
              "is-visible"
            );
          },
          2800
        );
    }

  }
);