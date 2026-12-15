"use strict";

/* Baja de novedades: el link del correo trae el identificador en #t=...
   Se lee y se borra de la barra de direcciones antes de que cargue cualquier
   medición, para que no quede registrado. Se envía con un clic (no al abrir),
   así un revisor automático de correos no da de baja a nadie. */
(function () {
  const API_URL =
    "https://script.google.com/macros/s/AKfycbw4cUPvEGWSCph_NEgPaj9dFhp3WgwmMxH2dMb_aw7aLqYsEkzxxOAD522mOz-iawzd/exec";
  const TIEMPO_MAXIMO_MS = 25000;
  const FORMATO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

  const coincide = /(?:^|[#&])t=([^&]+)/.exec(window.location.hash || "");
  let token = "";
  if (coincide) {
    try {
      token = decodeURIComponent(coincide[1]).trim().toLowerCase();
    } catch (error) {
      token = "";
    }
  }
  if (window.location.hash) {
    history.replaceState(null, "", window.location.pathname);
  }

  const TEXTOS = {
    enviando: "Un momento…",
    listo: "Listo, ya no te enviaremos novedades por correo. Tus compras y tu racha siguen igual.",
    noValido:
      "Este link no funciona. Usa el link de baja del correo más reciente que te enviamos o escríbenos por WhatsApp y te damos de baja.",
    espera: "Hubo muchos intentos seguidos. Prueba de nuevo en unos minutos.",
    error: "No pudimos darte de baja en este momento. Prueba de nuevo en un rato o escríbenos por WhatsApp."
  };

  function iniciar() {
    const boton = document.getElementById("bn-boton");
    const mensaje = document.getElementById("bn-mensaje");
    if (!boton || !mensaje) return;

    function mostrar(texto, tipo) {
      mensaje.textContent = texto;
      mensaje.dataset.tipo = tipo;
      mensaje.hidden = !texto;
    }

    if (!FORMATO.test(token)) {
      boton.hidden = true;
      mostrar(TEXTOS.noValido, "error");
      return;
    }

    boton.addEventListener("click", async () => {
      boton.disabled = true;
      mostrar(TEXTOS.enviando, "info");
      const control = new AbortController();
      const reloj = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
      try {
        const respuesta = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "bajaNovedades", token }),
          cache: "no-store",
          credentials: "omit",
          redirect: "follow",
          signal: control.signal
        });
        if (!respuesta.ok) throw new Error("http " + respuesta.status);
        const datos = await respuesta.json();
        if (datos && datos.ok === true) {
          boton.hidden = true;
          mostrar(TEXTOS.listo, "info");
          return;
        }
        if (datos && datos.motivo === "no_valido") {
          boton.hidden = true;
          mostrar(TEXTOS.noValido, "error");
          return;
        }
        mostrar(datos && datos.motivo === "espera" ? TEXTOS.espera : TEXTOS.error, "error");
      } catch (error) {
        mostrar(TEXTOS.error, "error");
      } finally {
        clearTimeout(reloj);
        boton.disabled = false;
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
