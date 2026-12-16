# Genera las imágenes del correo "Tu pedido ya va en camino" (docs/images/correo/).
# Gmail en iPhone y Android cambia los colores de fondo y de texto en modo oscuro,
# pero no toca las imágenes: el encabezado, el botón y las casillas llenas de la racha
# van como imagen para que el crema y el dorado se vean siempre iguales.
# Desde la muestra 4 (Luis, 16-dic) también la racha completa va como imagen fija:
# racha-5-0.png a racha-5-5.png y racha-5-2-bienvenida.png (meta de 5 casillas, compras desde $10.000).
# La caja de seguimiento cambia con cada pedido y la dibuja el Worker de tools/worker-correo.
# Uso: python3 tools/apps-script-propuesta/imagenes-correo.py <carpeta con las fuentes .ttf>
# (las .ttf salen de docs/fonts/*.woff2 con fontTools).
import sys, os
from PIL import Image, ImageDraw, ImageFont

FUENTES = sys.argv[1] if len(sys.argv) > 1 else "/tmp/fx"
RAIZ = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(RAIZ, "..", "..", "docs", "images", "correo")
LOGO = os.path.join(RAIZ, "..", "..", "docs", "images", "logo.png")
E = 2  # imágenes al doble de tamaño para pantallas retina

BOSQUE, CREMA, BRONCE, BRONCE_OSC = "#22302a", "#f2e8d9", "#c49a4a", "#8a6a2c"
ARENA, HUESO, GRIS, PUNTEADO = "#f7efe2", "#fffdf9", "#766d62", "#b9ab95"

def fuente(nombre, px):
    return ImageFont.truetype(os.path.join(FUENTES, nombre + ".ttf"), px * E)

def espaciado(d, xy, texto, f, color, sep):
    x, y = xy
    for ch in texto:
        d.text((x, y), ch, font=f, fill=color)
        x += d.textlength(ch, font=f) + sep * E

def cabecera():
    W, H = 600, 160
    im = Image.new("RGB", (W * E, H * E), CREMA)
    d = ImageDraw.Draw(im)
    logo = Image.open(LOGO).convert("RGBA").resize((84 * E, 84 * E), Image.LANCZOS)
    im.paste(logo, (26 * E, 34 * E), logo)
    x = 130
    espaciado(d, (x * E, 28 * E), "RUMBO CORCEL", fuente("lato-latin-700-normal", 13), BRONCE_OSC, 2.4)
    tit = fuente("playfair-display-latin-700-normal", 36)
    d.text((x * E, 50 * E), "Tu pedido ya va", font=tit, fill=BOSQUE)
    d.text((x * E, 94 * E), "en camino", font=tit, fill=BOSQUE)
    d.rectangle((0, (H - 4) * E, W * E, H * E), fill=BRONCE)
    im.save(os.path.join(SALIDA, "en-camino-cabecera.png"), optimize=True)

def boton():
    W, H = 220, 50
    im = Image.new("RGBA", (W * E, H * E), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, W * E - 1, H * E - 1), radius=8 * E, fill=BOSQUE)
    d.rounded_rectangle((2 * E, 2 * E, W * E - 1 - 2 * E, H * E - 1 - 2 * E), radius=6 * E, fill=BRONCE)
    f = fuente("lato-latin-700-normal", 17)
    t = "Seguir mi envío"
    tw = d.textlength(t, font=f)
    a, b = f.getbbox("Sg")[1], f.getbbox("Sg")[3]
    d.text(((W * E - tw) / 2, (H * E - (b - a)) / 2 - a), t, font=f, fill=BOSQUE)
    im.save(os.path.join(SALIDA, "en-camino-boton.png"), optimize=True)

def casillas():
    S = 38
    f = fuente("lato-latin-700-normal", 15)
    for n in range(1, 10):
        im = Image.new("RGBA", (S * E, S * E), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.ellipse((0, 0, S * E - 1, S * E - 1), fill=BOSQUE)
        d.ellipse((2 * E, 2 * E, S * E - 1 - 2 * E, S * E - 1 - 2 * E), fill=BRONCE)
        t = str(n)
        tw = d.textlength(t, font=f)
        a, b = f.getbbox("8")[1], f.getbbox("8")[3]
        d.text(((S * E - tw) / 2, (S * E - (b - a)) / 2 - a), t, font=f, fill=BOSQUE)
        im.save(os.path.join(SALIDA, "racha-llena-%d.png" % n), optimize=True)

# Mismos textos que rachaFraseEc_ y rachaReglaEc_ en despacho.gs (si cambian allá, cambiar aquí).
REGLA = "Cada compra desde $10.000 marca una casilla. Al completar las 5, tu siguiente pedido lleva 1 kg de yerba mate de regalo."

def frase(c, bienvenida=False):
    if c >= 5:
        return "¡Completaste tu racha! Tu próximo pedido lleva 1 kg de yerba mate de regalo."
    if bienvenida and c == 2:
        return "Con tu primera compra marcaste 2 casillas: una de regalo y la de esta compra. Llevas 2 de 5."
    if c == 1:
        return "Con esta compra marcaste tu primera casilla: llevas 1 de 5."
    return "Con esta compra llevas %d de 5 casillas." % c

def lineas(d, texto, f, ancho):
    out, actual = [], ""
    for p in texto.split(" "):
        prueba = (actual + " " + p).strip()
        if actual and d.textlength(prueba, font=f) > ancho * E:
            out.append(actual); actual = p
        else:
            actual = prueba
    return out + [actual]

def circulo(d, x, y, R, n, llena):
    f = fuente("lato-latin-700-normal", 20)
    if llena:
        d.ellipse((x, y, x + R - 1, y + R - 1), fill=BOSQUE)
        d.ellipse((x + 2 * E, y + 2 * E, x + R - 1 - 2 * E, y + R - 1 - 2 * E), fill=BRONCE)
    else:
        d.ellipse((x + 2, y + 2, x + R - 2, y + R - 2), fill=HUESO)
        for k in range(0, 24, 2):  # borde punteado
            d.arc((x + 2, y + 2, x + R - 2, y + R - 2), 15 * k, 15 * (k + 1), fill=PUNTEADO, width=3 * E)
    t = str(n)
    tw = d.textlength(t, font=f)
    a, b = f.getbbox("8")[1], f.getbbox("8")[3]
    d.text((x + (R - tw) / 2, y + (R - (b - a)) / 2 - a), t, font=f, fill=BOSQUE if llena else GRIS)

def racha(c, bienvenida=False):
    W, X, ANCHO = 552, 22, 552 - 44
    tmp = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    fr = lineas(tmp, frase(c, bienvenida), fuente("lato-latin-400-normal", 20), ANCHO)
    rg = lineas(tmp, REGLA, fuente("lato-latin-400-normal", 16), ANCHO)
    R, SEP = 54, 14
    H = 18 + 44 + 30 * len(fr) + 10 + R + 16 + 23 * len(rg) + 14
    im = Image.new("RGBA", (W * E, H * E), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, W * E - 1, H * E - 1), radius=12 * E, fill=ARENA, outline=BRONCE, width=2)
    y = 18
    d.text((X * E, y * E), "Tu racha matera", font=fuente("playfair-display-latin-700-normal", 26), fill=BOSQUE); y += 44
    for l in fr:
        d.text((X * E, y * E), l, font=fuente("lato-latin-400-normal", 20), fill=BOSQUE); y += 30
    y += 10
    for n in range(1, 6):
        circulo(d, (X + (n - 1) * (R + SEP)) * E, y * E, R * E, n, n <= c)
    y += R + 16
    for l in rg:
        d.text((X * E, y * E), l, font=fuente("lato-latin-400-normal", 16), fill=GRIS); y += 23
    nombre = "racha-5-%d%s.png" % (c, "-bienvenida" if bienvenida else "")
    im.save(os.path.join(SALIDA, nombre), optimize=True)

os.makedirs(SALIDA, exist_ok=True)
cabecera(); boton(); casillas()
for c in range(0, 6):
    racha(c)
racha(2, bienvenida=True)
print("listo:", sorted(os.listdir(SALIDA)))
