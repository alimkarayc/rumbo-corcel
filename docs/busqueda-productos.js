/* =========================================================
   RUMBO CORCEL · PRODUCTOS EN EL BUSCADOR
   Al escribir en el buscador de Quarto, arriba de las guías
   aparecen los productos que calzan, con foto, precio, stock
   y sus datos clave. Cada uno lleva directo a su tarjeta en
   el catálogo (catalogo.html#producto-SKU).
   El índice lo arma el post-render: /productos-busqueda.json
   ========================================================= */

(function () {
  "use strict";

  const INDICE_URL = "/productos-busqueda.json";
  const CACHE_INVENTARIO = "rumboInventarioV1";
  const MAX_RESULTADOS = 5;

  const formatoCLP = new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0
  });

  let indice = null;
  let cargando = null;

  function normalizar(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
  }

  function escapar(texto) {
    return String(texto || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function cargarIndice() {
    if (indice) { return Promise.resolve(indice); }
    if (cargando) { return cargando; }
    cargando = fetch(INDICE_URL, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : []))
      .then((lista) => {
        indice = (Array.isArray(lista) ? lista : []).map((p) => {
          const variantes = (p.variantes || []).map((v) => v.nombre).join(" ");
          return Object.assign({}, p, {
            _nombre: normalizar(p.nombre),
            _todo: normalizar([
              p.nombre, p.categoria, p.descripcion,
              (p.etiquetas || []).join(" "), variantes, p.sku
            ].join(" "))
          });
        });
        return indice;
      })
      .catch(() => { indice = []; return indice; });
    return cargando;
  }

  /* Precio y stock: el inventario en vivo si la página ya lo trajo,
     o el último guardado (máx. 12 h). Si no hay, el precio del catálogo. */
  function inventario() {
    if (window.RUMBO_PRODUCT_INDEX instanceof Map) {
      return window.RUMBO_PRODUCT_INDEX;
    }
    try {
      const datos = JSON.parse(window.localStorage.getItem(CACHE_INVENTARIO) || "null");
      if (!datos || !Array.isArray(datos.productos)) { return null; }
      if (Date.now() - Number(datos.guardado || 0) > 12 * 60 * 60 * 1000) { return null; }
      return new Map(datos.productos.map((p) => [String(p.sku).trim().toUpperCase(), p]));
    } catch (e) {
      return null;
    }
  }

  function datosVivos(producto, inv) {
    const skus = producto.variantes && producto.variantes.length
      ? producto.variantes.map((v) => v.sku)
      : [producto.sku];
    let precio = producto.precio;
    let disponible = null;
    if (inv) {
      const base = inv.get(producto.sku);
      if (base && Number(base.precio) > 0) { precio = Number(base.precio); }
      /* Colores = piezas distintas (se suman). Bombillón de un kit =
         el mismo mate con otra bombilla (manda el mayor, no la suma). */
      const esKit = producto.categoria === "Kit";
      disponible = 0;
      let alguno = false;
      skus.forEach((sku) => {
        const item = inv.get(sku);
        if (item) {
          alguno = true;
          const n = Math.max(0, Number(item.disponible) || 0);
          disponible = esKit ? Math.max(disponible, n) : disponible + n;
        }
      });
      if (!alguno) { disponible = null; }
    }
    return { precio, disponible };
  }

  function buscar(consulta) {
    const palabras = normalizar(consulta).split(/\s+/).filter((p) => p.length > 1);
    if (!palabras.length || !indice) { return []; }
    return indice
      .map((p) => {
        if (!palabras.every((w) => p._todo.includes(w))) { return null; }
        let puntos = 0;
        palabras.forEach((w) => {
          if (p._nombre.includes(w)) { puntos += 3; }
          if (normalizar(p.categoria).includes(w)) { puntos += 2; }
        });
        return { p, puntos };
      })
      .filter(Boolean)
      .sort((a, b) => b.puntos - a.puntos)
      .slice(0, MAX_RESULTADOS)
      .map((r) => r.p);
  }

  /* Marca las palabras buscadas sin importar tildes ni mayúsculas. */
  function resaltar(texto, consulta) {
    const original = String(texto || "");
    const chars = [...original];
    const base = chars.map((c) => normalizar(c).charAt(0) || c).join("");
    const marcado = new Array(chars.length).fill(false);
    normalizar(consulta).split(/\s+/).filter((p) => p.length > 1).forEach((w) => {
      let i = base.indexOf(w);
      while (i >= 0) {
        for (let k = i; k < i + w.length; k += 1) { marcado[k] = true; }
        i = base.indexOf(w, i + w.length);
      }
    });
    let html = "";
    let abierto = false;
    chars.forEach((c, i) => {
      if (marcado[i] && !abierto) { html += "<mark>"; abierto = true; }
      if (!marcado[i] && abierto) { html += "</mark>"; abierto = false; }
      html += escapar(c);
    });
    return abierto ? html + "</mark>" : html;
  }

  function tarjeta(producto, consulta, inv) {
    const vivo = datosVivos(producto, inv);
    const variantes = (producto.variantes || [])
      .map((v) => v.nombre.replace(/\s*\+\$[\d.]+/, ""))
      .filter(Boolean);
    const detalles = [];
    if (variantes.length) {
      detalles.push((producto.categoria === "Kit" ? "Bombillón: " : "Elige: ") + variantes.join(", "));
    }
    (producto.etiquetas || []).slice(0, 3).forEach((e) => detalles.push(e));

    let stock = "";
    if (vivo.disponible === 0) {
      stock = '<span class="rc-bp-stock is-agotado">Sin stock</span>';
    } else if (vivo.disponible === 1) {
      stock = '<span class="rc-bp-stock is-ultimo">Última unidad</span>';
    } else if (vivo.disponible > 1) {
      stock = `<span class="rc-bp-stock">${vivo.disponible} disponibles</span>`;
    }

    return `
      <a class="rc-bp-item" href="${escapar(producto.url)}" data-rc-bp-link>
        <span class="rc-bp-foto">${producto.imagen
          ? `<img src="${escapar(producto.imagen)}" alt="" loading="lazy" decoding="async">`
          : ""}</span>
        <span class="rc-bp-info">
          <span class="rc-bp-cat">${escapar(producto.categoria)}</span>
          <span class="rc-bp-nombre">${resaltar(producto.nombre, consulta)}</span>
          ${producto.descripcion
            ? `<span class="rc-bp-desc">${resaltar(producto.descripcion, consulta)}</span>`
            : ""}
          ${detalles.length
            ? `<span class="rc-bp-detalles">${detalles.map((d) => `<span>${escapar(d)}</span>`).join("")}</span>`
            : ""}
          <span class="rc-bp-pie">
            <span class="rc-bp-precio">${vivo.precio > 0
              ? (variantes.length > 1 ? "Desde " : "") + formatoCLP.format(vivo.precio)
              : ""}</span>
            ${stock}
          </span>
        </span>
      </a>`;
  }

  function pintar(contenedor, consulta) {
    const panel = contenedor.querySelector(".aa-Panel");
    let bloque = contenedor.querySelector(".rc-busca-productos");
    const resultados = buscar(consulta);

    if (!resultados.length || !panel) {
      if (bloque) { bloque.remove(); }
      contenedor.classList.remove("rc-hay-productos");
      return;
    }

    if (!bloque) {
      bloque = document.createElement("section");
      bloque.className = "rc-busca-productos";
      bloque.setAttribute("aria-label", "Productos");
    }
    if (panel.firstElementChild !== bloque) {
      panel.insertBefore(bloque, panel.firstElementChild);
    }

    const inv = inventario();
    bloque.innerHTML =
      `<p class="rc-bp-titulo">${resultados.length === 1 ? "1 producto" : resultados.length + " productos"}</p>` +
      resultados.map((p) => tarjeta(p, consulta, inv)).join("");
    contenedor.classList.add("rc-hay-productos");
  }

  /* Engancha el buscador cada vez que Quarto abre su ventana. */
  function engancharBuscador(contenedor) {
    if (contenedor.dataset.rcBp) { return; }
    contenedor.dataset.rcBp = "1";
    const input = contenedor.querySelector(".aa-Input");
    if (!input) { return; }

    let pendiente = 0;
    const actualizar = () => {
      window.cancelAnimationFrame(pendiente);
      pendiente = window.requestAnimationFrame(() => {
        cargarIndice().then(() => pintar(contenedor, input.value));
      });
    };

    input.addEventListener("input", actualizar);
    /* Quarto vuelve a dibujar el panel en cada tecla: reponer el bloque. */
    new MutationObserver(() => {
      const panel = contenedor.querySelector(".aa-Panel");
      const bloque = contenedor.querySelector(".rc-busca-productos");
      if (input.value && panel && (!bloque || panel.firstElementChild !== bloque)) {
        actualizar();
      }
    }).observe(contenedor, { childList: true, subtree: true });

    /* Mismo catálogo: cerrar el buscador y saltar a la tarjeta. */
    contenedor.addEventListener("click", (evento) => {
      const link = evento.target.closest("[data-rc-bp-link]");
      if (!link) { return; }
      const destino = new URL(link.href, window.location.href);
      if (destino.pathname === window.location.pathname) {
        evento.preventDefault();
        const cerrar = contenedor.querySelector(".aa-DetachedCancelButton");
        if (cerrar) { cerrar.click(); }
        window.history.pushState(null, "", destino.hash);
        irAlProducto(destino.hash);
      }
    });

    cargarIndice();
    if (input.value) { actualizar(); }
  }

  new MutationObserver(() => {
    const contenedor = document.querySelector(".aa-DetachedContainer");
    if (contenedor) { engancharBuscador(contenedor); }
  }).observe(document.body, { childList: true, subtree: true });


  /* -------------------------------------------------------
     CATÁLOGO: llegar a un producto con #producto-SKU
     ------------------------------------------------------- */

  function irAlProducto(hash) {
    const m = /^#producto-([A-Z0-9_-]+)$/i.exec(hash || "");
    if (!m) { return; }
    const sku = m[1].toUpperCase();

    const tarjetaDe = () => {
      const directa = document.querySelector(`.catalog-card[data-product-sku="${sku}"]`);
      if (directa) { return directa; }
      const opcion = document.querySelector(
        `.catalog-card option[value="${sku}"], .catalog-card [data-variant-sku="${sku}"]`
      );
      return opcion ? opcion.closest(".catalog-card") : null;
    };

    const card = tarjetaDe();
    if (!card) { return; }

    /* Si un filtro la tiene escondida, volver a "Todos". */
    if (card.classList.contains("is-hidden")) {
      const todos = document.querySelector(".catalog-filter[data-filter='all']");
      if (todos) { todos.click(); }
    }

    window.setTimeout(() => {
      const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
      card.classList.add("rc-producto-destacado");
      const enfoque = card.querySelector("h3");
      if (enfoque) {
        enfoque.setAttribute("tabindex", "-1");
        enfoque.focus({ preventScroll: true });
      }
      window.setTimeout(() => card.classList.remove("rc-producto-destacado"), 2600);
    }, 80);
  }

  function alCargar() {
    if (document.querySelector(".catalog-card")) {
      window.setTimeout(() => irAlProducto(window.location.hash), 250);
      window.addEventListener("hashchange", () => irAlProducto(window.location.hash));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", alCargar);
  } else {
    alCargar();
  }
})();
