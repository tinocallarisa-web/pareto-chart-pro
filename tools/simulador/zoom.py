# -*- coding: utf-8 -*-
"""Pareto 1.10: zoom y desplazamiento (Pro) y título de la leyenda. Necesita .tmp/sim_pro y .tmp/sim_free (ver harness.py).

    python tools/simulador/zoom.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import check, dv, page, FALLOS, OUT
from playwright.async_api import async_playwright

BASE = {"style": {"guide": False}, "zoom": {"show": True}}
EST = """() => ({ n: document.querySelectorAll('.bar').length, txt: (document.querySelector('.pc-zoom span') || {}).textContent, ev: __ev.join(''),
  ejes: Array.from(document.querySelectorAll('.axis')[0].querySelectorAll('text')).map(t => t.textContent), frase: document.querySelector('.pareto-summary').textContent,
  cum: document.querySelectorAll('.bar')[0].__data__.cumPct, fill: Array.from(document.querySelectorAll('.bar')).map(b => b.getAttribute('fill')),
  suma: Array.from(document.querySelectorAll('.bar')).reduce((a, b) => a + b.__data__.nEntities, 0), z: [__v.panels[0].z0, __v.panels[0].z1], sel: __v.selectedBins.size, pers: __persist.length })"""


async def plot(pg): return await pg.evaluate("() => { const r = document.querySelector('.pc-lienzo').getBoundingClientRect(), p = __v.plots[0], k = __v.escala; return [r.left + p.x * k, r.top + p.y * k, p.w * k, p.h * k]; }")
async def rueda(pg, fx, veces, dy=-100):
    x, y, w, h = await plot(pg); await pg.mouse.move(x + w * fx, y + h * 0.3)
    for _ in range(veces): await pg.mouse.wheel(0, dy); await pg.wait_for_timeout(40)
    await pg.wait_for_timeout(120)


def abre(b, o=None, W=900, H=520, build="sim_pro", **k):
    kw = {x: k.pop(x) for x in ("view", "license", "name", "sys_hc") if x in k}
    return page(b, build, dv({**BASE, **(o or {})}, **k), W, H, **kw)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await abre(b, {"pareto": {"namedBars": "bins", "binSizePct": 10}, "thresholdColors": {"show": True}}); e0 = await pg.evaluate(EST)
        check("sin ampliar: los 400 y solo − y +", e0["z"] == [0, 400] and e0["txt"] == "" and await pg.locator(".pc-zoom button:visible").count() == 2, str(e0["z"]))
        await rueda(pg, 0.02, 4); e = await pg.evaluate(EST)
        await pg.screenshot(path=os.path.join(OUT, "95_zoom.png"))
        check("rueda sobre la cabeza: la amplía", e["z"][0] == 0 and 140 < e["z"][1] - e["z"][0] < 190 and e["suma"] == e["z"][1] - e["z"][0], str(e))
        check("la frase sigue siendo del total y no hay eventos de render de más", e["frase"] == e0["frase"] and e["ev"] == "SF" and e["pers"] == 0, e["ev"])
        await rueda(pg, 0.02, 9); e = await pg.evaluate(EST); await pg.screenshot(path=os.path.join(OUT, "96_zoom_nombres.png"))
        check("más cerca: barras con nombre", any(t.startswith("SKU-") for t in e["ejes"]) and e["z"][1] - e["z"][0] <= 30, str(e["z"]))
        x, y, w, h = await plot(pg); await pg.mouse.move(x + w * .7, y + h * .9); await pg.mouse.down(); await pg.mouse.move(x + w * .1, y + h * .9, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(120)
        f = await pg.evaluate(EST)
        check("arrastrar desplaza sin seleccionar ni filtrar", f["z"][0] > e["z"][0] + 5 and f["z"][1] - f["z"][0] == e["z"][1] - e["z"][0] and f["sel"] == 0 and f["pers"] == 0, str(f["z"]))
        tot = await pg.evaluate("() => { const p = __v.panels[0]; let s = 0; for (let i = 0; i < p.bins[0].rank - 1 + p.bins[0].nEntities; i++) s += p.orderVals[i]; return 100 * s / p.total; }")
        check("el acumulado es el real, no el del tramo", abs(tot - f["cum"]) < 1e-6, f"{f['cum']:.2f}")
        await pg.mouse.click(x + w * .5, y + h * .98 - 1); await pg.wait_for_timeout(100)
        await pg.click(".pc-zoom button[aria-label='Show everything']"); await pg.wait_for_timeout(100)
        await pg.mouse.move(x + w * .05, y + h * .9); tip = await pg.evaluate("() => JSON.stringify(__tip.dataItems)"); check("el tooltip lo cuenta", "see the 40 inside" in tip, tip)
        s0 = await pg.evaluate(EST); await pg.mouse.dblclick(x + w * .05, y + h * .9); await pg.wait_for_timeout(450); g = await pg.evaluate(EST)
        check("doble clic en la primera barra: la abre, sin filtrar", g["z"] == [0, 40] and g["sel"] == 0 and g["pers"] == s0["pers"], str(g["z"]))
        await pg.mouse.dblclick(x + w * .05, y + 8); await pg.wait_for_timeout(450); g = await pg.evaluate(EST); await pg.screenshot(path=os.path.join(OUT, "96_zoom_doble.png"))
        check("otra vez, encima de la barra: ya con nombres", g["z"][0] == 0 and g["z"][1] <= 6 and all(t.startswith("SKU-") for t in g["ejes"]), f"{g['z']} {g['ejes']}")
        await pg.mouse.dblclick(x + w * .05, y + h * .9); await pg.wait_for_timeout(450); check("barra con nombre: nada que abrir", (await pg.evaluate(EST))["z"] == g["z"])
        await pg.click(".pc-zoom button[aria-label='Show everything']"); await pg.wait_for_timeout(100)
        await pg.mouse.dblclick(x + w * .95, y + 8); await pg.wait_for_timeout(450); check("la última barra", (await pg.evaluate(EST))["z"] == [360, 400])
        await pg.click(".pc-zoom button[aria-label='Show everything']"); await pg.wait_for_timeout(100)
        await pg.focus(".bar"); await pg.keyboard.press("+"); await pg.wait_for_timeout(150); g = await pg.evaluate(EST)
        check("teclado: + abre la barra y conserva el foco", g["z"] == [0, 40] and await pg.evaluate("() => document.activeElement.classList.contains('bar')"), str(g["z"]))
        await pg.mouse.click(x + w * .05, y + h * .9); await pg.wait_for_timeout(450); check("un clic sigue seleccionando", (await pg.evaluate(EST))["sel"] == 1)
        await pg.mouse.click(x + w * .05, y + h * .9); await pg.wait_for_timeout(450)
        await pg.click(".pc-zoom button[aria-label='Show everything']"); await pg.wait_for_timeout(100)
        for _ in range(3): await pg.click(".pc-zoom button[aria-label='Zoom in']"); await pg.wait_for_timeout(60)
        foco = await pg.evaluate("() => document.activeElement.getAttribute('aria-label')"); g1 = await pg.evaluate(EST)
        await pg.click(".pc-zoom button[aria-label='Move right']"); await pg.wait_for_timeout(100); g2 = await pg.evaluate(EST)
        check("botones: acercan hacia la cabeza, mueven y conservan el foco", g1["z"][0] == 0 and g1["z"][1] < 120 and g2["z"][0] > 0 and foco == "Zoom in" and g2["txt"].startswith("#"), f"{g1['z']} {g2['z']} {g2['txt']} {foco}")
        for _ in range(6): await pg.click(".pc-zoom button[aria-label='Move right']"); await pg.wait_for_timeout(60)
        g3 = await pg.evaluate(EST)
        check("en la cola: sin línea vertical de cruce y colores de fuera del umbral", g3["z"][1] == 400 and len(set(g3["fill"])) == 1, f"{g3['z']} {set(g3['fill'])}")
        await pg.screenshot(path=os.path.join(OUT, "97_zoom_cola.png"))
        await pg.click(".pc-zoom button[aria-label='Show everything']"); await pg.wait_for_timeout(100)
        await rueda(pg, 0.5, 2, 100); check("alejado del todo: no pasa de 400", (await pg.evaluate(EST))["z"] == [0, 400]); await pg.close()

        for nom, o, W, H, k in (("98_zoom_top15_todo", {"pareto": {"namedBars": "top15"}, "abcZones": {"show": True}, "legend": {"show": True, "title": "Begudes Nord"}}, 900, 520, {"cmp": True}),
                                ("99_zoom_pequeno", {"pareto": {"namedBars": "top15"}}, 456, 264, {}), ("99_zoom_multi", {"pareto": {"namedBars": "top15"}}, 900, 520, {"panel": True}),
                                ("99_zoom_boardroom", {"style": {"template": "boardroom", "guide": False}}, 760, 440, {})):
            pg = await abre(b, o, W, H, **k); await rueda(pg, 0.05, 5); await pg.screenshot(path=os.path.join(OUT, nom + ".png")); e = await pg.evaluate(EST)
            m = await pg.evaluate("() => { const a = document.querySelector('.pc-zoom').getBoundingClientRect(); const c = document.querySelector('.pareto-summary').getBoundingClientRect(); return [a.right <= innerWidth + 1, c.right <= a.left + 1 || c.bottom <= a.top || a.bottom <= c.top]; }")
            check(f"{nom}: amplía, y los botones caben sin pisar la frase", e["z"][0] == 0 and e["z"][1] < 200 and all(m), f"{e['z']} {m}")
            if "title" in str(o): check("título de la leyenda", await pg.evaluate("() => (document.querySelector('.pc-legend-title') || {}).textContent") == "Begudes Nord")
            await pg.close()
        pg = await abre(b, {"zoom": {"show": False}}); await rueda(pg, 0.1, 3); e = await pg.evaluate(EST)
        check("apagado (por defecto): la rueda no hace nada", e["z"] == [0, 400] and await pg.locator(".pc-zoom").count() == 0); await pg.close()
        pg = await abre(b, build="sim_free", license=True); await rueda(pg, 0.1, 3); check("Free en lectura: nada", (await pg.evaluate(EST))["z"] == [0, 400] and await pg.locator(".pc-zoom").count() == 0); await pg.close()
        pg = await abre(b, build="sim_free", license=True, view=1); await rueda(pg, 0.1, 3); wm = await pg.evaluate("() => { const w = document.querySelector('.tcviz-wm'); return w ? getComputedStyle(w).display + w.textContent : ''; }")
        check("Free editando: funciona bajo la marca de agua", (await pg.evaluate(EST))["z"] != [0, 400] and "zoom" in wm, wm); await pg.close()
        await b.close()
    print(f"\n{len(FALLOS)} fallos" + (": " + ", ".join(FALLOS) if FALLOS else "")); sys.exit(1 if FALLOS else 0)


if __name__ == "__main__":
    asyncio.run(main())
