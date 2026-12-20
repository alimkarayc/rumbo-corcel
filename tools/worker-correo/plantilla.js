// Worker "rumbo-corcel-correo": dibuja la caja de seguimiento del correo "Tu pedido ya va en camino".
//
// Por qué existe: Gmail en iPhone y Android, en modo oscuro, cambia los colores del texto y de los
// fondos de un correo, pero no toca las imágenes. Para que la caja de seguimiento se vea siempre con
// los colores de la web, el correo la muestra como imagen, y como cada pedido tiene su propio número,
// destino y fecha, la imagen se dibuja aquí al pedirla.
//
// GET /seguimiento.png?s=<número>&t=<transportista>&d=<destino>&i=<ingresado>&k=<firma>
//   k = HMAC-SHA256 en hexadecimal de "v1\n" + s + "\n" + t + "\n" + d + "\n" + i, con el secreto
//   CORREO_SECRETO. Lo calcula el Apps Script (Despacho.gs) con el mismo secreto, así nadie más puede
//   generar cajas con la marca. Sin firma válida responde 403.
//
// No usa librerías ni WebAssembly: el fondo fijo y las letras (Lato, la fuente de la web) vienen
// dibujados de antemano en DATOS (los genera generar.py) y el PNG se arma con CompressionStream.

const DATOS = null; // generar.py lo reemplaza

const LIMITES = { s: 40, t: 40, d: 120, i: 80 };
const CABECERAS = {
  "content-type": "image/png",
  "cache-control": "public, max-age=31536000, immutable",
  "x-content-type-options": "nosniff",
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return texto(405, "Método no permitido");
    if (url.pathname !== "/seguimiento.png") return texto(404, "No encontrado");
    const secreto = env && env.CORREO_SECRETO;
    if (!secreto) return texto(500, "Falta el secreto CORREO_SECRETO");

    const p = {};
    for (const k of ["s", "t", "d", "i"]) {
      p[k] = (url.searchParams.get(k) || "").trim();
      if (p[k].length > LIMITES[k]) return texto(400, "Dato demasiado largo: " + k);
    }
    if (!p.s) return texto(400, "Falta el número de seguimiento");
    const firma = url.searchParams.get("k") || "";
    if (!(await firmaValida(secreto, ["v1", p.s, p.t, p.d, p.i].join("\n"), firma))) {
      return texto(403, "Firma no válida");
    }

    const cache = typeof caches !== "undefined" ? caches.default : null;
    const clave = new Request(url.toString(), { method: "GET" });
    if (cache) {
      const guardada = await cache.match(clave);
      if (guardada) return request.method === "HEAD" ? new Response(null, guardada) : guardada;
    }

    const png = await dibujarCaja(p);
    const respuesta = new Response(png, { headers: CABECERAS });
    if (cache && ctx && ctx.waitUntil) ctx.waitUntil(cache.put(clave, respuesta.clone()));
    return request.method === "HEAD" ? new Response(null, { headers: CABECERAS }) : respuesta;
  },
};

function texto(estado, mensaje) {
  return new Response(mensaje, { status: estado, headers: { "content-type": "text/plain; charset=utf-8" } });
}

/* ------------------------------ Firma ------------------------------ */

async function firmaValida(secreto, mensaje, firmaHex) {
  if (!/^[0-9a-f]{64}$/i.test(firmaHex)) return false;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = parseInt(firmaHex.substr(i * 2, 2), 16);
  const enc = new TextEncoder();
  const llave = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", llave, bytes, enc.encode(mensaje)); // comparación en tiempo constante
}

/* ------------------------------ Dibujo ------------------------------ */

let recursos = null;

function cargar() {
  if (!recursos) {
    recursos = Promise.all([DATOS.fondo.px, DATOS.numero.px, DATOS.valor.px].map((b) => inflar(deBase64(b))))
      .then(([fondo, numero, valor]) => ({ fondo, numero, valor }));
  }
  return recursos;
}

async function dibujarCaja(p) {
  const r = await cargar();
  const F = DATOS.fondo, P = DATOS.pos, E = DATOS.escala;
  const px = new Uint8Array(r.fondo); // copia: el fondo se reutiliza entre pedidos

  // Número de seguimiento: letras grandes con un poco de aire; si no cabe, sin aire y con "…".
  const num = DATOS.numero;
  let s = limpiar(p.s.toUpperCase(), num.glifos);
  let sep = P.separacionNumero * E;
  const anchoNum = (P.derecha - P.x) * E;
  if (medir(s, num.glifos, sep) > anchoNum) sep = 0;
  s = recortar(s, num.glifos, anchoNum, sep);
  escribir(px, F, num, r.numero, s, P.x * E, P.yNumero * E, sep);

  // Transportista, destino e ingresado.
  const val = DATOS.valor;
  const anchoVal = (P.derecha - P.xValor) * E;
  [p.t, p.d, p.i].forEach((v, k) => {
    let t = limpiar(v || "—", val.glifos);
    if (k === 1 && medir(t, val.glifos, 0) > anchoVal && t.includes(", ")) t = t.split(", ")[0]; // solo la comuna
    t = recortar(t, val.glifos, anchoVal, 0);
    escribir(px, F, val, r.valor, t, P.xValor * E, (P.yFilas + k * P.pasoFila + P.ajusteValor) * E, 0);
  });

  return png(F.w, F.h, F.pal, px);
}

function limpiar(texto, glifos) {
  let out = "";
  for (const ch of texto.replace(/\s+/g, " ")) {
    if (glifos[ch]) { out += ch; continue; }
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (base && [...base].every((c) => glifos[c])) out += base;
    // un carácter que la fuente no tiene (por ejemplo un emoji) se omite
  }
  return out.replace(/ {2,}/g, " ").replace(/ ([,.;:])/g, "$1").trim();
}

function medir(texto, glifos, sep) {
  let w = 0, n = 0;
  for (const ch of texto) { w += glifos[ch][3]; n++; }
  return w + Math.max(0, n - 1) * sep;
}

function recortar(texto, glifos, max, sep) {
  if (medir(texto, glifos, sep) <= max) return texto;
  let cs = [...texto];
  while (cs.length && medir(cs.join("").replace(/[\s,]+$/, "") + "…", glifos, sep) > max) cs.pop();
  return cs.join("").replace(/[\s,]+$/, "") + "…";
}

function escribir(px, F, atlas, tira, texto, x0, y0, sep) {
  const nivel = F.niveles, base = F.base;
  let pluma = x0;
  for (const ch of texto) {
    const [sx, w, xoff, av] = atlas.glifos[ch];
    const gx = Math.round(pluma + xoff);
    for (let fila = 0; fila < atlas.alto; fila++) {
      const y = y0 + fila;
      if (y < 0 || y >= F.h) continue;
      for (let col = 0; col < w; col++) {
        const a = tira[fila * atlas.ancho + sx + col];
        if (!a) continue;
        const k = Math.round((a * nivel) / 255);
        const x = gx + col;
        if (k < 1 || x < 0 || x >= F.w) continue;
        const i = y * F.w + x;
        const nuevo = base + k - 1;
        if (px[i] < base || px[i] < nuevo) px[i] = nuevo;
      }
    }
    pluma += av + sep;
  }
}

/* ------------------------------ PNG ------------------------------ */

async function png(w, h, pal, px) {
  const n = pal.length / 4;
  const plte = new Uint8Array(n * 3), trns = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    plte[i * 3] = pal[i * 4]; plte[i * 3 + 1] = pal[i * 4 + 1]; plte[i * 3 + 2] = pal[i * 4 + 2];
    trns[i] = pal[i * 4 + 3];
  }
  let ultimoTransparente = n;
  while (ultimoTransparente > 0 && trns[ultimoTransparente - 1] === 255) ultimoTransparente--;

  const crudo = new Uint8Array(h * (w + 1)); // cada fila: filtro 0 + índices de color
  for (let y = 0; y < h; y++) crudo.set(px.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);

  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h);
  ihdr.set([8, 3, 0, 0, 0], 8); // 8 bits, color indexado

  const partes = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", ihdr), trozo("PLTE", plte)];
  if (ultimoTransparente) partes.push(trozo("tRNS", trns.subarray(0, ultimoTransparente)));
  partes.push(trozo("IDAT", await comprimir(crudo)), trozo("IEND", new Uint8Array(0)));
  return unir(partes);
}

function trozo(tipo, datos) {
  const out = new Uint8Array(12 + datos.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, datos.length);
  for (let i = 0; i < 4; i++) out[4 + i] = tipo.charCodeAt(i);
  out.set(datos, 8);
  dv.setUint32(8 + datos.length, crc32(out.subarray(4, 8 + datos.length)));
  return out;
}

let tablaCrc = null;
function crc32(b) {
  if (!tablaCrc) {
    tablaCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tablaCrc[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = tablaCrc[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ------------------------------ Utilidades ------------------------------ */

function deBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function inflar(datos) {
  const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

async function comprimir(datos) {
  const s = new Blob([datos]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

function unir(partes) {
  const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}
