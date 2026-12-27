"""Miniaturas livianas para las fotos chicas de producto (post-render).

En las fichas de producto, las miniaturas de la galería se ven de 54 px,
pero cargaban la foto completa de 700 px (unos 50 KB cada una). Este paso:

1. crea, una sola vez, una copia WebP de 160 px de cada foto que se usa
   como miniatura, en images/miniaturas/productos/ (queda en el repo y
   Quarto la copia a docs/ en cada render);
2. en docs/*.html cambia el src de esas miniaturas por la copia chica.
   data-gallery-image sigue apuntando a la foto grande, que es la que se
   muestra al tocar la miniatura y la que usa el zoom.

Las fotos de botones de color (mejoras.js) toman el src de la miniatura,
así que también salen livianas.
"""
from pathlib import Path
import re
import shutil
import sys
from urllib.parse import unquote

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
DOCS = RAIZ / "docs"
CARPETA = "images/miniaturas/productos"
LADO = 160

# Fotos que mejoras.js usa para los botones del bombillón (no están en
# ninguna miniatura de galería, por eso van fijas aquí).
EXTRA = [
    "images/productos/agosto/bombillones/recto (0).jpg",
    "images/productos/agosto/bombillones/pico_loro (0).jpg",
    "images/productos/agosto/bombillones/curva (0).jpg",
]

PATRON = re.compile(
    r'(<button class="catalog-gallery-thumb[^"]*"[^>]*>\s*<img )src="([^"]+)"([^>]*?)'
    r' width="\d+" height="\d+"'
)


def nombre_mini(ruta):
    rel = ruta.removeprefix("images/productos/")
    base = re.sub(r"\.[a-z]+$", "", rel, flags=re.I)
    slug = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-")
    return f"{CARPETA}/{slug}-{LADO}.webp"


def asegurar(ruta):
    """Crea la miniatura (en el repo y en docs/) si falta. Devuelve su ruta o None."""
    ruta = unquote(ruta)
    origen = RAIZ / ruta
    if not ruta.startswith("images/productos/") or not origen.exists():
        return None
    destino_rel = nombre_mini(ruta)
    destino = RAIZ / destino_rel
    if not destino.exists() or destino.stat().st_mtime < origen.stat().st_mtime:
        destino.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(origen) as im:
            im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
            im.thumbnail((LADO, LADO), Image.LANCZOS)
            im.save(destino, "WEBP", quality=80, method=6)
    en_docs = DOCS / destino_rel
    if not en_docs.exists() or en_docs.stat().st_mtime < destino.stat().st_mtime:
        en_docs.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(destino, en_docs)
    return destino_rel


def medidas(ruta_rel):
    with Image.open(RAIZ / ruta_rel) as im:
        return im.size


def main():
    for ruta in EXTRA:
        asegurar(ruta)

    cambiadas = 0
    for html in sorted(DOCS.glob("*.html")):
        texto = html.read_text(encoding="utf-8")
        if "catalog-gallery-thumb" not in texto:
            continue

        def cambiar(m):
            nonlocal cambiadas
            mini = asegurar(m.group(2))
            if not mini:
                return m.group(0)
            ancho, alto = medidas(mini)
            cambiadas += 1
            return f'{m.group(1)}src="{mini}"{m.group(3)} width="{ancho}" height="{alto}"'

        nuevo = PATRON.sub(cambiar, texto)
        if nuevo != texto:
            html.write_text(nuevo, encoding="utf-8")
    print(f"Miniaturas: {cambiadas} fotos chicas en lugar de las de 700 px")


if __name__ == "__main__":
    sys.exit(main())
