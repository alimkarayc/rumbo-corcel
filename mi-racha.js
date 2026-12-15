"use strict";

/* Mi racha: el cliente escribe su WhatsApp y un código de venta, y ve sus casillas.
   Lee el Apps Script ("consultarRacha", solo lectura). Todo lo que viene del
   servidor se muestra con textContent (nunca como HTML).
   Prueba sin servidor: mi-racha.html?ejemplo=0 … ?ejemplo=5 o ?ejemplo=espera
   (con 2, 3 y 4 la primera casilla es la de regalo; con 1, tarjeta nueva tras una yerba) */
(function () {
  const API_URL =
    "https://script.google.com/macros/s/AKfycbw4cUPvEGWSCph_NEgPaj9dFhp3WgwmMxH2dMb_aw7aLqYsEkzxxOAD522mOz-iawzd/exec";
  const WSP_NUMERO = "56920861795";
  const META_POR_DEFECTO = 5;
  const TIEMPO_MAXIMO_MS = 25000;
  /* false hasta que el Apps Script tenga la acción consultarRacha (Racha.gs).
     Mientras tanto la página muestra un aviso amable y no llama al servidor. */
  const RACHA_ACTIVA = false;

  const form = document.getElementById("rr-form");
  if (!form) return;

  const campoWsp = document.getElementById("rr-whatsapp");
  const campoCodigo = document.getElementById("rr-codigo");
  const boton = form.querySelector(".rr-enviar");
  const mensaje = document.getElementById("rr-mensaje");
  const consulta = document.querySelector(".rr-consulta");
  const tarjeta = document.getElementById("rr-tarjeta");
  const saludo = document.getElementById("rr-saludo");
  const casillas = document.getElementById("rr-casillas");
  const estado = document.getElementById("rr-estado");
  const detalle = document.getElementById("rr-detalle");
  const botonWsp = document.getElementById("rr-wsp");
  const botonOtra = document.getElementById("rr-otra");
  const titulo = document.getElementById("rr-tarjeta-titulo");
  const botonCatalogo = document.getElementById("rr-catalogo");
  const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const TEXTOS = {
    wspInvalido: "Revisa tu WhatsApp: escríbelo con sus 9 dígitos, por ejemplo 9 1234 5678.",
    codigoInvalido: "Escribe el código de venta tal como aparece en el correo de tu compra.",
    buscando: "Buscando tu racha…",
    noEncontrado:
      "No encontramos una compra con ese WhatsApp y ese código. Revisa los dos datos o escríbenos por WhatsApp y te ayudamos.",
    espera: "Hiciste varios intentos seguidos. Espera unos minutos y vuelve a probar.",
    error:
      "No pudimos revisar tu racha en este momento. Prueba de nuevo en un rato o escríbenos por WhatsApp.",
    pronto:
      "Muy pronto vas a poder revisar tu racha aquí. Si quieres saber cuántas casillas llevas, escríbenos por WhatsApp y te contamos."
  };

  /* Deja solo los 9 dígitos de un celular chileno (acepta +56, espacios y guiones). */
  function normalizarWsp(valor) {
    let d = String(valor || "").replace(/\D/g, "");
    if (d.length === 11 && d.startsWith("56")) d = d.slice(2);
    return /^9\d{8}$/.test(d) ? d : "";
  }

  function normalizarCodigo(valor) {
    const c = String(valor || "").toUpperCase().replace(/\s+/g, "");
    return /^[A-Z0-9-]{4,24}$/.test(c) ? c : "";
  }

  function mostrarMensaje(texto, tipo) {
    mensaje.textContent = texto;
    mensaje.dataset.tipo = tipo || "info";
    mensaje.hidden = !texto;
  }

  function linkWsp(texto) {
    return "https://wa.me/" + WSP_NUMERO + "?text=" + encodeURIComponent(texto);
  }

  function fechaLarga(iso) {
    const f = new Date(String(iso) + "T12:00:00-03:00");
    if (Number.isNaN(f.getTime())) return "";
    return f.toLocaleDateString("es-CL", { day: "numeric", month: "long" });
  }

  function dibujarCasillas(marcadas, meta, conRegalo) {
    casillas.textContent = "";
    for (let i = 1; i <= meta; i += 1) {
      const li = document.createElement("li");
      li.style.setProperty("--i", String(i - 1));
      const deRegalo = conRegalo && i === 1;
      li.className =
        "rr-casilla" +
        (i <= marcadas ? " rr-marcada" : "") +
        (i === meta ? " rr-premio" : "") +
        (deRegalo ? " rr-de-regalo" : "");

      const marca = document.createElement("span");
      marca.className = "rr-marca";
      marca.setAttribute("aria-hidden", "true");
      if (i <= marcadas) {
        const icono = document.createElement("i");
        icono.className = deRegalo ? "bi bi-gift" : "bi bi-check-lg";
        marca.appendChild(icono);
      } else {
        marca.textContent = String(i);
      }
      li.appendChild(marca);

      const etiqueta = document.createElement("span");
      etiqueta.className = "rr-etiqueta";
      if (i === meta) etiqueta.textContent = "Yerba de regalo";
      else if (deRegalo) etiqueta.textContent = "Te la regalamos";
      else etiqueta.textContent = "Compra " + (conRegalo ? i - 1 : i);
      li.appendChild(etiqueta);

      const lector = document.createElement("span");
      lector.className = "rr-oculto";
      lector.textContent = i <= marcadas ? ", marcada" : ", pendiente";
      li.appendChild(lector);

      casillas.appendChild(li);
    }
    /* Las casillas marcadas aparecen una tras otra cada vez que se dibuja la tarjeta. */
    casillas.classList.remove("rr-anima");
    void casillas.offsetWidth;
    casillas.classList.add("rr-anima");
  }

  /* Confeti breve en bronce, pampa y crema cuando la racha está completa. */
  function lanzarConfeti() {
    if (sinMovimiento()) return;
    const viejo = tarjeta.querySelector(".rr-confeti");
    if (viejo) viejo.remove();
    const capa = document.createElement("div");
    capa.className = "rr-confeti";
    capa.setAttribute("aria-hidden", "true");
    const colores = ["var(--rc-bronce)", "var(--rc-pampa)", "var(--rc-cuero)", "var(--rc-bosque)"];
    for (let n = 0; n < 34; n += 1) {
      const pieza = document.createElement("span");
      pieza.style.setProperty("--x", (Math.random() * 100).toFixed(1) + "%");
      pieza.style.setProperty("--dx", (Math.random() * 80 - 40).toFixed(0) + "px");
      pieza.style.setProperty("--r", (Math.random() * 720 - 360).toFixed(0) + "deg");
      pieza.style.setProperty("--d", (1.8 + Math.random() * 1.4).toFixed(2) + "s");
      pieza.style.setProperty("--t", (0.7 + Math.random() * 0.6).toFixed(2) + "s");
      pieza.style.setProperty("--c", colores[n % colores.length]);
      if (n % 3 === 0) pieza.className = "rr-redonda";
      capa.appendChild(pieza);
    }
    tarjeta.appendChild(capa);
    setTimeout(() => capa.remove(), 4500);
  }

  function mostrarTarjeta(datos, esEjemplo) {
    const meta = Number.isInteger(datos.meta) && datos.meta > 0 && datos.meta <= 10 ? datos.meta : META_POR_DEFECTO;
    const premio = datos.premio === "listo" || datos.premio === "en_espera" ? datos.premio : "ninguno";
    let sellos = Number.isInteger(datos.sellos) ? Math.max(0, Math.min(meta, datos.sellos)) : 0;
    if (premio !== "ninguno") sellos = meta;
    const faltan = meta - sellos;

    const nombre = typeof datos.nombre === "string" ? datos.nombre.slice(0, 30) : "";
    const completa = premio !== "ninguno";
    if (esEjemplo) saludo.textContent = "Ejemplo de tarjeta";
    else if (completa) saludo.textContent = nombre ? "¡Felicitaciones, " + nombre + "!" : "¡Felicitaciones!";
    else saludo.textContent = nombre ? "Hola, " + nombre + "." : "Hola.";

    if (completa) titulo.textContent = "¡Completaste tu racha!";
    else if (faltan === 1) titulo.textContent = "Te falta una sola casilla";
    else if (sellos > 0) titulo.textContent = "Vas en racha";
    else titulo.textContent = "Tu tarjeta de racha";

    tarjeta.classList.toggle("rr-completa", completa);
    tarjeta.classList.toggle("rr-casi", !completa && faltan === 1);

    const casillaRegalo = datos.casillaRegalo === true;
    dibujarCasillas(sellos, meta, casillaRegalo);

    let textoWsp = "Hola Rumbo Corcel, quiero hacer un pedido";
    if (premio === "listo") {
      estado.textContent =
        "Juntaste las cinco casillas. Tu próximo pedido lleva 1 kg de yerba mate de regalo, por cuenta nuestra.";
      textoWsp = "Hola Rumbo Corcel, completé mi racha y quiero hacer mi pedido con la yerba de regalo";
    } else if (premio === "en_espera") {
      const desde = fechaLarga(datos.premioDesde);
      estado.textContent = desde
        ? "Completaste tus compras. Tu yerba de regalo va en los pedidos que hagas desde el " + desde + "."
        : "Completaste tus compras. Escríbenos y te contamos desde cuándo va tu yerba de regalo.";
    } else if (sellos === 0 && casillaRegalo) {
      estado.textContent =
        "Tu tarjeta está lista. Con tu próxima compra desde $10.000 marcas dos casillas: la de tu compra y una que te regalamos.";
    } else if (sellos === 0) {
      estado.textContent =
        "Tu tarjeta está lista para empezar. Con tu próxima compra desde $10.000 marcas la primera casilla.";
    } else if (faltan === 1) {
      estado.textContent =
        "Llevas " + sellos + " de " + meta + ". Con tu próxima compra desde $10.000 te llevas 1 kg de yerba mate de regalo.";
    } else {
      estado.textContent =
        "Llevas " + sellos + " de " + meta + ". Te faltan " + faltan + " compras para tu yerba de regalo.";
    }

    const completas = Number.isInteger(datos.rachasCompletas) ? datos.rachasCompletas : 0;
    if (premio === "listo") {
      detalle.textContent = "Gracias por matear con nosotros. Haz tu pedido cuando quieras y la yerba va incluida.";
      detalle.hidden = false;
    } else if (casillaRegalo && premio === "ninguno" && sellos > 0) {
      detalle.textContent = "La primera casilla te la regalamos nosotros, por ser cliente de Rumbo Corcel.";
      detalle.hidden = false;
    } else if (completas > 0 && premio === "ninguno") {
      detalle.textContent =
        completas === 1
          ? "Ya completaste una racha con nosotros. Esta es tu tarjeta nueva."
          : "Ya completaste " + completas + " rachas con nosotros. Esta es tu tarjeta nueva.";
      detalle.hidden = false;
    } else {
      detalle.hidden = true;
    }

    botonWsp.href = linkWsp(textoWsp);
    /* Con la racha lista, el botón principal es pedir la yerba. */
    if (premio === "listo") {
      botonWsp.textContent = "Pedir con mi yerba de regalo";
      botonWsp.className = "button button-primary";
      botonCatalogo.className = "button rr-boton-wsp";
      botonCatalogo.parentNode.insertBefore(botonWsp, botonCatalogo);
    } else {
      botonWsp.textContent = "Pedir por WhatsApp";
      botonWsp.className = "button rr-boton-wsp";
      botonCatalogo.className = "button button-primary";
      botonCatalogo.parentNode.insertBefore(botonCatalogo, botonWsp);
    }

    consulta.hidden = true;
    tarjeta.hidden = false;
    if (!esEjemplo) {
      tarjeta.setAttribute("tabindex", "-1");
      tarjeta.focus({ preventScroll: true });
      tarjeta.scrollIntoView({ behavior: sinMovimiento() ? "auto" : "smooth", block: "start" });
    }
    if (completa) lanzarConfeti();
  }

  async function consultar(whatsapp, codigo) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
    try {
      /* text/plain evita la consulta previa (preflight) que Apps Script no responde. */
      const respuesta = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "consultarRacha", whatsapp, codigo }),
        cache: "no-store",
        credentials: "omit",
        redirect: "follow",
        signal: control.signal
      });
      if (!respuesta.ok) throw new Error("http " + respuesta.status);
      return await respuesta.json();
    } finally {
      clearTimeout(reloj);
    }
  }

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const whatsapp = normalizarWsp(campoWsp.value);
    const codigo = normalizarCodigo(campoCodigo.value);

    campoWsp.removeAttribute("aria-invalid");
    campoCodigo.removeAttribute("aria-invalid");
    if (!whatsapp) {
      campoWsp.setAttribute("aria-invalid", "true");
      mostrarMensaje(TEXTOS.wspInvalido, "error");
      campoWsp.focus();
      return;
    }
    if (!codigo) {
      campoCodigo.setAttribute("aria-invalid", "true");
      mostrarMensaje(TEXTOS.codigoInvalido, "error");
      campoCodigo.focus();
      return;
    }

    boton.disabled = true;
    mostrarMensaje(TEXTOS.buscando, "info");
    try {
      const datos = await consultar(whatsapp, codigo);
      if (datos && datos.ok === true) {
        mostrarMensaje("", "info");
        mostrarTarjeta(datos, false);
      } else if (datos && datos.motivo === "espera") {
        mostrarMensaje(TEXTOS.espera, "error");
      } else if (datos && datos.motivo === "no_encontrado") {
        mostrarMensaje(TEXTOS.noEncontrado, "error");
      } else {
        mostrarMensaje(TEXTOS.error, "error");
      }
    } catch (error) {
      mostrarMensaje(TEXTOS.error, "error");
    } finally {
      boton.disabled = false;
    }
  });

  botonOtra.addEventListener("click", () => {
    tarjeta.hidden = true;
    consulta.hidden = false;
    form.reset();
    mostrarMensaje("", "info");
    campoWsp.focus();
  });

  /* Vista de ejemplo para revisar el diseño sin tocar el servidor. */
  const ejemplo = new URLSearchParams(window.location.search).get("ejemplo");
  if (!RACHA_ACTIVA && ejemplo === null) {
    form.hidden = true;
    const guia = consulta.querySelector(".guia-lead");
    if (guia) guia.hidden = true;
    mostrarMensaje(TEXTOS.pronto, "info");
  }
  if (ejemplo !== null) {
    if (ejemplo === "espera") {
      mostrarTarjeta({ meta: 5, sellos: 5, premio: "en_espera", premioDesde: "2027-01-14", casillaRegalo: true }, true);
    } else if (ejemplo === "listo" || ejemplo === "5") {
      mostrarTarjeta({ meta: 5, sellos: 5, premio: "listo", casillaRegalo: true }, true);
    } else {
      const n = Math.max(0, Math.min(4, parseInt(ejemplo, 10) || 0));
      /* 1 = tarjeta nueva después de una yerba (ya sin casilla de regalo). */
      mostrarTarjeta(
        { meta: 5, sellos: n, premio: "ninguno", rachasCompletas: n === 1 ? 1 : 0, casillaRegalo: n !== 1 },
        true
      );
    }
  }
})();
