"""Después de `quarto render`: arma una página por producto (docs/producto-*.html).

Fuente única: las tarjetas de docs/catalogo.html. Cada tarjeta con enlace
(<h3><a class="producto-enlace" href="producto-xxx.html">, lo pone
tools/enlazar_productos.py) se convierte en su página:

- la misma tarjeta (fotos, nombre, descripción, etiquetas, selector de
  bombillón, precio y botón), así script.js, cart.js y la galería del catálogo
  funcionan igual y el precio y el stock salen en vivo de la planilla;
- "Características": las etiquetas que ya tiene la tarjeta;
- "Así cuidamos tu compra": el mismo bloque del catálogo;
- datos para compartir (título, descripción, foto) y JSON-LD del producto,
  tomado del bloque JSON-LD del catálogo con la dirección de su página.

No inventa nada: lo que no está en la tarjeta no sale en la página.
Opiniones: la sección queda preparada y escondida hasta tener reseñas reales.

Corre solo (post-render en _quarto.yml). También se puede correr a mano:
    python3 tools/paginas_producto.py
"""
import html as html_mod
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

BASE = "https://rumbocorcel.cl/"

# Categoría de la tarjeta (data-category) -> (nombre, página de la categoría).
# Las páginas mates.html, bombillas.html, etc. salen de mates.qmd, bombillas.qmd...
# y aquí se les ponen sus productos (ver generar_categorias).
CATEGORIAS = {
    "mates": ("Mates", "mates.html"),
    "bombillas": ("Bombillas", "bombillas.html"),
    "materas": ("Materas", "materas.html"),
    "kits": ("Kits", "kits.html"),
    "yerba": ("Yerba", "yerba.html"),
}


def sku_jsonld(sku):
    """El JSON-LD del catálogo guarda los kits sin -REC/-LOR/-CUR (ver generar_jsonld.py)."""
    return re.sub(r"-(REC|LOR|CUR)$", "", sku.upper())


# ---------------------------------------------------------------------------
# Nombre de la página de una tarjeta (lo usa también enlazar_productos.py)

def skus_de_tarjeta(articulo):
    """SKU de la tarjeta y de sus variantes (colores o bombillón), en orden."""
    skus = []
    m = re.search(r'data-product-sku="([^"]+)"', articulo)
    if m:
        skus.append(m.group(1).strip().upper())
    for s in re.findall(r'data-variant-sku="([^"]+)"', articulo):
        skus.append(s.strip().upper())
    sel = re.search(r"<select\b[^>]*data-variant-select[^>]*>(.*?)</select>", articulo, re.S)
    if sel:
        for s in re.findall(r'<option\b[^>]*value="([^"]+)"', sel.group(1)):
            skus.append(s.strip().upper())
    vistos, unicos = set(), []
    for s in skus:
        if s and s not in vistos:
            vistos.add(s)
            unicos.append(s)
    return unicos


def pagina_de(skus):
    """producto-mate-001.html; con variantes, la parte común (MATE-007_CAFE/_PURP -> mate-007)."""
    base = skus[0]
    if len(skus) > 1:
        comun = skus[0]
        for s in skus[1:]:
            while not s.startswith(comun):
                comun = comun[:-1]
        comun = comun.rstrip("-_")
        if len(comun) >= 5:
            base = comun
    return "producto-" + re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-") + ".html"


# ---------------------------------------------------------------------------

def texto_plano(fragmento):
    return re.sub(r"\s+", " ", html_mod.unescape(re.sub(r"<[^>]+>", " ", fragmento or ""))).strip()


def atributo(texto):
    return html_mod.escape(texto, quote=True)


def url_absoluta(ruta):
    ruta = ruta.lstrip("./").lstrip("/")
    return BASE + quote(ruta, safe="/")


def generar(docs):
    catalogo = docs / "catalogo.html"
    if not catalogo.exists():
        print("Páginas de producto: falta docs/catalogo.html")
        return
    t = catalogo.read_text(encoding="utf-8")

    # --- Partes de la página del catálogo que se reutilizan -------------------
    ini_main = t.find('<main class="content')
    fin_tag_main = t.find(">", ini_main) + 1
    estilo = t.find(".catalog-gallery-stage {", fin_tag_main)
    fin_estilo = t.find("</style>", estilo)
    fin_jsonld = t.find("<!-- /JSONLD-PRODUCTOS -->")
    js = re.search(
        r"<script>\s*document\.addEventListener\(\"DOMContentLoaded\", \(\) => \{\s*const normalizeSku.*?</script>",
        t, re.S)
    if min(ini_main, estilo, fin_estilo, fin_jsonld) < 0 or not js:
        print("Páginas de producto: no encontré las marcas en docs/catalogo.html; no se generaron")
        return
    fin_estilo += len("</style>")
    cabeza = t[:fin_tag_main]
    antes = t[fin_tag_main:fin_estilo]          # pantalla de carga + estilos del catálogo
    despues = t[fin_jsonld + len("<!-- /JSONLD-PRODUCTOS -->"):]  # </main>, pie y scripts
    script_catalogo = js.group(0)              # galerías y variantes

    confianza = re.search(r'<section class="compra-confianza[^"]*".*?</section>', t, re.S)
    confianza = confianza.group(0) if confianza else ""
    confianza = confianza.replace("confianza-titulo-catalogo", "confianza-titulo-producto")

    productos_ld = {}
    m = re.search(r'<script type="application/ld\+json">\s*(\{\s*"@context"[^<]*?"ItemList".*?)</script>', t, re.S)
    if m:
        try:
            for el in json.loads(m.group(1)).get("itemListElement", []):
                item = el.get("item", {})
                if item.get("sku"):
                    productos_ld[item["sku"].upper()] = item
        except ValueError:
            pass

    # --- Una página por tarjeta enlazada ---------------------------------------
    generadas = []
    for art in re.finditer(r'<article\b[^>]*data-product-sku="[^"]+"[^>]*>.*?</article>', t, re.S):
        tarjeta = art.group(0)
        enlace = re.search(r'<a class="producto-enlace" href="(producto-[a-z0-9-]+\.html)">', tarjeta)
        if not enlace:
            continue
        pagina = enlace.group(1)
        if pagina in (g[0] for g in generadas):
            continue
        skus = skus_de_tarjeta(tarjeta)
        sku = skus[0]

        h3 = re.search(r"<h3\b[^>]*>(.*?)</h3>", tarjeta, re.S)
        nombre = texto_plano(h3.group(1))
        cat = re.search(r'data-category="([^"]+)"', tarjeta)
        cat = cat.group(1) if cat else ""
        cat_nombre, cat_pagina = CATEGORIAS.get(cat, ("Catálogo", ""))
        cuerpo = tarjeta[tarjeta.find('<div class="catalog-body">'):]
        descripcion = ""
        for p in re.findall(r"<p\b(?![^>]*(?:stock-status|variant-detail))[^>]*>(.*?)</p>", cuerpo, re.S):
            if texto_plano(p):
                descripcion = texto_plano(p)
                break
        etiquetas = [texto_plano(e) for e in re.findall(r"<span>(.*?)</span>",
                     (re.search(r'<div class="catalog-tags">(.*?)</div>', tarjeta, re.S) or [None, ""])[1], re.S)]
        etiquetas = [e for e in etiquetas if e]
        fotos = re.findall(r'data-gallery-image="([^"]+)"', tarjeta)
        primera = re.search(r'<img\b[^>]*src="([^"]+)"', tarjeta).group(1)
        foto_compartir = fotos[0] if fotos else primera

        # La tarjeta, ajustada para su página
        ficha = tarjeta
        ficha = re.sub(r'<a class="producto-foto-enlace"[^>]*>(\s*<img\b[^>]*>)\s*</a>', r"\1", ficha, flags=re.S)
        ficha = re.sub(r'<a class="producto-enlace" href="[^"]*">(.*?)</a>', r"\1", ficha, flags=re.S)
        ficha = re.sub(r"<h3(\b[^>]*)>(.*?)</h3>", r'<h1\1 class="producto-nombre">\2</h1>', ficha, count=1, flags=re.S)
        ficha = ficha.replace('class="catalog-card', 'class="catalog-card producto-card', 1)
        ficha = ficha.replace("<article", f'<article data-product-name="{atributo(nombre)}"', 1)
        # La foto principal se carga de inmediato (es lo primero que se ve)
        ficha = re.sub(r'(<img\b[^>]*?)loading="lazy"', r'\1loading="eager" fetchpriority="high"', ficha, count=1, flags=re.S)

        migas = (
            '<nav class="rc-migas producto-migas" aria-label="Estás en">'
            '<ol><li><a href="index.html">Inicio</a></li>'
            '<li><a href="catalogo.html">Catálogo</a></li>'
            + (f'<li><a href="{cat_pagina}">{cat_nombre}</a></li>' if cat_pagina else "")
            + f'<li aria-current="page">{html_mod.escape(nombre)}</li></ol></nav>'
        )

        caracteristicas = ""
        if etiquetas:
            items = "".join(f"<li>{html_mod.escape(e)}</li>" for e in etiquetas)
            curado = ""
            if any(e.lower() == "necesita curado" for e in etiquetas):
                curado = ('<p class="producto-curado">Antes de estrenarlo hay que curarlo. '
                          '<a href="guia-curado.html">Mira la guía de curado</a>.</p>')
            caracteristicas = (
                '<section class="producto-detalle" aria-labelledby="producto-caracteristicas">'
                '<h2 id="producto-caracteristicas">Características</h2>'
                f'<ul class="producto-caracteristicas">{items}</ul>{curado}</section>'
            )

        # Opiniones: solo con reseñas reales. Mientras no haya, queda escondida.
        opiniones = (
            '<section class="producto-opiniones" data-opiniones hidden aria-labelledby="producto-opiniones-titulo">'
            '<h2 id="producto-opiniones-titulo">Opiniones</h2>'
            "<!-- Pegar aquí solo reseñas reales de clientes, con su permiso. -->"
            "</section>"
        )

        volver = (
            '<p class="producto-volver">'
            + (f'<a class="button button-secondary" href="{cat_pagina}">Ver más {cat_nombre.lower()}</a>' if cat_pagina else "")
            + '<a class="button button-secondary" href="catalogo.html">Volver al catálogo</a></p>'
        )

        ld = []
        item = dict(productos_ld.get(sku_jsonld(sku), {}))
        url = BASE + pagina
        if item:
            item = {"@context": "https://schema.org", **item, "url": url}
            if isinstance(item.get("offers"), dict):
                item["offers"] = {**item["offers"], "url": url}
            ld.append(item)
        miga_ld = [{"@type": "ListItem", "position": 1, "name": "Inicio", "item": BASE},
                   {"@type": "ListItem", "position": 2, "name": "Catálogo", "item": BASE + "catalogo.html"}]
        if cat_pagina:
            miga_ld.append({"@type": "ListItem", "position": 3, "name": cat_nombre, "item": BASE + cat_pagina})
        miga_ld.append({"@type": "ListItem", "position": len(miga_ld) + 1, "name": nombre, "item": url})
        ld.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": miga_ld})
        jsonld = "".join(
            '<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False) + "</script>" for x in ld)

        contenido = (
            '\n<div class="producto-pagina">\n'
            + migas + "\n<section class=\"producto-ficha\">\n" + ficha + "\n</section>\n"
            + caracteristicas + "\n" + confianza + "\n" + opiniones + "\n" + volver
            + "\n</div>\n" + script_catalogo + "\n" + jsonld + "\n"
        )

        # Cabeza: título, descripción, compartir y dirección propia
        desc_meta = descripcion or f"{nombre}. {cat_nombre} de Rumbo Corcel."
        nueva_cabeza = cabeza
        nueva_cabeza = re.sub(r"<title>.*?</title>", f"<title>{html_mod.escape(nombre)} – Rumbo Corcel</title>",
                              nueva_cabeza, count=1, flags=re.S)
        reemplazos = {
            r'<meta name="description" content="[^"]*">': f'<meta name="description" content="{atributo(desc_meta)}">',
            r'<meta property="og:title" content="[^"]*">': f'<meta property="og:title" content="{atributo(nombre)}">',
            r'<meta property="og:description" content="[^"]*">': f'<meta property="og:description" content="{atributo(desc_meta)}">',
            r'<meta property="og:image" content="[^"]*">': f'<meta property="og:image" content="{atributo(url_absoluta(foto_compartir))}">',
            r'<meta property="og:image:alt" content="[^"]*">': f'<meta property="og:image:alt" content="{atributo(nombre)}">',
            r'<meta name="twitter:title" content="[^"]*">': f'<meta name="twitter:title" content="{atributo(nombre)}">',
            r'<meta name="twitter:description" content="[^"]*">': f'<meta name="twitter:description" content="{atributo(desc_meta)}">',
            r'<meta name="twitter:image" content="[^"]*">': f'<meta name="twitter:image" content="{atributo(url_absoluta(foto_compartir))}">',
            r'<link rel="canonical" href="[^"]*">': f'<link rel="canonical" href="{url}">',
        }
        for patron, nuevo in reemplazos.items():
            nueva_cabeza = re.sub(patron, lambda _m, n=nuevo: n, nueva_cabeza, count=1)
        if 'property="og:url"' not in nueva_cabeza:
            nueva_cabeza = nueva_cabeza.replace(
                f'<link rel="canonical" href="{url}">',
                f'<link rel="canonical" href="{url}">\n<meta property="og:url" content="{url}">', 1)

        (docs / pagina).write_text(nueva_cabeza + antes + contenido + despues, encoding="utf-8")
        generadas.append((pagina, skus))

    # Páginas de productos que ya no están en el catálogo
    vigentes = {g[0] for g in generadas}
    for vieja in docs.glob("producto-*.html"):
        if vieja.name not in vigentes:
            vieja.unlink()

    # Sitemap
    sitemap = docs / "sitemap.xml"
    if sitemap.exists() and generadas:
        xml = sitemap.read_text(encoding="utf-8")
        xml = re.sub(r"\s*<url>\s*<loc>[^<]*/producto-[a-z0-9-]+\.html</loc>.*?</url>", "", xml, flags=re.S)
        hoy = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        nuevas = "".join(
            f"\n  <url>\n    <loc>{BASE}{p}</loc>\n    <lastmod>{hoy}</lastmod>\n  </url>" for p, _ in generadas)
        xml = xml.replace("</urlset>", nuevas + "\n</urlset>", 1)
        sitemap.write_text(xml, encoding="utf-8")

    # Buscador de productos: cada resultado abre la página del producto
    indice = docs / "productos-busqueda.json"
    if indice.exists() and generadas:
        por_sku = {s: p for p, skus in generadas for s in skus}
        datos = json.loads(indice.read_text(encoding="utf-8"))
        for producto in datos:
            p = por_sku.get(str(producto.get("sku", "")).upper())
            if p:
                producto["url"] = "/" + p
        indice.write_text(json.dumps(datos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(f"Páginas de producto: {len(generadas)}")

    estilo_catalogo = t[t.rfind("<style", 0, estilo):fin_estilo]
    generar_categorias(docs, t, estilo_catalogo, script_catalogo)


# ---------------------------------------------------------------------------
# Páginas por categoría (mates.html, bombillas.html, materas.html, kits.html, yerba.html)
#
# Cada <categoria>.qmd trae su título, descripción, H1 y textos, y en el lugar de
# los productos la marca <!-- PRODUCTOS-CATEGORIA mates -->. Aquí se reemplaza por
# las mismas tarjetas del catálogo con esa categoría (data-category), en el mismo
# orden: así el precio y el stock siguen saliendo en vivo de la planilla
# (script.js) y nada se escribe a mano. Se agrega el JSON-LD ItemList (con la
# página de cada producto) y BreadcrumbList. Se puede correr de nuevo: el bloque
# queda entre <!-- PRODUCTOS-CATEGORIA x --> y <!-- /PRODUCTOS-CATEGORIA -->.

MARCA_CATEGORIA = re.compile(
    r"<!-- PRODUCTOS-CATEGORIA ([a-z]+) -->(?:.*?<!-- /PRODUCTOS-CATEGORIA -->)?", re.S)


def generar_categorias(docs, t, estilo_catalogo, script_catalogo):
    tarjetas = {}
    for art in re.finditer(r'<article\b[^>]*data-product-sku="[^"]+"[^>]*>.*?</article>', t, re.S):
        cat = re.search(r'data-category="([^"]+)"', art.group(0))
        if cat:
            tarjetas.setdefault(cat.group(1), []).append(art.group(0))

    hechas = []
    for cat, (cat_nombre, cat_pagina) in CATEGORIAS.items():
        ruta = docs / cat_pagina
        if not ruta.exists():
            continue
        html = ruta.read_text(encoding="utf-8")
        m = MARCA_CATEGORIA.search(html)
        if not m or m.group(1) != cat:
            print(f"Categorías: {cat_pagina} no tiene la marca PRODUCTOS-CATEGORIA {cat}")
            continue

        lista = tarjetas.get(cat, [])
        bloque = []
        elementos = []
        for i, tarjeta in enumerate(lista):
            if i == 0:
                # La primera foto es lo primero que se ve: sin carga diferida
                tarjeta = re.sub(r'(<img\b[^>]*?)loading="lazy"', r'\1loading="eager" fetchpriority="high"',
                                 tarjeta, count=1, flags=re.S)
            # "Mira las otras materas" apuntaba a la categoría dentro del catálogo
            tarjeta = re.sub(r'href="#categoria-([a-z]+)"',
                             lambda mm: 'href="#productos-categoria"' if mm.group(1) == cat
                             else f'href="{CATEGORIAS.get(mm.group(1), ("", "catalogo.html"))[1]}"', tarjeta)
            bloque.append(tarjeta)
            enlace = re.search(r'<a class="producto-enlace" href="(producto-[a-z0-9-]+\.html)">(.*?)</a>', tarjeta, re.S)
            if enlace:
                elementos.append({"@type": "ListItem", "position": len(elementos) + 1,
                                  "url": BASE + enlace.group(1), "name": texto_plano(enlace.group(2))})

        ld = [
            {"@context": "https://schema.org", "@type": "ItemList",
             "name": f"{cat_nombre} de Rumbo Corcel", "url": BASE + cat_pagina,
             "numberOfItems": len(elementos), "itemListElement": elementos},
            {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Inicio", "item": BASE},
                {"@type": "ListItem", "position": 2, "name": "Catálogo", "item": BASE + "catalogo.html"},
                {"@type": "ListItem", "position": 3, "name": cat_nombre, "item": BASE + cat_pagina}]},
        ]
        jsonld = "".join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False) + "</script>"
                         for x in ld)
        nuevo = (f"<!-- PRODUCTOS-CATEGORIA {cat} -->\n" + estilo_catalogo + "\n"
                 + "\n".join(bloque) + "\n" + script_catalogo + "\n" + jsonld
                 + "\n<!-- /PRODUCTOS-CATEGORIA -->")
        html = html[:m.start()] + nuevo + html[m.end():]
        ruta.write_text(html, encoding="utf-8")
        hechas.append(f"{cat_pagina} ({len(lista)})")

    if hechas:
        print("Páginas de categoría: " + ", ".join(hechas))


if __name__ == "__main__":
    generar(Path(__file__).resolve().parent.parent / "docs")
