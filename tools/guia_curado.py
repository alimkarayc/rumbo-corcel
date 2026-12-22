"""Guía de curado (/guia-curado): láminas livianas, PDF descargables y QR del empaque.

Las láminas se publican como WebP en images/guia-curado/ con nombre fijo, así que para
cambiar una basta con reemplazar ese archivo. Los PDF de documentos/guia-curado/ se arman
con esas mismas láminas, en el orden de abajo.

Uso (desde la raíz del repo):

  # Reemplazar una lámina (ej.: la nueva "Cuidados" de algarrobo) y rehacer los PDF
  python3 tools/guia_curado.py lamina nueva-cuidados.png algarrobo-cuidados
  python3 tools/guia_curado.py pdf

  # Importar las 11 láminas originales (01-portada.png ... 11-cierre.png) de una carpeta
  python3 tools/guia_curado.py importar carpeta/con/laminas

  # Rehacer el QR del empaque (no se publica en la web)
  python3 tools/guia_curado.py qr

Después: quarto render, y subir images/, documentos/ y docs/ en el mismo PR.
Necesita Pillow (y qrcode solo para el QR).
"""
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
CARPETA_LAMINAS = RAIZ / "images" / "guia-curado"
CARPETA_PDF = RAIZ / "documentos" / "guia-curado"
ANCHO, ALTO = 895, 1120
CALIDAD_WEBP = 80
URL_GUIA = "https://rumbocorcel.cl/guia-curado"

# Nombre fijo de cada lámina publicada → archivo original (01..11) del que sale.
# calabaza-cuidados y calabaza-que-evitar son las comunes (09 y 10); algarrobo tiene las suyas (09b y 10b).
ORIGINALES = {
    "portada": "01-portada.png",
    "necesita-curado": "02-necesita-curado.png",
    "que-necesitas": "03-que-necesitas.png",
    "calabaza-paso-1": "04-calabaza-paso1.png",
    "calabaza-paso-2": "05-calabaza-paso2.png",
    "calabaza-paso-3": "06-calabaza-paso3.png",
    "calabaza-paso-4": "07-calabaza-paso4.png",
    "calabaza-cuidados": "09-cuidados.png",
    "calabaza-que-evitar": "10-que-evitar.png",
    "algarrobo-curado": "08-algarrobo.png",
    "algarrobo-cuidados": "09b-cuidados-algarrobo.png",
    "algarrobo-que-evitar": "10b-que-evitar-algarrobo.png",
    "cierre": "11-cierre.png",
}

# Páginas de cada PDF. Calabaza y algarrobo siguen el orden de los PDF originales; la completa
# sigue el orden de la página web (cada material con sus propios cuidados y qué evitar).
PDFS = {
    "guia-curado-completa.pdf": (
        "Cómo curar tu mate: guía completa",
        ["portada", "necesita-curado", "que-necesitas",
         "calabaza-paso-1", "calabaza-paso-2", "calabaza-paso-3", "calabaza-paso-4",
         "calabaza-cuidados", "calabaza-que-evitar",
         "algarrobo-curado", "algarrobo-cuidados", "algarrobo-que-evitar", "cierre"],
    ),
    "guia-curado-calabaza.pdf": (
        "Cómo curar tu mate de calabaza",
        ["portada", "que-necesitas",
         "calabaza-paso-1", "calabaza-paso-2", "calabaza-paso-3", "calabaza-paso-4",
         "calabaza-cuidados", "calabaza-que-evitar", "cierre"],
    ),
    "guia-curado-algarrobo.pdf": (
        "Cómo curar tu mate de algarrobo",
        ["portada", "que-necesitas", "algarrobo-curado",
         "algarrobo-cuidados", "algarrobo-que-evitar", "cierre"],
    ),
}


def guardar_lamina(origen: Path, nombre: str) -> Path:
    if nombre not in ORIGINALES:
        sys.exit(f"Nombre desconocido: {nombre}. Usa uno de: {', '.join(ORIGINALES)}")
    im = Image.open(origen).convert("RGB")
    if im.size != (ANCHO, ALTO):
        im = im.resize((ANCHO, ALTO), Image.LANCZOS)
    CARPETA_LAMINAS.mkdir(parents=True, exist_ok=True)
    destino = CARPETA_LAMINAS / f"{nombre}.webp"
    im.save(destino, "WEBP", quality=CALIDAD_WEBP, method=6)
    print(f"{destino.relative_to(RAIZ)}  {destino.stat().st_size // 1024} KB")
    return destino


def importar(carpeta: Path) -> None:
    for nombre, archivo in ORIGINALES.items():
        guardar_lamina(carpeta / archivo, nombre)
    # Imagen para compartir el enlace (WhatsApp, Facebook): la portada en JPEG.
    destino = CARPETA_LAMINAS / "compartir.jpg"
    Image.open(carpeta / ORIGINALES["portada"]).convert("RGB").save(destino, "JPEG", quality=82, optimize=True)
    print(f"{destino.relative_to(RAIZ)}  {destino.stat().st_size // 1024} KB")


def armar_pdfs() -> None:
    CARPETA_PDF.mkdir(parents=True, exist_ok=True)
    for archivo, (titulo, paginas) in PDFS.items():
        imagenes = [Image.open(CARPETA_LAMINAS / f"{p}.webp").convert("RGB") for p in paginas]
        destino = CARPETA_PDF / archivo
        # 72 ppp: cada página mide lo mismo que la lámina (895 × 1120 pt), como el PDF original.
        imagenes[0].save(
            destino, "PDF", save_all=True, append_images=imagenes[1:],
            resolution=72, quality=90, title=titulo, author="Rumbo Corcel",
            subject="Guía de curado de mates", creator="Rumbo Corcel",
        )
        print(f"{destino.relative_to(RAIZ)}  {len(paginas)} páginas  {destino.stat().st_size // 1024} KB")


def armar_qr() -> None:
    import qrcode
    from qrcode.image.svg import SvgPathImage

    carpeta = RAIZ / "empaque"
    carpeta.mkdir(exist_ok=True)
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=20, border=4)
    qr.add_data(URL_GUIA)
    qr.make(fit=True)
    qr.make_image(fill_color="#22302A", back_color="#FFFDF9").save(carpeta / "qr-guia-curado.png")
    qr.make_image(image_factory=SvgPathImage).save(carpeta / "qr-guia-curado.svg")
    print(f"empaque/qr-guia-curado.png y .svg → {URL_GUIA}")


def main() -> None:
    args = sys.argv[1:]
    if args[:1] == ["lamina"] and len(args) == 3:
        guardar_lamina(Path(args[1]), args[2])
    elif args[:1] == ["importar"] and len(args) == 2:
        importar(Path(args[1]))
    elif args == ["pdf"]:
        armar_pdfs()
    elif args == ["qr"]:
        armar_qr()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
