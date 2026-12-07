# -*- coding: utf-8 -*-
"""Simulador Playwright de Pareto Chart Pro 1.8: tarjeta Accesibilidad (D10), fx detectable por OKviz y marca de agua común.
Datos: Begudes Nord (ficticia), ventas por referencia.

    node build-test.js --free && rm -rf .tmp/sim_free && cp -r .tmp/drop .tmp/sim_free
    node build-test.js        && rm -rf .tmp/sim_pro  && cp -r .tmp/drop .tmp/sim_pro
    python tools/simulador/harness.py        → comprobaciones y capturas en tools/simulador/capturas/
    python tools/simulador/harness.py ficha  → imágenes de la ficha (60_* a 62_*)
"""
import asyncio, io, json, os, random, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "capturas")
FALLOS = []

STUB = r"""
window.__ev = [];
window.powerbi = { visuals: { plugins: {} }, extensibility: {} };
(function(){
 function mkId(k){ return { __k:k, getKey(){return k;}, getSelector(){return {k};}, equals(o){return !!o && o.__k===k;}, includes(o){ return !!o && o.__k===k; } }; }
 window.__persist = [];
 window.__host = {
  eventService: { renderingStarted(){ __ev.push('S'); }, renderingFinished(){ __ev.push('F'); }, renderingFailed(o,m){ __ev.push('X'); console.error('FAILED', m); } },
  createSelectionManager(){ return { select(){ return Promise.resolve([]); }, clear(){ return Promise.resolve(); }, getSelectionIds(){ return []; },
     hasSelection(){ return false; }, registerOnSelectCallback(){}, showContextMenu(){ return Promise.resolve(); } }; },
  createSelectionIdBuilder(){ const k=[]; return { withCategory(c,i){ k.push(c.source.queryName+'='+c.values[i]); return this; },
     withMeasure(m){ k.push(m); return this; }, withSeries(){ return this; }, createSelectionId(){ return mkId(k.join('|')); } }; },
  createLocalizationManager(){ return { getDisplayName(k){ return k; } }; },
  tooltipService: { enabled(){ return true; }, show(o){ window.__tip = o; }, move(){}, hide(){} },
  subSelectionService: { subSelect(){}, updateRegionOutlines(){} },
  hostCapabilities: { allowInteractions: true }, locale: 'en-US',
  colorPalette: { isHighContrast: !!window.__sysHC, foreground:{value: window.__sysHC ? '#FFFF00' : '#252423'}, background:{value: window.__sysHC ? '#000000' : '#FFFFFF'},
    foregroundNeutralSecondary:{value:'#605E5C'}, foregroundSelected:{value:'#1AEBFF'}, getColor(k){ return {value:'#118DFF'}; } },
  fetchMoreData(){ return false; }, persistProperties(p){ __persist.push(p); }, launchUrl(){}, displayWarningIcon(){}, hideWarningIcon(){},
 };
 if (window.__license) window.__host.licenseManager = {
   getAvailableServicePlans(){ return Promise.resolve({ plans: [], isLicenseUnsupportedEnv: false, isLicenseInfoAvailable: true }); },
   notifyFeatureBlocked(){ return Promise.resolve(true); }, notifyLicenseRequired(){ return Promise.resolve(true); }, clearLicenseNotification(){ return Promise.resolve(true); } };
})();
"""


def dv(objects=None, panel=False, n=400, cmp=False):
    """Begudes Nord (ficticia): ventas por referencia (SKU), cola larga; Channel para small multiples."""
    rnd = random.Random(5)
    sku, val, pan = [], [], []
    for k in range(n):
        sku.append(f"SKU-{k:04d}"); pan.append("Horeca" if k % 2 else "Retail")
        val.append(round(9000 / (k + 1) ** 1.25 * rnd.uniform(0.75, 1.25), 1))
    cats = [{"source": {"displayName": "SKU", "queryName": "S.SKU", "roles": {"category": True}}, "values": sku}]
    if panel: cats.append({"source": {"displayName": "Channel", "queryName": "S.Channel", "roles": {"panel": True}}, "values": pan})
    v = {"source": {"displayName": "Sales", "queryName": "Sum(S.Sales)", "roles": {"measure": True}, "isMeasure": True, "format": "#,0"}, "values": val}
    vals = [v]
    if cmp:   # el año anterior: la cabeza algo menos concentrada
        vals.append({"source": {"displayName": "Sales last year", "queryName": "Sum(S.SalesLY)", "roles": {"comparison": True}, "isMeasure": True, "format": "#,0"},
                     "values": [round(x * (0.85 if k < 20 else 1.05) * rnd.uniform(0.9, 1.1), 1) for k, x in enumerate(val)]})
    return {"metadata": {"columns": [c["source"] for c in cats] + [x["source"] for x in vals], "objects": objects or {}},
            "categorical": {"categories": cats, "values": vals}}


NOMBRES = {0: "Hotel Miramar", 300: "Bar La Plaça", 900: "Restaurant Sant Jordi", 2400: "Cafè Central"}


def clientes(objects=None, cmp=False, notas=None, n=5000):
    """Begudes Nord (ficticia): ventas del año por CLIENTE (bares, restaurantes y tiendas), la pregunta que más se busca:
    qué % de clientes hace el 80 %. Lognormal (mu 8, sigma 1,594, semilla 11): 1.120 de 5.000 clientes (22,4 %) hacen
    el 80 %, la frase de la ficha web. La comparación (año anterior) es algo menos concentrada (exponente 0,96).
    `notas`: {puesto en el ranking (0 = el mayor): texto}."""
    rnd = random.Random(11)
    val = [round(rnd.lognormvariate(8.0, 1.594), 0) for _ in range(n)]
    # Nombres de local (bar, hotel, tienda…) + nombre; los repetidos llevan el barrio o un número.
    rn = random.Random(13)
    tipos = ["Bar", "Cafè", "Restaurant", "Hotel", "Celler", "Bodega", "Forn", "Xiringuito", "Colmado", "Taverna", "Club", "Hostal"]
    noms = ["Miramar", "La Plaça", "Sol", "Can Pere", "El Port", "Montseny", "La Riera", "Nou", "Central", "Els Pins", "La Font", "Rambla",
            "Sant Jordi", "Mediterrani", "L'Estació", "El Racó", "La Masia", "Avinguda", "Costa", "El Mirador", "Can Jaume", "La Vinya"]
    llocs = ["Gràcia", "Sants", "Badalona", "Girona", "Reus", "Vic", "Manresa", "Sitges", "Lleida", "Mataró", "Terrassa", "Figueres"]
    orden = sorted(range(n), key=lambda i: -val[i])
    fijos = {orden[r]: nom for r, nom in NOMBRES.items()}   # los de las notas, con un nombre limpio
    cli, vistos = [], set(fijos.values())
    for k in range(n):
        if k in fijos:
            cli.append(fijos[k]); continue
        nom = f"{rn.choice(tipos)} {rn.choice(noms)}"
        if nom in vistos: nom = f"{nom} ({rn.choice(llocs)})"
        while nom in vistos: nom = f"{nom.split(' #')[0]} #{rn.randint(2, 99)}"
        vistos.add(nom); cli.append(nom)
    cats = [{"source": {"displayName": "Customer", "queryName": "S.Customer", "roles": {"category": True}}, "values": cli}]
    vals = [{"source": {"displayName": "Sales", "queryName": "Sum(S.Sales)", "roles": {"measure": True}, "isMeasure": True, "format": "#,0"}, "values": val}]
    if cmp:
        r2 = random.Random(12)
        vals.append({"source": {"displayName": "Sales last year", "queryName": "Sum(S.SalesLY)", "roles": {"comparison": True}, "isMeasure": True, "format": "#,0"},
                     "values": [round(x ** 0.96 * r2.uniform(0.85, 1.15), 0) for x in val]})
    if notas:
        porfila = {orden[r]: txt for r, txt in notas.items()}
        vals.append({"source": {"displayName": "Note", "queryName": "S.Note", "roles": {"annotation": True}, "isMeasure": True},
                     "values": [porfila.get(i) for i in range(n)]})
    return {"metadata": {"columns": [c["source"] for c in cats] + [x["source"] for x in vals], "objects": objects or {}},
            "categorical": {"categories": cats, "values": vals}}


def check(name, ok, detail=""):
    print(f"  {'OK   ' if ok else 'FALLO'} {name}{'  — ' + detail if detail else ''}")
    if not ok: FALLOS.append(name)


async def page(browser, build, data, W=900, H=520, view=0, sys_hc=False, license=False, name=None, bg="#FFFFFF"):
    drop = os.path.join(ROOT, ".tmp", build)
    guid = json.load(io.open(os.path.join(drop, "pbiviz.json"), encoding="utf-8"))["visual"]["guid"]
    pg = await browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.set_content(f"<html><body style='margin:0;background:{bg}'><div id='host' style='position:relative;width:{W}px;height:{H}px;overflow:hidden'></div></body></html>")
    await pg.add_style_tag(path=os.path.join(drop, "visual.css"))
    await pg.add_script_tag(content=f"window.__sysHC = {json.dumps(sys_hc)}; window.__license = {json.dumps(license)};")
    await pg.add_script_tag(content=STUB)
    await pg.add_script_tag(path=os.path.join(drop, "visual.js"))
    await pg.evaluate("(g) => { window.__v = powerbi.visuals.plugins[g].create({ element: document.getElementById('host'), host: __host }); }", guid)
    await pg.evaluate("([dv, W, H, vm]) => __v.update({ dataViews: dv ? [dv] : [], viewport: {width: W, height: H}, type: 2, operationKind: 0, viewMode: vm })",
                      [data, W, H, view])
    await pg.wait_for_timeout(500)
    if name:
        await pg.screenshot(path=os.path.join(OUT, name + ".png"))
    ev = await pg.evaluate("() => __ev.join('')")
    check(f"{name or 'página'}: sin errores y eventos de render 1:1", not errs and ev.count("S") == ev.count("F") and "X" not in ev, f"eventos {ev} {errs[:2]}")
    return pg



TICKS = "() => Array.from(document.querySelectorAll('svg text')).map(t => t.textContent)"


async def ficha(b):
    """Imágenes de la ficha (1.10, 07-12-2026): 5.000 clientes de Begudes Nord en tramos por % de clientes, sin barras por nombre
    (Tino: el modo agrupado por puestos engaña y lo que se pregunta es «el X % de los clientes hace el Y %»). Lo Free con la build
    Free sin tocar nada de Pro (tramos del 20 %); lo Pro con la build de prueba (Pro forzado, sin marca de agua)."""
    async def shot(name, build, data, W, H):
        pg = await page(b, build, data, W, H, name=name)
        frase = await pg.evaluate("() => (document.querySelector('.pareto-summary') || {}).textContent || ''")
        check(f"{name}: la frase es la de la ficha web", frase.startswith("1,120 of 5,000 entities (22.4%) make 80%"), frase)
        await pg.close()
    bins = {"pareto": {"namedBars": "bins"}}
    pro = lambda **o: {"pareto": {"namedBars": "bins", "binSizePct": 5}, **o}
    await shot("60_central", "sim_free", clientes(bins), 852, 354)
    await shot("60_free", "sim_free", clientes(bins), 760, 500)
    await shot("60_pro", "sim_pro", clientes(pro(abcZones={"show": True}), cmp=True), 760, 500)
    await shot("60_hero", "sim_pro", clientes(pro(abcZones={"show": True}), cmp=True), 900, 600)
    for k, (w, hh) in {"l": (720, 470), "m": (440, 270), "s": (340, 190)}.items():
        await shot("61_size_" + k, "sim_free", clientes(bins), w, hh)
    await shot("63_notas", "sim_pro", clientes(pro(rangeBar={"show": False}, annotations={"fontSize": 10}), notas={
        0: "Contract renewed in March", 300: "Price up 6% since May", 900: "Closed for refurbishment in August", 2400: "New this year"}), 900, 600)


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        if "ficha" in sys.argv:
            await ficha(b); await b.close(); print(f"{len(FALLOS)} fallos"); return
        print("D10 · Accesibilidad")
        pg = await page(b, "sim_pro", dv({"accessibility": {"highContrast": "on"}}), name="04_alto_contraste_forzado")
        fills = await pg.evaluate("() => Array.from(new Set(Array.from(document.querySelectorAll('.bar')).map(r => r.getAttribute('fill'))))")
        check("alto contraste 'On': barras con los colores del alto contraste (negro sobre blanco)", fills and all(f in ("#000000", "none", "#FFFFFF") for f in fills), str(fills))
        await pg.close()
        pg = await page(b, "sim_pro", dv(), sys_hc=True, name="05_alto_contraste_windows")
        fills = await pg.evaluate("() => Array.from(new Set(Array.from(document.querySelectorAll('.bar')).map(r => r.getAttribute('fill'))))")
        check("alto contraste de Windows: colores del tema", fills and all(f.upper() in ("#FFFF00", "NONE", "#000000", "#1AEBFF") for f in fills), str(fills))
        await pg.close()
        pg = await page(b, "sim_pro", dv(), name="06_normal")
        fills = await pg.evaluate("() => Array.from(new Set(Array.from(document.querySelectorAll('.bar')).map(r => r.getAttribute('fill'))))")
        check("'Automático' sin tema de Windows: colores normales", fills and not any(f in ("#000000",) for f in fills), str(fills))
        await pg.close()
        pg = await page(b, "sim_pro", dv({"accessibility": {"minTextSize": 14}, "valueLabels": {"show": True}, "legend": {"show": True}, "summary": {"show": True}}), name="07_texto_minimo_14")
        sizes = await pg.evaluate("() => Array.from(document.querySelectorAll('svg text')).filter(t => t.textContent.trim()).map(t => parseFloat(getComputedStyle(t).fontSize))")   # las marcas vacías de d3 no se ven
        check("tamaño mínimo 14: ningún texto por debajo", sizes and min(sizes) >= 14, f"mín {min(sizes) if sizes else '-'}")
        await pg.close()
        pg = await page(b, "sim_pro", dv({"accessibility": {"focusColor": {"solid": {"color": "#D00000"}}, "focusWidth": 5}}))
        st = await pg.evaluate("() => { const c = document.getElementById('host').firstElementChild; const e = Array.from(document.querySelectorAll('#host *')).find(x => x.style && x.style.getPropertyValue('--pc-focus')); return e ? e.style.getPropertyValue('--pc-focus') + ' ' + e.style.getPropertyValue('--pc-focus-w') : ''; }")
        check("foco: color y grosor de la tarjeta", st.strip() == "#D00000 5px", st)
        await pg.close()

        print("Panel de formato y fx")
        pg = await page(b, "sim_pro", dv())
        fm = await pg.evaluate("""() => { const m = __v.getFormattingModel(); const acc = m.cards.find(c => c.uid.startsWith('accessibility'));
            const par = m.cards.find(c => c.uid.startsWith('pareto')).groups[0].slices;
            const bar = par.find(s => s.control.properties.descriptor.propertyName === 'barColor').control.properties.descriptor;
            const ib = par.find(s => s.control.properties.descriptor.propertyName === 'ibcsMode');
            return { acc: acc ? acc.groups[0].slices.map(s => s.control.properties.descriptor.propertyName) : null,
                     accNames: acc ? acc.groups[0].slices.map(s => s.displayName) : null, last: m.cards[m.cards.length - 1].uid,
                     sel: JSON.stringify(bar.selector), alt: bar.altConstantValueSelector, kind: bar.instanceKind, ibcs: ib && ib.displayName,
                     revert: m.cards.every(c => c.revertToDefaultDescriptors && c.revertToDefaultDescriptors.length) }; }""")
        check("tarjeta Accesibilidad con sus 4 opciones, la última", fm["acc"] == ["highContrast", "focusColor", "focusWidth", "minTextSize"] and fm["last"].startswith("accessibility"), str(fm["acc"]) + " " + fm["last"])
        check("Accesibilidad sin '(Pro)' en los nombres", fm["accNames"] and not any("(Pro)" in n for n in fm["accNames"]), str(fm["accNames"]))
        check("barColor: ConstantOrRule, comodín y altConstantValueSelector null", fm["kind"] == 3 and "dataViewWildcard" in fm["sel"] and fm["alt"] is None, str(fm))
        check("interruptor IBCS sin 'Standardized'", fm["ibcs"] and "Standard" not in fm["ibcs"], str(fm["ibcs"]))
        check("Reset to default en todas las tarjetas", fm["revert"])
        await pg.close()

        print("Estilo elegido: borra el color de barra guardado por entidad")
        old = dv({"style": {"template": "contrast"}})
        old["categorical"]["categories"][0]["objects"] = [{"pareto": {"barColor": {"solid": {"color": "#1F3864"}}}} for _ in old["categorical"]["categories"][0]["values"]]
        pg = await page(b, "sim_pro", old, view=1)
        nuevo = json.loads(json.dumps(old)); nuevo["metadata"]["objects"]["style"]["template"] = "boardroom"
        await pg.evaluate("([dv]) => __v.update({ dataViews: [dv], viewport: {width: 900, height: 520}, type: 2, viewMode: 1 })", [nuevo])
        await pg.wait_for_timeout(200)
        rem = await pg.evaluate("() => JSON.stringify(window.__persist)")
        check("al elegir Boardroom se borra pareto.barColor con selector comodín", '"barColor":null' in rem and "dataViewWildcard" in rem, rem[:300])
        await pg.close()

        print("Marca de agua común")
        pg = await page(b, "sim_free", dv({"valueLabels": {"show": True}}), view=1, license=True, name="08_marca_vista_previa")
        await pg.wait_for_timeout(300)
        await pg.evaluate("([dv, W, H]) => __v.update({ dataViews: [dv], viewport: {width: W, height: H}, type: 2, viewMode: 1 })", [dv({"valueLabels": {"show": True}}), 900, 520])
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=os.path.join(OUT, "08_marca_vista_previa.png"))
        wm = await pg.evaluate("() => { const w = document.querySelector('.tcviz-wm'); return w ? { d: getComputedStyle(w).display, t: w.textContent } : null; }")
        old = await pg.evaluate("() => Array.from(document.querySelectorAll('#host div')).some(d => d.style.transform && d.style.transform.includes('rotate(-20deg)'))")
        check("vista previa sin licencia: marca común con las funciones", wm and wm["d"] == "flex" and "Pro preview" in wm["t"], str(wm))
        check("la marca propia antigua ya no existe", not old)
        await pg.close()
        pg = await page(b, "sim_free", dv({"valueLabels": {"show": True}}), view=0, license=True, name="09_lectura_sin_marca")
        wm = await pg.evaluate("() => { const w = document.querySelector('.tcviz-wm'); return w ? getComputedStyle(w).display : null; }")
        check("vista de lectura: sin marca", wm == "none", str(wm))
        await pg.close()
        pg = await page(b, "sim_pro", None, 640, 400, name="10_landing")
        await pg.close()
        # 1.10 (Tino, 07-12): al insertarlo (editando, sin campos) guarda «Bins of entities», no Top 15 con la cola agrupada.
        pg = await page(b, "sim_pro", {"metadata": {"columns": [], "objects": {}}}, 640, 400, view=1, name="10b_insertar")
        per = await pg.evaluate("() => JSON.stringify(window.__persist)")
        check("al insertar se guarda namedBars = bins", '"namedBars":"bins"' in per and "top15" not in per, per[:200])
        await pg.close()
        await b.close()
    print(f"\n{len(FALLOS)} fallos" + (": " + ", ".join(FALLOS) if FALLOS else ""))
    sys.exit(1 if FALLOS else 0)


if __name__ == "__main__":
    asyncio.run(main())
