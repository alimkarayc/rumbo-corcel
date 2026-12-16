# Genera las imágenes del correo "Tu pedido ya va en camino" (docs/images/correo/).
# Gmail en iPhone y Android cambia los colores de fondo y de texto en modo oscuro,
# pero no toca las imágenes: el encabezado, el botón y las casillas llenas de la racha
# van como imagen para que el crema y el dorado se vean siempre iguales.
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

os.makedirs(SALIDA, exist_ok=True)
cabecera(); boton(); casillas()
print("listo:", sorted(os.listdir(SALIDA)))
