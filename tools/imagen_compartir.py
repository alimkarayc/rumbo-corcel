"""Post-render: cambia el logo chico de la pantalla de carga por la portada para compartir."""
from pathlib import Path

VIEJA = "https://rumbocorcel.cl/images/logo-carga.webp"
NUEVA = "https://rumbocorcel.cl/images/portada/compartir-rumbo-corcel.jpg"


def cambiar(html: str) -> str:
    # Solo las etiquetas <meta>; el logo de la pantalla de carga se queda como está.
    return "\n".join(
        linea.replace(VIEJA, NUEVA) if "<meta " in linea else linea
        for linea in html.split("\n")
    )


if __name__ == "__main__":
    for pagina in Path("docs").glob("*.html"):
        original = pagina.read_text(encoding="utf-8")
        nuevo = cambiar(original)
        if nuevo != original:
            pagina.write_text(nuevo, encoding="utf-8", newline="")
            print("portada:", pagina.name)
