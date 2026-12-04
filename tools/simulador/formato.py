# -*- coding: utf-8 -*-
"""Pareto 1.10: copiar y pegar formato, estilos con Ctrl+Z y reducción del dibujo entero.
El host de aquí guarda de verdad (replace sustituye el objeto; los colores van como texto y vuelven como solid) y deshace.

    python tools/simulador/formato.py      (necesita .tmp/sim_pro, ver harness.py)
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness as H
from harness import check, dv, page, FALLOS, OUT
from playwright.async_api import async_playwright

HOST = r"""([dv, W, Hh]) => {
 const clon = x => JSON.parse(JSON.stringify(x)), comodin = s => !!s && JSON.stringify(s).includes('Wildcard');
 const st = window.__st = { objs: clon(dv.metadata.objects || {}), hist: [], i: 0, dv, W, Hh };
 st.hist = [clon(st.objs)];
 const mala = (p, v) => v && typeof v === 'object' && v.solid;      // Desktop deja vacío un color guardado como {solid}
 const val = (p, v) => typeof v === 'string' && /^#/.test(v) ? { solid: { color: v } } : v;
 window.__pinta = () => { st.dv.metadata.objects = clon(st.objs); __v.update({ dataViews: [st.dv], viewport: { width: st.W, height: st.Hh }, type: 2, operationKind: 0, viewMode: 1 }); };
 __host.persistProperties = c => {
   __persist.push(c);
   for (const r of c.remove || []) { if (comodin(r.selector)) { st.dv.categorical.categories[0].objects = undefined; continue; }
     for (const p of Object.keys(r.properties)) if (st.objs[r.objectName]) delete st.objs[r.objectName][p]; }
   for (const r of c.replace || []) { st.objs[r.objectName] = {}; for (const p of Object.keys(r.properties)) if (!mala(p, r.properties[p])) st.objs[r.objectName][p] = val(p, r.properties[p]); }
   for (const r of c.merge || []) { st.objs[r.objectName] = st.objs[r.objectName] || {}; for (const p of Object.keys(r.properties)) st.objs[r.objectName][p] = val(p, r.properties[p]); }
   st.hist = st.hist.slice(0, st.i + 1); st.hist.push(clon(st.objs)); st.i++;
   setTimeout(__pinta, 0);
 };
 window.__pon = (o, p, v) => __host.persistProperties({ merge: [{ objectName: o, selector: null, properties: { [p]: v } }] });
 window.__mueve = d => { st.i = Math.max(0, Math.min(st.hist.length - 1, st.i + d)); st.objs = clon(st.hist[st.i]); __pinta(); };
 __pinta();
}"""


async def abrir(b, objs, W=900, Hh=520, **k):
    d = dv(objs, **k)
    pg = await page(b, "sim_pro", d, W, Hh, view=1)
    await pg.evaluate(HOST, [d, W, Hh]); await pg.wait_for_timeout(200)
    return pg


async def pon(pg, o, p, v): await pg.evaluate("([o,p,v]) => __pon(o,p,v)", [o, p, v]); await pg.wait_for_timeout(250)
async def mueve(pg, d): await pg.evaluate("d => __mueve(d)", d); await pg.wait_for_timeout(250)
async def objs(pg): return await pg.evaluate("() => JSON.parse(JSON.stringify(__st.objs))")
col = lambda c: {"solid": {"color": c}}

RICO = {"style": {"template": "boardroom", "guide": False}, "pareto": {"barColor": col("#AA5500"), "barOpacity": 70, "namedBars": "vitalFew", "namedMax": 33},
        "axes": {"fontSize": 12, "fontFamily": "Georgia"}, "legend": {"show": True, "position": "bottom"},
        "referenceLines": {"ref1Value": 70, "ref1Label": "meta", "ref1Color": col("#123456"), "ref1Width": 3}, "abcZones": {"show": True, "aCut": 60}}


async def formato(b):
    print("Copiar y pegar formato")
    a = await abrir(b, json.loads(json.dumps(RICO)))
    check("apagado: sin panel", await a.locator(".tcviz-formato").count() == 0)
    await pon(a, "style", "copyFormat", True)
    check("encendido: panel, y la guía no se ve", await a.locator(".tcviz-formato").count() == 1 and not await a.locator(".pc-guide").is_visible())
    await a.screenshot(path=os.path.join(OUT, "70_formato.png"))
    await a.evaluate("() => { document.execCommand = () => { window.__cop = document.activeElement.value; return true; }; }")
    await a.click(".tcviz-formato button:has-text('Copy this format')")
    txt = await a.evaluate("() => window.__cop")
    j = json.loads(txt)
    check("identificador y listas (estilo, leyenda)", j["visual"] == "pareto" and j["objects"]["style"] == {"template": "boardroom"} and j["objects"]["legend"]["position"] == "bottom", txt[:400])
    check("no viaja lo que cambia la cifra ni los textos", "namedBars" not in txt and "namedMax" not in txt and "ref1Value" not in txt and "meta" not in txt and "aCut" not in txt)
    await a.close()

    b2 = await abrir(b, {"style": {"template": "ledger", "guide": False}, "pareto": {"barColor": col("#00AA00"), "namedBars": "top15"}, "summary": {"fontSize": 20},
                         "referenceLines": {"ref1Value": 65, "ref1Label": "mio"}})
    antes = await objs(b2)
    await pon(b2, "style", "copyFormat", True)
    await b2.fill(".tcviz-formato textarea", txt); n0 = await b2.evaluate("() => __persist.length")
    await b2.click(".tcviz-formato button:has-text('Apply')"); await b2.wait_for_timeout(400)
    o = await objs(b2); n1 = await b2.evaluate("() => __persist.length")
    check("una sola escritura: el cambio de estilo no borra lo pegado", n1 - n0 == 1, str(n1 - n0))
    check("aspecto pegado", o["pareto"].get("barColor") == col("#AA5500") and o["style"]["template"] == "boardroom" and o["axes"]["fontFamily"] == "Georgia" and o["legend"]["position"] == "bottom", json.dumps(o))
    check("lo propio se conserva", o["pareto"]["namedBars"] == "top15" and o["referenceLines"]["ref1Value"] == 65 and o["referenceLines"]["ref1Label"] == "mio")
    check("lo que la plantilla no trae vuelve a su valor", "fontSize" not in o.get("summary", {}))
    check("el panel se cierra", await b2.locator(".tcviz-formato").count() == 0)
    barra = await b2.evaluate("() => document.querySelector('.bar').getAttribute('fill')")
    check("barra del color pegado", barra == "#AA5500", barra)
    await mueve(b2, -1); o = await objs(b2); n2 = await b2.evaluate("() => __persist.length")
    check("Ctrl+Z vuelve al formato anterior y no borra nada", n2 == n1 and o["pareto"] == antes["pareto"] and o["style"]["template"] == "ledger" and o["summary"] == {"fontSize": 20}, json.dumps(o))
    await mueve(b2, 1); n3 = await b2.evaluate("() => __persist.length"); o = await objs(b2)
    check("Ctrl+Y rehace sin borrar", n3 == n1 and o["pareto"]["barColor"] == col("#AA5500"))
    await b2.close()

    c = await abrir(b, {"style": {"guide": False, "copyFormat": True}})
    await c.fill(".tcviz-formato textarea", "hola"); e1 = await c.locator(".tcviz-formato button:has-text('Apply')").is_enabled()
    await c.fill(".tcviz-formato textarea", '{"tcviz":1,"visual":"kpi-card","objects":{}}'); e2 = await c.locator(".tcviz-formato button:has-text('Apply')").is_enabled()
    check("texto ajeno o de otro visual: no deja aplicar", not e1 and not e2)
    await c.close()

    d = dv({"style": {"guide": False, "copyFormat": True}})
    d["categorical"]["categories"][0]["objects"] = [{"pareto": {"barColor": col("#1F3864")}} for _ in d["categorical"]["categories"][0]["values"]]
    pg = await page(b, "sim_pro", d, 900, 520, view=1); await pg.evaluate(HOST, [d, 900, 520]); await pg.wait_for_timeout(200)
    await pg.fill(".tcviz-formato textarea", txt); await pg.click(".tcviz-formato button:has-text('Apply')"); await pg.wait_for_timeout(300)
    barra = await pg.evaluate("() => document.querySelector('.bar').getAttribute('fill')")
    check("informe de antes de la 1.6 (color fijo por entidad): manda el pegado", barra == "#AA5500", barra)
    await pg.close()

    # Regla fx con un solo caso (3 entidades de 400): solo esas barras, y pegar un formato no la borra
    d = dv({"style": {"guide": False, "copyFormat": True}, "pareto": {"namedBars": "top15"}})
    d["categorical"]["categories"][0]["objects"] = [{"pareto": {"barColor": col("#C00000")}} if k in (0, 2, 4) else None for k in range(400)]
    pg = await page(b, "sim_pro", d, 900, 520, view=1); await pg.evaluate(HOST, [d, 900, 520]); await pg.wait_for_timeout(200)
    rojas = "() => Array.from(document.querySelectorAll('.bar')).filter(x => x.getAttribute('fill') === '#C00000').length"
    r1 = await pg.evaluate(rojas)
    sw = await pg.evaluate("() => JSON.stringify(__v.getFormattingModel().cards.find(c => c.uid.startsWith('pareto')).groups[0].slices.find(s => s.control.properties.descriptor.propertyName === 'barColor').control.properties.value)")
    check("el panel no enseña la regla como color fijo", "#C00000" not in sw, sw)
    await pg.fill(".tcviz-formato textarea", txt); await pg.click(".tcviz-formato button:has-text('Apply')"); await pg.wait_for_timeout(300)
    r2 = await pg.evaluate(rojas)
    check("regla fx de un solo color: solo las 3 barras que la cumplen, también tras pegar", r1 == 3 and r2 == 3, f"{r1} / {r2}")
    await pg.close()

    c = await abrir(b, {"style": {"guide": False, "copyFormat": True}})
    await c.focus(".tcviz-formato textarea"); await c.evaluate("() => __pinta()"); await c.wait_for_timeout(250)
    check("un repintado no quita el foco al panel", await c.evaluate("() => !!document.activeElement.closest('.tcviz-formato')"))
    malo = json.loads(txt); malo["objects"].setdefault("pareto", {})["barOpacity"] = 500
    await c.fill(".tcviz-formato textarea", json.dumps(malo)); ap = c.locator(".tcviz-formato button:has-text('Apply')")
    if await ap.is_enabled(): await ap.click(); await c.wait_for_timeout(300)
    op = (await objs(c)).get("pareto", {}).get("barOpacity")
    check("un número fuera de rango no entra", op is None or 0 <= op <= 100, str(op))
    await c.close()

    print("Elegir estilo, deshacer y volver a elegir")
    e = await abrir(b, {"style": {"template": "report", "guide": False}, "pareto": {"barColor": col("#AA5500")}})
    await pon(e, "style", "template", "boardroom"); await e.wait_for_timeout(200)
    check("elegir un estilo borra el color de barra", "barColor" not in (await objs(e)).get("pareto", {}))
    await mueve(e, -2)
    check("Ctrl+Z dos veces: vuelve el color", (await objs(e))["pareto"].get("barColor") == col("#AA5500"))
    await pon(e, "style", "template", "boardroom"); await e.wait_for_timeout(200)
    check("elegirlo otra vez vuelve a borrar", "barColor" not in (await objs(e)).get("pareto", {}))
    await e.close()


async def tamanos(b):
    print("El gráfico se reduce entero")
    base = {"style": {"guide": False}, "legend": {"show": True}, "valueLabels": {"show": True}, "pareto": {"namedBars": "top15"}}
    ref = None
    for W, Hh in ((900, 520), (760, 440), (608, 352), (456, 264), (380, 220), (300, 180), (220, 150)):
        d = dv(json.loads(json.dumps(base)))
        pg = await page(b, "sim_pro", d, W, Hh, name=f"71_{W}x{Hh}")
        r = await pg.evaluate("""() => { const s = Array.from(document.querySelectorAll('svg text')).filter(t => t.textContent.trim() && getComputedStyle(t).display !== 'none');
            const k = document.querySelector('.pc-lienzo').getBoundingClientRect(); const c = document.getElementById('host').getBoundingClientRect();
            const f = s.map(t => parseFloat(getComputedStyle(t).fontSize) * k.width / document.querySelector('.pc-lienzo').offsetWidth);
            const fuera = s.filter(t => { const b = t.getBoundingClientRect(); return b.right > c.right + 1 || b.bottom > c.bottom + 1 || b.left < -1 || b.top < -1; }).map(t => t.textContent);
            return { n: s.length, min: Math.min(...f), w: k.width, h: k.height, barras: document.querySelectorAll('.bar').length, fuera }; }""")
        check(f"{W}×{Hh}: llena el visual y no se sale nada", abs(r["w"] - W) < 1 and abs(r["h"] - Hh) < 1 and not r["fuera"], str(r))
        if W == 760: ref = r["n"]
        if W == 608: check(f"{W}×{Hh}: los mismos textos que a 760×440", r["n"] == ref, f"{r['n']} / {ref}")
        await pg.close()
    d = dv({**json.loads(json.dumps(base)), "accessibility": {"minTextSize": 12}})
    pg = await page(b, "sim_pro", d, 456, 264)
    m = await pg.evaluate("() => { const k = document.querySelector('.pc-lienzo'); const e = k.getBoundingClientRect().width / k.offsetWidth; return Math.min(...Array.from(document.querySelectorAll('svg text')).filter(t => t.textContent.trim()).map(t => parseFloat(getComputedStyle(t).fontSize) * e)); }")
    check("mínimo de Accesibilidad de 12 pt, también reducido", m >= 15.99, f"{m:.2f}px")
    await pg.close()


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await formato(b); await tamanos(b)
        await b.close()
    print(f"\n{len(FALLOS)} fallos" + (": " + ", ".join(FALLOS) if FALLOS else "")); sys.exit(1 if FALLOS else 0)


if __name__ == "__main__":
    asyncio.run(main())
