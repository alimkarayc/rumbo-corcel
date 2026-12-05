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
