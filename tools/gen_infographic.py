# -*- coding: utf-8 -*-
"""Infografías y capturas de la ficha de Pareto Chart Pro 1.10 (1366x768, assets/) con la plantilla común de la web.

Plantilla: C:/tcviz/datos/demo_rtm/infografias.py (la misma de Box & Whisker, Radar, Treemap y Marimekko). La ficha web
del Bullet (C:/tcviz/web/src/data.js) sigue en 1.5 y además dice cosas falsas (la previsión y la orientación vertical
como gratis, el modo IBCS): aquí se sustituyen el subtítulo, los pozos, los pasos y el reparto Free/Pro por los de la 1.6,
sacados de capabilities.json y de attemptedPro() en src/visual.ts.
Las imágenes son del simulador (tools/simulador/capturas/60_*, 61_* y 63_*), que carga el visual real con datos de Begudes Nord
(ficticios); ninguna lleva la marca "Pro preview" (la build de prueba fuerza Pro). Ningún pie dice "Power BI Desktop".
Cinco imágenes: es lo que admite la ficha contando las infografías.
1.10 (07-12-2026, decisión de Tino): el ejemplo son 5.000 CLIENTES en tramos por % de clientes («1,120 of 5,000 customers (22.4%)
make 80% of sales», la frase de la web), nunca barras por nombre más puestos agrupados; lo Free, tal como lo ve un usuario Free
(tramos del 20 %). Datos: clientes() en tools/simulador/harness.py.

    node build-test.js && rm -rf .tmp/sim_pro && cp -r .tmp/drop .tmp/sim_pro && python tools/simulador/harness.py ficha && python tools/gen_infographic.py
Salida: assets/infographic.png, infographic-pro.png, Screenshot_1..3.png; docs/infographic.html e infographic-pro.html.
"""
import base64, html, mimetypes, os, re, shutil, subprocess, sys, tempfile, time, urllib.parse
sys.path.insert(0, r"C:\tcviz\datos\demo_rtm")
import infografias as I
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAP = os.path.join(ROOT, "tools", "simulador", "capturas")
ASSETS = os.path.join(ROOT, "assets")
OUT = os.path.join(ROOT, ".tmp", "ficha")
os.makedirs(OUT, exist_ok=True)
e = html.escape
CSS = I.CSS % {"pop": I.uri(os.path.join(I.BASE, "tema", "Poppins"))}
LOGO = I.uri(os.path.join(I.WEB, "logos", "tcviz-logo-light.svg"))
cap = lambda n: I.uri(os.path.join(CAP, n + ".png")).replace(" ", "%20")   # la carpeta del repo lleva un espacio

P = {p["id"]: p for p in I.productos()}["pareto-pro"]
# 1.8: la ficha web sigue en 1.7; se añade la tarjeta Accesibilidad (gratis) y se quita "IBCS mode" como afirmación de norma.
P["freemium"]["free"] = P["freemium"]["free"].replace("ARIA and high contrast", "ARIA and an Accessibility card (high contrast, focus, minimum text size)").replace("IBCS mode, ", "an IBCS-style monochrome switch, ")
assert "Accessibility card" in P["freemium"]["free"]
for f in P["features"]:
    if isinstance(f, dict) and f.get("name", "").startswith("IBCS"):
        f["name"] = "IBCS-style monochrome"
        f["desc"] = "A monochrome style inspired by IBCS notation."
# 1.10: la ficha web aún no tiene el campo Annotation.
if not any("Annotation" in r["role"] for r in P["dataRoles"]):
    P["dataRoles"].append({"role": "Annotation (Pro)", "kind": "Measure", "required": False, "desc": "A text measure: the note to write on that entity's bar."})
DATOS = "Sample data: Begudes Nord, a fictitious drinks company (5,000 customers)"


def autocontenido(h_html, destino):
    """Copia el HTML con cada file:/// incrustado como data URI, para que docs/ no apunte a C:/."""
    t = open(h_html, encoding="utf-8").read()

    def incrusta(m):
        ruta = urllib.parse.unquote(m.group(1).replace("file:///", "")).replace("/", os.sep)
        tipo = mimetypes.guess_type(ruta)[0] or ("font/ttf" if ruta.endswith(".ttf") else "application/octet-stream")
        return "data:%s;base64,%s" % (tipo, base64.b64encode(open(ruta, "rb").read()).decode())
    t = re.sub(r"(file:///[^'\")\s]+)", incrusta, t)
    open(destino, "w", encoding="utf-8", newline="\n").write(t)


def render(h_html, nombre):
    png2x = os.path.join(OUT, nombre + "@2x.png")
    png1x = os.path.join(ASSETS, nombre + ".png")
    if os.path.exists(png2x):
        os.remove(png2x)   # Edge vuelve antes de escribir la imagen: sin esto se reutilizaba la anterior (04-12-2026)
    subprocess.run([I.EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2",
                    "--allow-file-access-from-files", f"--screenshot={png2x}", "--window-size=1366,768", I.uri(h_html).replace(" ", "%20")],
                   capture_output=True, timeout=90)
    antes = -1
    for _ in range(120):
        ahora = os.path.getsize(png2x) if os.path.exists(png2x) else 0
        if ahora and ahora == antes:
            break
        antes = ahora
        time.sleep(0.5)
    Image.open(png2x).convert("RGB").resize((1366, 768), Image.LANCZOS).save(png1x, optimize=True)
    print("  ", os.path.relpath(png1x, ROOT))


def cabecera(titulo, sub, tier='<span class="pill free">Free</span><span class="pill pro">Pro</span>'):
    return (f'<div class="cab"><img class="logo" src="{LOGO}"><div class="sep"></div>'
            f'<div><h1>{e(titulo)}</h1><p>{e(sub)}</p></div><div class="tier">{tier}</div></div><div class="raya"></div>')


PIE = (f'<div class="fin"><span>tcviz.com · Power BI custom visual · {e(P["name"])}</span>'
       f'<span>{e(DATOS)} · drawn by the visual, Report theme</span></div>')


def pagina(nombre, cuerpo, extra_css=""):
    h = os.path.join(OUT, nombre + ".html")
    open(h, "w", encoding="utf-8").write(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}{extra_css}</style></head><body>{cuerpo}</body></html>')
    return h


# 1. Infografía general: plantilla común de la web, con la imagen principal en el centro
tmp = tempfile.mkdtemp()
try:
    shutil.copy(os.path.join(CAP, "60_central.png"), os.path.join(tmp, "central_99.png"))
    exp, I.EXP = I.EXP, tmp
    ficha = I.ficha(P, 99, "Which customers make 80 % of sales?")
    I.EXP = exp
    viejo = "Sample report on Begudes Nord, a fictitious drinks company — Power BI Desktop, TCViz theme"
    assert viejo in ficha
    ficha = ficha.replace(viejo, "Begudes Nord (fictitious), 5,000 customers — drawn by the visual, free tier")   # en una línea: con dos, Annotation se cortaba
    # Pasos de la ficha web anteriores a la 1.7 (barras por tramos, umbral en Threshold Colors): con más de 30 entidades
    # salen las 15 mayores por nombre y el 80 % lo marca la línea de referencia 1 (auditoría 01-12-2026).
    for v, n in (("The bars come out ranked and binned, with the cumulative % curve over them.",
                  "Under Bars with names pick Bins of entities: each bar is 20 % of your customers with what they sell."),
                 ("Set the cumulative threshold under Threshold Colors to see where the 80/20 point falls.",
                  "Reference line 1 marks 80%: change it under Reference Lines.")):
        ficha = ficha.replace(v, n)
    h1 = os.path.join(OUT, "infographic.html")
    open(h1, "w", encoding="utf-8").write(ficha)
    render(h1, "infographic")
    autocontenido(h1, os.path.join(ROOT, "docs", "infographic.html"))
finally:
    shutil.rmtree(tmp, ignore_errors=True)

DOS = """.dos{position:absolute;left:24px;right:24px;top:115px;bottom:40px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
.dos .card{padding:14px 16px;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.dos .im{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center}
.dos img{max-width:100%;max-height:100%;border-radius:4px;display:block;border:1px solid #EEE}
.dos h2{font-size:16px} .dos .f h2{color:#3E9C5B} .dos .p h2{color:#2B6CB0}
.dos ul{list-style:none;margin-top:10px;columns:2;column-gap:18px}
.dos li{font-size:12.5px;line-height:1.35;padding-left:16px;position:relative;margin-bottom:6px;break-inside:avoid}
.dos .f li:before{content:'✓';color:#3E9C5B;position:absolute;left:0;font-weight:700}
.dos .p li:before{content:'+';color:#2B6CB0;position:absolute;left:0;font-weight:700}
.sub{font-size:12.5px;color:#666;margin:-4px 0 8px}"""
free_items = ["Bins of 20 % of your customers and the cumulative line", "The summary sentence: how many make 80 %", "Or the top 15 by name", "Range bar to filter by rank",
              "Two reference lines, threshold colours, fx", "Copy and paste format, accessibility, 12 languages"]
pro_items = ["Annotations: a note on the bars you choose" if x.startswith("A third reference line") else x for x in P["freemium"]["pro"][:8]]
assert "Annotations: a note on the bars you choose" in pro_items
li = lambda xs: "".join(f"<li>{e(x)}</li>" for x in xs)
h2 = pagina("infographic-pro", cabecera("Free finds the 80/20. Pro shows what changed.",
                                        f'{P["name"]} — the same 5,000 customers, without and with a licence.') + f"""
<div class="dos">
<div class="card f"><h2>Free — the complete Pareto</h2><div class="sub">Five bins of 20 % of the customers each, the cumulative line and the 80 % point.</div>
<div class="im"><img src="{cap('60_free')}"></div><ul>{li(free_items)}</ul></div>
<div class="card p"><h2>Pro — against last year, with ABC zones</h2><div class="sub">Bins of 5 % of the customers, last year in grey and dashed, and the A, B and C zones.</div>
<div class="im"><img src="{cap('60_pro')}"></div><ul>{li(pro_items)}</ul></div>
</div>
<div class="fin"><span>tcviz.com · Power BI custom visual · {e(P["name"])}</span><span>Without a licence, Pro features are drawn working under a "Pro preview" watermark while you edit.</span></div>""", DOS)
render(h2, "infographic-pro")
autocontenido(h2, os.path.join(ROOT, "docs", "infographic-pro.html"))

# 3. Capturas de la ficha: una idea por imagen
UNA = """.una{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:flex;gap:16px}
.una .card{padding:14px;display:flex;align-items:center;justify-content:center;flex:1;min-width:0}
.una img{max-width:100%;max-height:100%;display:block}
.una .lado{flex:0 0 330px;flex-direction:column;align-items:flex-start;justify-content:flex-start}
.una .lado h2{font-size:17px;margin-bottom:8px} .una .lado p{font-size:13.5px;line-height:1.45;color:#444;margin-bottom:10px}
.tres{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:1.55fr 1fr;grid-template-rows:322px 1fr;gap:14px}
.tres .card{padding:10px;display:flex;flex-direction:column;align-items:flex-start;min-height:0;overflow:hidden}
.tres .l{grid-row:1 / span 2}
.tres img{display:block;border:1px solid #EEE}
.tres b{font-size:12.5px;margin-bottom:6px;color:#555}
.est{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:12px}
.est .card{padding:8px;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.est img{flex:1 1 auto;min-height:0;width:100%;object-fit:contain;display:block;border-radius:3px} .est b{font-size:12.5px;margin-top:5px;color:#555}"""


def una(n, titulo, sub, img, lado_h, lado_p):
    ps = "".join(f"<p>{e(x)}</p>" for x in lado_p)
    h = pagina(f"Screenshot_{n}", cabecera(titulo, sub) + f"""<div class="una"><div class="card"><img src="{cap(img)}"></div>
<div class="card lado"><h2>{e(lado_h)}</h2>{ps}</div></div>""" + PIE, UNA)
    render(h, f"Screenshot_{n}")


una(1, "Which customers make 80 % of sales?", "5,000 customers in bins of 5 %, last year as grey bars and a dashed line, and ABC zones (Pro).",
    "60_hero", "22 % of the customers carry the business",
    ["1,120 of 5,000 customers (22.4 %) make 80 % of sales; the summary sentence says it before you read a bar.",
     "Each bar is 5 % of the customers, best first, with what they sell; the line adds them up.",
     "Last year it took 1,208 customers (24.2 %): the business is a little more concentrated now.",
     "The summary, bins of 20 % and the range bar are free; bins from 1 %, the comparison and the ABC zones are Pro."])
w = lambda px: f"{px * 1.06:.0f}px"   # las tres a la misma escala: 1,06 px de imagen por px del visual
h3 = pagina("Screenshot_2", cabecera("Readable at any size", "The same visual and settings in a large, medium and small slot: the whole chart shrinks with the visual.") + f"""
<div class="tres"><div class="card l"><b>Large · 720 × 470</b><img src="{cap('61_size_l')}" style="width:{w(720)}"></div>
<div class="card"><b>Medium · 440 × 270</b><img src="{cap('61_size_m')}" style="width:{w(440)}"></div>
<div class="card"><b>Small · 340 × 190</b><img src="{cap('61_size_s')}" style="width:{w(340)}"></div></div>""" + PIE, UNA)
render(h3, "Screenshot_2")
una(3, "Say why, on the chart", "A text measure writes a note on the bars you choose, tied to its bar with a line (Pro).",
    "63_notas", "The reason, next to the number",
    ["The next question is always the same: what happened to that one? The note answers it on the chart, with the customer's name when the bar holds many.",
     "Notes go in the free space, never over a bar. One that finds no room leaves a dot, and its text is in the tooltip.",
     "The notes are a measure, so they follow the filters of the page and can live in a table of your model.",
     "Also in this version: copy the format of one Pareto and paste it into the others, free."])
print("ok")
