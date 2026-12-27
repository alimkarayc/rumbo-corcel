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

# La 404 y Mi racha no van en el sitemap (llevan noindex).
sitemap = docs / "sitemap.xml"
if sitemap.exists():
    xml = sitemap.read_text(encoding="utf-8")
    nuevo = re.sub(r"\s*<url>\s*<loc>[^<]*/(?:404|mi-racha|baja-novedades)\.html</loc>.*?</url>", "", xml, flags=re.S)
    if nuevo != xml:
        sitemap.write_text(nuevo, encoding="utf-8")
        print("404 y Mi racha fuera del sitemap")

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

# ---------------------------------------------------------------------------
# Velocidad (auditoría 6-dic)
# 1) Los scripts de Quarto en el <head> bloqueaban el dibujo de la página:
#    con defer se bajan en paralelo y corren antes de DOMContentLoaded, que es
#    cuando Quarto los usa. Los type="module" ya son diferidos.
patron_script = re.compile(r'<script src="((?:/|\./|\.\./)*site_libs/[^"]+\.js)"></script>')
con_defer = 0
for html in docs.rglob("*.html"):
    if "site_libs" in html.parts:
        continue
    texto = html.read_text(encoding="utf-8")
    nuevo, n = patron_script.subn(r'<script src="\1" defer></script>', texto)
    if n:
        html.write_text(nuevo, encoding="utf-8")
        con_defer += 1
print(f"Scripts de Quarto con defer en {con_defer} páginas")

# 2) Bootstrap Icons: la web usa ~30 de ~2.000 íconos. Se deja un CSS y una
#    fuente (woff2) solo con los usados. Siempre se arma desde el original de
#    Quarto (guardado aparte la primera vez), así un ícono nuevo nunca queda fuera.
def recortar_iconos():
    carpeta = docs / "site_libs" / "bootstrap"
    css_doc = carpeta / "bootstrap-icons.css"
    woff_doc = carpeta / "bootstrap-icons.woff"
    if not css_doc.exists():
        return
    texto_css = css_doc.read_text(encoding="utf-8")
    original_dir = raiz / "tools" / "iconos-originales"
    if "RECORTADO POR RUMBO" not in texto_css:
        original_dir.mkdir(exist_ok=True)
        shutil.copyfile(css_doc, original_dir / "bootstrap-icons.css")
        shutil.copyfile(woff_doc, original_dir / "bootstrap-icons.woff")
    css_orig = (original_dir / "bootstrap-icons.css").read_text(encoding="utf-8")
    mapa = dict(re.findall(r'\.bi-([a-z0-9-]+)::before\s*\{\s*content:\s*"\\([0-9a-f]+)"', css_orig))
    usados = {"file-richtext", "check2", "clipboard", "exclamation-circle",
              "caret-down-fill", "chevron-right", "chevron-down", "x", "x-lg",
              "list", "search", "arrow-up"}
    buscar = list(docs.rglob("*.html")) + list(docs.rglob("*.js"))
    for archivo in buscar:
        try:
            usados.update(re.findall(r'\bbi-([a-z0-9-]+)', archivo.read_text(encoding="utf-8", errors="ignore")))
        except OSError:
            pass
    usados = sorted(n for n in usados if n in mapa)
    try:
        from fontTools import subset
        from fontTools.ttLib import TTFont
        fuente = TTFont(original_dir / "bootstrap-icons.woff")
        opciones = subset.Options(); opciones.flavor = "woff2"; opciones.layout_features = []
        sub = subset.Subsetter(options=opciones)
        sub.populate(unicodes=[int(mapa[n], 16) for n in usados])
        sub.subset(fuente)
        fuente.flavor = "woff2"
        fuente.save(carpeta / "bootstrap-icons.woff2")
    except Exception as error:  # sin fontTools/brotli: se deja el original
        print("Íconos sin recortar:", error)
        return
    base = re.search(r'(\.bi::before,.*?\})', css_orig, re.S).group(1)
    reglas = "\n".join(f'.bi-{n}::before {{ content: "\\{mapa[n]}"; }}' for n in usados)
    css_doc.write_text(
        "/* Bootstrap Icons v1.13.1 (MIT) — RECORTADO POR RUMBO: solo los íconos usados */\n"
        '@font-face {\n  font-display: swap;\n  font-family: "bootstrap-icons";\n'
        '  src: url("./bootstrap-icons.woff2") format("woff2");\n}\n\n'
        + base + "\n\n" + reglas + "\n", encoding="utf-8")
    if woff_doc.exists():
        woff_doc.unlink()
    print(f"Bootstrap Icons recortado a {len(usados)} íconos")

recortar_iconos()

# 3) Bootstrap CSS: la web usa una parte chica. PurgeCSS deja solo las reglas
#    usadas (comparado píxel a píxel el 6-dic: 33 capturas + checkout iguales).
#    Si PurgeCSS no está instalado (npm i -g purgecss@6), se deja el CSS completo.
def recortar_bootstrap():
    import subprocess, tempfile
    carpeta = docs / "site_libs" / "bootstrap"
    marca = "/* RECORTADO POR RUMBO */"
    respaldo = raiz / "tools" / "bootstrap-original.css"
    for css in carpeta.glob("bootstrap-*.min.css"):
        texto = css.read_text(encoding="utf-8")
        if not texto.startswith(marca):
            shutil.copyfile(css, respaldo)
        elif not respaldo.exists():
            return
        if shutil.which("purgecss") is None:
            if texto.startswith(marca):
                shutil.copyfile(respaldo, css)
            print("PurgeCSS no instalado: Bootstrap sin recortar")
            return
        with tempfile.TemporaryDirectory() as tmp:
            r = subprocess.run(["purgecss", "--config", str(raiz / "tools" / "purgecss.config.cjs"),
                                "--css", str(respaldo), "--output", tmp],
                               cwd=raiz, capture_output=True, text=True)
            salida = Path(tmp) / respaldo.name
            if r.returncode != 0 or not salida.exists():
                print("PurgeCSS falló, Bootstrap sin recortar:", r.stderr[:200])
                shutil.copyfile(respaldo, css)
                return
            nuevo = salida.read_text(encoding="utf-8")
        css.write_text(marca + "\n" + nuevo, encoding="utf-8")
        print(f"Bootstrap recortado: {len(texto)//1024} KB -> {len(nuevo)//1024} KB")

recortar_bootstrap()

# 4) Hojas que no hacen falta para dibujar la página:
#    - resaltado de código (la web no muestra código) → fuera;
#    - tippy.css y checkout.css → se cargan sin bloquear (media=print + onload).
patron_resaltado = re.compile(r'<link href="[^"]*quarto-syntax-highlighting[^"]*\.css"[^>]*>\n?')
patron_diferible = re.compile(r'<link (href="[^"]*(?:tippy\.css|checkout\.css[^"]*)") rel="stylesheet">|(?<!<noscript>)<link rel="stylesheet" (href="[^"]*checkout\.css[^"]*")>(?!</noscript>)')
def diferir(m):
    href = m.group(1) or m.group(2)
    return (f'<link rel="stylesheet" {href} media="print" onload="this.media=\'all\'">'
            f'<noscript><link rel="stylesheet" {href}></noscript>')
for html in docs.rglob("*.html"):
    if "site_libs" in html.parts:
        continue
    texto = html.read_text(encoding="utf-8")
    nuevo = patron_resaltado.sub("", texto)
    nuevo = patron_diferible.sub(diferir, nuevo)
    # El botón del menú de Quarto trae role="menu", que no corresponde a un botón.
    nuevo = nuevo.replace('aria-controls="navbarCollapse" role="menu"', 'aria-controls="navbarCollapse"')
    # Quarto le suma las clases de Bootstrap "figure" y "blockquote" a las
    # opiniones de la portada, que cambian su aspecto: se quitan.
    nuevo = nuevo.replace('class="h-opinion figure"', 'class="h-opinion"').replace('class="h-opinion-texto blockquote"', 'class="h-opinion-texto"')
    if nuevo != texto:
        html.write_text(nuevo, encoding="utf-8")

# 5) Bootstrap Icons (CSS recortado, ~1 KB): va escrito dentro de la página en
#    vez de pedirse aparte, así se ahorra una petición que bloqueaba el dibujo.
#    La fuente (woff2) se sigue bajando del mismo lugar, con su ruta completa.
patron_iconos = re.compile(r'<link href="([^"]*)bootstrap-icons\.css" rel="stylesheet">')
css_iconos = (docs / "site_libs" / "bootstrap" / "bootstrap-icons.css").read_text(encoding="utf-8")
css_iconos = re.sub(r"/\*.*?\*/", "", css_iconos, flags=re.S)
css_iconos = re.sub(r"\s+", " ", css_iconos).strip()
if "RECORTADO" in (docs / "site_libs" / "bootstrap" / "bootstrap-icons.css").read_text(encoding="utf-8"):
    for html in docs.rglob("*.html"):
        if "site_libs" in html.parts:
            continue
        texto = html.read_text(encoding="utf-8")
        m = patron_iconos.search(texto)
        if not m:
            continue
        css = css_iconos.replace('url("./bootstrap-icons.woff2")', f'url("{m.group(1)}bootstrap-icons.woff2")')
        html.write_text(texto.replace(m.group(0), f"<style>{css}</style>", 1), encoding="utf-8")

# ---------------------------------------------------------------------------
# Buscador de productos: arma docs/productos-busqueda.json desde las tarjetas
# del catálogo ya generado (nombre, categoría, descripción, etiquetas,
# variantes, precio de respaldo y primera foto). El precio y el stock en vivo
# los pone script.js con el último inventario conocido.
def indice_productos():
    catalogo = docs / "catalogo.html"
    if not catalogo.exists():
        return
    try:
        from bs4 import BeautifulSoup
    except ImportError:
        print("Sin bs4: no se generó el índice de productos")
        return
    import json as json_mod
    sopa = BeautifulSoup(catalogo.read_text(encoding="utf-8"), "html.parser")
    productos = []
    for tarjeta in sopa.select("article.catalog-card[data-product-sku]"):
        sku = tarjeta["data-product-sku"].strip().upper()
        titulo = tarjeta.select_one("h3")
        if not titulo:
            continue
        texto = lambda el: re.sub(r"\s+", " ", el.get_text(" ", strip=True)) if el else ""
        precio_txt = texto(tarjeta.select_one(".catalog-price"))
        precio = int(re.sub(r"[^0-9]", "", precio_txt) or 0)
        foto = tarjeta.select_one("img.catalog-gallery-main") or tarjeta.select_one(".catalog-media img")
        descripcion = " ".join(
            texto(p) for p in tarjeta.select(".catalog-body > p, .catalog-body p[data-variant-description]")
            if "stock-status" not in (p.get("class") or [])
        ).strip()
        variantes = []
        for v in tarjeta.select("[data-variant-option]"):
            variantes.append({"sku": v.get("data-variant-sku", "").upper(),
                              "nombre": v.get("data-variant-label", ""),
                              "detalle": v.get("data-variant-detail", "")})
        for o in tarjeta.select("select[data-variant-select] option"):
            variantes.append({"sku": o.get("value", "").upper(), "nombre": texto(o), "detalle": ""})
        productos.append({
            "sku": sku,
            "nombre": texto(titulo),
            "categoria": texto(tarjeta.select_one(".product-category")),
            "descripcion": descripcion,
            "etiquetas": [texto(t) for t in tarjeta.select(".catalog-tags span")],
            "variantes": variantes,
            "precio": precio,
            "imagen": "/" + foto["src"].lstrip("./") if foto and foto.get("src") else "",
            "url": "/catalogo.html#producto-" + sku,
        })
    (docs / "productos-busqueda.json").write_text(
        json_mod.dumps(productos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Índice del buscador de productos: {len(productos)} productos")

indice_productos()

# 6) Hojas propias sin comentarios ni espacios de más (pesan ~30 % menos y
#    bloquean menos el primer dibujo). Solo se quitan comentarios y espacios
#    alrededor de { } ;, sin tocar selectores ni valores.
for nombre in ("styles.css", "hallmark-inicio.css", "mejoras.css", "checkout.css"):
    hoja = docs / nombre
    if not hoja.exists():
        continue
    css = hoja.read_text(encoding="utf-8")
    min_css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    min_css = re.sub(r"\s+", " ", min_css)
    min_css = re.sub(r"\s*([{};])\s*", r"\1", min_css).strip() + "\n"
    if min_css != css:
        hoja.write_text(min_css, encoding="utf-8")
