// Prueba local de despacho.gs (no se pega en el Apps Script).
// Uso: node tools/apps-script-propuesta/prueba_despacho.js  → escribe despacho_muestra.html
const fs = require("fs");
const path = require("path");
eval(fs.readFileSync(path.join(__dirname, "despacho.gs"), "utf8") +
  "\nglobalThis.correoEnCamino_ = correoEnCamino_; globalThis.datosDeEjemploEnCamino_ = datosDeEjemploEnCamino_;");
const c = correoEnCamino_(datosDeEjemploEnCamino_());
const emojis = new Set((c.subject + c.body + c.htmlBody).match(/\p{Extended_Pictographic}/gu));
for (const e of emojis) if (!["🧉", "🚚"].includes(e)) throw new Error("Emoji no permitido: " + e);
fs.writeFileSync("despacho_muestra.html", '<meta charset="utf-8"><p><b>' + c.subject + "</b></p>" + c.htmlBody);
console.log(c.subject + "\n\n" + c.body);
