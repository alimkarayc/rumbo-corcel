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

# Buscador: las migas de pan ("Inicio > Novedades > …") no van en el texto de
# los resultados (salían pegadas: "InicioNovedadesMate por costumbre").
import json, html as html_mod
indice = docs / "search.json"
if indice.exists():
    entradas = json.loads(indice.read_text(encoding="utf-8"))
    migas = {}
    for pagina in docs.glob("*.html"):
        m = re.search(r'<nav class="rc-migas"[^>]*>(.*?)</nav>', pagina.read_text(encoding="utf-8"), re.S)
        if m:
            texto = html_mod.unescape(re.sub(r"<[^>]+>", "", m.group(1)))
            migas[pagina.name] = re.sub(r"\s+", "", texto)
    limpias = 0
    for e in entradas:
        pref = migas.get(e.get("href", "").split("#")[0])
        t = e.get("text", "")
        if pref and re.sub(r"\s+", "", t).startswith(pref):
            # quitar del inicio tantos caracteres no-espacio como tenga la miga
            n, i = 0, 0
            while i < len(t) and n < len(pref):
                if not t[i].isspace():
                    n += 1
                i += 1
            e["text"] = t[i:].lstrip()
            limpias += 1
    if limpias:
        indice.write_text(json.dumps(entradas, ensure_ascii=False), encoding="utf-8")
        print(f"Migas fuera del buscador en {limpias} resultados")
