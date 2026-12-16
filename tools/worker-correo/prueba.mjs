// Prueba local del Worker (no se sube a Cloudflare).
// Uso: node tools/worker-correo/prueba.mjs  → escribe muestras en /tmp/caja-*.png y revisa firma y errores.
import worker from "./worker.js";
import { createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";

const SECRETO = "secreto-de-prueba";
const env = { CORREO_SECRETO: SECRETO };
const firmar = (s, t, d, i) => createHmac("sha256", SECRETO).update(["v1", s, t, d, i].join("\n"), "utf8").digest("hex");
const url = (q) => "https://ejemplo.workers.dev/seguimiento.png?" + new URLSearchParams(q).toString();
const pedir = (u) => worker.fetch(new Request(u), env, { waitUntil() {} });
let fallas = 0;
const revisar = (cond, msg) => { console.log((cond ? "ok   " : "FALLA") + " " + msg); if (!cond) fallas++; };

const casos = {
  normal: ["1234567890", "Blue Express", "Concepción, Biobío", "2 de diciembre"],
  largo: ["98765432101234", "Blue Express", "Pedro Aguirre Cerda, Región Metropolitana de Santiago", "17 de diciembre"],
  vacios: ["1234567890", "Blue Express", "", ""],
  raro: ["ab-12 34", "Blue Express", "Ñuñoa ✨ 😀, Región Metropolitana", "1 de enero"],
};
for (const [nombre, [s, t, d, i]] of Object.entries(casos)) {
  const t0 = performance.now();
  const r = await pedir(url({ s, t, d, i, k: firmar(s, t, d, i) }));
  const b = new Uint8Array(await r.arrayBuffer());
  const ms = (performance.now() - t0).toFixed(1);
  revisar(r.status === 200 && r.headers.get("content-type") === "image/png" && b[1] === 80, `${nombre}: PNG ${b.length} bytes en ${ms} ms`);
  writeFileSync(`/tmp/caja-${nombre}.png`, b);
}
const [s, t, d, i] = casos.normal;
revisar((await pedir(url({ s, t, d, i, k: firmar(s, t, d, i + "x") }))).status === 403, "firma de otros datos: 403");
revisar((await pedir(url({ s, t, d, i: "3 de diciembre", k: firmar(s, t, d, i) }))).status === 403, "dato cambiado: 403");
revisar((await pedir(url({ s, t, d, i }))).status === 403, "sin firma: 403");
revisar((await pedir(url({ s: "1".repeat(41), t, d, i, k: "0" }))).status === 400, "número muy largo: 400");
revisar((await pedir("https://ejemplo.workers.dev/otra")).status === 404, "otra ruta: 404");
revisar((await worker.fetch(new Request(url({ s, t, d, i, k: firmar(s, t, d, i) })), {}, {})).status === 500, "sin secreto: 500");
if (fallas) { console.error(fallas + " fallas"); process.exit(1); }
