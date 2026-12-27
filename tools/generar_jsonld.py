"""Genera los datos estructurados (JSON-LD) de productos del catálogo.

Lee las tarjetas de docs/catalogo.html (ya renderizado) y escribe el bloque
entre los marcadores JSONLD-PRODUCTOS de catalogo.qmd. Correr después de
cambiar productos o precios, y volver a renderizar:

    quarto render catalogo.qmd && python3 tools/generar_jsonld.py && quarto render catalogo.qmd
"""
import json, re, html, sys
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from paginas_producto import pagina_de, skus_de_tarjeta  # noqa: E402

BASE = "https://rumbocorcel.cl/"
s = open("docs/catalogo.html", encoding="utf-8").read()
cards = [(m.group(1), m.group(2), m.group(0)) for m in
         re.finditer(r'<article class="catalog-card[^"]*"[^>]*data-product-sku="([^"]+)"[^>]*>(.*?)</article>', s, re.S)]

def txt(x):
    return html.unescape(re.sub(r"<[^>]+>", "", x or "")).strip()

productos = []
for sku, body, articulo in cards:
    url = BASE + pagina_de(skus_de_tarjeta(articulo))
    nombre = txt(re.search(r"<h[23][^>]*>(.*?)</h[23]>", body, re.S).group(1))
    precio = int(re.sub(r"\D", "", re.search(r'class="catalog-price"[^>]*>([^<]+)<', body).group(1)))
    img = re.search(r'<img[^>]+src="([^"]+)"', body).group(1)
    desc = ""
    for p in re.findall(r"<p(?![^>]*stock-status)[^>]*>(.*?)</p>", body, re.S):
        if txt(p):
            desc = re.sub(r"\s+", " ", txt(p)); break
    sku_base = re.sub(r"-(REC|LOR|CUR)$", "", sku)
    offers = {"@type": "Offer", "price": precio, "priceCurrency": "CLP",
              "url": url,
              "seller": {"@type": "OnlineStore", "@id": BASE + "#tienda", "name": "Rumbo Corcel"}}
    if sku.endswith("-REC"):
        desc = (desc + " " if desc else "") + "Bombillón a elección: pico recto o pico loro al mismo precio; curvo, $2.000 más."
        offers = {"@type": "AggregateOffer", "lowPrice": precio, "highPrice": precio + 2000,
                  "priceCurrency": "CLP", "offerCount": 3,
                  "url": url,
                  "seller": {"@type": "OnlineStore", "@id": BASE + "#tienda", "name": "Rumbo Corcel"}}
    if sku == "MATE-007_CAFE":
        nombre += " (cuero rojizo o borravino)"
    p = {"@type": "Product", "name": nombre, "sku": sku_base, "url": url,
         "image": BASE + quote(img), "offers": offers}
    if sku == "YERB-001":
        p["brand"] = {"@type": "Brand", "name": "Baldo"}
    if desc:
        p["description"] = desc
    productos.append(p)

data = {"@context": "https://schema.org", "@type": "ItemList",
        "name": "Catálogo Rumbo Corcel",
        "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": p}
                            for i, p in enumerate(productos)]}
bloque = ('<!-- JSONLD-PRODUCTOS (generado por tools/generar_jsonld.py; no editar a mano) -->\n'
          '```{=html}\n<script type="application/ld+json">\n'
          + json.dumps(data, ensure_ascii=False, indent=1) +
          '\n</script>\n```\n<!-- /JSONLD-PRODUCTOS -->')
q = open("catalogo.qmd", encoding="utf-8").read()
if "<!-- JSONLD-PRODUCTOS" in q:
    q = re.sub(r"<!-- JSONLD-PRODUCTOS.*?<!-- /JSONLD-PRODUCTOS -->", lambda m: bloque, q, flags=re.S)
else:
    q = q.rstrip() + "\n\n" + bloque + "\n"
open("catalogo.qmd", "w", encoding="utf-8").write(q)
print(len(productos), "productos")
