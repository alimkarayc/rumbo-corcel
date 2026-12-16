// Prueba local de despacho.gs (no se pega en el Apps Script).
// Uso: node tools/apps-script-propuesta/prueba_despacho.js
//   → despacho_muestra.html (caja de seguimiento como imagen del Worker, muestra 4)
//   → despacho_muestra_sin_worker.html (sin las propiedades: caja en HTML, como la muestra 2)
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Imitación mínima de lo que despacho.gs usa del Apps Script.
const propiedades = {};
globalThis.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => propiedades[k] || null }) };
globalThis.Utilities = {
  Charset: { UTF_8: "utf8" },
  computeHmacSha256Signature: (valor, llave) =>
    [...crypto.createHmac("sha256", llave).update(valor, "utf8").digest()].map((b) => (b > 127 ? b - 256 : b)),
};

eval(fs.readFileSync(path.join(__dirname, "despacho.gs"), "utf8") +
  "\nglobalThis.correoEnCamino_ = correoEnCamino_; globalThis.datosDeEjemploEnCamino_ = datosDeEjemploEnCamino_;");

function revisar(c) {
  const emojis = new Set((c.subject + c.body + c.htmlBody).match(/\p{Extended_Pictographic}/gu));
  for (const e of emojis) if (!["🧉", "🚚"].includes(e)) throw new Error("Emoji no permitido: " + e);
}

const sinWorker = correoEnCamino_(datosDeEjemploEnCamino_());
revisar(sinWorker);
if (!sinWorker.htmlBody.includes('class="rc-caja"')) throw new Error("Sin el Worker debería salir la caja en HTML");

propiedades.RC_CORREO_CAJA_URL = "https://rumbo-corcel-correo.rumbocorcel.workers.dev/seguimiento.png";
propiedades.RC_CORREO_SECRETO = "secreto-de-prueba";
const d = datosDeEjemploEnCamino_();
const conWorker = correoEnCamino_(d);
revisar(conWorker);
const src = (conWorker.htmlBody.match(/src="([^"]*seguimiento\.png[^"]*)"/) || [])[1];
if (!src) throw new Error("Con el Worker debería salir la caja como imagen");
const u = new URL(src.replace(/&amp;/g, "&"));
const q = (k) => u.searchParams.get(k);
const firma = crypto.createHmac("sha256", "secreto-de-prueba").update(["v1", q("s"), q("t"), q("d"), q("i")].join("\n"), "utf8").digest("hex");
if (q("k") !== firma || q("s") !== d.seguimiento || q("d") !== d.destino) throw new Error("Firma o datos de la URL no calzan");
if (!conWorker.htmlBody.includes("racha-5-3.png")) throw new Error("La racha 3 de 5 debería salir como imagen fija");

fs.writeFileSync("despacho_muestra.html", '<meta charset="utf-8"><p><b>' + conWorker.subject + "</b></p>" + conWorker.htmlBody);
fs.writeFileSync("despacho_muestra_sin_worker.html", '<meta charset="utf-8"><p><b>' + sinWorker.subject + "</b></p>" + sinWorker.htmlBody);
console.log("ok: URL firmada " + u.pathname + "?" + [...u.searchParams.keys()].join(","));
console.log(conWorker.subject + "\n\n" + conWorker.body);
