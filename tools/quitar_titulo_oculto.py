"""Después de `quarto render`: saca el título que Quarto agrega oculto arriba de cada página.

Quarto pone el `title` de cada página como <h1> dentro de <header id="title-block-header">.
Lo escondemos con CSS, pero seguía en el HTML: cada página tenía dos <h1>. Cada página
ya trae su propio <h1> visible, así que este se borra. Corre solo (post-render en _quarto.yml).
"""
import re
from pathlib import Path

docs = Path(__file__).resolve().parent.parent / "docs"
patron = re.compile(r'<header id="title-block-header" class="quarto-title-block">.*?</header>', re.S)
cambiados = 0
for html in docs.rglob("*.html"):
    if "site_libs" in html.parts:
        continue
    texto = html.read_text(encoding="utf-8")
    nuevo, n = patron.subn("", texto)
    if n:
        html.write_text(nuevo, encoding="utf-8")
        cambiados += 1
print(f"Título oculto quitado en {cambiados} páginas")

# La página 404 no va en el sitemap (lleva noindex).
sitemap = docs / "sitemap.xml"
if sitemap.exists():
    xml = sitemap.read_text(encoding="utf-8")
    nuevo = re.sub(r"\s*<url>\s*<loc>[^<]*/404\.html</loc>.*?</url>", "", xml, flags=re.S)
    if nuevo != xml:
        sitemap.write_text(nuevo, encoding="utf-8")
        print("404 fuera del sitemap")

# Quarto a veces no vuelve a copiar styles.css a docs/: se copia aquí si cambió.
import shutil
raiz = docs.parent
if (raiz / "styles.css").read_bytes() != (docs / "styles.css").read_bytes():
    shutil.copyfile(raiz / "styles.css", docs / "styles.css")
    print("docs/styles.css actualizado")
