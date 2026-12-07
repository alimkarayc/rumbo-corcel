/* =========================================================
   RUMBO CORCEL · DETALLES DEL SITIO
   1. Pie ampliado: lo pone antes de los links legales.
   2. Menú del catálogo con fotos (botón junto a "Catálogo").
   3. Catálogo: abrir una categoría con #categoria-mates, etc.
   4. Producto estrella del inicio: precio y stock en vivo.
   ========================================================= */

(function () {
  "use strict";

  /* 1. PIE ------------------------------------------------- */
  const pie = document.getElementById("rc-pie");
  const footer = document.querySelector("footer.footer");
  if (pie && footer) { footer.insertBefore(pie, footer.firstChild); }


  /* 2. MENÚ DEL CATÁLOGO CON FOTOS ------------------------- */
  const panel = document.getElementById("rc-menu-catalogo");
  const linkCatalogo = document.querySelector('#navbarCollapse .nav-link[href$="catalogo.html"]');

  if (panel && linkCatalogo) {
    const item = linkCatalogo.closest(".nav-item");
    item.classList.add("rc-con-menu");

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "rc-menu-catalogo-boton";
    boton.setAttribute("aria-expanded", "false");
    boton.setAttribute("aria-controls", "rc-menu-catalogo");
    boton.setAttribute("aria-label", "Ver categorías del catálogo");
    boton.innerHTML = '<i class="bi bi-chevron-down" aria-hidden="true"></i>';
    linkCatalogo.after(boton);
    item.appendChild(panel);

    let cierre = 0;
    const abrir = (si) => {
      window.clearTimeout(cierre);
      panel.hidden = !si;
      boton.setAttribute("aria-expanded", String(si));
      item.classList.toggle("is-abierto", si);
    };

    /* En escritorio también se abre al pasar el mouse. Un clic justo
       después de abrirse con el mouse no lo vuelve a cerrar. */
    const conMouse = window.matchMedia("(hover: hover) and (min-width: 992px)");
    let abiertoConMouse = 0;

    boton.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!panel.hidden && Date.now() - abiertoConMouse < 600) { return; }
      abrir(panel.hidden);
    });

    item.addEventListener("mouseenter", () => {
      if (conMouse.matches && panel.hidden) { abrir(true); abiertoConMouse = Date.now(); }
    });
    item.addEventListener("mouseleave", () => {
      if (conMouse.matches) { cierre = window.setTimeout(() => abrir(false), 180); }
    });

    document.addEventListener("click", (e) => {
      if (!panel.hidden && !item.contains(e.target)) { abrir(false); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) { abrir(false); boton.focus(); }
    });
    panel.addEventListener("click", (e) => {
      if (e.target.closest("a")) { abrir(false); }
    });
  }


  /* 3. CATÁLOGO: #categoria-… ------------------------------ */
  function abrirCategoria(hash) {
    const m = /^#categoria-([a-z]+)$/.exec(hash || "");
    if (!m) { return; }
    const filtro = document.querySelector(`.catalog-filter[data-filter="${m[1]}"]`);
    if (!filtro) { return; }
    filtro.click();
    const destino = document.querySelector("[data-categoria-titulo]:not(.is-hidden)")
      || document.querySelector(".catalog-filters") || filtro;
    window.setTimeout(() => {
      const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      destino.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
    }, 60);
  }

  if (document.querySelector(".catalog-filter")) {
    window.setTimeout(() => abrirCategoria(window.location.hash), 200);
    window.addEventListener("hashchange", () => abrirCategoria(window.location.hash));
  }


  /* 4. PRODUCTO ESTRELLA ----------------------------------- */
  const estrella = document.querySelector("[data-rc-estrella]");
  if (estrella) {
    const skus = (estrella.dataset.skus || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
    const precioEl = estrella.querySelector("[data-rc-estrella-precio]");
    const stockEl = estrella.querySelector("[data-rc-estrella-stock]");
    const formato = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });

    const pintar = (indice) => {
      if (!(indice instanceof Map)) { return; }
      const items = skus.map((s) => [s, indice.get(s)]).filter(([, p]) => p);
      if (!items.length) { return; }
      const precio = Math.min(...items.map(([, p]) => Number(p.precio) || Infinity));
      if (precioEl && Number.isFinite(precio) && precio > 0) { precioEl.textContent = formato.format(precio); }
      if (stockEl) {
        const etiquetas = JSON.parse(estrella.dataset.etiquetas || "{}");
        const partes = items.map(([s, p]) => {
          const n = Math.max(0, Number(p.disponible) || 0);
          return `${etiquetas[s] || s}: ${n === 0 ? "vendido" : n === 1 ? "queda 1" : n + " disponibles"}`;
        });
        stockEl.innerHTML = partes.map((t) => `<span>${t}</span>`).join("");
        stockEl.hidden = false;
      }
    };

    if (window.RUMBO_PRODUCT_INDEX) { pintar(window.RUMBO_PRODUCT_INDEX); }
    window.addEventListener("rumbo:inventory-ready", () => pintar(window.RUMBO_PRODUCT_INDEX));
  }
})();
