"use strict";

document.addEventListener("DOMContentLoaded", () => {
  /* Casilla de novedades: false hasta que el Apps Script guarde el permiso
     (Correos.gs). Con false, el checkout es igual al de antes. */
  const NOVEDADES_ACTIVAS = false;

  const CHECKOUT_CONFIG = Object.freeze({
    apiUrl: "https://script.google.com/macros/s/AKfycbw4cUPvEGWSCph_NEgPaj9dFhp3WgwmMxH2dMb_aw7aLqYsEkzxxOAD522mOz-iawzd/exec",
    turnstileSiteKey: "0x4AAAAAAEEIY8C7n9zxx6Bt",
    cartStorageKey: "rumboCorcelCartV2",
    reservationStorageKey: "rumboCorcelReservaV1",
    requestTimeoutMs: 90000,

    pickupAddress:
      "Rancagua (te enviamos la dirección exacta al confirmar el pedido)",

    pickupRegion:
      "Región del Libertador General Bernardo O'Higgins",

    pickupCommune:
      "Rancagua",

    // Delivery propio en Rancagua y alrededores (km por ruta, solo ida).
    // Fuente: "Rumbo Corcel — Datos oficiales", sección 4.
    deliveryTramos: Object.freeze([
      { id: "1", label: "Hasta 4 km", precio: 2000 },
      { id: "2", label: "4 a 8 km", precio: 3000 },
      { id: "3", label: "8 a 14 km", precio: 4500 },
      { id: "4", label: "14 a 22 km", precio: 7000 }
    ]),

    deliveryComunas: Object.freeze([
      "Rancagua",
      "Machalí",
      "Gultro",
      "Olivar",
      "Graneros",
      "Requínoa",
      "Codegua",
      "Doñihue"
    ]),

    blueExpressTransitDays: Object.freeze({
      "Región Metropolitana": 1,
      "Región de Arica y Parinacota": 4,
      "Región de Tarapacá": 3,
      "Región de Antofagasta": 3,
      "Región de Atacama": 2,
      "Región de Coquimbo": 2,
      "Región de Valparaíso": 2,
      "Región del Libertador General Bernardo O'Higgins": 2,
      "Región del Maule": 2,
      "Región de Ñuble": 2,
      "Región del Biobío": 2,
      "Región de La Araucanía": 2,
      "Región de Los Ríos": 2,
      "Región de Los Lagos": 2,
      "Región de Aysén": 7,
      "Región de Magallanes": 9
    }),

    // Envío referencial Blue Express para un paquete talla S (hasta 3 kg)
    // desde Rancagua. Fuente: cotizador de blue.cl, 24-dic-2026. La misma
    // tabla está en las pestañas TarifasEnvio y ComunasEnvio de la planilla.
    // Es solo una referencia: el envío es por pagar y Blue cobra al recibir.
    blueExpressTarifaReferencial: Object.freeze({
      cotizadoEl: "24-dic-2026",
      zonas: Object.freeze({
        regional: Object.freeze({ domicilio: 4200, punto: 3700 }),
        nacional: Object.freeze({ domicilio: 5600, punto: 5100 }),
        extrema: Object.freeze({ domicilio: 9500, punto: 9000 })
      }),
      // Región (con el nombre que usa Blue) → zona de precio.
      zonaPorRegion: Object.freeze({
        "Región de Arica y Parinacota": "extrema",
        "Región de Tarapacá": "extrema",
        "Región de Antofagasta": "extrema",
        "Región de Atacama": "nacional",
        "Región de Coquimbo": "nacional",
        "Región de Valparaíso": "nacional",
        "Región Metropolitana de Santiago": "nacional",
        "Región del Libertador Gral. Bernardo O'Higgins": "regional",
        "Región del Maule": "nacional",
        "Región de Ñuble": "nacional",
        "Región del Biobío": "nacional",
        "Región de la Araucanía": "nacional",
        "Región de los Ríos": "nacional",
        "Región de los Lagos": "nacional",
        "Región de Aysén del Gral. Carlos Ibañez del Campo": "extrema",
        "Región de Magallanes y de la Antártica Chilena": "extrema"
      })
    })
  });

  /*
   * Regiones y comunas tal como aparecen en el formulario "Haz un envío" de
   * Blue Express (blue.cl, leído el 15-dic-2026), para que Luis las copie igual.
   * Los días son la referencia de tránsito que ya usaba la web.
   */
  const BLUE_EXPRESS_REGIONES = Object.freeze([
    Object.freeze({
      region: "Región de Arica y Parinacota",
      dias: 4,
      comunas: Object.freeze([
        "Arica", "General Lagos"
      ])
    }),
    Object.freeze({
      region: "Región de Tarapacá",
      dias: 3,
      comunas: Object.freeze([
        "Alto Hospicio", "Camiña", "Colchane", "Huara", "Iquique", "Pica",
        "Pozo Almonte"
      ])
    }),
    Object.freeze({
      region: "Región de Antofagasta",
      dias: 3,
      comunas: Object.freeze([
        "Antofagasta", "Calama", "María Elena", "Mejillones", "Ollagüe",
        "San Pedro de Atacama", "Sierra Gorda", "Taltal", "Tocopilla"
      ])
    }),
    Object.freeze({
      region: "Región de Atacama",
      dias: 2,
      comunas: Object.freeze([
        "Alto del Carmen", "Caldera", "Chañaral", "Copiapó",
        "Diego de Almagro", "Freirina", "Huasco", "Tierra Amarilla", "Vallenar"
      ])
    }),
    Object.freeze({
      region: "Región de Coquimbo",
      dias: 2,
      comunas: Object.freeze([
        "Andacollo", "Canela", "Combarbalá", "Coquimbo", "Illapel",
        "La Higuera", "La Serena", "Los Vilos", "Monte Patria", "Ovalle",
        "Paiguano", "Punitaqui", "Río Hurtado", "Salamanca", "Vicuña"
      ])
    }),
    Object.freeze({
      region: "Región de Valparaíso",
      dias: 2,
      comunas: Object.freeze([
        "Algarrobo", "Cabildo", "Calera", "Calle Larga", "Cartagena",
        "Casablanca", "Catemu", "Concón", "El Quisco", "El Tabo", "Hijuelas",
        "La Cruz", "La Ligua", "Limache", "Llaillay", "Los Andes", "Nogales",
        "Olmué", "Panquehue", "Papudo", "Petorca", "Puchuncaví", "Putaendo",
        "Quillota", "Quilpué", "Quintero", "Rinconada", "San Antonio",
        "San Esteban", "San Felipe", "Santa María", "Santo Domingo",
        "Valparaíso", "Villa Alemana", "Viña del Mar", "Zapallar"
      ])
    }),
    Object.freeze({
      region: "Región Metropolitana de Santiago",
      dias: 1,
      comunas: Object.freeze([
        "Alhué", "Buin", "Calera de Tango", "Cerrillos", "Cerro Navia",
        "Colina", "Conchalí", "Curacaví", "El Bosque", "El Monte",
        "Estación Central", "Huechuraba", "Independencia", "Isla de Maipo",
        "La Cisterna", "La Florida", "La Granja", "La Pintana", "La Reina",
        "Lampa", "Las Condes", "Lo Barnechea", "Lo Espejo", "Lo Prado",
        "Macul", "Maipú", "María Pinto", "Melipilla", "Padre Hurtado", "Paine",
        "Pedro Aguirre Cerda", "Peñaflor", "Peñalolén", "Pirque",
        "Providencia", "Pudahuel", "Puente Alto", "Quilicura", "Quinta Normal",
        "Recoleta", "Renca", "San Bernardo", "San Joaquín",
        "San José de Maipo", "San Miguel", "San Pedro", "San Ramón",
        "Santiago Centro", "Talagante", "Tiltil", "Vitacura", "Ñuñoa"
      ])
    }),
    Object.freeze({
      region: "Región del Libertador Gral. Bernardo O'Higgins",
      dias: 2,
      comunas: Object.freeze([
        "Chimbarongo", "Chépica", "Codegua", "Coinco", "Coltauco", "Doñihue",
        "Graneros", "La Estrella", "Las Cabras", "Litueche", "Lolol",
        "Machalí", "Malloa", "Marchihue", "Mostazal", "Nancagua", "Navidad",
        "Olivar", "Palmilla", "Paredones", "Peralillo", "Peumo", "Pichidegua",
        "Pichilemu", "Placilla", "Pumanque", "Quinta de Tilcoco", "Rancagua",
        "Rengo", "Requínoa", "San Fernando", "San Vicente", "Santa Cruz"
      ])
    }),
    Object.freeze({
      region: "Región del Maule",
      dias: 2,
      comunas: Object.freeze([
        "Cauquenes", "Chanco", "Colbún", "Constitución", "Curepto", "Curicó",
        "Empedrado", "Hualañé", "Licantén", "Linares", "Longaví", "Maule",
        "Molina", "Parral", "Pelarco", "Pelluhue", "Pencahue", "Rauco",
        "Retiro", "Romeral", "Río Claro", "Sagrada Familia", "San Clemente",
        "San Javier", "San Rafael", "Talca", "Teno", "Vichuquén",
        "Villa Alegre", "Yerbas Buenas"
      ])
    }),
    Object.freeze({
      region: "Región de Ñuble",
      dias: 2,
      comunas: Object.freeze([
        "Bulnes", "Chillán", "Chillán Viejo", "Cobquecura", "Coelemu",
        "Coihueco", "El Carmen", "Ninhue", "Pemuco", "Pinto", "Portezuelo",
        "Quillón", "Quirihue", "Ranquil", "San Carlos", "San Fabián",
        "San Ignacio", "San Nicolás", "Treguaco", "Yungay", "Ñiquén"
      ])
    }),
    Object.freeze({
      region: "Región del Biobío",
      dias: 2,
      comunas: Object.freeze([
        "Alto Biobío", "Antuco", "Arauco", "Cabrero", "Cañete", "Chiguayante",
        "Concepción", "Contulmo", "Coronel", "Curanilahue", "Florida",
        "Hualpén", "Hualqui", "Laja", "Lebu", "Los Álamos", "Los Ángeles",
        "Lota", "Mulchén", "Nacimiento", "Negrete", "Penco", "Quilaco",
        "Quilleco", "San Pedro de la Paz", "San Rosendo", "Santa Bárbara",
        "Santa Juana", "Talcahuano", "Tomé", "Tucapel", "Yumbel"
      ])
    }),
    Object.freeze({
      region: "Región de la Araucanía",
      dias: 2,
      comunas: Object.freeze([
        "Angol", "Carahue", "Cholchol", "Collipulli", "Cunco", "Curacautín",
        "Curarrehue", "Ercilla", "Freire", "Galvarino", "Gorbea", "Lautaro",
        "Loncoche", "Lonquimay", "Los Sauces", "Lumaco", "Melipeuco",
        "Nueva Imperial", "Padre Las Casas", "Perquenco", "Pitrufquén",
        "Pucón", "Purén", "Renaico", "Saavedra", "Temuco", "Teodoro Schmidt",
        "Toltén", "Traiguén", "Victoria", "Vilcún", "Villarrica"
      ])
    }),
    Object.freeze({
      region: "Región de los Ríos",
      dias: 2,
      comunas: Object.freeze([
        "Corral", "Futrono", "La Unión", "Lago Ranco", "Lanco", "Los Lagos",
        "Mariquina", "Máfil", "Paillaco", "Panguipulli", "Río Bueno",
        "Valdivia"
      ])
    }),
    Object.freeze({
      region: "Región de los Lagos",
      dias: 2,
      comunas: Object.freeze([
        "Ancud", "Calbuco", "Castro", "Chaitén", "Chonchi", "Cochamó",
        "Curaco de Vélez", "Dalcahue", "Fresia", "Frutillar", "Futaleufú",
        "Hualaihué", "Llanquihue", "Los Muermos", "Maullín", "Osorno",
        "Palena", "Puerto Montt", "Puerto Octay", "Puerto Varas", "Puqueldón",
        "Purranque", "Puyehue", "Queilén", "Quellón", "Quemchi", "Quinchao",
        "Río Negro", "San Juan de la Costa", "San Pablo"
      ])
    }),
    Object.freeze({
      region: "Región de Aysén del Gral. Carlos Ibañez del Campo",
      dias: 7,
      comunas: Object.freeze([
        "Aysén", "Chile Chico", "Cisnes", "Cochrane", "Coyhaique", "Guaitecas",
        "Lago Verde", "O’higgins", "Río Ibáñez", "Tortel"
      ])
    }),
    Object.freeze({
      region: "Región de Magallanes y de la Antártica Chilena",
      dias: 9,
      comunas: Object.freeze([
        "Antártica", "Cabo de Hornos", "Laguna Blanca", "Natales", "Porvenir",
        "Primavera", "Punta Arenas", "Río Verde", "San Gregorio", "Timaukel",
        "Torres del Paine"
      ])
    })
  ]);


  /* Largos máximos de los datos de envío. Sumados caben en los 220
   * caracteres de dirección que hoy guarda la planilla. */
  const BLUE_EXPRESS_LARGOS = Object.freeze({
    calle: 70,
    numero: 10,
    depto: 20,
    // Desde el 27-dic-2026 depto y referencia van en un solo campo
    // ("referencia"); se mantiene el largo de Blue Express.
    referencia: 60
  });

    let requestPending = false;
    let pendingAction = "";
    let requestTimeout = null;
    let countdownTimer = null;
    let pendingDeliveryData = null;

    let turnstileWidgetId = null;
    let turnstileToken = "";
    let datosFormulario = null;

  createCheckoutInterface();
  installCheckoutInterception();
  restoreActiveReservation();

  window.addEventListener("message", handleAppsScriptMessage);

  function createCheckoutInterface() {
    if (document.querySelector("[data-checkout-overlay]")) {
      return;
    }

    document.body.insertAdjacentHTML(
      "beforeend",
      `
      <div
        class="checkout-overlay"
        data-clarity-mask="true"
        data-checkout-overlay
        aria-hidden="true">

        <section
          class="checkout-panel"
          data-checkout-panel
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-title">

          <header class="checkout-header">
            <div>
              <span class="checkout-eyebrow">RUMBO CORCEL</span>
              <h2 id="checkout-title">Datos de compra</h2>
            </div>

            <button
              class="checkout-close"
              type="button"
              data-checkout-close
              aria-label="Cerrar">
              ×
            </button>
          </header>

          <div
            class="checkout-body"
            data-checkout-body>

            <p class="checkout-intro">
              Completa tus datos para reservar las unidades
              durante 30 minutos.
            </p>

            <form data-checkout-form>
              <label class="checkout-field">
                <span>Nombre completo</span>
                <input
                  type="text"
                  name="nombre"
                  maxlength="120"
                  autocomplete="name"
                  required>
              </label>

              <label class="checkout-field">
                <span>Correo electrónico</span>
                <input
                  type="email"
                  name="correo"
                  maxlength="160"
                  autocomplete="email"
                  required>
              </label>

              <label class="checkout-field">
                <span>WhatsApp</span>
                <input
                  type="tel"
                  name="whatsapp"
                  maxlength="30"
                  autocomplete="tel"
                  placeholder="+56 9 1234 5678"
                  required>
              </label>

              <div class="checkout-grid">
                <label class="checkout-field">
                  <span>Región</span>
                  <input
                    type="text"
                    name="region"
                    maxlength="100"
                    autocomplete="address-level1"
                    required>
                </label>

                <label class="checkout-field">
                  <span>Comuna</span>
                  <input
                    type="text"
                    name="comuna"
                    maxlength="100"
                    autocomplete="address-level2"
                    required>
                </label>
              </div>

              <label class="checkout-field">
                <span>Dirección</span>
                <textarea
                  name="direccion"
                  maxlength="220"
                  rows="3"
                  autocomplete="street-address"
                  required></textarea>
              </label>

              <input
                type="hidden"
                name="tipoEntrega"
                value="Despacho">

              <div
                class="checkout-error"
                data-checkout-error
                role="alert">
              </div>

              <button
                class="checkout-submit"
                type="submit"
                data-checkout-submit>
                Reservar y ver datos de transferencia
              </button>

              <p class="checkout-legal-note">
                Al continuar, el stock se validará nuevamente.
                La compra solo quedará confirmada después de
                comprobar el depósito.
              </p>
            </form>
          </div>
        </section>
      </div>

      <iframe
        class="checkout-response-frame"
        name="rumboReservaResponse"
        title="Respuesta de la reserva"
        aria-hidden="true">
      </iframe>
      `
    );

    document
      .querySelector("[data-checkout-close]")
      ?.addEventListener("click", closeCheckout);

    document
      .querySelector("[data-checkout-overlay]")
      ?.addEventListener("click", (event) => {
        if (event.target.matches("[data-checkout-overlay]")) {
          closeCheckout();
        }
      });

    document
      .querySelector("[data-checkout-form]")
      ?.addEventListener("submit", submitReservation);

    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        document.body.classList.contains("checkout-is-open") &&
        (!window.rcCapa ||
          window.rcCapa.arriba() ===
            document.querySelector("[data-checkout-panel]"))
      ) {
        closeCheckout();
      }
    });
  }

function obtenerCamposPersonalizacion_(item) {
  if (!item?.personalizacion) {
    return [];
  }

  if (
    item.esKitVirtual &&
    Array.isArray(item.componentesPersonalizables) &&
    item.componentesPersonalizables.length
  ) {
    return item.componentesPersonalizables;
  }

  return [
    {
      sku: item.sku,
      producto: item.name,
      minCaracteres:
        Math.max(
          1,
          Number(item.minCaracteres) || 3
        ),
      maxCaracteres:
        Number(item.maxCaracteres) > 0
          ? Number(item.maxCaracteres)
          : null
    }
  ];
}


function validarPersonalizacionesCarrito_(cart) {
  for (const item of cart) {
    if (!item.personalizacion) {
      continue;
    }

    const campos =
      obtenerCamposPersonalizacion_(item);

    /*
     * La personalización es opcional:
     * si no hay campos, no hay nada que revisar.
     */
    if (!campos.length) {
      continue;
    }

    const unidades =
      Array.isArray(item.personalizaciones)
        ? item.personalizaciones
        : [];

    for (
      let unidadIndex = 0;
      unidadIndex < item.quantity;
      unidadIndex += 1
    ) {
      const unidad =
        unidades[unidadIndex] || {};

      for (const campo of campos) {
        const key =
          String(campo.sku || "")
            .trim()
            .toUpperCase();

        const valor =
          String(unidad[key] || "")
            .trim()
            .toUpperCase();

        if (!valor) {
          continue;
        }

        if (!/^[A-Z0-9]+$/.test(valor)) {
          return {
            ok: false,
            error:
              `La personalización de ${campo.producto} solo puede contener letras A-Z y números 0-9.`
          };
        }

        const min =
          Math.max(
            1,
            Number(campo.minCaracteres) || 3
          );

        const max =
          Number(campo.maxCaracteres) > 0
            ? Number(campo.maxCaracteres)
            : null;

        if (valor.length < min) {
          return {
            ok: false,
            error:
              `La personalización de ${campo.producto} debe tener al menos ${min} caracteres.`
          };
        }

        if (
          max &&
          valor.length > max
        ) {
          return {
            ok: false,
            error:
              `La personalización de ${campo.producto} permite como máximo ${max} caracteres.`
          };
        }
      }

      /*
       * La personalización es opcional:
       * un campo vacío es válido. Si la
       * persona escribe algo, se revisa
       * A-Z/0-9 y el mínimo/máximo de arriba.
       */
    }
  }

  return {
    ok: true,
    error: ""
  };
}


function prepararPersonalizacionesParaEnvio_(item) {
  if (
    !item.personalizacion ||
    !Array.isArray(item.personalizaciones)
  ) {
    return [];
  }

  return item.personalizaciones.map(
    (unidad) => {
      const resultado = {};

      Object.entries(
        unidad || {}
      ).forEach(
        ([sku, valor]) => {
          const limpio =
            String(valor || "")
              .trim()
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, "");

          if (limpio) {
            resultado[
              String(sku)
                .trim()
                .toUpperCase()
            ] = limpio;
          }
        }
      );

      return resultado;
    }
  );
}


  function installCheckoutInterception() {
    document.addEventListener(
      "click",
      (event) => {
        const button = event.target.closest("[data-cart-checkout]");

        if (!button) {
          return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

        let activeReservation = loadActiveReservation();

        /* Una transferencia ya informada no debe impedir una compra nueva:
           si la persona agregó productos, empieza un pedido nuevo. */
        if (
          activeReservation &&
          esPagoInformado_(activeReservation) &&
          loadCart().length > 0
        ) {
          removeActiveReservation();
          activeReservation = null;
        }

        if (activeReservation) {
          if (esPagoInformado_(activeReservation)) {
            showPaymentReportedScreen(activeReservation);
          } else {
            showTransferScreen(activeReservation);
          }

          openCheckout();
          return;
        }

const cart = loadCart();

if (cart.length === 0) {
  showCartToast("Tu carrito está vacío.");
  return;
}

const validacionPersonalizacion =
  validarPersonalizacionesCarrito_(cart);

if (!validacionPersonalizacion.ok) {
  showCartToast(
    validacionPersonalizacion.error
  );

  return;
}

showCheckoutForm();
openCheckout();

if (typeof window.rcMedir === "function") {
  window.rcMedir("iniciar_compra", { items: cart });
}
      },
      true
    );
  }

  function submitReservation(event) {
    event.preventDefault();

    if (requestPending) {
      return;
    }

    const form = event.currentTarget;
    const cart = loadCart();

    if (cart.length === 0) {
      showError("Tu carrito está vacío.");
      return;
    }
    
    const validacionPersonalizacion =
  validarPersonalizacionesCarrito_(cart);

if (!validacionPersonalizacion.ok) {
  showError(
    validacionPersonalizacion.error
  );

  return;
}
    
    if (!turnstileToken) {
  showError(
    "Completa la verificación de seguridad antes de reservar."
  );

  return;
}

    const apiUrlValida =
      /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/
        .test(CHECKOUT_CONFIG.apiUrl);

    if (!apiUrlValida) {
      showError(
        "Falta configurar correctamente la URL de Apps Script en checkout.js."
      );
      return;
    }

    const formData = new FormData(form);

    /* Al copiar un número desde Contactos, el iPhone agrega caracteres
       invisibles que antes hacían rechazar un número bueno. */
    const whatsapp = limpiarTelefono_(formData.get("whatsapp"));
    formData.set("whatsapp", whatsapp);

const digitosWhatsapp = whatsapp.replace(/\D/g, "");

    // Nombre y apellido van por separado, como los pide Blue Express.
    // Al Apps Script le sigue llegando "nombre" con los dos juntos.
    const nombrePila = String(formData.get("nombre") || "").trim();
    const apellido = String(formData.get("apellido") || "").trim();

    if (!nombrePila || !apellido) {
      showError("Completa tu nombre y tu apellido.");
      return;
    }

    formData.set("nombre", `${nombrePila} ${apellido}`);

const formatoWhatsappValido =
  /^\+?[0-9\s().-]+$/.test(whatsapp);

if (
  !formatoWhatsappValido ||
  digitosWhatsapp.length < 8 ||
  digitosWhatsapp.length > 15
) {
  showError(
    "Ingresa un número de WhatsApp válido. Ejemplo: +56 9 1234 5678."
  );
  
  form
    .querySelector('input[name="whatsapp"]')
    ?.focus();

  return;
}

    const tipoEntrega = String(
      formData.get("tipoEntrega") || "Retiro"
    ).trim();

    const esRetiro =
      tipoEntrega === "Retiro";

    const esDelivery =
      tipoEntrega === "Delivery en Rancagua";

    const region = (esRetiro || esDelivery)
      ? CHECKOUT_CONFIG.pickupRegion
      : String(formData.get("region") || "").trim();

    const comuna = esRetiro
      ? CHECKOUT_CONFIG.pickupCommune
      : esDelivery
        ? String(formData.get("deliveryComuna") || "").trim()
        : String(formData.get("comuna") || "").trim();

    const destinatarioBlue = (esRetiro || esDelivery)
      ? null
      : leerDestinatarioBlue(formData, {
          nombre: nombrePila,
          apellido,
          whatsapp,
          region,
          comuna
        });

    if (destinatarioBlue && destinatarioBlue.error) {
      showError(destinatarioBlue.error);

      if (destinatarioBlue.campo) {
        form
          .querySelector(`[name="${destinatarioBlue.campo}"]`)
          ?.focus();
      }

      return;
    }

    const direccion = esRetiro
      ? CHECKOUT_CONFIG.pickupAddress
      : esDelivery
        ? String(formData.get("deliveryDireccion") || "").trim()
        : destinatarioBlue.direccionPlanilla;

    const tramoId = esDelivery
      ? String(formData.get("deliveryTramo") || "").trim()
      : "";

    if (esDelivery && (!comuna || !tramoId || !direccion)) {
      showError(
        "Completa la comuna, el tramo y la dirección para pedir delivery."
      );
      return;
    }

    if (
      !esRetiro &&
      !esDelivery &&
      (!region || !comuna || !direccion)
    ) {
      showError(
        "Completa la región, comuna y dirección para solicitar envío."
      );
      return;
    }

    const estimacionBlue = (esRetiro || esDelivery)
      ? null
      : getBlueExpressTransitEstimate(region);

    const deliveryInfo = esDelivery
      ? getDeliveryQuote(tramoId)
      : null;

    // El Apps Script guarda la dirección tal cual: el tramo y el valor del
    // delivery van al final para que queden a la vista en la planilla.
    let direccionPedido = esDelivery
      ? `${direccion} · DELIVERY tramo ${tramoId} (${deliveryInfo.label}): ${deliveryInfo.texto}`
      : direccion;

    // Envío gratis y regalo (promos.js). Van anotados al final de la
    // dirección, como el tramo del delivery, para verlos en la planilla
    // y en el aviso. El regalo no va como producto: se cobraría.
    const promo = promoDelPedido(tipoEntrega, region);

    if (promo.envioGratis) {
      direccionPedido += " · ENVÍO GRATIS: el envío Blue lo paga Rumbo Corcel";
    }

    if (promo.regalo) {
      direccionPedido += ` · REGALO: 1 ${promo.regalo.toLowerCase()} (BOMB-001), descontar del stock`;
    }

    pendingDeliveryData = {
      tipoEntrega,
      region,
      comuna,
      direccion: direccionPedido,
      transportista: esRetiro
        ? ""
        : esDelivery
          ? "Rumbo Corcel"
          : "Blue Express",
      modalidadEnvio: esRetiro
        ? "Retiro"
        : esDelivery
          ? "Delivery propio"
          : "Por pagar",
      tallaEnvio: (esRetiro || esDelivery)
        ? ""
        : "S",
      cotizacionEnvio: esRetiro
        ? "$0"
        : esDelivery
          ? `${deliveryInfo.texto} (tramo ${tramoId}: ${deliveryInfo.label}); se confirma por WhatsApp`
          : promo.envioGratis
            ? `ENVÍO GRATIS: lo paga Rumbo Corcel; referencial ${formatMoney(promo.envioGratisValor)} domicilio (Blue)`
            : cotizacionPorPagar(region),
      plazoEnvio: esRetiro
        ? "Retiro coordinado"
        : esDelivery
          ? "Entrega coordinada por WhatsApp"
          : estimacionBlue.label,
      plazoDiasHabiles: (esRetiro || esDelivery)
        ? 0
        : estimacionBlue.days
    };

    /* Para mostrar el delivery tal cual en la pantalla de transferencia,
       sin el texto interno que va a la planilla. */
    if (esDelivery) {
      pendingDeliveryData.direccionEntrega = direccion;
      pendingDeliveryData.deliveryValor = deliveryInfo.texto;
      pendingDeliveryData.deliveryTramo = deliveryInfo.label;
    }

    // Datos por separado, en el orden del formulario de Blue Express.
    // El Apps Script de hoy no los lee; quedan listos para cuando tenga
    // columnas propias (ver propuesta en el PR).
    if (destinatarioBlue) {
      pendingDeliveryData.destinatario = destinatarioBlue.datos;
    }

    if (promo.envioGratis || promo.regalo) {
      pendingDeliveryData.rcPromo = promo;
    }

    const payload = {
      action: "crearReserva",
      formato: "iframe",
      origen: window.location.origin,
      
      turnstileToken,
      
      cliente: {
        nombre: String(formData.get("nombre") || "").trim(),
        correo: String(formData.get("correo") || "").trim(),
        whatsapp: String(formData.get("whatsapp") || "").trim(),
        region,
        comuna,
        direccion: direccionPedido,
        tipoEntrega,
        // Solo con la casilla activa: true si la persona la marcó (viene sin marcar).
        ...(NOVEDADES_ACTIVAS
          ? { aceptaNovedades: formData.get("aceptaNovedades") === "si" }
          : {})
      },

      entrega: pendingDeliveryData,

      items: cart.map((item) => ({
  sku:
    String(item.sku || "")
      .trim()
      .toUpperCase(),

  cantidad:
    Math.max(
      1,
      Number(item.quantity) || 1
    ),

  ...(() => {
    const personalizaciones =
      prepararPersonalizacionesParaEnvio_(
        item
      );

    /*
     * Personalización opcional: si no
     * escribió nada, el producto viaja
     * como uno normal, sin grabado.
     */
    const conGrabado =
      personalizaciones.some(
        (unidad) =>
          Object.keys(unidad).length > 0
      );

    return {
      personalizacion: conGrabado,
      personalizaciones:
        conGrabado ? personalizaciones : []
    };
  })()
}))
    };

    pendingAction = "crearReserva";
    setPendingState(true);
    showError("");

    const postForm = document.createElement("form");

    postForm.method = "POST";
    postForm.action = CHECKOUT_CONFIG.apiUrl;
    postForm.target = "rumboReservaResponse";
    postForm.style.display = "none";

    appendHiddenField(postForm, "action", "crearReserva");
    appendHiddenField(postForm, "formato", "iframe");
    appendHiddenField(postForm, "origen", window.location.origin);
    appendHiddenField(postForm, "payload", JSON.stringify(payload));

    document.body.appendChild(postForm);
    postForm.submit();
    postForm.remove();

    window.clearTimeout(requestTimeout);

    requestTimeout = window.setTimeout(() => {
      if (!requestPending) {
        return;
      }

      if (pendingAction === "informarTransferencia") {
        setTransferPendingState(false);
        showError(
          "No pudimos registrar el aviso todavía. Revisa tu conexión " +
          "y vuelve a presionar el botón antes de que venza la reserva."
        );
      } else {
        setPendingState(false);
        reiniciarTurnstile_();
        showError(
          "La reserva está tardando demasiado. Revisa tu conexión " +
          "y vuelve a intentarlo antes de transferir."
        );
      }

      pendingAction = "";
    }, CHECKOUT_CONFIG.requestTimeoutMs);
  }

function isTrustedAppsScriptOrigin(origin) {
  try {
    const url = new URL(origin);
    const hostname = url.hostname;

    if (url.protocol !== "https:") {
      return false;
    }

    return (
      hostname === "script.google.com" ||
      hostname === "script.googleusercontent.com" ||
      hostname === "scriptmac.googleusercontent.com" ||
      hostname.endsWith(".script.googleusercontent.com") ||
      hostname.endsWith("-script.googleusercontent.com") ||
      hostname.endsWith(".scriptmac.googleusercontent.com") ||
      hostname.endsWith("-scriptmac.googleusercontent.com")
    );
  } catch (_error) {
    return false;
  }
}


/* Solo vale una respuesta que viene desde dentro de nuestro propio iframe
   de reserva. Otra página de Apps Script que abra la tienda no puede
   hacerse pasar por la respuesta (por ejemplo, con otros datos bancarios). */
function vieneDeNuestroIframe_(fuente) {
  const iframe = document.querySelector(
    'iframe[name="rumboReservaResponse"]'
  );
  const ventanaIframe = iframe && iframe.contentWindow;

  if (!ventanaIframe || !fuente) {
    return false;
  }

  let ventana = fuente;

  for (let nivel = 0; nivel < 6 && ventana; nivel += 1) {
    if (ventana === ventanaIframe) {
      return true;
    }

    if (ventana === window || ventana.parent === ventana) {
      return false;
    }

    ventana = ventana.parent;
  }

  return false;
}

function handleAppsScriptMessage(event) {

  const response = event.data;

  if (
    !response ||
    typeof response !== "object" ||
    response.tipo !== "rumbo-reserva-respuesta" ||
    typeof response.ok !== "boolean"
  ) {
    return;
  }

  if (!requestPending) {
    return;
  }

  if (!isTrustedAppsScriptOrigin(event.origin)) {
    console.warn(
      "Respuesta de reserva bloqueada:",
      event.origin
    );
    return;
  }

  if (!vieneDeNuestroIframe_(event.source)) {
    console.warn("Respuesta de reserva bloqueada: no viene del iframe de la tienda.");
    return;
  }

  window.clearTimeout(requestTimeout);

  const action = pendingAction;
  pendingAction = "";

  if (action === "informarTransferencia") {
    setTransferPendingState(false);

    if (!response.ok) {
      if (response.reservaVencida) {
        removeActiveReservation();
        renderExpiredReservation();
        return;
      }

      showError(
        response.error ||
        "No fue posible registrar la transferencia."
      );
      return;
    }

    const currentReservation =
      loadStoredReservationWithoutExpiryCheck() || {};

    const updatedReservation = {
      ...currentReservation,
      ...response,
      estado: "Pago informado",
      savedAt: new Date().toISOString()
    };

    saveActiveReservation(updatedReservation);

    if (typeof window.rcMedir === "function") {
      window.rcMedir("pago_informado", {
        id: updatedReservation.rcIdMedicion || "",
        valor: updatedReservation.totalEstimado,
        items: updatedReservation.rcItems || []
      });
    }

    showPaymentReportedScreen(updatedReservation);
    return;
  }

  setPendingState(false);

  if (!response.ok) {
    /* La verificación sirve una sola vez: sin reiniciarla, el segundo
       intento fallaba aunque la persona corrigiera sus datos. */
    reiniciarTurnstile_();
    showError(
      response.error ||
      "No fue posible crear la reserva."
    );
    return;
  }

  const reservation = {
    ...response,
    entrega:
      response.entrega ||
      pendingDeliveryData ||
      null,
    savedAt: new Date().toISOString()
  };

  /* Envío gratis y regalo, para mostrarlos en la pantalla de transferencia
     aunque el Apps Script no los devuelva. */
  reservation.rcPromo =
    (pendingDeliveryData && pendingDeliveryData.rcPromo) || null;

  pendingDeliveryData = null;

  /* Para medir la compra sin datos del cliente: id al azar y productos */
  reservation.rcIdMedicion =
    "RW-" + Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2, 8);
  /* Copia del carrito: si la reserva vence, se devuelve al carrito
     para no obligar a buscar y agregar todo de nuevo. */
  reservation.carritoCopia = loadCart();

  reservation.rcItems = loadCart().map((item) => ({
    sku: item.sku,
    name: item.name,
    price: item.price,
    quantity: item.quantity
  }));

  saveActiveReservation(reservation);

  if (typeof window.rcMedir === "function") {
    window.rcMedir("reserva_creada", {
      valor: reservation.totalEstimado,
      entrega: reservation.entrega?.tipoEntrega || ""
    });
  }

  clearVisibleCart();
  showTransferScreen(reservation);
}

  function showCheckoutForm() {
    window.clearInterval(countdownTimer);

    const body = document.querySelector("[data-checkout-body]");
    const title = document.querySelector("#checkout-title");

    if (!body || !title) {
      return;
    }

    title.textContent = "Datos de compra";

    body.innerHTML = `
      ${checkoutStepsMarkup(1)}

      ${orderSummaryMarkup()}

      <p class="checkout-intro">
        Tus datos y cómo lo recibes. Sin crear cuenta.
        Te guardamos las unidades por 30 minutos.
      </p>

      <form data-checkout-form>
        <div class="checkout-grid">
          <label class="checkout-field">
            <span>Nombre</span>
            <input
              type="text"
              name="nombre"
              maxlength="60"
              autocomplete="given-name"
              placeholder="Ej.: Juan"
              required>
          </label>

          <label class="checkout-field">
            <span>Apellido</span>
            <input
              type="text"
              name="apellido"
              maxlength="60"
              autocomplete="family-name"
              placeholder="Ej.: Pérez"
              required>
          </label>
        </div>

        <label class="checkout-field">
          <span>Correo electrónico</span>
          <input
            type="email"
            name="correo"
            maxlength="160"
            autocomplete="email"
            required>
        </label>

        <label class="checkout-field">
          <span>WhatsApp</span>
          <input
            type="tel"
            name="whatsapp"
            maxlength="30"
            autocomplete="tel"
            placeholder="+56 9 1234 5678"
            required>
        </label>

        <fieldset class="checkout-delivery">
          <legend>¿Cómo quieres recibir tu compra?</legend>

          <div class="delivery-options">
            <label class="delivery-option">
              <input
                type="radio"
                name="tipoEntrega"
                value="Retiro"
                checked>

              <span>
                <strong>Retiro en Rancagua</strong>
                <small>Sin costo de envío</small>
              </span>
            </label>

            <label class="delivery-option">
              <input
                type="radio"
                name="tipoEntrega"
                value="Delivery en Rancagua">

              <span>
                <strong>Delivery en Rancagua</strong>
                <small>Rancagua y alrededores</small>
              </span>
            </label>

            <label class="delivery-option">
              <input
                type="radio"
                name="tipoEntrega"
                value="Envío por pagar">

              <span>
                <strong>Envío por pagar</strong>
                <small>Mediante Blue Express</small>
              </span>
            </label>
          </div>
        </fieldset>

        <div
          class="delivery-panel"
          data-pickup-panel>

          <strong>Dirección de retiro</strong>

          <p>
            ${escapeHtml(CHECKOUT_CONFIG.pickupAddress)}
          </p>

          <small>
            Después de confirmar el pago nos pondremos en contacto
            para coordinar el día y horario.
          </small>
        </div>

        <div
          class="delivery-panel"
          data-delivery-panel
          hidden>

          <div class="checkout-grid">
            <label class="checkout-field">
              <span>Comuna</span>

              <select
                name="deliveryComuna"
                autocomplete="address-level2"
                data-delivery-field
                disabled>
                <option value="">Selecciona tu comuna</option>
                ${CHECKOUT_CONFIG.deliveryComunas
                  .map((c) => `<option>${escapeHtml(c)}</option>`)
                  .join("")}
              </select>
            </label>

            <label class="checkout-field">
              <span>Distancia desde Rancagua centro</span>

              <select
                name="deliveryTramo"
                data-delivery-field
                disabled>
                <option value="">Elige el tramo</option>
                ${CHECKOUT_CONFIG.deliveryTramos
                  .map((t) => `<option value="${t.id}">${escapeHtml(t.label)}</option>`)
                  .join("")}
              </select>
            </label>
          </div>

          <label class="checkout-field">
            <span>Dirección de entrega</span>

            <textarea
              name="deliveryDireccion"
              maxlength="220"
              rows="3"
              autocomplete="street-address"
              placeholder="Calle, número, departamento o indicaciones"
              data-delivery-field
              disabled></textarea>
          </label>

          <div class="shipping-note">
            <strong>Delivery de Rumbo Corcel</strong>

            <p data-delivery-price>
              Elige tu tramo para ver el valor.
            </p>

            <p class="shipping-disclaimer">
              Confirmamos el tramo exacto con tu dirección por WhatsApp,
              y coordinamos el día y la hora contigo. El delivery se
              paga aparte del total de la transferencia.
            </p>
          </div>
        </div>

        <div
          class="delivery-panel"
          data-shipping-panel
          hidden>

          <p class="shipping-fields-intro">
            Pedimos los mismos datos que Blue Express para crear
            el envío a tu nombre.
          </p>

          <label class="checkout-field">
            <span>RUT de quien recibe</span>

            <input
              type="text"
              name="rut"
              maxlength="16"
              autocomplete="off"
              inputmode="text"
              placeholder="Ej.: 12345678-9"
              data-shipping-field
              disabled>
          </label>

          <div class="checkout-grid">
            <label class="checkout-field">
              <span>Región</span>

              <select
                name="region"
                autocomplete="address-level1"
                data-shipping-field
                disabled>
                <option value="">Selecciona una región</option>
                ${BLUE_EXPRESS_REGIONES
                  .map((r) => `<option>${escapeHtml(r.region)}</option>`)
                  .join("")}
              </select>
            </label>

            <label class="checkout-field">
              <span>Comuna</span>

              <select
                name="comuna"
                autocomplete="address-level2"
                data-shipping-field
                disabled>
                <option value="">Primero elige la región</option>
              </select>
            </label>
          </div>

          <label class="checkout-field">
            <span>Calle</span>

            <input
              type="text"
              name="calle"
              maxlength="${BLUE_EXPRESS_LARGOS.calle}"
              autocomplete="address-line1"
              placeholder="Ej.: San Martín"
              data-shipping-field
              disabled>
          </label>

          <div class="checkout-grid">
            <div class="checkout-field">
              <label for="rc-envio-numero">Número</label>

              <input
                id="rc-envio-numero"
                type="text"
                name="numero"
                maxlength="${BLUE_EXPRESS_LARGOS.numero}"
                inputmode="text"
                autocapitalize="characters"
                placeholder="Ej.: 342"
                data-shipping-field
                data-shipping-numero
                disabled>

              <label class="checkout-sin-numero">
                <input
                  type="checkbox"
                  name="sinNumero"
                  value="si"
                  data-shipping-optional
                  data-shipping-sin-numero
                  disabled>
                <span>Sin número</span>
              </label>
            </div>

            <label class="checkout-field">
              <span>Depto, oficina o referencia (opcional)</span>

              <input
                type="text"
                name="referencia"
                maxlength="${BLUE_EXPRESS_LARGOS.referencia}"
                autocomplete="address-line2"
                placeholder="Ej.: Depto 93 A, frente a la plaza"
                data-shipping-optional
                disabled>
            </label>
          </div>

          <div class="shipping-note">
            <strong data-shipping-note-title>Envío por pagar vía Blue Express</strong>

            <p data-shipping-note-text>
              El total de la transferencia corresponde solo a los
              productos. El envío se paga al transportista al recibir.
            </p>

            <div
              class="shipping-estimate"
              data-shipping-estimate
              hidden>

              <span data-shipping-cost-label hidden>Envío referencial, por pagar</span>
              <strong data-shipping-cost-value hidden>—</strong>
              <small data-shipping-cost-detail hidden></small>

              <span>Tiempo estimado de tránsito</span>
              <strong data-shipping-estimate-value>—</strong>

              <small>
                Contado desde que Blue Express recibe físicamente el
                paquete. No incluye validación del pago ni preparación
                del pedido por Rumbo Corcel.
              </small>
            </div>

            <p class="shipping-disclaimer">
              Es una referencia. El plazo definitivo aparecerá en el
              seguimiento una vez generado el número de OS.
            </p>
          </div>
        </div>
        ${NOVEDADES_ACTIVAS ? `<label class="checkout-optin">
          <input
            type="checkbox"
            name="aceptaNovedades"
            value="si">

          <span>
            Quiero recibir por correo novedades y recordatorios
            de mi racha. Máximo uno al mes y te puedes dar de
            baja cuando quieras.
          </span>
        </label>` : ""}

        <div class="turnstile-section">
  <p>
    Verificación de seguridad
  </p>

  <div
    class="turnstile-container"
    data-turnstile-container>
  </div>

  <small>
    Esta verificación evita reservas automáticas
    o maliciosas del inventario.
  </small>
</div>

        <div
          class="checkout-error"
          data-checkout-error
          role="alert">
        </div>

        <button
          class="checkout-submit"
          type="submit"
          data-checkout-submit>
          Reservar y ver datos de transferencia
        </button>

        <p class="checkout-legal-note">
          Al continuar, el stock se validará nuevamente.
          La compra solo quedará confirmada después de
          comprobar el depósito.
        </p>

        <p class="checkout-ayuda-wsp">
          ¿Algo no te deja terminar la compra?
          <a
            href="${escapeHtml(enlaceWhatsappPedido_())}"
            target="_blank"
            rel="noopener noreferrer"
            data-checkout-ayuda-wsp>
            Escríbenos por WhatsApp con tu pedido
          </a>
        </p>
      </form>
    `;

    const form =
      body.querySelector("[data-checkout-form]");

    form?.addEventListener(
      "submit",
      submitReservation
    );

    installDeliveryOptionHandlers(form);
    restaurarDatosFormulario_(form);

    form?.addEventListener("input", () => guardarDatosFormulario_(form));
    form?.addEventListener("change", () => guardarDatosFormulario_(form));

    renderTurnstileWidget(form);
  }

  /* Lo que la persona escribió se recuerda mientras siga en la página
     (solo en memoria, no se guarda en el teléfono). Antes, cerrar el
     formulario para cambiar una cantidad borraba todos los datos. */
  function guardarDatosFormulario_(form) {
    if (!form) {
      return;
    }

    const datos = {};

    form
      .querySelectorAll("input[name], select[name], textarea[name]")
      .forEach((campo) => {
        if (
          campo.name === "cf-turnstile-response" ||
          campo.type === "hidden"
        ) {
          return;
        }

        if (campo.type === "radio") {
          if (campo.checked) {
            datos[campo.name] = campo.value;
          }
          return;
        }

        datos[campo.name] =
          campo.type === "checkbox" ? campo.checked : campo.value;
      });

    datosFormulario = datos;
  }

  function restaurarDatosFormulario_(form) {
    if (!form || !datosFormulario) {
      return;
    }

    const datos = datosFormulario;
    const campo = (nombre) =>
      form.querySelector(`[name="${nombre}"]:not([type="radio"])`);
    const avisar = (el) =>
      el.dispatchEvent(new Event("change", { bubbles: true }));

    /* Primero la forma de entrega y la región: activan y llenan los
       demás campos (comunas, número, tramo). */
    if (datos.tipoEntrega) {
      const radio = Array.from(
        form.querySelectorAll('input[name="tipoEntrega"]')
      ).find((r) => r.value === datos.tipoEntrega);

      if (radio) {
        radio.checked = true;
        avisar(radio);
      }
    }

    const region = campo("region");
    if (region && datos.region) {
      region.value = datos.region;
      avisar(region);
    }

    Object.entries(datos).forEach(([nombre, valor]) => {
      if (nombre === "tipoEntrega" || nombre === "region") {
        return;
      }

      const el = campo(nombre);
      if (!el) {
        return;
      }

      if (el.type === "checkbox") {
        if (el.checked !== Boolean(valor)) {
          el.checked = Boolean(valor);
          avisar(el);
        }
        return;
      }

      if (el.value !== valor) {
        el.value = valor;
        if (el.tagName === "SELECT") {
          avisar(el);
        }
      }
    });
  }
  
  /* Pedido armado para WhatsApp, por si algo impide reservar en la web. */
  function enlaceWhatsappPedido_() {
    const lineas = loadCart().map(
      (item) =>
        `${Number(item.quantity) || 1} × ${item.name || item.sku} (${item.sku})`
    );

    const texto = [
      "Hola Rumbo Corcel, no pude terminar la compra en la web. Quiero:",
      ...lineas,
      `Total productos: ${formatMoney(getCartSubtotal())}`,
      ...(window.RC_PROMOS
        ? window.RC_PROMOS.lineasWhatsApp(getCartSubtotal(), loadCart())
        : [])
    ].join("\n");

    return `https://wa.me/56920861795?text=${encodeURIComponent(texto)}`;
  }

  function reiniciarTurnstile_() {
    turnstileToken = "";

    const submitButton = document.querySelector("[data-checkout-submit]");

    if (submitButton) {
      submitButton.disabled = true;
    }

    if (
      turnstileWidgetId !== null &&
      window.turnstile &&
      typeof window.turnstile.reset === "function"
    ) {
      try {
        window.turnstile.reset(turnstileWidgetId);
      } catch (_error) {
        // Si no se pudo reiniciar, el botón queda habilitado de nuevo
        // para que el envío muestre el aviso de verificación.
        if (submitButton) {
          submitButton.disabled = false;
        }
      }
    }
  }

  function renderTurnstileWidget(form, intento = 0) {
  if (!form || !form.isConnected) {
    return;
  }

  const container =
    form.querySelector(
      "[data-turnstile-container]"
    );

  const submitButton =
    form.querySelector(
      "[data-checkout-submit]"
    );

  if (!container) {
    return;
  }

  /*
   * Esperar a que el script externo
   * de Cloudflare termine de cargar.
   */
  if (
    !window.turnstile ||
    typeof window.turnstile.render !==
      "function"
  ) {
    /* Si a los ~10 s no cargó (bloqueador de anuncios, mala señal),
       se avisa en vez de dejar el espacio vacío sin explicación. */
    if (intento === 66) {
      if (submitButton) {
        submitButton.disabled = true;
      }

      showError(
        "No cargó la verificación de seguridad. Revisa tu conexión, " +
        "desactiva el bloqueador de anuncios para esta página o " +
        "escríbenos por WhatsApp con el enlace de abajo."
      );
    }

    window.setTimeout(
      () => {
        renderTurnstileWidget(form, intento + 1);
      },
      150
    );

    return;
  }

  /*
   * Eliminar un widget anterior
   * si se vuelve a abrir el checkout.
   */
  if (turnstileWidgetId !== null) {
    try {
      window.turnstile.remove(
        turnstileWidgetId
      );
    } catch (_error) {
      // El widget anterior ya no existía.
    }
  }

  turnstileToken = "";

  if (submitButton) {
    submitButton.disabled = true;
  }

  turnstileWidgetId =
    window.turnstile.render(
      container,
      {
        sitekey:
          CHECKOUT_CONFIG
            .turnstileSiteKey,

        theme: "light",
        size: "flexible",
        action: "crear_reserva",

        callback(token) {
          turnstileToken =
            String(token || "");

          if (submitButton) {
            submitButton.disabled = false;
          }

          showError("");
        },

        "expired-callback"() {
          turnstileToken = "";

          if (submitButton) {
            submitButton.disabled = true;
          }

          showError(
            "La verificación de seguridad venció. Complétala nuevamente."
          );
        },

        "error-callback"() {
          turnstileToken = "";

          if (submitButton) {
            submitButton.disabled = true;
          }

          showError(
            "No pudimos completar la verificación de seguridad. Recarga la página e inténtalo nuevamente, o escríbenos por WhatsApp con el enlace de abajo."
          );

          return true;
        }
      }
    );
}


  function installDeliveryOptionHandlers(form) {
    if (!form) {
      return;
    }

    const radios = Array.from(
      form.querySelectorAll(
        'input[name="tipoEntrega"]'
      )
    );

    const pickupPanel =
      form.querySelector("[data-pickup-panel]");

    const shippingPanel =
      form.querySelector("[data-shipping-panel]");

    const deliveryPanel =
      form.querySelector("[data-delivery-panel]");

    const deliveryFields = Array.from(
      form.querySelectorAll("[data-delivery-field]")
    );

    const deliveryTramoField =
      form.querySelector('select[name="deliveryTramo"]');

    const deliveryPriceBox =
      form.querySelector("[data-delivery-price]");

    const updateDeliveryPrice = () => {
      if (!deliveryPriceBox) {
        return;
      }

      const tramoId = String(
        deliveryTramoField?.value || ""
      ).trim();

      if (!tramoId) {
        deliveryPriceBox.textContent =
          "Elige tu tramo para ver el valor.";
        updateOrderSummary(form);
        return;
      }

      const quote = getDeliveryQuote(tramoId);

      deliveryPriceBox.textContent = `Delivery: ${quote.texto}`;

      updateOrderSummary(form);
    };

    const shippingFields = Array.from(
      form.querySelectorAll(
        "[data-shipping-field]"
      )
    );

    const regionField =
      form.querySelector('select[name="region"]');

    const comunaField =
      form.querySelector('select[name="comuna"]');

    const optionalShippingFields = Array.from(
      form.querySelectorAll("[data-shipping-optional]")
    );

    const numeroField =
      form.querySelector("[data-shipping-numero]");

    const sinNumeroField =
      form.querySelector("[data-shipping-sin-numero]");

    const updateComunas = () => {
      if (!comunaField) {
        return;
      }

      const comunas = comunasBlueOrdenadas(regionField?.value);
      const anterior = comunaField.value;

      comunaField.innerHTML = comunas.length
        ? `<option value="">Selecciona tu comuna</option>` +
          comunas
            .map((c) => `<option>${escapeHtml(c)}</option>`)
            .join("")
        : `<option value="">Primero elige la región</option>`;

      if (comunas.includes(anterior)) {
        comunaField.value = anterior;
      }
    };

    const updateNumero = () => {
      if (!numeroField) {
        return;
      }

      const envioActivo = !regionField?.disabled;
      const sinNumero = Boolean(sinNumeroField?.checked);

      numeroField.disabled = !envioActivo || sinNumero;
      numeroField.required = envioActivo && !sinNumero;

      if (sinNumero) {
        numeroField.value = "";
      }
    };

    const estimateBox =
      form.querySelector("[data-shipping-estimate]");

    const estimateValue =
      form.querySelector("[data-shipping-estimate-value]");

    const costLabel =
      form.querySelector("[data-shipping-cost-label]");

    const costValue =
      form.querySelector("[data-shipping-cost-value]");

    const costDetail =
      form.querySelector("[data-shipping-cost-detail]");

    const noteTitle =
      form.querySelector("[data-shipping-note-title]");

    const noteText =
      form.querySelector("[data-shipping-note-text]");

    const updateShippingCost = (region) => {
      const tarifa = getBlueExpressShippingQuote(region);
      const subtotal = getCartSubtotal();
      const gratis = Boolean(
        tarifa && envioGratisBlue(subtotal, tarifa.zona)
      );

      if (noteTitle) {
        noteTitle.textContent = gratis
          ? "Envío gratis vía Blue Express"
          : "Envío por pagar vía Blue Express";
      }

      if (noteText) {
        noteText.textContent = gratis
          ? "Tu compra pasa el monto del envío gratis: el envío lo " +
            "pagamos nosotros y transfieres solo los productos."
          : "El total de la transferencia corresponde solo a los " +
            "productos. El envío se paga al transportista al recibir.";
      }

      [costLabel, costValue, costDetail].forEach((el) => {
        if (el) {
          el.hidden = !tarifa;
        }
      });

      if (!tarifa) {
        return;
      }

      if (costLabel) {
        costLabel.textContent = gratis
          ? "Envío"
          : "Envío referencial, por pagar";
      }

      if (gratis) {
        if (costValue) {
          costValue.textContent = "Gratis";
        }

        if (costDetail) {
          costDetail.textContent =
            "Lo pagamos nosotros a Blue Express.";
        }

        return;
      }

      if (costValue) {
        costValue.textContent =
          `${formatMoney(tarifa.domicilio)} a domicilio`;
      }

      if (costDetail) {
        const falta =
          window.RC_PROMOS &&
          window.RC_PROMOS.config.envioGratis.activo
            ? window.RC_PROMOS.umbralEnvio(tarifa.zona) - subtotal
            : 0;

        costDetail.textContent =
          `O ${formatMoney(tarifa.punto)} si lo retiras en un Punto Blue. ` +
          `Paquete de hasta 3 kg, según el cotizador de Blue Express ` +
          `del ${tarifa.cotizadoEl}. Lo pagas a Blue al recibir y el ` +
          `valor final lo fija Blue.` +
          (falta > 0
            ? ` Te faltan ${formatMoney(falta)} para envío gratis.`
            : "");
      }
    };

    const updateShippingEstimate = () => {
      const region = String(
        regionField?.value || ""
      ).trim();

      if (!region) {
        if (estimateBox) {
          estimateBox.hidden = true;
        }

        if (estimateValue) {
          estimateValue.textContent = "—";
        }

        updateShippingCost("");
        updateOrderSummary(form);

        return;
      }

      updateShippingCost(region);
      updateOrderSummary(form);

      const estimate =
        getBlueExpressTransitEstimate(region);

      if (estimateValue) {
        estimateValue.textContent = estimate.label;
      }

      if (estimateBox) {
        estimateBox.hidden = false;
      }
    };

    const updateDeliveryView = () => {
      const selected =
        form.querySelector(
          'input[name="tipoEntrega"]:checked'
        )?.value || "Retiro";

      const esEnvio =
        selected === "Envío por pagar";

      const esDelivery =
        selected === "Delivery en Rancagua";

      if (pickupPanel) {
        pickupPanel.hidden = esEnvio || esDelivery;
      }

      if (deliveryPanel) {
        deliveryPanel.hidden = !esDelivery;
      }

      deliveryFields.forEach((field) => {
        field.disabled = !esDelivery;
        field.required = esDelivery;
      });

      if (esDelivery) {
        updateDeliveryPrice();
      }

      if (shippingPanel) {
        shippingPanel.hidden = !esEnvio;
      }

      shippingFields.forEach((field) => {
        field.disabled = !esEnvio;
        field.required = esEnvio;
      });

      optionalShippingFields.forEach((field) => {
        field.disabled = !esEnvio;
      });

      updateNumero();

      if (esEnvio) {
        updateShippingEstimate();
      } else if (estimateBox) {
        estimateBox.hidden = true;
      }

      updateOrderSummary(form);
      showError("");
    };

    radios.forEach((radio) => {
      radio.addEventListener(
        "change",
        updateDeliveryView
      );
    });

    regionField?.addEventListener(
      "change",
      () => {
        updateComunas();
        updateShippingEstimate();
      }
    );

    sinNumeroField?.addEventListener(
      "change",
      updateNumero
    );

    deliveryTramoField?.addEventListener(
      "change",
      updateDeliveryPrice
    );

    updateDeliveryView();
  }


  /*
   * Pasos de la compra y resumen con el total desde el inicio
   * (sin sorpresas: el cliente ve qué paga antes de dejar sus datos).
   */
  function checkoutStepsMarkup(pasoActual) {
    const pasos = ["Datos y entrega", "Transferencia", "Confirmación"];

    return `
      <ol class="checkout-pasos" aria-label="Paso ${pasoActual} de ${pasos.length}">
        ${pasos.map((nombre, i) => {
          const n = i + 1;
          const estado = n < pasoActual ? "hecho" : n === pasoActual ? "actual" : "";
          return `
            <li class="checkout-paso ${estado}"${n === pasoActual ? ' aria-current="step"' : ""}>
              <span class="checkout-paso-num" aria-hidden="true">${n < pasoActual ? "✓" : n}</span>
              <span class="checkout-paso-nombre">${nombre}</span>
            </li>`;
        }).join("")}
      </ol>`;
  }

  function orderSummaryMarkup() {
    const cart = loadCart();
    const unidades = cart.reduce((n, item) => n + (Number(item.quantity) || 1), 0);

    const filas = cart.map((item) => `
      <li>
        <span>${escapeHtml(item.name || item.sku)}${Number(item.quantity) > 1 ? ` × ${Number(item.quantity)}` : ""}</span>
        <span>${formatMoney((Number(item.price) || 0) * (Number(item.quantity) || 1))}</span>
      </li>`).join("");

    return `
      <section class="checkout-resumen" aria-label="Resumen de tu compra" data-order-summary>
        <details class="checkout-resumen-detalle">
          <summary>
            <span>${unidades === 1 ? "1 producto" : `${unidades} productos`}</span>
            <span class="checkout-resumen-ver">Ver detalle</span>
          </summary>
          <ul>${filas}</ul>
        </details>

        <div class="checkout-resumen-linea">
          <span>Entrega</span>
          <span data-summary-entrega>Retiro en Rancagua · sin costo</span>
        </div>

        <div class="checkout-resumen-total">
          <span data-summary-total-label>Total</span>
          <strong data-summary-total>${formatMoney(getCartSubtotal())}</strong>
        </div>

        <p class="checkout-resumen-nota" data-summary-nota hidden></p>
      </section>`;
  }

  function updateOrderSummary(form) {
    const summary = document.querySelector("[data-order-summary]");

    if (!summary || !form) {
      return;
    }

    const entregaEl = summary.querySelector("[data-summary-entrega]");
    const totalEl = summary.querySelector("[data-summary-total]");
    const totalLabelEl = summary.querySelector("[data-summary-total-label]");
    const notaEl = summary.querySelector("[data-summary-nota]");

    const subtotal = getCartSubtotal();

    const selected =
      form.querySelector('input[name="tipoEntrega"]:checked')?.value || "Retiro";

    let entrega = "Retiro en Rancagua · sin costo";
    let totalLabel = "Total";
    let nota = "";

    if (selected === "Delivery en Rancagua") {
      const tramoId = String(
        form.querySelector('select[name="deliveryTramo"]')?.value || ""
      ).trim();

      if (!tramoId) {
        entrega = "Delivery · elige tu tramo";
      } else {
        const quote = getDeliveryQuote(tramoId);

        if (quote.precio === 0) {
          entrega = "Delivery gratis";
        } else {
          entrega = `Delivery ${quote.texto}`;
          totalLabel = "Total a transferir";
          nota = `Más ${quote.texto} del delivery, que se paga aparte. Total con delivery: ${formatMoney(subtotal + quote.precio)}.`;
        }
      }
    } else if (selected === "Envío por pagar") {
      const tarifa = getBlueExpressShippingQuote(
        form.querySelector('select[name="region"]')?.value
      );

      const gratis = tarifa && envioGratisBlue(subtotal, tarifa.zona);

      totalLabel = "Total a transferir";

      if (gratis) {
        entrega = "Blue Express · envío gratis";
        nota = "El envío por Blue Express corre por nuestra cuenta.";
      } else {
        entrega = tarifa
          ? `Blue Express · por pagar · aprox. ${formatMoney(tarifa.domicilio)}`
          : "Blue Express · por pagar";
        nota = tarifa
          ? `El envío lo pagas a Blue Express al recibir tu paquete: aprox. ${formatMoney(tarifa.domicilio)} a domicilio o ${formatMoney(tarifa.punto)} en un Punto Blue.` +
            (window.RC_PROMOS && window.RC_PROMOS.config.envioGratis.activo
              ? ` Envío gratis desde ${formatMoney(window.RC_PROMOS.umbralEnvio(tarifa.zona))}.`
              : "")
          : "El envío lo pagas a Blue Express al recibir tu paquete.";
      }
    }

    if (window.RC_PROMOS && window.RC_PROMOS.ganaRegalo(subtotal, loadCart())) {
      nota = [nota, "Incluye de regalo una bombilla de acero."]
        .filter(Boolean)
        .join(" ");
    }

    if (entregaEl) entregaEl.textContent = entrega;
    if (totalLabelEl) totalLabelEl.textContent = totalLabel;
    if (totalEl) totalEl.textContent = formatMoney(subtotal);

    if (notaEl) {
      notaEl.textContent = nota;
      notaEl.hidden = !nota;
    }
  }

  function getCartSubtotal() {
    return loadCart().reduce(
      (sum, item) =>
        sum +
        (Number(item.price) || 0) *
          (Number(item.quantity) || 1),
      0
    );
  }

  function getDeliveryQuote(tramoId) {
    const tramo = CHECKOUT_CONFIG.deliveryTramos.find(
      (t) => t.id === String(tramoId)
    ) || CHECKOUT_CONFIG.deliveryTramos[0];

    const precio = tramo.precio;

    return {
      label: tramo.label,
      precio,
      texto: precio === 0 ? "gratis" : formatMoney(precio)
    };
  }

  function buscarRegionBlue(region) {
    const nombre = String(region || "").trim();

    return BLUE_EXPRESS_REGIONES.find(
      (r) => r.region === nombre
    ) || null;
  }

  function comunasBlueOrdenadas(region) {
    const encontrada = buscarRegionBlue(region);

    if (!encontrada) {
      return [];
    }

    return encontrada.comunas
      .slice()
      .sort((a, b) => a.localeCompare(b, "es"));
  }

  /* RUT chileno: acepta puntos, espacios o guion y lo deja como lo pide
   * Blue Express (12345678-9). Devuelve "" si el dígito verificador no calza. */
  function normalizarRut(valor) {
    const limpio = String(valor || "")
      .replace(/[^0-9kK]/g, "")
      .toUpperCase();

    if (limpio.length < 7 || limpio.length > 9) {
      return "";
    }

    const cuerpo = limpio.slice(0, -1);
    const dv = limpio.slice(-1);

    if (!/^[0-9]+$/.test(cuerpo)) {
      return "";
    }

    let suma = 0;
    let factor = 2;

    for (let i = cuerpo.length - 1; i >= 0; i -= 1) {
      suma += Number(cuerpo[i]) * factor;
      factor = factor === 7 ? 2 : factor + 1;
    }

    const resto = 11 - (suma % 11);
    const esperado = resto === 11 ? "0" : resto === 10 ? "K" : String(resto);

    return dv === esperado ? `${Number(cuerpo)}-${dv}` : "";
  }

  /* Deja solo dígitos, espacios, +, guiones, puntos y paréntesis. */
  function limpiarTelefono_(valor) {
    return String(valor || "")
      .replace(/[^0-9+\s().-]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* Celular como lo pide Blue Express: 9 dígitos que parten con 9. */
  function normalizarCelularBlue(valor) {
    let digitos = String(valor || "").replace(/\D/g, "");

    if (digitos.length === 11 && digitos.startsWith("56")) {
      digitos = digitos.slice(2);
    }

    /* "09 1234 5678" o "+56 09 1234 5678": se quita el 0. */
    if (digitos.length === 10 && digitos.startsWith("09")) {
      digitos = digitos.slice(1);
    }

    return /^9[0-9]{8}$/.test(digitos) ? digitos : "";
  }

  function leerDestinatarioBlue(formData, base) {
    const texto = (campo) =>
      String(formData.get(campo) || "")
        .replace(/\s+/g, " ")
        .trim();

    const rut = normalizarRut(formData.get("rut"));

    if (!rut) {
      return {
        error: "Revisa el RUT de quien recibe. Ejemplo: 12345678-9.",
        campo: "rut"
      };
    }

    const celular = normalizarCelularBlue(base.whatsapp);

    if (!celular) {
      return {
        error:
          "Para el envío con Blue Express necesitamos un celular chileno. " +
          "Ejemplo: +56 9 1234 5678.",
        campo: "whatsapp"
      };
    }

    const regionBlue = buscarRegionBlue(base.region);

    if (!regionBlue) {
      return { error: "Elige la región de entrega.", campo: "region" };
    }

    if (!regionBlue.comunas.includes(base.comuna)) {
      return { error: "Elige la comuna de entrega.", campo: "comuna" };
    }

    const calle = texto("calle").slice(0, BLUE_EXPRESS_LARGOS.calle);
    const sinNumero = formData.get("sinNumero") === "si";
    const numero = sinNumero
      ? ""
      : texto("numero").slice(0, BLUE_EXPRESS_LARGOS.numero);
    const depto = texto("depto").slice(0, BLUE_EXPRESS_LARGOS.depto);
    const referencia = texto("referencia")
      .slice(0, BLUE_EXPRESS_LARGOS.referencia);

    if (!calle) {
      return { error: "Escribe la calle de entrega.", campo: "calle" };
    }

    if (!sinNumero && !numero) {
      return {
        error: "Escribe el número de la dirección o marca \"Sin número\".",
        campo: "numero"
      };
    }

    // Una sola línea para la columna Dirección de la planilla, en el
    // orden de Blue Express, para copiar sin rehacer.
    const direccionPlanilla = [
      `${calle} ${sinNumero ? "S/N" : numero}` +
        (depto ? `, Depto/Of. ${depto}` : ""),
      referencia ? `Ref: ${referencia}` : "",
      `RUT ${rut}`,
      `Cel ${celular}`
    ]
      .filter(Boolean)
      .join(" · ");

    return {
      direccionPlanilla,
      datos: {
        rut,
        nombre: base.nombre,
        apellido: base.apellido,
        celular,
        region: regionBlue.region,
        comuna: base.comuna,
        calle,
        numero,
        sinNumero,
        depto,
        referencia
      }
    };
  }

  /* Envío gratis por Blue según promos.js (sin promos.js, nunca). */
  function envioGratisBlue(subtotal, zona) {
    return Boolean(
      window.RC_PROMOS && window.RC_PROMOS.envioGratis(subtotal, zona)
    );
  }

  function promoDelPedido(tipoEntrega, region) {
    const subtotal = getCartSubtotal();
    const tarifa = getBlueExpressShippingQuote(region);
    const esBlue = tipoEntrega === "Envío por pagar";

    const envioGratis = Boolean(
      esBlue && tarifa && envioGratisBlue(subtotal, tarifa.zona)
    );

    const regalo =
      window.RC_PROMOS &&
      window.RC_PROMOS.ganaRegalo(subtotal, loadCart())
        ? window.RC_PROMOS.config.regalo.nombre
        : "";

    return {
      envioGratis,
      envioGratisValor: envioGratis ? tarifa.domicilio : 0,
      regalo
    };
  }

  function cotizacionPorPagar(region) {
    const tarifa = getBlueExpressShippingQuote(region);

    if (!tarifa) {
      return "Por pagar; valor final determinado por Blue Express";
    }

    return `Por pagar; referencial ${formatMoney(tarifa.domicilio)} domicilio / ` +
      `${formatMoney(tarifa.punto)} Punto (Blue ${tarifa.cotizadoEl}); ` +
      "valor final determinado por Blue Express";
  }

  function getBlueExpressShippingQuote(region) {
    const config = CHECKOUT_CONFIG.blueExpressTarifaReferencial;
    const zona = config.zonaPorRegion[String(region || "").trim()];
    const precios = zona ? config.zonas[zona] : null;

    if (!precios) {
      return null;
    }

    return {
      zona,
      domicilio: precios.domicilio,
      punto: precios.punto,
      cotizadoEl: config.cotizadoEl
    };
  }

  function getBlueExpressTransitEstimate(region) {
    const normalizedRegion = String(
      region || ""
    ).trim();

    const days =
      buscarRegionBlue(normalizedRegion)?.dias ||
      CHECKOUT_CONFIG.blueExpressTransitDays[normalizedRegion] || 2;

    return {
      days,
      label:
        days === 1
          ? "Aproximadamente 1 día hábil"
          : `Aproximadamente ${days} días hábiles`
    };
  }


  function deliverySummaryMarkup(reservation) {
    const entrega =
      reservation.entrega || {};

    const tipoEntrega = String(
      entrega.tipoEntrega || ""
    );

    const esRetiro =
      tipoEntrega === "Retiro";

    if (tipoEntrega === "Delivery en Rancagua") {
      /* Antes caía en el texto de Blue Express ("se paga al transportista")
         y mostraba la línea interna "· DELIVERY tramo …". */
      const direccionDelivery =
        entrega.direccionEntrega ||
        String(entrega.direccion || "").split(" · DELIVERY")[0];

      const lugar = [direccionDelivery, entrega.comuna]
        .filter(Boolean)
        .join(", ");

      const valor = entrega.deliveryValor
        ? `${entrega.deliveryValor}` +
          (entrega.deliveryTramo ? ` (${entrega.deliveryTramo})` : "")
        : "";

      return `
        <div class="delivery-summary">
          <strong>Delivery en Rancagua</strong>

          <p>
            ${escapeHtml(lugar)}
          </p>

          ${
            valor
              ? `<p><strong>Delivery:</strong> ${escapeHtml(valor)}, se paga aparte.</p>`
              : ""
          }

          <small>
            Coordinamos contigo el día y la hora por WhatsApp.
          </small>
        </div>
      `;
    }

    if (esRetiro) {
      return `
        <div class="delivery-summary">
          <strong>Retiro en Rancagua</strong>

          <p>
            ${escapeHtml(
              entrega.direccion ||
              CHECKOUT_CONFIG.pickupAddress
            )}
          </p>
        </div>
      `;
    }

    if (tipoEntrega) {
      const d = entrega.destinatario;

      // Si tenemos los datos por separado, mostramos la dirección limpia
      // para que el cliente la revise igual como irá a Blue Express.
      const calleNumero = d
        ? `${d.calle} ${d.sinNumero ? "S/N" : d.numero}` +
          (d.depto ? `, ${d.depto}` : "") +
          (d.referencia ? ` (Ref: ${d.referencia})` : "")
        : entrega.direccion;

      const destino = [
        calleNumero,
        entrega.comuna,
        entrega.region
      ]
        .filter(Boolean)
        .join(", ");

      const recibe = d
        ? `Recibe: ${d.nombre} ${d.apellido} · RUT ${d.rut} · Cel ${d.celular}`
        : "";

      return `
        <div class="delivery-summary">
          <strong>
            ${
              reservation.rcPromo && reservation.rcPromo.envioGratis
                ? "Envío gratis vía Blue Express"
                : "Envío por pagar vía Blue Express"
            }
          </strong>

          <p>
            ${escapeHtml(destino)}
          </p>

          ${recibe ? `<p>${escapeHtml(recibe)}</p>` : ""}

          <p>
            <strong>Tiempo estimado:</strong>
            ${escapeHtml(
              entrega.plazoEnvio ||
              getBlueExpressTransitEstimate(
                entrega.region
              ).label
            )}
          </p>

          <small>
            Contado desde que Blue Express recibe el paquete.
            ${
              reservation.rcPromo && reservation.rcPromo.envioGratis
                ? "El envío lo pagamos nosotros."
                : "El envío se paga al transportista al recibir."
            }
          </small>
        </div>
      `;
    }

    return "";
  }


  function showTransferScreen(reservation) {
    window.clearInterval(countdownTimer);

    const body = document.querySelector("[data-checkout-body]");
    const title = document.querySelector("#checkout-title");

    if (!body || !title) {
      return;
    }

    title.textContent = "Realiza tu transferencia";

    const transfer = reservation.transferencia || {};

    body.innerHTML = `
      ${checkoutStepsMarkup(2)}

      <div class="reservation-success">
        <span class="reservation-check">✓</span>

        <h3>Unidades reservadas</h3>

        <p>
          Tienes 30 minutos para realizar la transferencia.
          Tu compra todavía no está confirmada.
        </p>
      </div>

      <div class="reservation-countdown">
        <span>Tiempo restante</span>
        <strong data-reservation-countdown>--:--</strong>
      </div>

      ${deliverySummaryMarkup(reservation)}

      ${
        reservation.rcPromo && reservation.rcPromo.regalo
          ? `<p class="rc-promo-nota">Va de regalo en tu pedido: 1 ${escapeHtml(reservation.rcPromo.regalo.toLowerCase())}.</p>`
          : ""
      }

      <div class="transfer-total">
        <span>
          ${
            reservation.entrega?.tipoEntrega === "Envío por pagar" ||
            reservation.entrega?.tipoEntrega === "Delivery en Rancagua"
              ? "Total a transferir por productos"
              : "Total a transferir"
          }
        </span>

        <strong>
          ${formatMoney(reservation.totalEstimado)}
        </strong>
      </div>

      <dl class="transfer-details">
        ${detailRow("Titular", transfer.titular)}
        ${detailRow("RUT", transfer.rut)}
        ${detailRow("Banco", transfer.banco)}
        ${detailRow("Tipo de cuenta", transfer.tipoCuenta)}
        ${detailRow("Número de cuenta", transfer.numeroCuenta)}
        ${detailRow("Correo", transfer.correo)}
      </dl>

      <div class="transfer-warning">
        <strong>Importante</strong>
        <p>
          Aún no se ha generado un código de compra.
          Lo recibirás por correo únicamente después de
          que validemos el depósito.
        </p>
      </div>

      <label class="checkout-field">
        <span>
          Nombre del titular de la cuenta desde la que transferiste
        </span>
        <input
          type="text"
          maxlength="120"
          autocomplete="name"
          data-transfer-holder
          placeholder="Ej.: Miguel O'Hara"
          required>
      </label>

      <div
        class="checkout-error"
        data-checkout-error
        role="alert">
      </div>

      <button
        class="checkout-submit"
        type="button"
        data-transfer-reported>
        Ya realicé la transferencia
      </button>

      <p class="checkout-legal-note">
        Presiona este botón solo después de transferir el total indicado.
        Informar la transferencia no confirma automáticamente la compra.
      </p>
    `;

    body
      .querySelector("[data-transfer-reported]")
      ?.addEventListener(
        "click",
        () => reportTransfer(reservation)
      );

    startCountdown(reservation.reservaHasta);
  }

  function reportTransfer(reservation) {
    if (requestPending) {
      return;
    }

    const holderInput = document.querySelector(
      "[data-transfer-holder]"
    );

    const titularTransferencia = String(
      holderInput?.value || ""
    ).trim();

    if (!titularTransferencia) {
      showError(
        "Escribe el nombre del titular de la cuenta desde la que transferiste."
      );
      holderInput?.focus();
      return;
    }

    const deadline = new Date(
      reservation.reservaHasta
    ).getTime();

    if (
      !Number.isFinite(deadline) ||
      deadline <= Date.now()
    ) {
      renderExpiredReservation();
      return;
    }

    const payload = {
      action: "informarTransferencia",
      formato: "iframe",
      origen: window.location.origin,
      tokenReserva: reservation.tokenReserva,
      titularTransferencia
    };

    pendingAction = "informarTransferencia";
    setTransferPendingState(true);
    showError("");

    const postForm = document.createElement("form");

    postForm.method = "POST";
    postForm.action = CHECKOUT_CONFIG.apiUrl;
    postForm.target = "rumboReservaResponse";
    postForm.style.display = "none";

    appendHiddenField(
      postForm,
      "action",
      "informarTransferencia"
    );

    appendHiddenField(postForm, "formato", "iframe");
    appendHiddenField(postForm, "origen", window.location.origin);
    appendHiddenField(postForm, "payload", JSON.stringify(payload));

    document.body.appendChild(postForm);
    postForm.submit();
    postForm.remove();

    window.clearTimeout(requestTimeout);

    requestTimeout = window.setTimeout(() => {
      if (
        !requestPending ||
        pendingAction !== "informarTransferencia"
      ) {
        return;
      }

      setTransferPendingState(false);
      pendingAction = "";

      showError(
        "No pudimos registrar el aviso todavía. Revisa tu conexión " +
        "y vuelve a presionar el botón antes de que venza la reserva."
      );
    }, CHECKOUT_CONFIG.requestTimeoutMs);
  }

  function showPaymentReportedScreen(reservation) {
    window.clearInterval(countdownTimer);

    const body = document.querySelector("[data-checkout-body]");
    const title = document.querySelector("#checkout-title");

    if (!body || !title) {
      return;
    }

    title.textContent = "Transferencia informada";

    body.innerHTML = `
      ${checkoutStepsMarkup(3)}

      <div class="reservation-success">
        <span class="reservation-check">✓</span>

        <h3>Transferencia informada</h3>

        <p>
          Estamos verificando el depósito. Tu compra todavía no está
          confirmada. Recibirás el código de pedido por correo una vez
          que validemos el pago.
        </p>
      </div>

      <div class="transfer-warning">
        <strong>Plazo de confirmación</strong>
        <p>
          Nuestro sistema tiene un plazo máximo de 12 horas para
          confirmar tu pedido. La confirmación llegará a tu correo
          electrónico a la brevedad.
        </p>
      </div>

      <a
        class="checkout-submit checkout-link"
        href="catalogo.html"
        data-payment-reported-close>
        Volver al catálogo
      </a>

      <p class="checkout-legal-note">
        No realices una segunda transferencia. Si necesitas ayuda,
        contáctanos por WhatsApp.
      </p>
    `;

    body
      .querySelector("[data-payment-reported-close]")
      ?.addEventListener(
        "click",
        () => removeActiveReservation()
      );
  }

  function startCountdown(reservationDeadline) {
    const deadline = new Date(reservationDeadline).getTime();
    const element = document.querySelector(
      "[data-reservation-countdown]"
    );

    if (!element || !Number.isFinite(deadline)) {
      return;
    }

    const update = () => {
      const remaining = deadline - Date.now();

      if (remaining <= 0) {
        window.clearInterval(countdownTimer);
        element.textContent = "00:00";
        renderExpiredReservation();
        return;
      }

      const totalSeconds = Math.floor(remaining / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;

      element.textContent =
        `${String(minutes).padStart(2, "0")}:` +
        `${String(seconds).padStart(2, "0")}`;
    };

    update();
    countdownTimer = window.setInterval(update, 1000);
  }

  function renderExpiredReservation() {
    const vencida = loadStoredReservationWithoutExpiryCheck();
    const devueltos = devolverCarritoDeReserva_(vencida);

    removeActiveReservation();

    const body = document.querySelector("[data-checkout-body]");
    const title = document.querySelector("#checkout-title");

    if (!body || !title) {
      return;
    }

    title.textContent = "Reserva vencida";

    body.innerHTML = `
      <div class="reservation-expired">
        <span>!</span>
        <h3>Tu reserva ha vencido</h3>
        <p>
          Han pasado más de 30 minutos, por lo que las unidades
          fueron liberadas.
          ${devueltos
            ? "Dejamos tus productos de vuelta en el carrito para que reserves de nuevo."
            : "Te invitamos a revisar nuevamente el stock e iniciar otra compra."}
        </p>

        ${devueltos
          ? `<button class="checkout-submit" type="button" data-reservar-de-nuevo>
              Ver mi carrito y reservar de nuevo
            </button>`
          : `<a class="checkout-submit checkout-link" href="catalogo.html">
              Volver al catálogo
            </a>`}

        <p class="checkout-legal-note">
          Si alcanzaste a transferir antes del vencimiento,
          contáctanos antes de realizar una segunda transferencia.
        </p>
      </div>
    `;

    body
      .querySelector("[data-reservar-de-nuevo]")
      ?.addEventListener("click", () => {
        closeCheckout();
        document.querySelector("[data-cart-open]")?.click();
      });
  }

  function devolverCarritoDeReserva_(reservation) {
    const copia = Array.isArray(reservation?.carritoCopia)
      ? reservation.carritoCopia.filter(
          (item) => item && item.sku && Number(item.quantity) > 0
        )
      : [];

    if (!copia.length || loadCart().length > 0) {
      return false;
    }

    try {
      localStorage.setItem(
        CHECKOUT_CONFIG.cartStorageKey,
        JSON.stringify(copia)
      );
    } catch (_error) {
      return false;
    }

    /* cart.js vuelve a leer el carrito guardado. */
    window.dispatchEvent(new CustomEvent("rumbo:carrito-recargar"));
    return true;
  }

  function restoreActiveReservation() {
    const reservation = loadActiveReservation();

    /* Solo se reabre sola una reserva que sigue corriendo (30 min).
       Una transferencia ya informada no vuelve a taparle la tienda
       en cada visita; se ve al apretar "Continuar al pago". */
    if (!reservation || esPagoInformado_(reservation)) {
      return;
    }

    window.setTimeout(() => {
      showTransferScreen(reservation);
      openCheckout();
    }, 500);
  }

  function esPagoInformado_(reservation) {
    return (
      String(reservation?.estado || "").toLowerCase() ===
      "pago informado"
    );
  }

  function loadActiveReservation() {
    const reservation = loadStoredReservationWithoutExpiryCheck();

    if (!reservation) {
      return null;
    }

    if (esPagoInformado_(reservation)) {
      /* Se muestra hasta 24 horas (el plazo de confirmación es de 12).
         Antes quedaba guardada para siempre y tapaba compras nuevas. */
      const informada = new Date(reservation.savedAt).getTime();

      if (
        !Number.isFinite(informada) ||
        Date.now() - informada > 24 * 60 * 60 * 1000
      ) {
        removeActiveReservation();
        return null;
      }

      return reservation;
    }

    const deadline = new Date(
      reservation.reservaHasta
    ).getTime();

    if (!Number.isFinite(deadline) || deadline <= Date.now()) {
      /* Venció sin informar pago: los productos vuelven al carrito. */
      if (devolverCarritoDeReserva_(reservation)) {
        showCartToast(
          "Tu reserva venció. Dejamos tus productos de vuelta en el carrito."
        );
      }

      localStorage.removeItem(
        CHECKOUT_CONFIG.reservationStorageKey
      );
      return null;
    }

    return reservation;
  }

  function loadStoredReservationWithoutExpiryCheck() {
    try {
      const stored = localStorage.getItem(
        CHECKOUT_CONFIG.reservationStorageKey
      );

      if (!stored) {
        return null;
      }

      const reservation = JSON.parse(stored);

      return reservation && typeof reservation === "object"
        ? reservation
        : null;
    } catch (error) {
      console.warn("No fue posible leer la reserva:", error);
      return null;
    }
  }

  function saveActiveReservation(reservation) {
    localStorage.setItem(
      CHECKOUT_CONFIG.reservationStorageKey,
      JSON.stringify(reservation)
    );
  }

  function removeActiveReservation() {
    localStorage.removeItem(
      CHECKOUT_CONFIG.reservationStorageKey
    );
  }

  function loadCart() {
    try {
      const stored = localStorage.getItem(
        CHECKOUT_CONFIG.cartStorageKey
      );

      const parsed = stored ? JSON.parse(stored) : [];

      return Array.isArray(parsed)
        ? parsed.filter(
            (item) =>
              item &&
              item.sku &&
              Number(item.quantity) > 0
          )
        : [];
    } catch (error) {
      console.warn("No fue posible leer el carrito:", error);
      return [];
    }
  }

  /* Vacía el carrito sin el aviso "El carrito quedó vacío.", que salía
     justo cuando la reserva resultaba bien y confundía. */
  function clearVisibleCart() {
    try {
      localStorage.setItem(
        CHECKOUT_CONFIG.cartStorageKey,
        "[]"
      );
    } catch (error) {
      console.warn("No fue posible vaciar el carrito:", error);
    }

    window.dispatchEvent(new Event("rumbo:carrito-recargar"));
  }

  function appendHiddenField(form, name, value) {
    const input = document.createElement("input");

    input.type = "hidden";
    input.name = name;
    input.value = value;

    form.appendChild(input);
  }

  function detailRow(label, value) {
    return `
      <div>
        <dt>${escapeHtml(label)}</dt>
        <dd>${escapeHtml(value || "—")}</dd>
      </div>
    `;
  }

  function setPendingState(isPending) {
    requestPending = isPending;

    const button = document.querySelector("[data-checkout-submit]");

    if (!button) {
      return;
    }

    button.disabled = isPending;
    button.textContent = isPending
      ? "Reservando unidades..."
      : "Reservar y ver datos de transferencia";
  }

  function setTransferPendingState(isPending) {
    requestPending = isPending;

    const button = document.querySelector(
      "[data-transfer-reported]"
    );

    if (!button) {
      return;
    }

    button.disabled = isPending;
    button.textContent = isPending
      ? "Informando transferencia..."
      : "Ya realicé la transferencia";
  }

  function showError(message) {
    const element = document.querySelector("[data-checkout-error]");

    if (!element) {
      return;
    }

    element.textContent = message;
    element.classList.toggle("is-visible", Boolean(message));
  }

  function openCheckout() {
    document.body.classList.add("checkout-is-open");

    window.rcCapa?.abrir(document.querySelector("[data-checkout-panel]"));

    document
      .querySelector("[data-checkout-overlay]")
      ?.setAttribute("aria-hidden", "false");
  }

  function closeCheckout() {
    if (requestPending) {
      return;
    }

    document.body.classList.remove("checkout-is-open");

    window.rcCapa?.cerrar(document.querySelector("[data-checkout-panel]"));

    document
      .querySelector("[data-checkout-overlay]")
      ?.setAttribute("aria-hidden", "true");
  }

  function showCartToast(message) {
    const toast = document.querySelector("[data-cart-toast]");

    if (!toast) {
      return;
    }

    toast.textContent = message;
    toast.classList.add("is-visible");

    window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2600);
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("es-CL", {
      style: "currency",
      currency: "CLP",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
});
