/* =========================================================
   RUMBO CORCEL · ASISTENTE DE AYUDA
   Botón fijo abajo a la derecha que abre un panel con temas.
   Cada tema muestra una respuesta fija (están en la plantilla
   #rc-ayuda-plantilla de includes/after-body.html). Sin IA.
   "Hablar con una persona" abre WhatsApp con el mensaje escrito,
   el mismo para todos los temas (está en el href del enlace).
   ========================================================= */

(function () {
  "use strict";

  const boton = document.getElementById("rc-ayuda-boton");
  const plantilla = document.getElementById("rc-ayuda-plantilla");
  if (!boton || !plantilla || !("content" in plantilla)) return;

  let panel = null;
  let temaActual = "";

  boton.hidden = false;

  function armarPanel() {
    if (panel) return panel;
    document.body.appendChild(plantilla.content.cloneNode(true));
    panel = document.getElementById("rc-ayuda");
    panel.hidden = true;

    panel.addEventListener("click", (evento) => {
      const tema = evento.target.closest("[data-ayuda-tema]");
      if (tema) { mostrarTema(tema.dataset.ayudaTema, tema.textContent.trim()); return; }
      if (evento.target.closest("[data-ayuda-volver]")) { mostrarInicio(true); return; }
      if (evento.target.closest("[data-ayuda-cerrar]")) { cerrar(true); }
    });

    panel.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape") { evento.stopPropagation(); cerrar(true); }
    });

    return panel;
  }

  function mostrarInicio(enfocar) {
    temaActual = "";
    panel.querySelector("[data-ayuda-conversacion]").hidden = true;
    panel.querySelector("[data-ayuda-inicio]").hidden = false;
    panel.querySelector("[data-ayuda-cuerpo]").scrollTop = 0;
    if (enfocar) {
      const primero = panel.querySelector(".rc-ayuda-temas button");
      if (primero) primero.focus();
    }
  }

  function mostrarTema(id, etiqueta) {
    const respuesta = panel.querySelector('[data-ayuda-respuesta="' + id + '"]');
    if (!respuesta) return;

    /* El nombre del tema sale del botón de la lista, para que la burbuja
       diga siempre lo mismo aunque se llegue desde otra respuesta. */
    const botonLista = panel.querySelector('.rc-ayuda-temas [data-ayuda-tema="' + id + '"]');
    temaActual = botonLista ? botonLista.textContent.trim() : etiqueta;

    panel.querySelectorAll("[data-ayuda-respuesta]").forEach((r) => { r.hidden = r !== respuesta; });
    panel.querySelector("[data-ayuda-pregunta]").textContent = temaActual;
    panel.querySelector("[data-ayuda-inicio]").hidden = true;
    panel.querySelector("[data-ayuda-conversacion]").hidden = false;
    panel.querySelector("[data-ayuda-cuerpo]").scrollTop = 0;

    /* El foco va a la respuesta para que el lector de pantalla la lea. */
    respuesta.setAttribute("tabindex", "-1");
    respuesta.focus({ preventScroll: true });
  }

  function abrir() {
    armarPanel();
    mostrarInicio(false);
    panel.hidden = false;
    boton.setAttribute("aria-expanded", "true");
    document.body.classList.add("rc-ayuda-abierta");
    const primerTema = panel.querySelector(".rc-ayuda-temas button");
    if (primerTema) primerTema.focus({ preventScroll: true });
  }

  function cerrar(devolverFoco) {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    boton.setAttribute("aria-expanded", "false");
    document.body.classList.remove("rc-ayuda-abierta");
    if (devolverFoco) boton.focus({ preventScroll: true });
  }

  boton.addEventListener("click", () => {
    if (panel && !panel.hidden) cerrar(true);
    else abrir();
  });

  /* Si se abre el carrito o el checkout, la ayuda se cierra sola. */
  new MutationObserver(() => {
    const cl = document.body.classList;
    if (cl.contains("cart-is-open") || cl.contains("checkout-is-open")) cerrar(false);
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

  /* Escape también funciona con el foco fuera del panel. */
  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && panel && !panel.hidden) cerrar(true);
  });
})();
