"""Pone el enlace a la página de cada producto en el nombre y la foto de las tarjetas.

Cada tarjeta del catálogo (<article ... data-product-sku="...">) queda así:
  <h3><a class="producto-enlace" href="producto-mate-001.html">Nombre</a></h3>
y su primera foto envuelta en <a class="producto-foto-enlace" ...>.

Las páginas producto-*.html las arma tools/paginas_producto.py (post-render)
a partir de esos enlaces. Producto nuevo en el catálogo: correr este script y
volver a renderizar.

    python3 tools/enlazar_productos.py catalogo.qmd index.qmd

Es idempotente: si la tarjeta ya tiene su enlace, no la toca. En index.qmd
solo enlaza las tarjetas cuyo producto existe en el catálogo.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from paginas_producto import pagina_de, skus_de_tarjeta  # noqa: E402

ARTICULO = re.compile(r"<article\b[^>]*data-product-sku=\"[^\"]+\"[^>]*>.*?</article>", re.S)
H3 = re.compile(r"(<h3\b[^>]*>)(\s*)(.*?)(\s*)(</h3>)", re.S)
IMG = re.compile(r"<img\b[^>]*>", re.S)


def mapa_catalogo(texto):
    """SKU (y cada SKU de variante) -> página, según las tarjetas del catálogo."""
    mapa = {}
    for m in ARTICULO.finditer(texto):
        skus = skus_de_tarjeta(m.group(0))
        pagina = pagina_de(skus)
        for sku in skus:
            mapa[sku] = pagina
    return mapa


def enlazar(texto, mapa=None):
    cambios = 0

    def una(m):
        nonlocal cambios
        art = m.group(0)
        if "producto-enlace" in art:
            return art
        skus = skus_de_tarjeta(art)
        if mapa is None:
            pagina = pagina_de(skus)
        else:
            pagina = next((mapa[s] for s in skus if s in mapa), None)
            if not pagina:
                return art
        h = H3.search(art)
        if not h:
            return art
        art = (art[:h.start()] + h.group(1) + h.group(2)
               + f'<a class="producto-enlace" href="{pagina}">{h.group(3)}</a>'
               + h.group(4) + h.group(5) + art[h.end():])
        i = IMG.search(art)
        if i:
            art = (art[:i.start()]
                   + f'<a class="producto-foto-enlace" href="{pagina}" tabindex="-1" aria-hidden="true">'
                   + i.group(0) + "</a>" + art[i.end():])
        cambios += 1
        return art

    return ARTICULO.sub(una, texto), cambios


if __name__ == "__main__":
    raiz = Path(__file__).resolve().parent.parent
    catalogo = (raiz / "catalogo.qmd").read_text(encoding="utf-8")
    mapa = mapa_catalogo(catalogo)
    for nombre in sys.argv[1:] or ["catalogo.qmd", "index.qmd"]:
        ruta = Path(nombre)
        texto = ruta.read_text(encoding="utf-8")
        es_catalogo = ruta.name.startswith("catalogo")
        nuevo, n = enlazar(texto, None if es_catalogo else mapa)
        if n:
            ruta.write_text(nuevo, encoding="utf-8")
        print(f"{nombre}: {n} tarjetas enlazadas")
