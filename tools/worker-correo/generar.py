# Genera worker.js a partir de plantilla.js: dibuja el fondo fijo de la caja de seguimiento
# y las letras (Lato, la fuente de la web) que el Worker usa para escribir los datos de cada pedido.
# Uso: python3 tools/worker-correo/generar.py <carpeta con las fuentes .ttf>
# (las .ttf salen de docs/fonts/*.woff2 con fontTools, igual que en imagenes-correo.py).
import sys, os, json, zlib, base64, math
from PIL import Image, ImageDraw, ImageFont

FUENTES = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fx"
RAIZ = os.path.dirname(os.path.abspath(__file__))
E = 2  # al doble de tamaño, para pantallas retina
W, H = 552, 250  # ancho interior de la tarjeta del correo (600 - 2 x 24)

BOSQUE, GRIS, NIEBLA, BORDE = "#22302a", "#766d62", "#edf2ee", "#d6e0d9"
NIVELES = 16  # tonos entre el fondo y el verde bosque para suavizar el borde de las letras

# Posiciones (en px del correo, igual que la muestra 4 del 16-dic)
X = 22
Y_ETIQUETA, Y_NUMERO, Y_LINEA, Y_FILAS, PASO_FILA, X_VALOR = 20, 50, 110, 124, 34, 172
FILAS = ["Transportista", "Destino", "Ingresado"]

def fuente(nombre, px):
    return ImageFont.truetype(os.path.join(FUENTES, nombre + ".ttf"), px * E)

def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

def fondo():
    im = Image.new("RGBA", (W * E, H * E), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, W * E - 1, H * E - 1], radius=12 * E, fill=NIEBLA, outline=BORDE, width=2)
    d.text((X * E, Y_ETIQUETA * E), "NÚMERO DE SEGUIMIENTO", font=fuente("lato-latin-700-normal", 15), fill=GRIS)
    d.line([X * E, Y_LINEA * E, (W - X) * E, Y_LINEA * E], fill=BORDE, width=2)
    for k, etiqueta in enumerate(FILAS):
        d.text((X * E, (Y_FILAS + k * PASO_FILA) * E), etiqueta, font=fuente("lato-latin-400-normal", 18), fill=GRIS)
    # Paleta: colores del fondo + los tonos de las letras verde bosque sobre niebla.
    q = im.quantize(colors=256 - NIVELES, method=Image.Quantize.FASTOCTREE)
    pal = q.getpalette(rawmode="RGBA")[: 4 * (256 - NIVELES)]
    usados = max(q.tobytes()) + 1
    pal = pal[: 4 * usados]
    n, b = hexrgb(NIEBLA), hexrgb(BOSQUE)
    for k in range(1, NIVELES + 1):
        t = k / NIVELES
        pal += [round(n[i] * (1 - t) + b[i] * t) for i in range(3)] + [255]
    filas = q.tobytes()
    return {"w": W * E, "h": H * E, "base": usados, "pal": pal, "px": filas}

CARACTERES = "".join(chr(c) for c in range(32, 127)) + "ÁÉÍÓÚÜÑáéíóúüñ¿¡°ºª·…–—’"

def atlas(nombre, px, caracteres):
    f = fuente(nombre, px)
    asc, desc = f.getmetrics()
    alto = asc + desc
    pad = math.ceil(px * E * 0.4)
    tiras, glifos, x = [], {}, 0
    for ch in caracteres:
        av = f.getlength(ch)
        im = Image.new("L", (math.ceil(av) + 2 * pad, alto), 0)
        ImageDraw.Draw(im).text((pad, 0), ch, font=f, fill=255)
        caja = im.getbbox()
        if caja is None:
            glifos[ch] = [x, 0, 0, round(av, 2)]
            continue
        l, r = caja[0], caja[2]
        tiras.append(im.crop((l, 0, r, alto)))
        glifos[ch] = [x, r - l, l - pad, round(av, 2)]
        x += r - l
    tira = Image.new("L", (max(1, x), alto), 0)
    cx = 0
    for t in tiras:
        tira.paste(t, (cx, 0)); cx += t.width
    return {"alto": alto, "ancho": tira.width, "glifos": glifos, "px": tira.tobytes()}

def b64z(datos):
    return base64.b64encode(zlib.compress(datos, 9)).decode()

def main():
    f = fondo()
    numero = atlas("lato-latin-700-normal", 38, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ- …")
    valor = atlas("lato-latin-700-normal", 19, CARACTERES)
    datos = {
        "escala": E,
        "fondo": {"w": f["w"], "h": f["h"], "base": f["base"], "niveles": NIVELES, "pal": f["pal"], "px": b64z(f["px"])},
        "numero": {k: v for k, v in numero.items() if k != "px"} | {"px": b64z(numero["px"])},
        "valor": {k: v for k, v in valor.items() if k != "px"} | {"px": b64z(valor["px"])},
        "pos": {"x": X, "yNumero": Y_NUMERO, "yFilas": Y_FILAS, "pasoFila": PASO_FILA, "xValor": X_VALOR,
                "ajusteValor": -1, "derecha": W - X, "separacionNumero": 3},
    }
    plantilla = open(os.path.join(RAIZ, "plantilla.js"), encoding="utf-8").read()
    marca = "const DATOS = null; // generar.py lo reemplaza"
    assert marca in plantilla
    salida = ("// ARCHIVO GENERADO por generar.py desde plantilla.js. No editar a mano.\n" +
              plantilla.replace(marca, "const DATOS = " + json.dumps(datos, ensure_ascii=False, separators=(",", ":")) + ";"))
    open(os.path.join(RAIZ, "worker.js"), "w", encoding="utf-8").write(salida)
    print("worker.js:", len(salida.encode()) // 1024, "KB; colores del fondo:", f["base"])

main()
