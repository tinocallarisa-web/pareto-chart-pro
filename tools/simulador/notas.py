# -*- coding: utf-8 -*-
"""Pareto 1.10: anotaciones (campo Annotation, Pro). Necesita .tmp/sim_pro y .tmp/sim_free (ver harness.py).

    python tools/simulador/notas.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import check, dv, page, FALLOS, OUT
from playwright.async_api import async_playwright

NOTAS = {0: "Contract renewed in March", 1: "Price up 6 % since May", 4: "Out of stock for three weeks in August, back in September", 9: "New in the range", 60: "Discontinued", 70: "Moved to another line"}
COL = lambda c: {"solid": {"color": c}}


def con(objs=None, notas=NOTAS, **k):
    d = dv({"style": {"guide": False}, "pareto": {"namedBars": "top15"}, **(objs or {})}, **k)
    src = {"displayName": "Note", "queryName": "S.Note", "roles": {"annotation": True}, "isMeasure": True}
    n = len(d["categorical"]["categories"][0]["values"])
    d["categorical"]["values"].append({"source": src, "values": [notas.get(i) for i in range(n)]})
    d["metadata"]["columns"].append(src)
    return d


MIDE = """() => { const c = document.getElementById('host').getBoundingClientRect();
  const R = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
  const notas = Array.from(document.querySelectorAll('.pc-note > rect')).map(R), barras = Array.from(document.querySelectorAll('.bar')).map(R);
  const pisa = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
  let malas = 0; notas.forEach((a, i) => { notas.forEach((b, j) => { if (j > i && pisa(a, b)) malas++; }); barras.forEach(b => { if (pisa(a, b)) malas++; });
    if (a[0] < -1 || a[1] < -1 || a[2] > c.width + 1 || a[3] > c.height + 1) malas++; });
  const desborda = Array.from(document.querySelectorAll('.pc-note')).filter(g => { const r = R(g.querySelector('rect')); return Array.from(g.querySelectorAll('text')).some(t => R(t)[2] > r[2] + 1); }).length;
  return { notas: notas.length, puntos: document.querySelectorAll('.pc-note-dot').length, malas, desborda, textos: Array.from(document.querySelectorAll('.pc-note')).map(g => Array.from(g.querySelectorAll('text')).map(t => t.textContent).join(' ')) }; }"""


async def caso(b, nombre, d, W=900, H=520, minimo=1, **k):
    pg = await page(b, k.pop("build", "sim_pro"), d, W, H, name=nombre, **k)
    r = await pg.evaluate(MIDE)
    check(f"{nombre}: {minimo} notas o más, sin pisar barras ni otras notas", r["notas"] >= minimo and not r["malas"] and not r["desborda"], str(r))
    return pg, r


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg, r = await caso(b, "80_notas", con(), minimo=5)
        check("la del grupo lleva el nombre y el resto", any(t.startswith("SKU-0060: ") or t.startswith("SKU-0070: ") for t in r["textos"]) and any("(+1)" in t for t in r["textos"]), str(r["textos"]))
        q = await pg.evaluate("() => { const x = document.querySelector('.bar'); const b = x.getBoundingClientRect(); return [b.left + b.width / 2, b.bottom - 5, x.getAttribute('aria-label')]; }")
        await pg.mouse.move(q[0], q[1]); await pg.wait_for_timeout(100)
        tip = await pg.evaluate("() => window.__tip.dataItems.map(i => i.displayName + '=' + i.value)")
        check("la nota está en el tooltip y en la descripción de la barra", "Note=Contract renewed in March" in tip and "Contract renewed" in q[2], str(tip))
        await pg.close()
        for a in [("81_etiquetas_y_abc", con({"valueLabels": {"show": True}, "abcZones": {"show": True}, "legend": {"show": True}}, cmp=True), 900, 520, 3),
                  ("82_boardroom", con({"style": {"template": "boardroom", "guide": False}}), 900, 520, 3),
                  ("83_pequeno", con(), 456, 264, 4),   # 1.10: 4 (antes 5): la cola por puestos ocupa ahora el 45 % del ancho y en 456 px las 15 barras con nombre ya no dejan sitio a la quinta nota, que queda en punto + tooltip (probado también con la cola al 40 %: igual) ("84_mosaico", con(), 300, 180, 0), ("85_small_multiples", con(panel=True), 900, 520, 2),
                  ("86_grupos", con({"pareto": {"namedBars": "bins", "binSizePct": 20}}), 900, 520, 1),
                  ("87_todas_con_nota", con(notas={i: f"Note number {i}" for i in range(400)}), 900, 520, 3)]:
            pg, r = await caso(b, *a); await pg.close()
        pg, r = await caso(b, "88_alto_contraste", con(), sys_hc=True, bg="#000000", minimo=3); await pg.close()
        pg, r = await caso(b, "89_maximo_1", con({"annotations": {"maxNotes": 1}})); check("máximo 1: una escrita y las demás solo el punto", r["notas"] == 1 and r["puntos"] == 5, str(r)); await pg.close()
        pg, r = await caso(b, "90_apagadas", con({"annotations": {"show": False}}), minimo=0); check("apagadas: ni nota ni punto", r["notas"] == 0 and r["puntos"] == 0); await pg.close()
        pg, r = await caso(b, "91_free_lectura", con(), build="sim_free", license=True, minimo=0); check("Free en lectura: nada", r["notas"] == 0 and r["puntos"] == 0); await pg.close()
        pg = await page(b, "sim_free", con(), 900, 520, view=1, license=True, name="92_free_edicion"); r = await pg.evaluate(MIDE)
        wm = await pg.evaluate("() => { const w = document.querySelector('.tcviz-wm'); return w ? getComputedStyle(w).display + w.textContent : ''; }")
        check("Free editando: se ven bajo la marca de agua, que las nombra", r["notas"] >= 4 and "flex" in wm and "annotations" in wm, wm); await pg.close()
        pg = await page(b, "sim_pro", dv({"style": {"guide": False}, "legend": {"show": True, "title": "Begudes Nord"}}, cmp=True), 900, 520, name="93_titulo_leyenda")
        check("título de la leyenda", await pg.evaluate("() => (document.querySelector('.pc-legend-title') || {}).textContent") == "Begudes Nord"); await pg.close()
        await b.close()
    print(f"\n{len(FALLOS)} fallos" + (": " + ", ".join(FALLOS) if FALLOS else "")); sys.exit(1 if FALLOS else 0)


if __name__ == "__main__":
    asyncio.run(main())
