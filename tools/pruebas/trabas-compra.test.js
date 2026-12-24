const { JSDOM } = require("jsdom");
const fs = require("fs");
const REPO = require("path").join(__dirname, "../../");
const cartJs = fs.readFileSync(REPO + "cart.js", "utf8");
const coJs = fs.readFileSync(REPO + "checkout.js", "utf8");
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };

function pagina({ storage = {}, turnstile = true } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body><nav class="navbar"><ul class="navbar-nav ms-auto"></ul></nav></body></html>`,
    { runScripts: "outside-only", url: "https://rumbocorcel.cl/catalogo.html", pretendToBeVisual: true });
  const w = dom.window; w.localStorage.clear();
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  w.__ts = { renders: 0, resets: 0 };
  if (turnstile) w.turnstile = {
    render(c, o) { w.__ts.renders++; w.__ts.opts = o; return "w1"; },
    reset() { w.__ts.resets++; }, remove() {}
  };
  w.HTMLFormElement.prototype.submit = function () { w.__enviado = this.querySelector('[name=payload]')?.value; };
  w.eval(cartJs); w.eval(coJs);
  return new Promise((r) => { if (w.document.readyState !== "loading") { w.document.dispatchEvent(new w.Event("DOMContentLoaded")); r(w); } else w.document.addEventListener("DOMContentLoaded", () => setTimeout(() => r(w), 0)); });
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const item = { sku: "YERB-001", name: "Yerba Baldo 1 kg", price: 11990, stock: 16, quantity: 1, personalizaciones: [{}] };
const K = { cart: "rumboCorcelCartV2", res: "rumboCorcelReservaV1" };

(async () => {
  // 1. Pago informado + carrito con productos -> formulario nuevo
  let w = await pagina({ storage: { [K.cart]: [item], [K.res]: { estado: "Pago informado", savedAt: new Date().toISOString(), tokenReserva: "x" } } });
  await espera(700);
  ok(!w.document.body.classList.contains("checkout-is-open"), "pago informado no abre el panel solo al cargar");
  w.document.querySelector("[data-cart-checkout]").click();
  ok(w.document.querySelector("#checkout-title").textContent === "Datos de compra", "pago informado + carrito: muestra formulario nuevo");
  ok(!w.localStorage.getItem(K.res), "pago informado se borra al empezar compra nueva");

  // 2. Pago informado sin carrito -> pantalla de pago informado
  w = await pagina({ storage: { [K.res]: { estado: "Pago informado", savedAt: new Date().toISOString() } } });
  w.document.querySelector("[data-cart-checkout]").disabled = false;
  w.document.querySelector("[data-cart-checkout]").click();
  ok(w.document.querySelector("#checkout-title").textContent === "Transferencia informada", "pago informado sin carrito: sigue mostrando el aviso");

  // 3. Pago informado de hace 2 días -> se borra
  w = await pagina({ storage: { [K.res]: { estado: "Pago informado", savedAt: new Date(Date.now() - 2 * 864e5).toISOString() } } });
  w.document.querySelector("[data-cart-checkout]").disabled = false;
  w.document.querySelector("[data-cart-checkout]").click();
  ok(!w.localStorage.getItem(K.res), "pago informado de hace 2 días se borra");

  // 4. Reserva vencida con copia -> productos vuelven al carrito
  w = await pagina({ storage: { [K.cart]: [], [K.res]: { estado: "Reservada", reservaHasta: new Date(Date.now() - 60000).toISOString(), carritoCopia: [item] } } });
  ok(JSON.parse(w.localStorage.getItem(K.cart)).length === 1, "reserva vencida: carrito restaurado en el guardado");
  ok(w.document.querySelector("[data-cart-count]").textContent.trim() === "1", "reserva vencida: contador del carrito muestra 1");

  // 5. Reserva vigente -> se abre sola la transferencia
  w = await pagina({ storage: { [K.res]: { estado: "Reservada", reservaHasta: new Date(Date.now() + 600000).toISOString(), totalEstimado: 11990, transferencia: {} } } });
  await espera(700);
  ok(w.document.querySelector("#checkout-title").textContent === "Realiza tu transferencia", "reserva vigente se reabre sola");
  // vence en pantalla: con copia vuelve al carrito
  w = await pagina({ storage: { [K.res]: { estado: "Reservada", reservaHasta: new Date(Date.now() + 1500).toISOString(), totalEstimado: 11990, transferencia: {}, carritoCopia: [item] } } });
  await espera(3000);
  ok(w.document.querySelector("#checkout-title").textContent === "Reserva vencida", "reserva vence con la pantalla abierta");
  ok(!!w.document.querySelector("[data-reservar-de-nuevo]"), "botón para reservar de nuevo"); if(!w.document.querySelector("[data-reservar-de-nuevo]")) console.log(w.document.querySelector("[data-checkout-body]").innerHTML.replace(/\s+/g," ").slice(0,600));
  ok(w.document.querySelector("[data-cart-count]").textContent.trim() === "1", "productos de vuelta en el carrito");

  // 6. Envío: teléfono con caracteres invisibles de iPhone, RUT de 7 caracteres, error del servidor reinicia Turnstile
  w = await pagina({ storage: { [K.cart]: [item] } });
  w.document.querySelector("[data-cart-checkout]").click();
  const f = w.document.querySelector("[data-checkout-form]");
  ok(w.__ts.renders === 1, "Turnstile se dibuja");
  ok(/wa\.me\/56920861795\?text=.*Yerba/.test(w.document.querySelector("[data-checkout-ayuda-wsp]").href), "enlace de WhatsApp con el pedido");
  w.__ts.opts.callback("tok-1");
  f.elements.namedItem("nombre").value = "Ana"; f.elements.namedItem("apellido").value = "Pérez"; f.elements.namedItem("correo").value = "ana@ejemplo.cl";
  f.elements.namedItem("whatsapp").value = "‪+56 9 8765 4321‬";
  f.querySelector('input[value="Envío por pagar"]').checked = true;
  f.querySelector('input[value="Envío por pagar"]').dispatchEvent(new w.Event("change"));
  f.elements.namedItem("rut").value = "999.999-k"; // RUT de 6 dígitos
  f.elements.namedItem("region").value = "Región Metropolitana de Santiago"; f.elements.namedItem("region").dispatchEvent(new w.Event("change"));
  // Envío referencial de Blue Express según la región
  ok(w.document.querySelector("[data-shipping-cost-value]").textContent.replace(/\s/g, " ") === "$5.600 a domicilio" && !w.document.querySelector("[data-shipping-cost-value]").hidden, "envío referencial RM: $5.600 a domicilio");
  ok(/\$5\.600/.test(w.document.querySelector("[data-summary-entrega]").textContent), "resumen muestra envío aprox. $5.600");
  f.elements.namedItem("region").value = "Región de Magallanes y de la Antártica Chilena"; f.elements.namedItem("region").dispatchEvent(new w.Event("change"));
  ok(/9\.500/.test(w.document.querySelector("[data-shipping-cost-value]").textContent), "envío referencial Magallanes: $9.500");
  f.elements.namedItem("region").value = "Región del Libertador Gral. Bernardo O'Higgins"; f.elements.namedItem("region").dispatchEvent(new w.Event("change"));
  ok(/4\.200/.test(w.document.querySelector("[data-shipping-cost-value]").textContent) && /3\.700/.test(w.document.querySelector("[data-shipping-cost-detail]").textContent), "envío referencial O'Higgins: $4.200 / $3.700 Punto");
  f.elements.namedItem("region").value = ""; f.elements.namedItem("region").dispatchEvent(new w.Event("change"));
  ok(w.document.querySelector("[data-shipping-estimate]").hidden && w.document.querySelector("[data-summary-entrega]").textContent === "Blue Express · por pagar", "sin región no muestra precio");
  f.elements.namedItem("region").value = "Región Metropolitana de Santiago"; f.elements.namedItem("region").dispatchEvent(new w.Event("change"));
  f.elements.namedItem("comuna").value = "Providencia"; f.elements.namedItem("calle").value = "Calle Prueba"; f.elements.namedItem("numero").value = "123";
  f.dispatchEvent(new w.Event("submit", { cancelable: true }));
  const err = w.document.querySelector("[data-checkout-error]").textContent;
  ok(!!w.__enviado, "pedido enviado (teléfono con caracteres invisibles y RUT corto aceptados)" + (err ? " — error: " + err : ""));
  if (w.__enviado) {
    const p = JSON.parse(w.__enviado);
    ok(p.cliente.whatsapp === "+56 9 8765 4321", "teléfono limpio: " + JSON.stringify(p.cliente.whatsapp));
    ok(p.entrega.destinatario.rut === "999999-K", "RUT normalizado: " + p.entrega.destinatario.rut);
    ok(/referencial \$5\.600 domicilio/.test(p.entrega.cotizacionEnvio || ""), "pedido guarda envío referencial: " + p.entrega.cotizacionEnvio);
  }
  const iframe = w.document.querySelector('iframe[name="rumboReservaResponse"]');
  w.dispatchEvent(new w.MessageEvent("message", { data: { tipo: "rumbo-reserva-respuesta", ok: false, error: "Sin stock" }, origin: "https://script.google.com", source: iframe.contentWindow }));
  ok(w.__ts.resets === 1, "Turnstile se reinicia tras error del servidor");
  ok(w.document.querySelector("[data-checkout-submit]").disabled === true, "botón espera la nueva verificación");
  ok(w.document.querySelector("[data-checkout-error]").textContent === "Sin stock", "muestra el error del servidor");
  w.__ts.opts.callback("tok-2");
  w.__enviado = null;
  f.dispatchEvent(new w.Event("submit", { cancelable: true }));
  ok(JSON.parse(w.__enviado || "{}").turnstileToken === "tok-2", "segundo intento usa verificación nueva");
  // respuesta ok guarda copia del carrito
  w.dispatchEvent(new w.MessageEvent("message", { data: { tipo: "rumbo-reserva-respuesta", ok: true, totalEstimado: 11990, reservaHasta: new Date(Date.now() + 1800000).toISOString(), transferencia: {} }, origin: "https://script.google.com", source: iframe.contentWindow }));
  const r = JSON.parse(w.localStorage.getItem(K.res));
  ok(Array.isArray(r.carritoCopia) && r.carritoCopia.length === 1, "reserva guarda copia del carrito");
  ok(JSON.parse(w.localStorage.getItem(K.cart)).length === 0, "carrito vacío tras reservar (como antes)");

  // 7. Celular con 0 inicial
  w = await pagina({ storage: { [K.cart]: [item] } });
  w.document.querySelector("[data-cart-checkout]").click();
  const g = w.document.querySelector("[data-checkout-form]");
  w.__ts.opts.callback("t");
  g.elements.namedItem("nombre").value = "A"; g.elements.namedItem("apellido").value = "B"; g.elements.namedItem("correo").value = "a@b.cl"; g.elements.namedItem("whatsapp").value = "09 8765 4321";
  g.querySelector('input[value="Envío por pagar"]').checked = true;
  g.querySelector('input[value="Envío por pagar"]').dispatchEvent(new w.Event("change"));
  g.elements.namedItem("rut").value = "11.111.111-1"; g.elements.namedItem("region").value = "Región Metropolitana de Santiago"; g.elements.namedItem("region").dispatchEvent(new w.Event("change"));
  g.elements.namedItem("comuna").value = "Providencia"; g.elements.namedItem("calle").value = "X"; g.elements.namedItem("sinNumero").checked = true;
  g.dispatchEvent(new w.Event("submit", { cancelable: true }));
  ok(w.__enviado && JSON.parse(w.__enviado).entrega.destinatario.celular === "987654321", "celular con 0 inicial aceptado");

  // 8. Retiro sigue funcionando sin grabado
  w = await pagina({ storage: { [K.cart]: [{ ...item, sku: "MATE-005", personalizacion: true, minCaracteres: 3 }] } });
  w.document.querySelector("[data-cart-checkout]").click();
  const h = w.document.querySelector("[data-checkout-form]");
  w.__ts.opts.callback("t");
  h.elements.namedItem("nombre").value = "A"; h.elements.namedItem("apellido").value = "B"; h.elements.namedItem("correo").value = "a@b.cl"; h.elements.namedItem("whatsapp").value = "+56 9 1234 5678";
  h.dispatchEvent(new w.Event("submit", { cancelable: true }));
  const pr = w.__enviado && JSON.parse(w.__enviado);
  ok(pr && pr.items[0].personalizacion === false && pr.cliente.tipoEntrega === "Retiro", "retiro de MATE-005 sin grabado");

  // 9. Turnstile que no carga: aviso a los ~10 s
  w = await pagina({ storage: { [K.cart]: [item] }, turnstile: false });
  w.document.querySelector("[data-cart-checkout]").click();
  await espera(10800);
  ok(/No cargó la verificación/.test(w.document.querySelector("[data-checkout-error]").textContent), "aviso cuando Turnstile no carga");
  ok(w.document.querySelector("[data-checkout-submit]").disabled, "botón desactivado sin verificación");

  console.log(fails ? `\n${fails} FALLAS` : "\nTodo OK");
  process.exit(fails ? 1 : 0);
})();
