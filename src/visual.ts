"use strict";

import powerbi from "powerbi-visuals-api";
import VisualConstructorOptions  = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions        = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual                    = powerbi.extensibility.visual.IVisual;
import IVisualHost                = powerbi.extensibility.visual.IVisualHost;
import ISelectionManager          = powerbi.extensibility.ISelectionManager;
import ISelectionId               = powerbi.visuals.ISelectionId;
import DataView                   = powerbi.DataView;
import ServicePlanState           = powerbi.ServicePlanState;
import LicenseNotificationType    = powerbi.LicenseNotificationType;
import IVisualEventService        = powerbi.extensibility.IVisualEventService;
import DataViewCategoryColumn     = powerbi.DataViewCategoryColumn;
import DataViewValueColumn        = powerbi.DataViewValueColumn;
import ILocalizationManager       = powerbi.extensibility.ILocalizationManager;

import * as d3 from "d3";

import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import { valueFormatter } from "powerbi-visuals-utils-formattingutils";
import { ParetoFormattingSettings } from "./settings";
import { STRINGS } from "./strings";
import { LANDING_ICON } from "./landingIcon";
import {
    HtmlSubSelectableClass, HtmlSubSelectionHelper, SubSelectableDisplayNameAttribute,
    SubSelectableObjectNameAttribute, SubSelectableTypeAttribute,
} from "powerbi-visuals-utils-onobjectutils";
// Solo los estilos de la 1.6 en adelante. visual.less no se ha importado nunca (la 1.5 publicada no lleva CSS) y sus
// reglas chocarían con lo que se ve hoy (p. ej. .bar:hover con !important pisaría el atenuado de la selección).
import { createProWatermark, renderProWatermark } from "./comun/watermark";
import { fontStack, ptToPx, TEXT_DEFAULTS } from "./comun/tipografia";
import { EspecificacionFormato, PanelFormato, cambiosFormato, crearPanelFormato, especificarFormato } from "./comun/plantilla";
import { dataViewWildcard } from "powerbi-visuals-utils-dataviewutils";
import "./../style/pareto.less";

// ─── Constants ────────────────────────────────────────────────────────────────
// 1.7: two plans. The original one (4,99) and the new one (1,99/mes · 19/año, Tino 05-11-2026). A buyer of either
// gets Pro; the old plan goes to stop-sell when 1.7 is published. The new Plan ID is fixed here and MUST be the one
// typed when the plan is created in Partner Center.
const PLAN_IDS              = ["pareto-chart-pro-tcviz", "pareto-pro-2026"];

/**
 * spIdentifier es el Service ID completo que genera Partner Center para el plan
 * ("editor.oferta.plan", p.ej. "tino_callarisa.<oferta>.pareto-chart-pro-tcviz"), no el
 * Plan ID corto: lo dice la documentación de la licensing API. Comparar con === PLAN_ID
 * dejaba en Free a quien pagaba. Se acepta el Service ID que termina en ".<plan>" y
 * también el Plan ID solo, por si algún entorno lo devuelve así.
 */
function matchesPlan(spIdentifier: unknown, planId: string): boolean {
    const sp = String(spIdentifier ?? "");
    return sp === planId || sp.endsWith("." + planId);
}
// Fallback path only (no usable filter target): selection IDs are heavy, so few.
const MAX_SEL_IDS_PER_BIN   = 100;
// A BasicFilter becomes a DAX IN() list, and the cost grows with the number of
// values. Measured on a 500,000-entity model in Power BI Service, integer keys,
// varying bin size to vary entities per bar:
//
//   values   imported model        live connection
//    5,000   instant               comfortable
//   10,000   fluid                 slow but works
//   20,000   perceptible, usable   (not measured)
//   25,000   unusable              -
//   50,000   hangs the report      -
//
// A live connection sends the query to the remote model instead of resolving it
// in local memory, so it is the slower of the two — and the one enterprise
// deployments actually use. The cap follows the live figure, not the imported
// one. Text keys are heavier per value, so their real ceiling is lower still.
//
// The old 500-value filter limit documented for Analysis Services live
// connections does NOT apply: verified filtering 10,000 values over a live
// connection to a Power BI semantic model with no error.
//
// Filtering a subset instead would be a silently wrong answer, so past this the
// visual declines and names the lever that fixes it.
const MAX_FILTER_VALUES     = 10000;
const FREE_BIN_SIZE_PCT = 20;
// Enlaces de la pantalla de inicio: solo se abren con un clic, a través de host.launchUrl.
const URL_GUIDE = "https://tinocallarisa-web.github.io/pareto-chart-pro/support.html";
const URL_PRODUCT = "https://tcviz.com/product/pareto-pro/?ref=visual-pareto";
const URL_VIDEO = "https://www.youtube.com/watch?v=1LLgEmXuA_8";
/**
 * Up to this many entities, one bar per entity with its name: the classic Pareto of
 * defect types or segments. Binning 3 segments into "0–33%" bars hid the one thing a
 * reader wants at that level, which segment it is. Above it, bins as always.
 */
const ENTITY_BARS_MAX = 30;
/** 1.7: named bars at the head when there are more entities than that. Free: the top 15. Pro: up to the threshold. */
const FREE_NAMED      = 15;
/** 1.10: the closest the zoom gets. */
const ZOOM_MIN        = 5;
/** The rest, after the named head: a few bars by rank, so one huge "Rest" bar does not crush the scale. */
const TAIL_BINS       = 4;
// Base chrome at full size. computeLayout() scales it down for small tiles.
const MARGIN            = { top: 28, right: 64, bottom: 68, left: 64 };

// ─── Settings ─────────────────────────────────────────────────────────────────
interface Settings {
    // fuentes (1.9): vacío = la del estilo o la de Power BI
    chartFont:    string;
    legFont:      string;
    smTitleFont:  string;
    labelFont:    string;
    sumFont:      string;
    abcFont:      string;
    // accessibility (1.8)
    hcMode:       string;
    focusColor:   string;
    focusWidth:   number;
    minText:      number;
    // pareto group
    namedBars:    string;
    namedMax:     number;
    binSizePct:   number;
    trimLower:    number;
    trimUpper:    number;
    barColor:     string;
    barOpacity:   number;
    borderColor:  string;
    borderWidth:  number;
    barGap:       number;
    ibcsMode:     boolean;
    // thresholdColors group
    thShow:              boolean;
    thValue:             number;
    thWithinColor:       string;
    thBeyondColor:       string;
    thHighlightCrossing: boolean;
    thCrossingColor:     string;
    // axes group
    axisColor:    string;
    gridColor:    string;
    axisFontSize: number;
    showXLabel:   boolean;
    showYLabel:   boolean;
    // cumulativeLine group
    lineColor:    string;
    lineWidth:    number;
    showDots:     boolean;
    dotRadius:    number;
    // referenceLines group
    showRef1:     boolean;
    ref1Value:    number;
    ref1Color:    string;
    ref1Label:    string;
    showRef2:     boolean;
    ref2Value:    number;
    ref2Color:    string;
    ref2Label:    string;
    showRef3:     boolean;
    ref3Value:    number;
    ref3Color:    string;
    ref3Label:    string;
    ref1Width:    number;
    ref2Width:    number;
    ref3Width:    number;
    refFont:      string;
    refFontSize:  number;
    refBold:      boolean;
    // valueLabels group
    showLabels:   boolean;
    labelFontSize:number;
    labelColor:   string;
    showPercent:  boolean;
    // summary group (Free)
    sumShow:      boolean;
    sumFontSize:  number;
    sumColor:     string;
    // comparison group (Pro)
    cmpShowBars:  boolean;
    cmpBarColor:  string;
    cmpShowLine:  boolean;
    cmpLineColor: string;
    cmpShowPills: boolean;
    cmpUpColor:   string;
    cmpDownColor: string;
    cmpPillFont:  string;
    cmpPillSize:  number;
    cmpPillBold:  boolean;
    // smallMultiples group (Pro)
    smColumns:    number;
    smGap:        number;
    smTitleSize:  number;
    smTitleColor: string;
    smTitleBold:  boolean;
    smTitleAlign: string;
    smBackground: string;
    smBorder:     boolean;
    smBorderColor: string;
    // abcZones group (Pro)
    abcShow:      boolean;
    legShow:      boolean;
    legPos:       string;
    legTitle:     string;
    legFontSize:  number;
    legColor:     string;
    abcA:         number;
    abcB:         number;
    abcAColor:    string;
    abcBColor:    string;
    abcCColor:    string;
    abcLabels:    boolean;
    abcLabelSize: number;
    abcZoneOpacity: number;
    /** "" = the zone's own colour. */
    abcLabelColor: string;
    abcLabelBg:   string;
    abcLabelBgOpacity: number;
    // annotations group (1.10, Pro)
    annShow:      boolean;
    annMax:       number;
    annFont:      string;
    annSize:      number;
    annColor:     string;
    annBg:        string;
    annLine:      string;
    zoomShow:     boolean;
    // rangeBar group (1.7): the bar is free, shortcuts and summary Pro
    rangeShow:      boolean;
    rangeShortcuts: boolean;
    rangeColor:     string;
}

/**
 * Plantillas de estilo (1.6). Un punto de partida: solo rellenan lo que el usuario no ha tocado (lo escrito en
 * metadata.objects gana siempre) y, al ELEGIR una, se borran los ajustes que ella define (aplicarPlantilla).
 * "clean" no cambia nada: es el aspecto de siempre. "ibcs" usa el modo IBCS que ya existía. Es un estilo inspirado
 * en la notación IBCS; no afirma cumplir el estándar.
 */
const TEMPLATES: Record<string, Record<string, Record<string, any>>> = {
    clean: {},
    minimal: { pareto: { barOpacity: 100, borderWidth: 0, barGap: 3 }, cumulativeLine: { showDots: false, lineWidth: 1.5 },
        axes: { gridColor: "#F3F2F1" }, referenceLines: { ref1Color: "#8A8886" } },
    contrast: { pareto: { barColor: "#1F3864", barOpacity: 100 }, cumulativeLine: { lineColor: "#C00000", lineWidth: 2.5 },
        axes: { axisColor: "#000000" }, referenceLines: { ref1Color: "#000000" }, summary: { color: "#000000" } },
    soft: { pareto: { barColor: "#9DC3E6", barOpacity: 100, borderWidth: 1, borderColor: "#5B9BD5" },
        cumulativeLine: { lineColor: "#F4B183" }, referenceLines: { ref1Color: "#C9A0DC" } },
    compact: { axes: { fontSize: 6.75 }, summary: { fontSize: 7.5 }, cumulativeLine: { dotRadius: 3, lineWidth: 1.5 },   // pt: los 9/10/8 px de la 1.5
        valueLabels: { fontSize: 6 }, pareto: { barGap: 1 } },
    ibcs: { pareto: { ibcsMode: true }, referenceLines: { ref1Color: "#000000" }, summary: { color: "#000000" } },
    // The six styles of the TCViz collection (1.7), Pro with preview: the same looks as KPI Card and Histogram.
    boardroom: estilo({ bar: "#C9A45C", line: "#F2F0E8", ref: "#EB8A7B", axis: "#9FB0C6", grid: "#2A3E5C", text: "#F2F0E8", beyond: "#3A4E6C",
        cross: "#6FCF97", a: "#C9A45C", b: "#8FB8E8", c: "#5A6E8C", cmp: "#6E7F96", up: "#6FCF97", down: "#EB8A7B", bg: "#16263D" }),
    ledger: estilo({ bar: "#3A3528", line: "#7A1F1F", ref: "#946A10", axis: "#6E6652", grid: "#D9D2BE", text: "#231F16", beyond: "#D9D2BE",
        cross: "#7A1F1F", a: "#7A1F1F", b: "#946A10", c: "#B7AD92", cmp: "#B7AD92", up: "#2F6B3B", down: "#A32A2A", bg: "#FBF8EF" }),
    editorial: estilo({ bar: "#111111", line: "#D7263D", ref: "#5F5F5F", axis: "#5F5F5F", grid: "#E2E2E2", text: "#111111", beyond: "#BDBDBD",
        cross: "#D7263D", a: "#111111", b: "#5F5F5F", c: "#BDBDBD", cmp: "#BDBDBD", up: "#111111", down: "#D7263D", bg: "#FFFFFF" }),
    signal: estilo({ bar: "#14202B", line: "#1F7A4D", ref: "#B7791F", axis: "#566472", grid: "#D9DEE4", text: "#14202B", beyond: "#C9D1DA",
        cross: "#1F7A4D", a: "#1F7A4D", b: "#B7791F", c: "#9AA5B1", cmp: "#9AA5B1", up: "#1F7A4D", down: "#C0392B", bg: "#FFFFFF" }),
    aurora: estilo({ bar: "#7CE7D0", line: "#FFD27D", ref: "#FF9DB0", axis: "#C5D3E3", grid: "#3A5C7E", text: "#FFFFFF", beyond: "#2D5A7A",
        cross: "#FFD27D", a: "#7CE7D0", b: "#FFD27D", c: "#FF9DB0", cmp: "#6F8BA8", up: "#7CE7D0", down: "#FF9DB0", bg: "#10395E" }),
    terrace: estilo({ bar: "#B5532A", line: "#5E7128", ref: "#B5372A", axis: "#7A6450", grid: "#E5D6C2", text: "#3A2A1E", beyond: "#E5D6C2",
        cross: "#5E7128", a: "#B5532A", b: "#B5782A", c: "#C9A77E", cmp: "#C9A77E", up: "#5E7128", down: "#B5372A", bg: "#FBF5EC" }),
};

const NUEVOS_GUIA: [string, string, string][] = [["boardroom", "Enum_tpl_boardroom", "Boardroom (Pro)"],
    ["ledger", "Enum_tpl_ledger", "Ledger (Pro)"], ["editorial", "Enum_tpl_editorial", "Editorial (Pro)"],
    ["signal", "Enum_tpl_signal", "Signal (Pro)"], ["aurora", "Enum_tpl_aurora", "Aurora (Pro)"], ["terrace", "Enum_tpl_terrace", "Terrace (Pro)"]];

/** Collection styles: Pro. Without a licence (and outside the preview) the visual draws the report's theme. */
const PRO_STYLES = new Set(["boardroom", "ledger", "editorial", "signal", "aurora", "terrace"]);

/** What a template sets beyond the settings: the visual's background and font. */
const STYLE_LOOK: Record<string, { bg?: string; grad?: string; font?: string }> = {
    boardroom: { bg: "#16263D" },
    ledger: { bg: "#FBF8EF", font: "Georgia, serif" },
    editorial: { bg: "#FFFFFF", font: "Georgia, serif" },
    signal: { bg: "#FFFFFF" },
    aurora: { grad: "linear-gradient(135deg, #1B1147, #10395E 50%, #0B5A5E)" },
    terrace: { bg: "#FBF5EC" },
};

interface Paleta { bar: string; line: string; ref: string; axis: string; grid: string; text: string; beyond: string; cross: string;
    a: string; b: string; c: string; cmp: string; up: string; down: string; bg: string; }

/** One palette spread over every colour the Pareto paints. */
function estilo(p: Paleta): Record<string, Record<string, any>> {
    return {
        pareto: { barColor: p.bar, borderColor: p.bg, barOpacity: 100 },
        thresholdColors: { withinColor: p.bar, beyondColor: p.beyond, crossingColor: p.cross },
        axes: { axisColor: p.axis, gridColor: p.grid },
        cumulativeLine: { lineColor: p.line },
        referenceLines: { ref1Color: p.ref, ref2Color: p.axis, ref3Color: p.cross },
        valueLabels: { color: p.text },
        summary: { color: p.text },
        comparison: { barColor: p.cmp, lineColor: p.cmp, upColor: p.up, downColor: p.down },
        smallMultiples: { titleColor: p.text },
        legend: { color: p.axis },
        abcZones: { aColor: p.a, bColor: p.b, cColor: p.c, labelBg: p.bg },
        annotations: { color: p.text, background: p.bg, lineColor: p.axis },
    };
}

/**
 * "Report theme" (1.7, the default): the colours of the report's own theme, as a native visual. No background of its
 * own: Power BI paints it. Rebuilt on every update, so a theme change shows at once.
 */
function reportTemplate(host: IVisualHost): Record<string, Record<string, any>> {
    const pal: any = host.colorPalette;
    const fg: string = pal?.foreground?.value ?? "#252423";
    const soft: string = pal?.foregroundNeutralSecondary?.value ?? fg;
    const grid: string = pal?.backgroundNeutral?.value ?? pal?.backgroundLight?.value ?? "#E1DFDD";
    const bg: string = pal?.background?.value ?? "#FFFFFF";
    const c = (k: string, def: string): string => pal?.getColor?.(k)?.value ?? def;
    const bar = c("pc-bars", "#4472C4"), line = c("pc-line", "#ED7D31"), ref = c("pc-ref", "#E84444");
    const t = estilo({ bar, line, ref, axis: soft, grid, text: fg, beyond: grid, cross: line,
        a: bar, b: c("pc-b", "#3E9C5B"), c: c("pc-c", "#A0A0A0"), cmp: soft, up: c("pc-up", "#2E7D32"), down: c("pc-down", "#C62828"), bg });
    delete t.pareto.borderColor;
    t.pareto.barOpacity = 85;
    return t;
}

function readSettings(dv: DataView, efectiva?: string, escala = 1): Settings {
    const o   = dv?.metadata?.objects;
    const tpl = TEMPLATES[efectiva ?? String((o?.["style"]?.["template"] as string) ?? "report")] ?? {};
    const tv  = (g: string, p: string): any => tpl[g]?.[p];
    const col = (g: string, p: string, def: string) =>
        ((o?.[g]?.[p] as powerbi.Fill)?.solid?.color) ?? tv(g, p) ?? def;
    const boo = (g: string, p: string, def: boolean) =>
        (o?.[g]?.[p] as boolean) ?? tv(g, p) ?? def;
    const num = (g: string, p: string, def: number) =>
        (o?.[g]?.[p] as number) ?? tv(g, p) ?? def;
    const txt = (g: string, p: string, def: string) =>
        (o?.[g]?.[p] as string) ?? def;

    const r: Settings = {
        namedBars:    txt("pareto", "namedBars",     "bins"),
        namedMax:     num("pareto", "namedMax",      40),
        binSizePct:   num("pareto", "binSizePct",    5),
        trimLower:    num("pareto", "trimLower",      0),
        trimUpper:    num("pareto", "trimUpper",      0),
        barColor:     col("pareto", "barColor",       "#4472C4"),
        barOpacity:   num("pareto", "barOpacity",     85) / 100,
        borderColor:  col("pareto", "borderColor",    "#2E5BA8"),
        borderWidth:  num("pareto", "borderWidth",    0),
        barGap:       num("pareto", "barGap",         2),
        ibcsMode:     boo("pareto", "ibcsMode",       false),

        thShow:              boo("thresholdColors", "show",              false),
        thValue:             num("thresholdColors", "thresholdValue",    80),
        thWithinColor:       col("thresholdColors", "withinColor",       "#4472C4"),
        thBeyondColor:       col("thresholdColors", "beyondColor",       "#C6CFDF"),
        thHighlightCrossing: boo("thresholdColors", "highlightCrossing", true),
        thCrossingColor:     col("thresholdColors", "crossingColor",     "#ED7D31"),

        axisColor:    col("axes", "axisColor",        "#444444"),
        gridColor:    col("axes", "gridColor",        "#e0e0e0"),
        axisFontSize: num("axes", "fontSize",         TEXT_DEFAULTS.axis),
        showXLabel:   boo("axes", "showXLabel",       true),
        showYLabel:   boo("axes", "showYLabel",       true),

        lineColor:    col("cumulativeLine", "lineColor",   "#ED7D31"),
        lineWidth:    num("cumulativeLine", "lineWidth",   2),
        showDots:     boo("cumulativeLine", "showDots",    true),
        dotRadius:    num("cumulativeLine", "dotRadius",   4),

        showRef1:     boo("referenceLines", "showRef1",    true),
        ref1Value:    num("referenceLines", "ref1Value",   80),
        ref1Color:    col("referenceLines", "ref1Color",   "#E84444"),
        ref1Label:    txt("referenceLines", "ref1Label",   "80%"),
        showRef2:     boo("referenceLines", "showRef2",    false),
        ref2Value:    num("referenceLines", "ref2Value",   60),
        ref2Color:    col("referenceLines", "ref2Color",   "#9B59B6"),
        ref2Label:    txt("referenceLines", "ref2Label",   "60%"),
        showRef3:     boo("referenceLines", "showRef3",    false),
        ref3Value:    num("referenceLines", "ref3Value",   50),
        ref3Color:    col("referenceLines", "ref3Color",   "#27AE60"),
        ref3Label:    txt("referenceLines", "ref3Label",   "50%"),
        ref1Width:    Math.min(6, Math.max(0.5, num("referenceLines", "ref1Width", 1.5))),
        ref2Width:    Math.min(6, Math.max(0.5, num("referenceLines", "ref2Width", 1.5))),
        ref3Width:    Math.min(6, Math.max(0.5, num("referenceLines", "ref3Width", 1.5))),
        refFont:      txt("referenceLines", "labelFontFamily", ""),
        refFontSize:  num("referenceLines", "labelFontSize", TEXT_DEFAULTS.axis),
        refBold:      boo("referenceLines", "labelBold", true),

        showLabels:    boo("valueLabels", "show",          true),
        labelFontSize: num("valueLabels", "fontSize",      TEXT_DEFAULTS.dataLabel),
        labelColor:    col("valueLabels", "color",         "#444444"),
        showPercent:   boo("valueLabels", "showPercent",   true),

        sumShow:       boo("summary", "show",     true),
        sumFontSize:   num("summary", "fontSize", TEXT_DEFAULTS.dataLabel),
        sumColor:      col("summary", "color",    "#333333"),

        cmpShowBars:   boo("comparison", "showBars",  true),
        cmpBarColor:   col("comparison", "barColor",  "#8C8C8C"),
        cmpShowLine:   boo("comparison", "showLine",  true),
        cmpLineColor:  col("comparison", "lineColor", "#8C8C8C"),
        cmpShowPills:  boo("comparison", "showPills", true),
        cmpUpColor:    col("comparison", "upColor",   "#2E7D32"),
        cmpDownColor:  col("comparison", "downColor", "#C62828"),
        cmpPillFont:   txt("comparison", "pillFontFamily", ""),
        cmpPillSize:   num("comparison", "pillFontSize", TEXT_DEFAULTS.dataLabel),
        cmpPillBold:   boo("comparison", "pillBold", true),

        smColumns:     num("smallMultiples", "columns",       0),
        smGap:         num("smallMultiples", "gap",           14),
        smTitleSize:   num("smallMultiples", "titleFontSize", TEXT_DEFAULTS.smTitle),
        smTitleColor:  col("smallMultiples", "titleColor",    "#333333"),
        smTitleBold:   boo("smallMultiples", "titleBold",     true),
        smTitleAlign:  txt("smallMultiples", "titleAlign",    "left"),
        smBackground:  col("smallMultiples", "background",    ""),
        smBorder:      boo("smallMultiples", "border",        false),
        smBorderColor: col("smallMultiples", "borderColor",   "#E1DFDD"),

        abcShow:       boo("abcZones", "show",       false),
        legShow:       boo("legend", "show",     false),
        legPos:        txt("legend", "position", "top"),
        legTitle:      txt("legend", "title",    "").trim(),
        legFontSize:   num("legend", "fontSize", TEXT_DEFAULTS.legend),
        legColor:      col("legend", "color",    "#605E5C"),
        abcA:          num("abcZones", "aCut",       80),
        abcB:          num("abcZones", "bCut",       95),
        abcAColor:     col("abcZones", "aColor",     "#2B6CB0"),
        abcBColor:     col("abcZones", "bColor",     "#3E9C5B"),
        abcCColor:     col("abcZones", "cColor",     "#A0A0A0"),
        abcLabels:     boo("abcZones", "showLabels", true),
        abcLabelSize:  num("abcZones", "labelSize",  TEXT_DEFAULTS.dataLabel),
        abcZoneOpacity: num("abcZones", "zoneOpacity", 12),
        abcLabelColor: col("abcZones", "labelColor", ""),
        abcLabelBg:    col("abcZones", "labelBg",    "#FFFFFF"),
        abcLabelBgOpacity: num("abcZones", "labelBgOpacity", 85),

        annShow:        boo("annotations", "show",       true),
        annMax:         Math.min(12, Math.max(0, Math.round(num("annotations", "maxNotes", 5)))),
        annFont:        txt("annotations", "fontFamily", ""),
        annSize:        num("annotations", "fontSize",   TEXT_DEFAULTS.dataLabel),
        annColor:       col("annotations", "color",      "#252423"),
        annBg:          col("annotations", "background", "#FFFFFF"),
        annLine:        col("annotations", "lineColor",  "#605E5C"),

        zoomShow:       boo("zoom", "show",          false),
        rangeShow:      boo("rangeBar", "show",      true),
        rangeShortcuts: boo("rangeBar", "shortcuts", true),
        rangeColor:     col("rangeBar", "color",     ""),

        hcMode:         txt("accessibility", "highContrast", "auto") === "on" ? "on" : "auto",
        focusColor:     col("accessibility", "focusColor",   "#000000"),
        focusWidth:     Math.min(6, Math.max(1, num("accessibility", "focusWidth", 3))),
        minText:        Math.min(24, Math.max(6, num("accessibility", "minTextSize", TEXT_DEFAULTS.minText))),
        chartFont:      txt("axes", "fontFamily", ""),
        legFont:        txt("legend", "fontFamily", ""),
        smTitleFont:    txt("smallMultiples", "titleFontFamily", ""),
        labelFont:      txt("valueLabels", "fontFamily", ""),
        sumFont:        txt("summary", "fontFamily", ""),
        abcFont:        txt("abcZones", "labelFontFamily", ""),
    };
    // Tamaño mínimo de texto (Accesibilidad, 1.8): ninguna fuente que elige el usuario baja de él.
    for (const k of ["axisFontSize", "labelFontSize", "sumFontSize", "smTitleSize", "legFontSize", "abcLabelSize", "cmpPillSize", "refFontSize", "annSize"] as const) {
        (r as any)[k] = Math.max(r.minText, (r as any)[k]);
    }
    // Tamaños del panel en pt, como los nativos (norma 27-11-2026): a px una sola vez aquí. 1.10: el dibujo se hace a
    // tamaño lógico y se reduce ENTERO (escala 0,6–1 por debajo de ~760×440), así que aquí el texto no se encoge: solo se
    // sube el mínimo de Accesibilidad para que, ya reducido, se siga cumpliendo.
    for (const k of ["refFontSize", "cmpPillSize", "abcLabelSize", "annSize"] as const) r[k] = Math.min(Math.max(24, r.minText), r[k]);
    r.minText = ptToPx(r.minText) / escala;
    for (const k of ["axisFontSize", "labelFontSize", "sumFontSize", "smTitleSize", "legFontSize", "abcLabelSize", "cmpPillSize", "refFontSize", "annSize"] as const) {
        (r as any)[k] = Math.max(r.minText, ptToPx((r as any)[k]));
    }
    return r;
}

interface TooltipSummaryItem {
    displayName: string;
    value: string;
}

interface BinDatum {
    /** Unique across panels: "<panel>|<label>". Selection is keyed on it. */
    key:            string;
    label:          string;
    panel:          number;
    /** One entity per bar, labelled with its name, rather than a share of entities. */
    named:          boolean;
    /**
     * 1.7, the rank ranges after the named bars: drawn as the AVERAGE share per entity (share / entities), so the
     * Pareto keeps falling. Summed, the first range would be one huge bar right after the small named ones and read as
     * a jump. 1 for every other bar. The cumulative line and the tooltip keep the true totals.
     */
    avgDiv:         number;
    /**
     * 1.7, named bars with a comparison: the rank in the comparison period ("was #7"), or 0 when the entity had no
     * value then (new). Null when there is nothing to compare.
     */
    prevRank:       number | null;
    /** Its rank now, 1-based. */
    rank:           number;
    pctShare:       number;
    cumPct:         number;
    /** Sum of the measure over the bin's entities, for the tooltip. */
    value:          number;
    indices:        number[];      // raw row indices — selIds created on demand
    nEntities:      number;
    highlighted:    boolean;
    /**
     * Share of the panel total held by the entities another visual highlights, in
     * percent. Drawn as the opaque part of the bar, like a native column chart: a
     * bin of 500 customers almost always holds one of the highlighted category, so
     * an all-or-nothing dim never changed anything.
     */
    hlShare:        number | null;
    customTooltips: TooltipSummaryItem[];
    /** 1.10: the notes of its entities, best ranked first (the first few), and how many there are. */
    notes:          { name: string; text: string }[];
    nNotes:         number;
    /** Color resolved by an fx conditional-formatting rule on the bin's
     *  top-ranked entity, or null when no rule is applied. */
    ruleColor:      string | null;
    /**
     * Comparison period, ranked ON ITS OWN over the same entity population and
     * cut into the same bins: "the top 20% made 72% then and 78% now". Null when
     * no comparison is drawn.
     */
    cmpShare:       number | null;
    cmpCum:         number | null;
    cmpValue:       number | null;
}

/** One Pareto: the whole chart, or one panel of the small multiples. */
interface PanelDatum {
    title:      string;
    /** Raw panel value, for the filter; null without small multiples. */
    value:      powerbi.PrimitiveValue | null;
    bins:       BinDatum[];
    nEntities:  number;
    hasCmp:     boolean;
    /**
     * Exact, entity by entity, not to the nearest bin: the fewest top entities
     * whose cumulative value reaches `target` % of the total, in each period.
     */
    target:     number;
    need:       number;
    cmpNeed:    number | null;
    /**
     * 1.7: the entities that were among the vital few in the comparison period and are not now. Null when it cannot
     * be said honestly: no comparison, or a tie at either cut, where "in" or "out" depends on the order of equals.
     */
    leftVital:  string[] | null;
    /** ABC zones: entities in class A and in A+B, counted exactly. Null when off. */
    abcA:       number | null;
    abcAB:      number | null;
    /** 1.7, range bar: the category rows in rank order (after the trim), and their values. */
    order:      number[];
    orderVals:  number[];
    total:      number;
    /** The ABC cuts counted whether the zones are drawn or not: the A, B and C range shortcuts. */
    cutA:       number;
    cutAB:      number;
    /** 1.10, zoom: the ranks drawn (0-based, z1 exclusive) and the cumulative % before the first of them. */
    z0:         number;
    z1:         number;
    cumBefore:  number;
}

/** What the range bar reads back from the filter in force. Ranks are 0-based, `hi` exclusive. */
interface RangeRead {
    lo: number;
    hi: number;
    /** The entities filtered are no longer the ones at those ranks: the filter is a fixed list. */
    stale: boolean;
}

/** Per-panel input to the binning: one value per category row. */
interface PanelInput {
    title:   string;
    value:   powerbi.PrimitiveValue | null;
    measure: (number | null)[];
    hl:      (number | null)[] | null;
    cmp:     (number | null)[] | null;
    tips:    { name: string; format: string | undefined; values: (number | null)[] }[];
}

/** Colours resolved once per render (theme, high contrast, IBCS) and shared by every panel. */
interface RenderCtx {
    isHC: boolean; hcFg: string; hcBg: string; hcFgNeutral: string;
    barColor: string; lineColor: string; axisColor: string; gridColor: string; dotColor: string;
    cmpBar: string; cmpLine: string;
}

// ─── Visual ───────────────────────────────────────────────────────────────────
export class Visual implements IVisual {
    private host:             IVisualHost;
    private events:           IVisualEventService;
    private selectionManager: ISelectionManager;

    private container: d3.Selection<HTMLDivElement, unknown, null, undefined>;
    private svg:       d3.Selection<SVGSVGElement,  unknown, null, undefined>;
    private lienzo: d3.Selection<HTMLDivElement, unknown, null, undefined>;

    private settings:      Settings;
    /** Every bin of every panel, panel by panel: the order of the bars in the DOM. */
    private bins:          BinDatum[] = [];
    private panels:        PanelDatum[] = [];
    /** Bin keys ("<panel>|<label>"). A selection lives inside one panel. */
    private selectedBins:  Set<string> = new Set();

    private loc: ILocalizationManager;
    /** Format strings of the bound measures, straight from the model. */
    private measureFormat: string | undefined;
    private cmpFormat:     string | undefined;
    /** The small-multiples column, for the panel half of a bin filter. */
    private panelSource:   powerbi.DataViewMetadataColumn | null = null;
    /** Whether the panel / comparison fields are bound, Pro or not. */
    private hasPanelField = false;
    private hasCmpField   = false;
    private fmtCache = new Map<string, valueFormatter.IValueFormatter>();

    private isPro:           boolean = false; // ISPRO_MARKER
    private isProChecked:    boolean = false;
    /** False in Publish-to-Web, embedded, national clouds and PDF/PPT export. */
    private licenseEnvSupported = true;
    /** False when the license could not be read (offline, not signed in). */
    private licenseInfoAvailable = true;
    /** Last set of Pro settings we already notified about, to avoid nagging. */
    private lastBlockedNotice = "";
    /** The persistent "licence required" icon is a one-shot: it stays until cleared. */
    private licenseIconShown = false;
    /** Pending timer for the Upgrade bar, so it can be cancelled and never leaks. */
    private licenseIconTimer: number | null = null;
    /** Edit mode, from options.viewMode. NOT Desktop vs Service: both report it. */
    private editing = false;
    /**
     * Pro features drawn for real, under a watermark, so the user can see what they
     * would be buying before paying for it. Edit mode only, and only once the licence
     * has actually resolved — otherwise a Pro customer would see a watermark on the
     * first frame, and a published report would ship an unpaid feature.
     */
    private proPreview = false;
    /** Template drawn in this update (see plantillaEfectiva). */
    private tplEfectiva = "report";
    private namedDefaultDone = false;
    private watermarkEl: HTMLDivElement | null = null;
    /**
     * Un unico color distinto en categories[0].objects significa que el usuario eligio
     * un color plano, no una regla fx. Ver buildBins: sin esto solo se pintan las
     * categorias para las que Power BI llego a entregar objects.
     */
    private uniformBarColor: string | null = null;
    private readonly DEV_MODE        = false;
    private renderGeneration: number = 0;   // guards stale async renders
    /** Roving tabindex: index of the bin that currently owns Tab focus. */
    private focusedBin: number = 0;
    private restoreFocusAfterRender = false;
    /** Entities actually loaded when Power BI stopped feeding us. */
    private truncatedAt = 0;
    /** Entities in the last selection that was too large to filter. */
    private oversizedSelection = 0;
    /** Segment streaming guards — see the fetch block in update(). */
    private lastFetchCount = 0;
    private fetchRounds    = 0;
    private readonly MAX_FETCH_ROUNDS = 60;   // 60 x 30k is past Power BI's row ceiling
    /**
     * Desktop, from the host itself (CustomVisualHostEnv.Desktop = 1 << 2). The old
     * test looked for "Electron" in the user agent, which current Desktop builds no
     * longer carry, so Desktop was taken for the Service and the truncation notice
     * blamed the Service's 100 MB limit for a Desktop row cap.
     */
    private get isDesktop(): boolean {
        const env = Number((this.host as any)?.hostEnv);
        if (isFinite(env) && env > 0) return (env & 4) !== 0;
        return navigator.userAgent.indexOf("Electron") !== -1;
    }

    // ── Formatting Model API ──────────────────────────────────────────────────
    private formattingSettingsService: FormattingSettingsService;
    private lastDataView: DataView | undefined;
    private lastCatCol:  DataViewCategoryColumn | undefined;
    private lastPanCol:  DataViewCategoryColumn | null = null;

    // ─────────────────────────────────────────────────────────────────────────

    /** Asistente de configuración y plantillas (1.6). */
    private tplVisto: string | null = null;
    /** Text of the Annotation field by row (1.10). */
    private noteOf = new Map<number, string>();
    private hasNoteField = false;
    // ── Zoom (1.10) ───────────────────────────────────────────────────────────
    /** The stretch of the ranking drawn, in fractions. [0, 1] = all. */
    private zoom: [number, number] = [0, 1];
    /** Room its buttons take at the top right, over the sentence of the first row. */
    private zoomW = 0;
    private zoomFrame: number | null = null;
    private clicEspera: number | null = null;
    private zoomEl: HTMLDivElement | null = null;
    /** The field it was zoomed on: another one starts from the whole. */
    private zoomField = "";
    /** Where the bars of each panel are, in the drawing's own units. */
    private plots: { p: PanelDatum; x: number; y: number; w: number; h: number }[] = [];
    private ultimo: { options: VisualUpdateOptions; truncated: boolean; filterActive: boolean } | null = null;
    /** Ver vigilarPlantilla(). */
    private estados: string[] = [];
    private disparos: string[] = [];
    private pegado: { tpl: string; en: number } | null = null;
    private panelFormato: PanelFormato | null = null;
    private measureName = "";
    private cmpName = "";
    private formatMode = false;
    /** Factor de reducción del dibujo entero según el tamaño del visual (0,6–1). Todo lo de `lienzo` va a tamaño lógico. */
    private escala = 1;
    /** Fuente del estilo en vigor (Ledger y Editorial: serif), para lo que el autor no ha elegido. */
    private fuenteEstilo = "";
    /** Fondo del estilo en vigor, para el halo de las etiquetas sobre el gráfico (blanco con Report theme). */
    private fondoEstilo = "#FFFFFF";
    private guideStep = 1;
    private guideEl: HTMLDivElement | null = null;
    /** Formato desde el lienzo (on-object). */
    public visualOnObjectFormatting: powerbi.extensibility.visual.VisualOnObjectFormatting;
    private subSelectionHelper: HtmlSubSelectionHelper;

    // ── Range bar (1.7) ───────────────────────────────────────────────────────
    /** A range shortcut was used in this editing session without a licence: it draws as Pro preview. */
    private shortcutTried = false;
    /** Which handle holds the keyboard, to give the focus back after the re-render. */
    private rangeFocus: "lo" | "hi" | null = null;
    private rangeTimer: number | null = null;
    /** The svg is being emptied: the blur that follows is not the user leaving the handle. */
    private painting = false;
    /**
     * The stretch of ranks asked for, with the signature of the filter it produced. The filter only
     * holds entities; this is what says "#1–#120" was asked when those entities move.
     */
    private askedRange: { lo: number; hi: number; sig: string } | null = null;
    /**
     * The filter this visual has just applied. Power BI hands it back a moment later; an update in
     * between still carries the previous one, and the range jumped back on release.
     */
    private ownFilter: { sig: string; at: number; filters: any[] } | null = null;
    /** Whether the range bar can be drawn in this render (one panel, a filterable column, no drill). */
    private rangeAllowedNow = false;
    /** The filter in force in this update (after ownFilter), for the range bar to read back. */
    private curFilters: any[] = [];
    /** Unique per instance: the id of the range's clip path. */
    private static instances = 0;
    private readonly uid = String(++Visual.instances);

    constructor(options: VisualConstructorOptions) {
        this.host             = options.host;
        this.events           = options.host.eventService;
        this.selectionManager = options.host.createSelectionManager();
        this.settings         = readSettings(undefined);
        this.loc              = options.host.createLocalizationManager();

        this.formattingSettingsService = new FormattingSettingsService(this.loc);

        this.container = d3.select(options.element)
            .append("div").classed("pareto-visual", true)
            .style("width", "100%").style("height", "100%")
            .style("overflow", "hidden").style("position", "relative");

        this.subSelectionHelper = HtmlSubSelectionHelper.createHtmlSubselectionHelper({
            hostElement: options.element,
            subSelectionService: options.host.subSelectionService,
            selectionIdCallback: () => undefined,
        });
        this.visualOnObjectFormatting = {
            getSubSelectionStyles: (subs) => this.getSubSelectionStyles(subs),
            getSubSelectionShortcuts: (subs) => this.getSubSelectionShortcuts(subs),
            getSubSelectables: (filter) => this.subSelectionHelper.getAllSubSelectables(filter),
        };

        // 1.10: en un visual pequeño el gráfico se reduce entero (texto, márgenes, puntos y líneas) en vez de cambiar de
        // disposición. Dentro va lo que se dibuja a tamaño lógico; la guía, los avisos y la marca de agua quedan fuera.
        this.lienzo = this.container.append("div").classed("pc-lienzo", true)
            .style("position", "absolute").style("left", "0").style("top", "0")
            .style("width", "100%").style("height", "100%").style("transform-origin", "0 0");
        this.svg = this.lienzo.append("svg")
            .style("width", "100%").style("height", "100%");

        // Marca de agua de la vista previa Pro: la pieza común de la cartera (src/comun/watermark.ts, 1.8), con el
        // rótulo y las funciones Pro que la encienden. No intercepta clics ni entra en el lector de pantalla.
        this.watermarkEl = createProWatermark(this.container.node() as HTMLElement);

        this.injectStyles();
        this.bindZoom();

        this.svg.on("click", () => {
            if (!this.canInteract) return;
            this.selectedBins.clear();
            this.clearBinFilter();
            this.selectionManager.clear().then(() => { this.applyOpacity([]); this.syncAria(); });
        });

        // Bookmarks and external "clear selections" also travel through the selection
        // manager on the fallback path. Not present in the 5.x types, hence the cast.
        const sm = this.selectionManager as any;
        if (typeof sm.registerOnSelectCallback === "function") {
            sm.registerOnSelectCallback(() => {
                if (!sm.hasSelection || !sm.hasSelection()) {
                    this.selectedBins.clear();
                    this.applyOpacity();
                    this.syncAria();
                }
            });
        }

        options.element.addEventListener("contextmenu", (event: MouseEvent) => {
            if (!this.canInteract) return;
            const target = event.target as Element;
            const datum  = d3.select<Element, BinDatum>(target).datum();
            // Una barra con varias entidades no tiene una sola identidad: con la de la primera, "Incluir/Excluir" actuaba
            // solo sobre ella. Se abre el menú del visual; con una entidad, el suyo (1.9, como Tile Grid y Treemap).
            const selId  = datum?.indices?.length === 1 && this.lastCatCol
                ? (this.binSelIds(datum, 1)[0] ?? null)
                : null;
            this.selectionManager.showContextMenu(selId, {
                x: event.clientX,
                y: event.clientY,
            });
            event.preventDefault();
        });
    }

    // ── Localization and number format ────────────────────────────────────────
    /** A string from stringResources, or the English fallback when the key is missing. */
    private t(key: string, fallback: string): string {
        // Primero la tabla del bundle (Desktop no traduce con getDisplayName lo que no está en capabilities.json).
        const loc = String(this.host?.locale || "");
        const tabla = STRINGS[loc] || STRINGS[Object.keys(STRINGS).find(l => l.slice(0, 2) === loc.slice(0, 2)) || ""];
        if (tabla && tabla[key]) return tabla[key];
        try {
            const s = this.loc?.getDisplayName(key);
            return s && s !== key ? s : fallback;
        } catch { return fallback; }
    }

    /** "{0} of {1}"-style templates. */
    private tf(key: string, fallback: string, ...args: string[]): string {
        return this.t(key, fallback).replace(/\{(\d+)\}/g, (_m, i) => args[Number(i)] ?? "");
    }

    private formatter(format: string | undefined): valueFormatter.IValueFormatter {
        const k = format ?? "";
        let f = this.fmtCache.get(k);
        if (!f) {
            f = valueFormatter.create({ format, cultureSelector: this.host.locale });
            this.fmtCache.set(k, f);
        }
        return f;
    }

    /**
     * A share the visual computed itself (bin share, cumulative), in the report's
     * locale: 12,5 % in Spanish, 12.5% in English. `v` is in percent units.
     */
    private pct(v: number, decimals = 1): string {
        const fmt = decimals > 0 ? "0." + "0".repeat(decimals) + "%" : "0%";
        return this.formatter(fmt).format(v / 100);
    }

    /** A change between two shares, in percentage points, with its sign. */
    private pp(d: number, decimals = 1): string {
        const r = Math.round(d * Math.pow(10, decimals)) / Math.pow(10, decimals);
        const fmt = decimals > 0 ? "0." + "0".repeat(decimals) : "0";
        const sign = r > 0 ? "+" : r < 0 ? "−" : "±";
        return `${sign}${this.formatter(fmt).format(Math.abs(r))} ${this.t("UI_pp", "pp")}`;
    }

    /** A measure value with the measure's own format string from the model. */
    private fmtValue(v: number, format: string | undefined): string {
        if (!isFinite(v)) return "";
        return this.formatter(format).format(v);
    }

    /** Integer counts (entities) with the locale's thousands separator. */
    private int(n: number): string {
        return this.formatter("#,0").format(n);
    }

    // ── Update ────────────────────────────────────────────────────────────────
    public update(options: VisualUpdateOptions): void {
        this.events.renderingStarted(options);
        try {
            const dv = options.dataViews?.[0];
            this.lastDataView = dv;
            TEMPLATES.report = reportTemplate(this.host);
            this.tplEfectiva = this.plantillaEfectiva(dv);
            const vp0 = options.viewport;
            this.escala = vp0 && vp0.width > 0 && vp0.height > 0 ? Math.min(1, Math.max(0.6, Math.min(vp0.width / 760, vp0.height / 440))) : 1;
            this.settings = readSettings(dv, this.tplEfectiva, this.escala);
            const cols = dv?.metadata?.columns ?? [];
            this.hasCmpField   = cols.some(c => c.roles?.["comparison"]);
            this.hasPanelField = cols.some(c => c.roles?.["panel"]);
            this.hasNoteField  = cols.some(c => c.roles?.["annotation"]);

            // ViewMode.View = 0. Edit e InFocusEdit son ambos edicion. Esto NO distingue
            // Desktop de Service: los dos informan de los dos modos, y hacerlo por host
            // dejaria la vista previa visible en un informe publicado.
            const viewMode = (options as any).viewMode;
            this.editing = typeof viewMode === "number" && viewMode !== 0;
            this.formatMode = !!(options as any).formatMode;
            this.subSelectionHelper.setFormatMode(this.formatMode);
            // Elegir una plantilla (panel o asistente) la aplica de verdad: se borran los ajustes que define, porque
            // un ajuste guardado manda sobre ella. Solo al CAMBIARLA y editando; nunca al abrir el informe.
            // Only with a dataView: a transient update without one would read "report" and, on the next, wipe the
            // settings of the real template.
            if (dv) {
                const tplAhora = String(((dv.metadata?.objects as any)?.style?.template) ?? "report");
                this.vigilarPlantilla(tplAhora, (dv.metadata?.objects as any) ?? {});
            }

            if (!dv?.categorical?.categories?.[0]?.values?.length) {
                // A visual just inserted (no field bound) gets the 1.7 default. A report saved before 1.7 always opens
                // with its fields, so it never comes through here and keeps its bins.
                // A real dataView with no columns: an update without a dataView must not touch a report made before 1.7.
                const sinCampos = !!dv && !(dv.metadata?.columns?.length);
                if (this.editing && sinCampos && !this.namedDefaultDone
                    && ((dv?.metadata?.objects as any)?.pareto?.namedBars) === undefined) {
                    this.namedDefaultDone = true;
                    this.persistir("pareto", { namedBars: "top15" });
                }
                this.container.selectAll(".loading-indicator").remove();
                this.proPreview = false;
                this.panelFormato?.el.remove();
                this.panelFormato = null;
                this.zoomEl?.remove();
                this.zoomEl = null;
                this.updateWatermark();
                this.renderLandingPage();
                this.events.renderingFinished(options);
                return;
            }

            // Fetch more data segments if available (trigger only when chunk capacity of 30,000 is reached)
            const loadedCount = dv.categorical.categories[0].values.length;
            // metadata.segment means Power BI has more rows than it handed us.
            // If fetchMoreData then refuses, we are capped and drawing a Pareto of
            // a partial universe — which looks completely normal, because a Pareto
            // always spans 0-100%. That has to be visible.
            //
            // Power BI's own ceilings: 1,048,576 rows total, and 100 MB of dataView
            // in segments aggregation mode, at which point fetchMoreData() returns
            // false. Desktop cannot stream segments at all and stops at 30,000.
            // operationKind 1 = Append (a segment continuation). Anything else is a
            // fresh query, so the streaming guards start over.
            if ((options as any).operationKind !== 1) {
                this.lastFetchCount = 0;
                this.fetchRounds    = 0;
            }

            let truncated = false;
            if (dv.metadata?.segment) {
                // Three independent brakes. Asking for more data and returning without
                // rendering is only safe while more data is actually arriving; when it
                // is not, this loops forever and takes the host down with it.
                //   - Desktop runs in Electron and cannot stream segments at all.
                //   - No growth since the previous round means we are being handed the
                //     same data again. This is the brake that matters, because it does
                //     not depend on sniffing the user agent.
                //   - A round ceiling, as a last resort.
                const grew      = loadedCount > this.lastFetchCount;
                const canStream = !this.isDesktop && grew && this.fetchRounds < this.MAX_FETCH_ROUNDS;

                if (canStream && loadedCount >= 30000) {
                    this.lastFetchCount = loadedCount;
                    this.fetchRounds++;
                    this.renderLoadingIndicator(loadedCount);
                    if (this.host.fetchMoreData(true)) {
                        // aggregateSegments=true: Power BI combines chunks and calls update() again.
                        //
                        // Esta salida se lleva por delante el resto de update(), incluida la
                        // marca de agua. Con un modelo grande cada cambio de ajuste relanza la
                        // consulta y pasa por aqui varias veces, asi que dejarla sin refrescar
                        // significaba que la marca no bajaba al devolver el ajuste a Free: se
                        // quedaba la del estado anterior. La licencia no cambia entre rondas,
                        // asi que proPreview sigue siendo valido y basta con releer el ajuste.
                        this.updateWatermark();
                        this.events.renderingFinished(options);
                        return;
                    }
                }
                truncated = true;
                this.truncatedAt = loadedCount;
            }

            const activeEl = (this.container.node() as HTMLElement)?.ownerDocument?.activeElement;
            this.restoreFocusAfterRender = !!activeEl
                && (this.container.node() as HTMLElement).contains(activeEl);

            this.container.selectAll(".loading-indicator").remove();
            this.limpiarLienzo();
            this.container.selectAll(".landing-page").remove();

            // Applying a filter persists it into this visual's own general.filter
            // property, which makes Power BI call update() again. Clearing the
            // selection here — as this did — wiped the bar's selected state on the
            // very render that the click caused, so the first click filtered but
            // left nothing marked and a second click was needed to see it.
            //
            // Keep the selection instead, and only drop it when the filter is
            // genuinely gone (cleared elsewhere, or a bookmark switched it off).
            if (this.ownFilter) {
                const incoming = (options as any).jsonFilters as any[] | undefined;
                if (Visual.filterSig(incoming) === this.ownFilter.sig || Date.now() - this.ownFilter.at > 3000) this.ownFilter = null;
                else (options as any).jsonFilters = this.ownFilter.filters;
            }
            this.curFilters = ((options as any).jsonFilters as any[] | undefined) ?? [];
            const filterActive =
                (options.jsonFilters?.length ?? 0) > 0 ||
                !!(dv.metadata?.objects?.["general"]?.["filter"]);

            const gen = ++this.renderGeneration;
            this.checkLicense().then(() => {
                // A newer update() superseded this one. It still has to close its own
                // renderingStarted: Microsoft checks the events 1:1 per update (policy
                // 1200.1.2; Likert was rejected for exactly this on 2026-10-02).
                if (gen !== this.renderGeneration) { this.events.renderingFinished(options); return; }

                // Ya se sabe si hay licencia: de ahi sale si toca vista previa.
                // isProChecked garantiza que la licencia se resolvio; sin el, el primer
                // frame de un cliente Pro saldria con marca de agua.
                this.proPreview = !this.isPro && this.editing && this.isProChecked
                    && this.licenseEnvSupported && this.licenseInfoAvailable;
                // A collection style needs the licence (or the preview): known only now, so the settings are read again.
                const efectiva = this.plantillaEfectiva(dv);
                if (efectiva !== this.tplEfectiva) { this.tplEfectiva = efectiva; this.settings = readSettings(dv, efectiva, this.escala); }
                this.aplicarAspecto();

                // After the licence is known, and only if the user actually
                // reached for a Pro setting.
                this.notifyProFeatureBlocked();

                this.dibujar(options, truncated, filterActive);
                this.events.renderingFinished(options);
            }).catch((e: unknown) => {
                // An error while drawing happens inside this promise, where the outer
                // try/catch cannot see it: without this, renderingStarted is never closed.
                this.events.renderingFailed(options, String(e));
                console.error("[ParetoChartPro]", e);
            });
        } catch (e) {
            this.events.renderingFailed(options, String(e));
            console.error("[ParetoChartPro]", e);
        }
    }

    /** Everything that is drawn, from the data already received. update() runs it once; the zoom repeats it, with no events. */
    private dibujar(options: VisualUpdateOptions, truncated: boolean, filterActive: boolean): void {
        this.ultimo = { options, truncated, filterActive };
        this.buildBins(this.lastDataView as DataView);

        // Derive the selection from the filter Power BI actually holds, so a
        // bookmark switch lands on the right bars. If the filter is unreadable,
        // keep what we have rather than guessing.
        if (!this.restoreSelectionFromFilter(options, filterActive)) {
            if (!filterActive && !this.selectionManager.hasSelection()) {
                this.selectedBins.clear();
            }
        }

        // Drop labels that no longer exist (bin count can change).
        const labels = new Set(this.bins.map(b => b.key));
        Array.from(this.selectedBins).forEach(l => {
            if (!labels.has(l)) this.selectedBins.delete(l);
        });

        this.renderChart(options.viewport, truncated);
        this.updateWatermark();
        this.renderFormatPanel();
        this.renderGuide();
        this.markSubSelectables();
        if (this.formatMode) this.subSelectionHelper.updateOutlinesFromSubSelections((options as any).subSelections ?? [], true);
        // renderChart sets opacity from highlight state only; re-apply the
        // selection dimming on top of the fresh nodes.
        this.applyOpacity();
        this.syncAria();
    }

    private limpiarLienzo(): void {
        this.painting = true;
        this.svg.selectAll("*").remove();
        this.container.selectAll(".pc-range").remove();
        this.painting = false;
    }

    // ── Zoom and pan (1.10, Pro) ──────────────────────────────────────────────
    private get zoomOn(): boolean { return this.settings.zoomShow && this.previewOf("zoom") && this.canInteract; }

    /** The ranks to draw of a ranking of `tn`: all of them unless zoomed. At least five. */
    private zoomRanks(tn: number): [number, number] {
        if (!this.zoomOn || (this.zoom[0] <= 0 && this.zoom[1] >= 1)) return [0, tn];
        const w = Math.max(Math.min(ZOOM_MIN, tn), Math.round((this.zoom[1] - this.zoom[0]) * tn));
        const z0 = Math.max(0, Math.min(tn - w, Math.round(this.zoom[0] * tn)));
        return [z0, z0 + w];
    }

    /** New stretch, as fractions of the ranking: shared by every panel. It lives in the session, not in the report. */
    private setZoom(a: number, b: number): void {
        const n = Math.max(1, ...this.panels.map(p => p.nEntities));
        const w = Math.max(0, Math.min(1, Math.max(Math.min(1, ZOOM_MIN / n), b - a)));
        const x = Math.max(0, Math.min(1 - w, a));
        const nuevo: [number, number] = w >= 0.999 ? [0, 1] : [x, x + w];
        if (Math.abs(nuevo[0] - this.zoom[0]) < 1e-9 && Math.abs(nuevo[1] - this.zoom[1]) < 1e-9) return;
        this.zoom = nuevo;
        if (this.zoomFrame !== null) return;
        this.zoomFrame = window.requestAnimationFrame(() => {
            this.zoomFrame = null;
            const u = this.ultimo;
            if (!u || !this.lastDataView) return;
            this.host.tooltipService?.hide({ immediately: true, isTouchEvent: false });
            this.limpiarLienzo();
            this.dibujar(u.options, u.truncated, u.filterActive);
        });
    }

    /** Zoom by `k` (<1 closer) keeping the rank under `at` (0–1 of the drawn stretch) where it is. */
    private zoomBy(k: number, at: number): void {
        const [a, b] = this.zoom, w = (b - a) * k, c = a + (b - a) * at;
        this.setZoom(c - w * at, c - w * at + w);
    }

    /** Wheel, drag and double click over the bars. Bound once: the drawing is rebuilt under the pointer. */
    private bindZoom(): void {
        const raiz = this.lienzo.node() as HTMLDivElement, svg = this.svg.node() as SVGSVGElement;
        const donde = (e: MouseEvent): { at: number; w: number; b: BinDatum } | null => {
            const r = raiz.getBoundingClientRect(), x = (e.clientX - r.left) / this.escala, y = (e.clientY - r.top) / this.escala;
            const p = this.plots.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
            const bins = p?.p.bins ?? [];
            if (!p || !bins.length) return null;
            // By rank, not by width: a named bar is as wide as one that holds a hundred. Over the first bar the start stays
            // put (and over the last, the end), so getting closer to the number one never leaves it out.
            const u = Math.max(0, Math.min(bins.length - 1e-6, (x - p.x) / p.w * bins.length)), i = Math.floor(u), b = bins[i];
            const rk = i === 0 ? p.p.z0 : i === bins.length - 1 ? p.p.z1 : b.rank - 1 + (u - i) * b.nEntities;
            return { at: (rk - p.p.z0) / Math.max(1, p.p.z1 - p.p.z0), w: p.w, b };
        };
        svg.addEventListener("wheel", (e: WheelEvent) => {
            const d = this.zoomOn ? donde(e) : null;
            // Nothing left to zoom out: the wheel goes back to the page.
            if (!d || !e.deltaY || (e.deltaY > 0 && this.zoom[0] <= 0 && this.zoom[1] >= 1)) return;
            e.preventDefault(); e.stopPropagation();
            this.zoomBy(e.deltaY < 0 ? 0.8 : 1.25, d.at);
        }, { passive: false });
        let pan: { x: number; a: number; w: number; id: number; on: boolean } | null = null, movido = false;
        svg.addEventListener("pointerdown", (e: PointerEvent) => {
            movido = false;
            if (e.button || !this.zoomOn || (this.zoom[0] <= 0 && this.zoom[1] >= 1)) return;
            const d = donde(e);
            if (d) pan = { x: e.clientX, a: this.zoom[0], w: d.w, id: e.pointerId, on: false };
        });
        svg.addEventListener("pointermove", (e: PointerEvent) => {
            if (!pan) return;
            const dx = (e.clientX - pan.x) / this.escala;
            if (!pan.on) {
                if (Math.abs(dx) < 5) return;
                pan.on = movido = true;
                svg.setPointerCapture?.(pan.id);
                svg.style.cursor = "grabbing";
            }
            const w = this.zoom[1] - this.zoom[0], a = pan.a - dx / pan.w * w;
            this.setZoom(a, a + w);
        });
        const fin = () => { pan = null; svg.style.cursor = ""; };
        svg.addEventListener("pointerup", fin);
        svg.addEventListener("pointercancel", fin);
        // The click that ends a drag neither selects a bar nor clears the selection.
        svg.addEventListener("click", (e: MouseEvent) => { if (movido) { movido = false; e.stopPropagation(); e.preventDefault(); } }, true);
        svg.addEventListener("dblclick", (e: MouseEvent) => {
            const d = this.zoomOn && !this.formatMode ? donde(e) : null;
            if (d) this.openBin(d.b);
        });
    }

    /** Double click or "+" on a bar that holds several: the chart becomes what is inside it. A named bar has nothing to open. */
    private openBin(b: BinDatum): boolean {
        const p = this.panels[b.panel];
        if (!p || b.nEntities < 2) return false;
        const w = Math.max(b.nEntities, Math.min(ZOOM_MIN, p.nEntities)), a = Math.min(b.rank - 1, p.nEntities - w);
        this.setZoom(a / p.nEntities, (a + w) / p.nEntities);
        return true;
    }

    /** Buttons, top right: the same without a mouse, and what stretch is being seen. Kept between renders, with its focus. */
    private renderZoomBar(VW: number, top: number, ctx: RenderCtx): void {
        if (!this.zoomOn || VW < 220) { this.zoomEl?.remove(); this.zoomEl = null; return; }
        if (!this.zoomEl) {
            const el = document.createElement("div");
            el.className = "pc-zoom";
            el.setAttribute("role", "group");
            el.setAttribute("aria-label", this.t("Prop_zoom_show", "Zoom and pan"));
            for (const ev of ["click", "dblclick", "keydown", "pointerdown"]) el.addEventListener(ev, e => e.stopPropagation());
            const txt = document.createElement("span");
            txt.setAttribute("role", "status");
            el.appendChild(txt);
            const w = () => this.zoom[1] - this.zoom[0];
            const acciones: [string, string, () => void][] = [
                ["−", this.t("UI_ZoomOut", "Zoom out"), () => this.zoomBy(1.6, this.zoom[0] <= 0 ? 0 : 0.5)],
                // From the whole, towards the head: it is where a Pareto has something to look at.
                ["+", this.t("UI_ZoomIn", "Zoom in"), () => this.zoomBy(0.625, this.zoom[0] <= 0 ? 0 : 0.5)],
                ["‹", this.t("UI_ZoomLeft", "Move left"), () => this.setZoom(this.zoom[0] - w() / 2, this.zoom[0] + w() / 2)],
                ["›", this.t("UI_ZoomRight", "Move right"), () => this.setZoom(this.zoom[0] + w() / 2, this.zoom[0] + w() * 1.5)],
                ["⟲", this.t("UI_ZoomReset", "Show everything"), () => this.setZoom(0, 1)],
            ];
            for (const [s, nombre, accion] of acciones) {
                const b = document.createElement("button");
                b.type = "button"; b.textContent = s; b.title = nombre; b.setAttribute("aria-label", nombre);
                b.addEventListener("click", accion);
                el.appendChild(b);
            }
            (this.lienzo.node() as HTMLElement).appendChild(el);
            this.zoomEl = el;
        }
        const el = this.zoomEl, p = this.panels[0], todo = this.zoom[0] <= 0 && this.zoom[1] >= 1;
        const ink = ctx.axisColor, fs = this.fl(11);
        el.style.top = top + "px"; el.style.color = ink; el.style.fontSize = fs + "px";
        (el.firstChild as HTMLElement).textContent = todo ? "" : this.panels.length > 1
            ? `${this.pct(100 * this.zoom[0], 0)}–${this.pct(100 * this.zoom[1], 0)}`
            : this.tf("UI_ZoomRange", "#{0}–#{1} of {2}", this.int(p.z0 + 1), this.int(p.z1), this.int(p.nEntities));
        el.querySelectorAll("button").forEach((b, i) => {
            b.style.borderColor = ink;
            const off = i === 1 ? p.z1 - p.z0 <= Math.min(ZOOM_MIN, p.nEntities) : i === 2 ? p.z0 <= 0 : i === 3 ? p.z1 >= p.nEntities : todo;
            b.setAttribute("aria-disabled", String(off));   // not `disabled`: it would lose the keyboard focus
            b.style.opacity = off ? "0.35" : "1";
            b.style.display = todo && i > 1 ? "none" : "";
        });
    }

    // ── License ───────────────────────────────────────────────────────────────
    private async checkLicense(): Promise<void> {
        if (this.DEV_MODE || this.isPro) { this.isPro = true; return; }
        if (this.isProChecked) return;
        try {
            const lm = this.host.licenseManager;
            if (!lm) { this.isPro = false; this.isProChecked = true; return; }
            const r = await lm.getAvailableServicePlans();

            // Microsoft: "Only the active and warning states represent a usable
            // license." Warning means grace period — the customer has paid and
            // must keep their features while the payment issue is resolved.
            this.isPro = r?.plans?.some(
                p => PLAN_IDS.some(id => matchesPlan(p.spIdentifier, id)) &&
                     (p.state === ServicePlanState.Active ||
                      p.state === ServicePlanState.Warning)
            ) ?? false;

            // In these cases a paying customer legitimately reads as Free, so we
            // must not tell them to buy something they already own.
            this.licenseEnvSupported  = !(r as any)?.isLicenseUnsupportedEnv;
            this.licenseInfoAvailable = (r as any)?.isLicenseInfoAvailable !== false;

            this.isProChecked = true;
        } catch {
            this.isPro = false;
            this.licenseInfoAvailable = false;
            this.isProChecked = true;
        }
    }

    /**
     * Which Pro features the report is actually ASKING FOR right now.
     *
     * Two traps, both hit in testing:
     *
     * 1. The settings model has a default for every Pro property, and
     *    `valueLabels.show` even defaults to true — so reading the model would call
     *    every fresh visual a Pro user. Hence `metadata.objects`, which carries only
     *    what the report set explicitly.
     * 2. But `metadata.objects` keeps a property once it has been set, even after the
     *    user puts it back to the free value. Presence alone therefore meant the
     *    watermark never came down again: raise the bin count, lower it, and the mark
     *    stayed. So each feature also has to say whether its CURRENT value asks for
     *    anything beyond Free.
     *
     * The value goes into the signature, not just the property name: moving bin size
     * from 10 to 15 is a fresh attempt and deserves the banner again, while a resize
     * or a data refresh changes neither.
     */
    private attemptedProFeatures(): { labels: string[]; signature: string; touched: Set<string> } {
        // No early return on a report with no saved settings: binding the comparison
        // or small-multiples field is a Pro request on its own.
        const objs = (this.lastDataView?.metadata?.objects ?? {}) as any;

        const num = (v: any, si: number) => (v === undefined || v === null || isNaN(Number(v)) ? si : Number(v));
        const pareto = objs.pareto ?? {};
        const refs   = objs.referenceLines ?? {};
        const vlab   = objs.valueLabels ?? {};

        // [etiqueta, ¿pide algo por encima del Free?, firma del estado]
        const groups: [string, boolean, string][] = [
            ["custom bin size",
             pareto.binSizePct !== undefined && num(pareto.binSizePct, FREE_BIN_SIZE_PCT) !== FREE_BIN_SIZE_PCT,
             `bin=${num(pareto.binSizePct, FREE_BIN_SIZE_PCT)}`],
            ["outlier filtering",
             num(pareto.trimLower, 0) > 0 || num(pareto.trimUpper, 0) > 0,
             `trim=${num(pareto.trimLower, 0)}/${num(pareto.trimUpper, 0)}`],
            ["a third reference line",
             refs.showRef3 === true,
             `ref3=${refs.showRef3 === true}:${refs.ref3Value ?? ""}`],
            ["value labels",
             vlab.show === true,
             `labels=${vlab.show === true}`],
            // Binding the field IS the request: there is nothing else to switch on.
            ["comparison",
             this.hasCmpField,
             `cmp=${this.hasCmpField}`],
            ["annotations",
             this.hasNoteField && objs.annotations?.show !== false,
             `notes=${this.hasNoteField && objs.annotations?.show !== false}`],
            ["zoom",
             objs.zoom?.show === true,
             `zoom=${objs.zoom?.show === true}`],
            ["small multiples",
             this.hasPanelField,
             `panels=${this.hasPanelField}`],
            ["ABC zones",
             objs.abcZones?.show === true,
             `abc=${objs.abcZones?.show === true}`],
            ["vital few",
             objs.pareto?.namedBars === "vitalFew",
             `vital=${objs.pareto?.namedBars === "vitalFew"}:${objs.pareto?.namedMax ?? ""}`],
            ["style templates",
             PRO_STYLES.has(String(objs.style?.template ?? "")),
             `style=${objs.style?.template ?? ""}`],
            // Not a setting: a click on a shortcut, in this session.
            ["range shortcuts",
             this.shortcutTried,
             `shortcuts=${this.shortcutTried}`],
        ];

        const labels: string[] = [];
        const parts:  string[] = [];
        const touched = new Set<string>();
        for (const [label, activa, firma] of groups) {
            if (!activa) continue;
            labels.push(label);
            touched.add(label);
            parts.push(firma);
        }
        return { labels, signature: parts.join("|"), touched };
    }

    /**
     * Ask Power BI to show its own "feature blocked" banner, which carries the
     * purchase path. Microsoft is explicit that a visual "shouldn't display its
     * own licensing UX", and a banner the user can act on converts; a grey
     * caption in a corner does not.
     */
    /**
     * Lo que se DIBUJA, funcion a funcion.
     *
     * La vista previa NO puede concederse en bloque. `binSizePct` vale 5 por defecto, asi
     * que un `proNow` global daba 20 barras nada mas insertar el visual: Pro gratis, sin
     * marca de agua y sin aviso, porque el usuario no habia pedido nada. La previa solo
     * vale para la funcion que el usuario ha tocado de verdad, que es tambien el momento
     * en que aparecen la marca y el aviso de compra.
     */
    /** Display name of a Pro feature id, in the report's language. */
    private featName(id: string): string {
        switch (id) {
            case "custom bin size":        return this.t("Feat_binSize",   "custom bin size");
            case "outlier filtering":      return this.t("Feat_trim",      "outlier filtering");
            case "a third reference line": return this.t("Feat_ref3",      "a third reference line");
            case "value labels":           return this.t("Feat_labels",    "value labels");
            case "comparison":             return this.t("Feat_cmp",       "comparison");
            case "small multiples":        return this.t("Feat_panels",    "small multiples");
            case "zoom":                   return this.t("Feat_zoom",      "zoom and pan");
            case "annotations":            return this.t("Feat_notes",     "annotations");
            case "ABC zones":              return this.t("Feat_abc",       "ABC zones");
            case "style templates":        return this.t("Feat_styles",    "collection styles");
            case "vital few":              return this.t("Feat_vital",     "vital few by name");
            case "range shortcuts":        return this.t("Feat_shortcuts", "range shortcuts");
            default: return id;
        }
    }

    /** The template that is drawn: a collection style only with Pro or in the preview; otherwise the report's theme. */
    private plantillaEfectiva(dv: DataView): string {
        const t = String(((dv?.metadata?.objects as any)?.style?.template) ?? "report");
        if (!TEMPLATES[t]) return "report";
        return !PRO_STYLES.has(t) || this.previewOf("style templates") ? t : "report";
    }

    /** Background and font of a collection style, on the visual's own container. */
    private aplicarAspecto(): void {
        const look = this.pal()?.isHighContrast ? {} : (STYLE_LOOK[this.tplEfectiva] ?? {});
        this.fuenteEstilo = look.font ?? "";
        this.fondoEstilo = look.bg ?? "#FFFFFF";
        // Fuente del gráfico: la elegida en Ejes, si no la del estilo, si no la de Power BI (con wf_segoe-ui).
        this.container.style("background", look.grad ?? look.bg ?? null).style("font-family", fontStack(this.settings.chartFont || this.fuenteEstilo));
    }

    private previewOf(feature: string): boolean {
        if (this.isPro) return true;
        if (!this.proPreview) return false;
        return this.attemptedProFeatures().touched.has(feature);
    }

    /**
     * La marca solo aparece cuando hay una funcion Pro realmente puesta. Marcar un
     * Pareto corriente porque el usuario no tiene licencia seria ensuciar un grafico
     * que es correcto y gratuito.
     */
    private updateWatermark(): void {
        if (!this.watermarkEl) return;
        const { labels } = this.attemptedProFeatures();
        const activa = this.proPreview && labels.length > 0;
        const el = this.container.node() as HTMLElement;
        const p = this.pal();
        renderProWatermark(this.watermarkEl, activa ? {
            width: el?.clientWidth || 0, height: el?.clientHeight || 0, title: this.t("UI_ProPreview", "Pro preview"),
            features: labels.map(l => this.featName(l)),
            highContrast: p?.isHighContrast ? { foreground: p.foreground?.value ?? "#FFFFFF", background: p.background?.value ?? "#000000" } : null,
        } : null);
        // Foco de teclado (Accesibilidad): color y grosor; en alto contraste, el color de selección del tema.
        el?.style.setProperty("--pc-focus", p?.isHighContrast ? (p.foregroundSelected?.value ?? "#000000") : this.settings.focusColor);
        el?.style.setProperty("--pc-focus-w", this.settings.focusWidth / this.escala + "px");
    }

    private cancelLicenseIcon(): void {
        if (this.licenseIconTimer !== null) {
            window.clearTimeout(this.licenseIconTimer);
            this.licenseIconTimer = null;
        }
    }

    /**
     * Take the licence notice down again: the licence resolved, or the user
     * removed every Pro setting. Both notifications live for the visual's
     * lifetime until cleared, so leaving one up would tell a paying customer
     * they need to buy what they just bought.
     */
    private clearLicenseNotice(): void {
        this.lastBlockedNotice = "";
        this.cancelLicenseIcon();
        if (!this.licenseIconShown) return;
        this.licenseIconShown = false;
        try {
            (this.host.licenseManager as any)?.clearLicenseNotification?.();
        } catch { /* best-effort */ }
    }

    /**
     * Ask Power BI to show its own licence UX. Microsoft is explicit that a visual
     * "shouldn't display its own licensing UX", so everything here goes through the
     * host.
     *
     * Power BI shows ONE notification at a time and the last one replaces the one
     * before it. Until 1.4.1.0 this called notifyLicenseRequired and then
     * notifyFeatureBlocked in the same update(), so on the first attempt the banner
     * overwrote the Upgrade bar: the user was told to get a licence and left with
     * nothing to click. The order is the whole fix.
     *
     * Sequence, the same one already in production in Calendar, Bullet and Likert:
     * clear what is up, show the banner naming the feature, and ~10 s later raise the
     * persistent Upgrade bar, which is what carries the purchase path.
     */
    private notifyProFeatureBlocked(): void {
        const lm = (this.host as any).licenseManager;
        if (!lm) return;

        if (this.isPro || this.DEV_MODE) { this.clearLicenseNotice(); return; }

        const { labels: wanted, signature } = this.attemptedProFeatures();
        if (wanted.length === 0) { this.clearLicenseNotice(); return; }

        // Licence unreadable, or an environment without licence enforcement:
        // a Pro customer would land here too, so never ask them to buy.
        if (!this.licenseEnvSupported || !this.licenseInfoAvailable) return;

        // Fires on every fresh change to a Pro setting, and only then: update()
        // also runs on resize, selection and data refresh, and the notice has no
        // business reappearing for those.
        if (signature === this.lastBlockedNotice) return;
        this.lastBlockedNotice = signature;
        this.licenseIconShown = true;

        const names = wanted.map(w => this.featName(w));
        const list = names.join(", ");
        const msg = this.proPreview
            ? this.tf("UI_NoticePreview",
                "Pareto Chart Pro: {0} — part of the Pro plan, shown here as a watermarked preview. Reading view shows the free result.", list)
            : this.tf("UI_NoticeBlocked",
                "Pareto Chart Pro: {0} — part of the Pro plan. Get a licence to enable it.", list);

        const show = () => {
            try { lm.notifyFeatureBlocked?.(msg.slice(0, 500)); } catch { /* best-effort */ }
            this.cancelLicenseIcon();
            // The Upgrade bar has to come last, or the banner above replaces it.
            // It is also what covers a trial expiring: the user changed nothing, so
            // the banner would never fire on its own, and the chart silently drops
            // back to 20% bins with no value labels and nothing explaining why.
            this.licenseIconTimer = window.setTimeout(() => {
                this.licenseIconTimer = null;
                if (this.isPro || !this.licenseIconShown) return;
                // const enum: TypeScript inlines this to 0. Referencing the enum
                // object at runtime would give undefined.
                try {
                    lm.notifyLicenseRequired?.(LicenseNotificationType.General);
                } catch { /* best-effort */ }
            }, 10500);
        };

        // clearLicenseNotification may return a promise; showing before it settles
        // would let the clear wipe the banner we just raised.
        let cleared: any;
        try { cleared = lm.clearLicenseNotification?.(); } catch { /* best-effort */ }
        if (cleared && typeof cleared.then === "function") { cleared.then(show, show); }
        else { show(); }
    }

    // ── Build bins ────────────────────────────────────────────────────────────
    /**
     * The small-multiples field arrives as a SECOND CATEGORY column, so each row is
     * one entity × panel combination. Grouping the values by panel instead made
     * Power BI page the data in blocks of 500 rows: a 5,000-customer model drew a
     * Pareto of 500. As a category, the 30,000-row window still applies, and a
     * customer that sits in one region is still one row.
     *
     * Without a licence the panels are folded back into one Pareto per entity, and
     * the comparison measure is ignored: the free result is the plain chart.
     */
    private buildBins(dv: DataView): void {
        const cats   = dv.categorical.categories ?? [];
        const catCol = (cats.find(c => c.source?.roles?.["category"]) ?? cats[0]) as DataViewCategoryColumn;
        const panCol = cats.find(c => c.source?.roles?.["panel"] && c !== catCol) ?? null;
        this.lastCatCol  = catCol;
        this.lastPanCol  = panCol;
        const campo = String(catCol.source?.queryName ?? "");
        if (campo !== this.zoomField) { this.zoomField = campo; this.zoom = [0, 1]; }
        this.panelSource = panCol?.source ?? null;
        const nRows = catCol.values.length;

        const vals    = dv.categorical.values ?? ([] as unknown as powerbi.DataViewValueColumns);
        const roleCol = (role: string): DataViewValueColumn | undefined =>
            vals.find(v => v.source?.roles?.[role]);
        const mCol = roleCol("measure");
        const cCol = roleCol("comparison");
        const tCols = vals.filter(v => v.source?.roles?.["tooltips"]);
        // Formato de la medida, con las cadenas de formato DINÁMICAS (1.6): con general.formatString declarado en
        // capabilities, Power BI manda el formato que decide el DAX en los objetos de cada fila; si no hay, el de la columna.
        const fmtCol = (col: DataViewValueColumn | undefined): string | undefined => {
            if (!col) return undefined;
            const dyn = ((col as any).objects as any[] | undefined)?.find(o => typeof o?.general?.formatString === "string" && o.general.formatString)?.general?.formatString;
            if (dyn) return dyn;
            try { return valueFormatter.getFormatStringByColumn(col.source as any) || col.source?.format; } catch (_) { return col.source?.format; }
        };
        this.measureFormat = fmtCol(mCol);
        const nCol = this.previewOf("annotations") && this.settings.annShow ? roleCol("annotation") : undefined;
        this.measureName   = mCol?.source?.displayName ?? "";
        this.cmpName       = cCol?.source?.displayName ?? "";
        this.cmpFormat     = fmtCol(cCol);

        const usePanels = !!panCol && this.previewOf("small multiples");
        const useCmp    = !!cCol && this.previewOf("comparison");

        const toNum = (v: powerbi.PrimitiveValue): number | null =>
            v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v);
        const meas = mCol ? mCol.values.map(toNum) : new Array(nRows).fill(null);
        const hl   = mCol?.highlights ? mCol.highlights.map(toNum) : null;
        const cmp  = useCmp && cCol ? cCol.values.map(toNum) : null;
        const tips = tCols.map(tc => ({ name: tc.source.displayName, format: tc.source.format, values: tc.values.map(toNum) }));

        // Notes (1.10), by row. A row folded into another (an entity under several panels, with no licence to split them)
        // leaves its note there when that one has none.
        this.noteOf = new Map<number, string>();
        if (nCol) {
            const primera = new Map<string, number>();
            for (let i = 0; i < nRows; i++) {
                let f = i;
                if (panCol && !usePanels) {
                    const key = String(catCol.values[i]);
                    f = primera.get(key) ?? i;
                    primera.set(key, f);
                }
                const x = nCol.values[i];
                const texto = x === null || x === undefined ? ""
                    : (typeof x === "string" ? x : this.fmtValue(x as any, nCol.source?.format) || String(x)).replace(/\s+/g, " ").trim();
                if (texto && !this.noteOf.has(f)) this.noteOf.set(f, texto.length > 240 ? texto.slice(0, 239) + "…" : texto);
            }
        }

        // Rows of each Pareto. With panels: one list per panel value. Without: one
        // list, and an entity that appears under several panels is summed into its
        // first row, so it is ranked once with its total.
        const inputs: PanelInput[] = [];
        if (usePanels && panCol) {
            const byPanel = new Map<string, number[]>();
            const firstVal = new Map<string, powerbi.PrimitiveValue>();
            for (let i = 0; i < nRows; i++) {
                const v = panCol.values[i];
                const k = v === null || v === undefined ? "\u0000" : (v instanceof Date ? String(v.getTime()) : String(v));
                let arr = byPanel.get(k);
                if (!arr) { arr = []; byPanel.set(k, arr); firstVal.set(k, v); }
                arr.push(i);
            }
            const keys = Array.from(byPanel.keys()).sort((a, b) => {
                const va = firstVal.get(a), vb = firstVal.get(b);
                if (typeof va === "number" && typeof vb === "number") return va - vb;
                if (va instanceof Date && vb instanceof Date) return va.getTime() - vb.getTime();
                return String(va ?? "").localeCompare(String(vb ?? ""), this.host.locale);
            });
            for (const k of keys) {
                const rows = byPanel.get(k)!;
                const pick = <T>(arr: (T | null)[] | null): (T | null)[] | null => {
                    if (!arr) return null;
                    const out: (T | null)[] = new Array(nRows).fill(null);
                    for (const i of rows) out[i] = arr[i];
                    return out;
                };
                const v = firstVal.get(k) ?? null;
                inputs.push({
                    title: this.panelTitle(v),
                    value: v,
                    measure: pick(meas)!,
                    hl:   pick(hl),
                    cmp:  pick(cmp),
                    tips: tips.map(t => ({ name: t.name, format: t.format, values: pick(t.values)! })),
                });
            }
        } else if (panCol) {
            const first = new Map<string, number>();
            const fold = <T extends number>(arr: (T | null)[] | null): (number | null)[] | null => {
                if (!arr) return null;
                const out: (number | null)[] = new Array(nRows).fill(null);
                for (let i = 0; i < nRows; i++) {
                    const key = String(catCol.values[i]);
                    let f = first.get(key);
                    if (f === undefined) { f = i; first.set(key, i); }
                    const x = arr[i];
                    if (x !== null && x !== undefined) out[f] = (out[f] ?? 0) + x;
                }
                return out;
            };
            inputs.push({
                title: "", value: null,
                measure: fold(meas)!, hl: fold(hl), cmp: fold(cmp),
                tips: tips.map(t => ({ name: t.name, format: t.format, values: fold(t.values)! })),
            });
        } else {
            inputs.push({ title: "", value: null, measure: meas, hl, cmp, tips });
        }

        // Conditional formatting: Power BI resolves the fx rule per category and
        // hands the result back on categories[0].objects[i]. Read it defensively —
        // with no rule applied the whole chain is undefined.
        const catObjects = (catCol as any)?.objects as powerbi.DataViewObjects[] | undefined;

        // Un color plano elegido en el swatch se persiste bajo el selector wildcard de
        // barColor, asi que aterriza aqui y no en metadata.objects. Power BI solo entrega
        // objects para parte de las categorias cuando el modelo es grande, de modo que
        // resolverlo bin a bin pintaba unas pocas barras con el color elegido y dejaba el
        // resto en el azul por defecto. Medido con 500.000 entidades: 4 barras de 20.
        //
        // Un unico color distinto = constante del usuario, y vale para TODAS las barras.
        // Varios = hay una regla fx gobernando, y entonces si manda el color por bin.
        this.uniformBarColor = null;
        if (catObjects?.length) {
            const distintos = new Set<string>();
            for (const o of catObjects) {
                const c = (o?.["pareto"]?.["barColor"] as powerbi.Fill)?.solid?.color;
                if (typeof c === "string" && c.length > 0) { distintos.add(c); }
                if (distintos.size > 1) { break; }
            }
            if (distintos.size === 1) { this.uniformBarColor = distintos.values().next().value; }
        }

        this.panels = [];
        inputs.forEach(inp => {
            const p = this.binPanel(inp, this.panels.length, catObjects);
            if (p) this.panels.push(p);
        });
        this.bins = ([] as BinDatum[]).concat(...this.panels.map(p => p.bins));
    }

    /** An entity's value as a bar label, with the model's format for dates and numbers. */
    private entityName(row: number): string {
        const v = this.lastCatCol?.values[row];
        if (v === null || v === undefined || v === "") return this.t("UI_Blank", "(Blank)");
        if (v instanceof Date || typeof v === "number") return this.fmtValue(v as any, this.lastCatCol?.source?.format) || String(v);
        return String(v);
    }

    /** The panel's value as a title: the model's format for dates and numbers. */
    private panelTitle(v: powerbi.PrimitiveValue | undefined | null): string {
        if (v === null || v === undefined || v === "") return this.t("UI_Blank", "(Blank)");
        const fmt = this.panelSource?.format;
        if (v instanceof Date || typeof v === "number") return this.fmtValue(v as any, fmt) || String(v);
        return String(v);
    }

    /**
     * Rank, trim and bin one panel. The comparison measure is ranked on its own over
     * the same entity population and cut at the same positions, so bin k compares
     * "the top k-th slice then" with "the top k-th slice now", whoever is in it.
     */
    private binPanel(inp: PanelInput, panelIdx: number,
                     catObjects: powerbi.DataViewObjects[] | undefined): PanelDatum | null {
        const s = this.settings;
        const hasHL = inp.hl != null;

        // An entity belongs to this panel when either period has a value for it. A
        // customer lost since last year has no current value and still counts: it is
        // part of the comparison population, at the bottom of the current ranking.
        const rows: { value: number; cmp: number; index: number; hlValue: number | null }[] = [];
        for (let i = 0; i < inp.measure.length; i++) {
            const v = inp.measure[i];
            const c = inp.cmp ? inp.cmp[i] : null;
            if (v === null && c === null) continue;
            rows.push({
                value:   Math.max(0, v ?? 0),
                cmp:     Math.max(0, c ?? 0),
                hlValue: hasHL ? inp.hl![i] : null,
                index:   i,
            });
        }
        const n = rows.length;
        if (n === 0) return null;

        rows.sort((a, b) => b.value - a.value);

        let skipTop = 0, skipBottom = 0;
        if (this.previewOf("outlier filtering")) {
            skipTop    = Math.max(0, Math.floor(n * Math.min(s.trimUpper, 99) / 100));
            skipBottom = Math.max(0, Math.floor(n * Math.min(s.trimLower, 99) / 100));
        }
        const trimmedRows = rows.slice(skipTop, n - skipBottom || n);
        const tn = trimmedRows.length;
        if (tn === 0) return null;

        const total = trimmedRows.reduce((acc, r) => acc + r.value, 0);
        if (total === 0) return null;

        const target = this.summaryTarget();
        const needFor = (sortedDesc: number[], sum: number): number => {
            let acc = 0;
            for (let j = 0; j < sortedDesc.length; j++) {
                acc += sortedDesc[j];
                if (acc >= sum * target / 100 - 1e-9) return j + 1;
            }
            return sortedDesc.length;
        };
        const sortedVals = trimmedRows.map(r => r.value);
        const need = needFor(sortedVals, total);

        const binSizePct = this.previewOf("custom bin size")
            ? Math.min(20, Math.max(1, s.binSizePct))
            : FREE_BIN_SIZE_PCT;
        const requestedNBins = Math.ceil(100 / binSizePct);
        // Zoom (1.10): only a stretch of the ranking is drawn, with its own bars. Every share, the cumulative line, the
        // sentence and the ABC cuts stay those of the whole.
        const [z0, z1] = this.zoomRanks(tn);
        const zn = z1 - z0, zoomed = zn < tn;
        const named = zn <= ENTITY_BARS_MAX;

        // 1.7: a head of entities by name, the rest by rank. Top 15 is free; "vital few" (Pro) names every entity up to
        // the threshold, capped, and without the licence falls back to the top 15.
        let head = 0;
        if (!named && s.namedBars !== "bins") {
            const vital = s.namedBars === "vitalFew" && this.previewOf("vital few");
            const cap = Math.min(50, Math.max(10, Math.round(s.namedMax || 40)));
            head = vital && need > z0 ? Math.min(need - z0, cap) : FREE_NAMED;
            head = Math.max(1, Math.min(head, zn - 1));
        }
        const hybrid = head > 0;

        const starts: number[] = [];
        if (named) {
            for (let k = 0; k <= zn; k++) starts.push(k);
        } else if (hybrid) {
            for (let k = 0; k < head; k++) starts.push(k);
            const tail = zn - head, nt = Math.min(TAIL_BINS, tail);
            const base = Math.floor(tail / nt), rem = tail % nt;
            let c = head;
            for (let k = 0; k < nt; k++) { starts.push(c); c += base + (k < rem ? 1 : 0); }
            starts.push(zn);
        } else {
            const nb = Math.min(requestedNBins, zn);
            const baseEntities = Math.floor(zn / nb), remainder = zn % nb;
            let curr = 0;
            for (let k = 0; k < nb; k++) { starts.push(curr); curr += baseEntities + (k < remainder ? 1 : 0); }
            starts.push(zn);
        }
        for (let k = 0; k < starts.length; k++) starts[k] += z0;
        const nBins = starts.length - 1;
        // Entity by entity in the comparison too: a named bar must hold the SAME entity in both periods.
        const entityAligned = named || hybrid;

        // ABC zones, exact like the summary: A reaches the first cut of the total,
        // B the second. Cut points are clamped so B can never end before A.
        let abcA: number | null = null, abcAB: number | null = null;
        const cutOf = (pct: number): number => {
            let acc = 0;
            for (let j = 0; j < sortedVals.length; j++) {
                acc += sortedVals[j];
                if (acc >= total * pct / 100 - 1e-9) return j + 1;
            }
            return sortedVals.length;
        };
        const cutPctA = Math.min(99, Math.max(1, s.abcA));
        const cutA  = cutOf(cutPctA);
        const cutAB = Math.max(cutA, cutOf(Math.min(99.9, Math.max(cutPctA, s.abcB))));
        if (s.abcShow && this.previewOf("ABC zones")) {
            abcA  = cutA;
            abcAB = cutAB;
        }
        let cmpNeed: number | null = null;

        // Comparison. With bins: its own ranking, the same trim and the same cut
        // points — "the top 20% then" against "the top 20% now", whoever is in them.
        // With named bars it has to be the SAME entity: a bar labelled "Retail" with
        // last year's number one behind it (maybe HoReCa) would be a false reading.
        let cmpBinValues: number[] | null = null, cmpBefore = 0;
        let cmpTotal = 0;
        if (inp.cmp) {
            const ranked = rows.map(r => r.cmp).sort((a, b) => b - a).slice(skipTop, n - skipBottom || n);
            cmpTotal = ranked.reduce((a, v) => a + v, 0);
            if (cmpTotal > 0) {
                cmpNeed = needFor(ranked, cmpTotal);
                cmpBinValues = [];
                const source = entityAligned ? trimmedRows.map(r => r.cmp) : ranked;
                if (entityAligned) cmpTotal = source.reduce((a, v) => a + v, 0);
                for (let k = 0; k < nBins; k++) {
                    let sum = 0;
                    for (let j = starts[k]; j < starts[k + 1]; j++) sum += source[j];
                    cmpBinValues.push(sum);
                }
                for (let j = 0; j < z0; j++) cmpBefore += source[j];
                if (cmpTotal <= 0) cmpBinValues = null;
            }
        }

        // Ranks in the comparison period, entity by entity (same trim as the comparison above).
        let prevRankOf: Map<number, number> | null = null;
        let leftVital: string[] | null = null;
        if (cmpBinValues && entityAligned) {
            const cmpSorted = rows.filter(r => r.cmp > 0).sort((a, b) => b.cmp - a.cmp);
            prevRankOf = new Map(cmpSorted.map((r, i) => [r.index, i + 1] as [number, number]));
            const tieAt = (vals: number[], k: number) => k > 0 && k < vals.length && vals[k - 1] === vals[k];
            const cmpVals = cmpSorted.map(r => r.cmp);
            if (cmpNeed != null && !tieAt(sortedVals, need) && !tieAt(cmpVals, cmpNeed)) {
                const now = new Set(trimmedRows.slice(0, need).map(r => r.index));
                leftVital = cmpSorted.slice(0, cmpNeed).filter(r => !now.has(r.index)).map(r => this.entityName(r.index));
            }
        }

        const ruleColorAt = (rowIndex: number): string | null => {
            const c = (catObjects?.[rowIndex]?.["pareto"]?.["barColor"] as powerbi.Fill)?.solid?.color;
            return typeof c === "string" && c.length > 0 ? c : null;
        };

        let before = 0;
        for (let k = 0; k < z0; k++) before += sortedVals[k];
        const cumBefore = 100 * before / total;
        let cumPct = cumBefore, cmpCum = cmpTotal > 0 ? 100 * cmpBefore / cmpTotal : 0;
        const stepPct = 100 / nBins;
        const bins: BinDatum[] = [];
        for (let k = 0; k < nBins; k++) {
            const b = trimmedRows.slice(starts[k], starts[k + 1]);
            if (!b.length) continue;
            const binStart = k * stepPct;
            const binEnd   = Math.min((k + 1) * stepPct, 100);
            const binValue = b.reduce((acc, r) => acc + r.value, 0);
            const pctShare = (binValue / total) * 100;
            cumPct += pctShare;

            let cmpShare: number | null = null, cmpCumNow: number | null = null, cmpValue: number | null = null;
            if (cmpBinValues) {
                cmpValue = cmpBinValues[k];
                cmpShare = (cmpValue / cmpTotal) * 100;
                cmpCum  += cmpShare;
                cmpCumNow = cmpCum;
            }

            const hlSum = hasHL ? b.reduce((acc, r) => acc + Math.max(0, r.hlValue ?? 0), 0) : 0;
            const highlighted = hasHL && hlSum > 0;
            const hlShare = hasHL ? (hlSum / total) * 100 : null;

            const customTooltips: TooltipSummaryItem[] = inp.tips.map(tip => {
                const sum = b.reduce((acc, r) => acc + (tip.values[r.index] ?? 0), 0);
                return { displayName: tip.name, value: this.fmtValue(sum, tip.format) };
            });

            const notes: { name: string; text: string }[] = [];
            let nNotes = 0;
            if (this.noteOf.size) for (const r of b) {
                const text = this.noteOf.get(r.index);
                if (!text) continue;
                if (notes.length < 5) notes.push({ name: this.entityName(r.index), text });
                nNotes++;
            }

            // Rows are sorted descending, so b[0] is the bin's top-ranked
            // entity. Its rule color represents the bin; fall back to the
            // first entity in the bin that resolves to one.
            let ruleColor: string | null = null;
            for (const r of b) {
                ruleColor = ruleColorAt(r.index);
                if (ruleColor) break;
            }

            const isNamed = named || (hybrid && k < head);
            const label = isNamed
                ? this.entityName(b[0].index)
                : hybrid || zoomed
                    ? `#${this.int(starts[k] + 1)}–${this.int(starts[k + 1])}`
                    : `${Math.round(binStart)}–${Math.round(binEnd)}%`;
            bins.push({
                // Names can repeat (two customers called the same); the key cannot.
                key:     isNamed ? `${panelIdx}|#${String(this.lastCatCol?.values[b[0].index])}` : `${panelIdx}|${label}`,
                label,
                panel:   panelIdx,
                named:   isNamed,
                avgDiv:  hybrid && !isNamed ? b.length : 1,
                prevRank: isNamed && prevRankOf ? (prevRankOf.get(b[0].index) ?? 0) : null,
                rank:    starts[k] + 1,
                pctShare,
                cumPct,
                value:   binValue,
                indices: b.map(r => r.index),
                nEntities: b.length,
                highlighted,
                hlShare,
                customTooltips,
                notes,
                nNotes,
                ruleColor,
                cmpShare,
                cmpCum:  cmpCumNow,
                cmpValue,
            });
        }

        return {
            title: inp.title,
            value: inp.value,
            bins,
            nEntities: tn,
            hasCmp: cmpBinValues !== null,
            target,
            need,
            cmpNeed,
            leftVital,
            abcA,
            abcAB,
            order: trimmedRows.map(r => r.index),
            orderVals: sortedVals,
            total,
            cutA,
            cutAB,
            z0,
            z1,
            cumBefore,
        };
    }

    /** Toggle a bin's selection. Shared by pointer and keyboard so both behave
     *  identically. `additive` mirrors Ctrl/Cmd-click. A selection lives inside one
     *  panel: an entity filter AND a panel filter cannot express "bin 1 of plant A
     *  plus bin 3 of plant B" without selecting more than was clicked. */
    private toggleBinSelection(b: BinDatum, additive: boolean): void {
        if (!this.canInteract) return;

        const otherPanel = Array.from(this.selectedBins).some(k => !k.startsWith(`${b.panel}|`));
        if (additive && !otherPanel) {
            if (this.selectedBins.has(b.key)) this.selectedBins.delete(b.key);
            else                              this.selectedBins.add(b.key);
        } else if (this.selectedBins.size === 1 && this.selectedBins.has(b.key)) {
            this.selectedBins.clear();
        } else {
            this.selectedBins.clear();
            this.selectedBins.add(b.key);
        }

        if (this.selectedBins.size === 0) {
            this.clearBinFilter();
            this.selectionManager.clear().then(() => { this.applyOpacity([]); this.syncAria(); });
            return;
        }

        const chosen = this.bins.filter(bin => this.selectedBins.has(bin.key));

        // Refuse rather than filter partially.
        const entityCount = chosen.reduce((acc, x) => acc + x.nEntities, 0);
        if (entityCount > MAX_FILTER_VALUES) {
            this.selectedBins.clear();
            this.oversizedSelection = entityCount;
            this.applyOpacity();
            this.syncAria();
            this.renderOversizedNotice();
            return;
        }
        this.oversizedSelection = 0;

        // Preferred path: an exact filter over every entity in the bins, no cap.
        const filter = this.buildBinFilter(chosen);
        if (filter) {
            this.askedRange = null;
            this.setOwnFilter(filter);
            this.applyOpacity([]);
            this.syncAria();
            return;
        }

        // Fallback: no usable filter target (drilldown level, unusual model
        // shape). Selection IDs still work, capped at MAX_SEL_IDS_PER_BIN.
        const allIds = chosen.reduce(
            (acc, bin) => acc.concat(this.binSelIds(bin)), [] as ISelectionId[]);
        this.selectionManager.select(allIds, false)
            .then((ids: ISelectionId[]) => { this.applyOpacity(ids); this.syncAria(); });
    }

    /** "table.column" of a column, or null for hierarchy levels and other shapes. */
    private columnTarget(src: powerbi.DataViewMetadataColumn | null | undefined): { table: string; column: string } | null {
        // Require exactly one dot. "table.column" is a usable target; a hierarchy
        // level arrives as "table.hierarchy.level", and splitting that on the
        // first dot would build a target for a column that does not exist —
        // a wrong filter rather than no filter. Anything else falls back.
        const parts = (src?.queryName ?? "").split(".");
        if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
        return { table: parts[0], column: parts[1] };
    }

    /**
     * Rebuild the bin selection from whatever filter Power BI currently has.
     *
     * The visual's selection lives in memory, but a bookmark restores a *filter*.
     * Coming back to a bookmark that had bin 1 selected, the filter returns and the
     * report filters correctly while selectedBins is still empty from wherever the
     * user had been — so no bar is marked. Reading the selection back out of the
     * filter is what keeps the chart honest about what is filtered.
     *
     * Returns false when the filter exists but its values cannot be read, so the
     * caller can leave the current selection alone rather than wrongly clearing it.
     */
    private restoreSelectionFromFilter(options: VisualUpdateOptions, filterActive: boolean): boolean {
        const filters = (options as any).jsonFilters as any[] | undefined;
        if (!filters || !filters.length) {
            // No readable filter. Only clear when nothing says one is applied —
            // otherwise this would wipe the selection on the very update our own
            // click caused, which is the double-click bug all over again.
            if (filterActive) return false;
            this.selectedBins.clear();
            return true;
        }

        const cat = this.lastCatCol;
        if (!cat) return false;
        const catTarget   = this.columnTarget(cat.source);
        const panelTarget = this.columnTarget(this.panelSource);

        const values = new Set<string>();
        let panelValues: Set<string> | null = null;
        for (const f of filters) {
            const vs = (f as any)?.values;
            if (!Array.isArray(vs)) continue;
            const col = (f as any)?.target?.column;
            if (panelTarget && col === panelTarget.column && (!catTarget || col !== catTarget.column)) {
                panelValues = panelValues ?? new Set<string>();
                for (const v of vs) panelValues.add(String(v));
            } else {
                for (const v of vs) values.add(String(v));
            }
        }
        if (!values.size) return false;   // a filter we cannot read — do not clear

        this.selectedBins.clear();
        for (const b of this.bins) {
            // A bin cannot be fully contained in a smaller value set.
            if (!b.indices.length || b.nEntities > values.size) continue;
            const pv = this.panels[b.panel]?.value;
            if (panelValues && pv !== null && pv !== undefined && !panelValues.has(String(pv))) continue;
            let all = true;
            for (const i of b.indices) {
                if (!values.has(String(cat.values[i]))) { all = false; break; }
            }
            if (all) this.selectedBins.add(b.key);
        }
        return true;
    }

    /** Keep aria-selected in step with the visual selection state. */
    private syncAria(): void {
        this.svg.selectAll<SVGRectElement, BinDatum>(".bar")
            .attr("aria-selected", b => (this.selectedBins.has(b.key) ? "true" : "false"));
    }

    /** style/visual.less is not emitted into the .pbiviz by pbiviz, so any CSS the
     *  visual actually needs has to be injected at runtime. */
    private injectStyles(): void {
        const ID  = "pareto-chart-pro-styles";
        const doc = (this.container.node() as HTMLElement).ownerDocument ?? document;
        if (doc.getElementById(ID)) return;
        const st = doc.createElement("style");
        st.id = ID;
        st.textContent = [
            ".pareto-visual .bar:focus{outline:none}",
            ".pareto-visual .bar:focus-visible{outline:none;stroke:var(--pc-focus,#000);stroke-width:var(--pc-focus-w,3px);",
            "paint-order:stroke;filter:drop-shadow(0 0 0 2px #fff)}",
            "@media (forced-colors: active){",
            ".pareto-visual .bar:focus-visible{stroke:Highlight;stroke-width:3px}}",
        ].join("");
        (doc.head ?? (this.container.node() as HTMLElement)).appendChild(st);
    }

    /** Power BI can disable all interaction (e.g. in some embed scenarios).
     *  Not present in the powerbi-visuals-api 5.x types, hence the cast. */
    private get canInteract(): boolean {
        if (this.formatMode) return false;
        // hostCapabilities es donde la API 5.x lo pone; host.allowInteractions era el sitio antiguo.
        const h: any = this.host;
        return (h?.hostCapabilities?.allowInteractions ?? h?.allowInteractions) !== false;
    }

    /**
     * Paleta efectiva (1.8): la de Power BI, o alto contraste forzado desde Accesibilidad ("On", negro sobre blanco)
     * cuando Windows no lo tiene puesto. Todo el visual lee los colores de alto contraste de aquí.
     */
    private pal(): any {
        const p: any = this.host.colorPalette;
        if (p?.isHighContrast || this.settings?.hcMode !== "on") return p;
        return Object.assign(Object.create(p), {
            isHighContrast: true, foreground: { value: "#000000" }, background: { value: "#FFFFFF" },
            foregroundSelected: { value: "#000000" }, foregroundNeutralSecondary: { value: "#000000" },
            backgroundLight: { value: "#FFFFFF" }, backgroundDark: { value: "#FFFFFF" }, hyperlink: { value: "#000000" },
        });
    }

    /** Texto propio de tamaño fijo (avisos, deslizador): también encoge con el visual, nunca bajo el mínimo. */
    private fz(px: number): number { return Math.max((this.settings?.minText ?? 8) * this.escala, px * this.escala); }
    /** Lo mismo para lo que se dibuja dentro de `lienzo`, que ya se reduce entero. */
    private fl(px: number): number { return Math.max(this.settings?.minText ?? 8, px); }

    /** Fuente de un texto: la suya, si no la del gráfico (Ejes), si no la del estilo, si no la de Power BI. */
    private fuente(propia: string): string { return fontStack(propia || this.settings?.chartFont || this.fuenteEstilo); }

    // ── Resolve color (high contrast aware) ───────────────────────────────────
    private resolveColor(userColor: string, hcColor: string, isHighContrast: boolean): string {
        return isHighContrast ? hcColor : userColor;
    }

    // ── Render chart ──────────────────────────────────────────────────────────
    /**
     * One panel, or a grid of them. Every panel shares the left axis, so a bar of
     * the same height means the same share in every panel; the cumulative axis is
     * 0–100% by definition everywhere.
     */
    private renderChart(viewport: powerbi.IViewport, isTruncated = false): void {
        const s  = this.settings;
        const VW = viewport.width / this.escala, VH = viewport.height / this.escala;   // tamaño lógico: lo reduce `lienzo`
        if (VW <= 0 || VH <= 0 || !this.panels.length || !this.bins.length) return;

        // ── High contrast support ──────────────────────────────────────────────
        const palette     = this.pal();
        const isHC        = palette.isHighContrast === true;
        const hcFg        = isHC ? (palette.foreground?.value        ?? "#FFFFFF") : "";
        const hcBg        = isHC ? (palette.background?.value        ?? "#000000") : "";
        const hcFgNeutral = isHC ? (palette.foregroundNeutralSecondary?.value ?? "#808080") : "";

        let barColor  = this.resolveColor(s.barColor,  hcFg,        isHC);
        let lineColor = this.resolveColor(s.lineColor, hcFg,        isHC);
        let axisColor = this.resolveColor(s.axisColor, hcFg,        isHC);
        let gridColor = this.resolveColor(s.gridColor, hcFgNeutral, isHC);
        let dotColor  = lineColor;
        let cmpBar    = this.resolveColor(s.cmpBarColor,  hcFgNeutral, isHC);
        let cmpLine   = this.resolveColor(s.cmpLineColor, hcFgNeutral, isHC);

        if (s.ibcsMode && !isHC) {
            barColor  = "#404040"; // IBCS Neutral Charcoal
            lineColor = "#262626"; // IBCS Solid Dark Line
            dotColor  = "#262626";
            axisColor = "#000000"; // IBCS Black Axis Typography & Lines
            gridColor = "#E5E5E5";
            cmpBar    = "#A6A6A6"; // IBCS previous period: outlined grey
            cmpLine   = "#A6A6A6";
        }
        const ctx: RenderCtx = { isHC, hcFg, hcBg, hcFgNeutral, barColor, lineColor, axisColor, gridColor, dotColor, cmpBar, cmpLine };

        this.lienzo.style("width", `${VW}px`).style("height", `${VH}px`).style("transform", this.escala < 1 ? `scale(${this.escala})` : null);
        this.svg.attr("width", VW).attr("height", VH);

        const multi = this.panels.length > 1 || (this.panels[0].value !== null && this.panels[0].value !== undefined);
        const n = this.panels.length;
        // Range bar (1.7): one Pareto, a column the filter can target, and the last level when drilling.
        // Not with the small-multiples field bound, licensed or not: one bar over several rankings would lie.
        const dRoles = (this.lastDataView?.metadata as any)?.dataRoles;
        const drillable = !dRoles?.isDrillDisabled
            && ((dRoles?.drillableRoles?.["category"] ?? []) as number[]).indexOf(2 /* DrillType.Down */) >= 0;
        this.rangeAllowedNow = s.rangeShow && !multi && !this.hasPanelField && !drillable
            && !!this.columnTarget(this.lastCatCol?.source);
        const legFs   = Math.max(7, s.legFontSize);
        const legendH = s.legShow && VH >= 150 && VW >= 220 ? legFs + 12 : 0;
        const legTop  = s.legPos !== "bottom";
        const noticeH = (isTruncated ? 16 : 0) + (legTop ? legendH : 0);
        let cols = 1;
        if (multi) {
            cols = s.smColumns >= 1
                ? Math.min(n, Math.round(s.smColumns))
                // Aim for cells about 1.6 times wider than tall: a Pareto reads left
                // to right and a tall narrow cell squeezes its bins.
                : Math.max(1, Math.min(n, Math.round(Math.sqrt(n * (VW / Math.max(1, VH - noticeH)) / 1.6))));
        }
        const rows   = Math.ceil(n / cols);
        const gap    = multi ? Math.max(0, Math.min(60, s.smGap)) : 0;
        // With a border or a background the panel is a box: 6 px of air around its title and chart.
        const boxed  = multi && (s.smBorder || !!s.smBackground);
        const pad    = boxed ? 6 : 0;
        const titleH = multi ? s.smTitleSize + 8 + pad : 0;
        const cellW  = (VW - gap * (cols - 1)) / cols;
        const cellH  = (VH - noticeH - (legTop ? 0 : legendH) - gap * (rows - 1)) / rows;

        // Shared left axis. Headroom for value labels and change pills on top of
        // the tallest bar, so neither is clipped at the top.
        const showCmpBars = this.panels.some(p => p.hasCmp) && s.cmpShowBars;
        const maxShare = d3.max(this.bins, b => Math.max(b.pctShare / b.avgDiv, showCmpBars && b.cmpShare != null ? b.cmpShare / b.avgDiv : 0)) ?? 100;
        const pillsOn  = s.cmpShowPills && this.panels.some(p => p.hasCmp);
        const labelsOn = s.showLabels && this.previewOf("value labels");
        const headroom = 1.18 + (pillsOn ? 0.14 : 0) + (labelsOn && pillsOn ? 0.06 : 0);
        const yMax = Math.max(maxShare * headroom, 5);

        this.plots = [];
        this.zoomW = this.zoomOn && VW >= 220 ? 16 + this.fl(11) * (this.zoom[0] <= 0 && this.zoom[1] >= 1 ? 5 : 19) : 0;
        this.panels.forEach((p, pi) => {
            const cx = (pi % cols) * (cellW + gap);
            const cy = noticeH + Math.floor(pi / cols) * (cellH + gap);
            const pg = this.svg.append("g").classed("panel", true)
                .attr("transform", `translate(${cx},${cy})`);
            if (boxed) {
                // The whole cell, title and axis titles included.
                pg.append("rect").classed("sm-box", true)
                    .attr("x", 0.5).attr("y", 0.5).attr("width", Math.max(0, cellW - 1)).attr("height", Math.max(0, cellH - 1))
                    .attr("rx", 2)
                    .attr("fill", isHC ? "none" : (s.smBackground || "none"))
                    .attr("stroke", s.smBorder ? (isHC ? hcFg : s.smBorderColor) : "none")
                    .style("pointer-events", "none");
            }
            if (multi) {
                const centro = s.smTitleAlign === "center";
                const title = pg.append("text")
                    .attr("x", centro ? cellW / 2 : pad).attr("y", s.smTitleSize + pad)
                    .attr("text-anchor", centro ? "middle" : "start")
                    // tipografia: px (readSettings ya pasó a px los pt del panel)
                    .style("font-size", s.smTitleSize + "px")
                    .style("font-family", fontStack(s.smTitleFont || s.chartFont || this.fuenteEstilo))
                    .style("font-weight", s.smTitleBold ? "600" : "400")
                    .style("fill", isHC ? hcFg : s.smTitleColor)
                    .text(p.title);
                this.fitText(title.node(), cellW - 2 * pad);
            }
            const body = pg.append("g").attr("transform", `translate(${pad},${titleH})`);
            this.drawPanel(body, p, cellW - 2 * pad, cellH - titleH - pad, yMax, ctx, cx + pad, cy + titleH);
        });

        this.renderZoomBar(VW, noticeH, ctx);
        this.wireBars();
        // Keyboard on a handle: the re-render destroyed it, so the focus goes back to the new one.
        if (this.rangeFocus && this.restoreFocusAfterRender) {
            this.restoreFocusAfterRender = false;
            (this.container.select(`.pc-handle-${this.rangeFocus}`).node() as HTMLElement | null)?.focus();
        }
        if (legendH > 0) this.drawLegend(VW, legTop ? (isTruncated ? 16 : 0) : VH - legendH, legFs, ctx);

        // Truncation notice (Desktop only, when ≥30k rows)
        if (isTruncated) {
            const shown = this.int(this.truncatedAt);
            this.svg.append("text")
                .attr("x", 4).attr("y", 12)
                .attr("text-anchor", "start")
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", this.fl(10) + "px").style("fill", isHC ? hcFgNeutral : "#E8A020")
                .text(this.isDesktop
                    ? this.tf("UI_TruncDesktop", "⚠ Partial data: {0} rows. Power BI Desktop cannot load more — publish to the Service for the full dataset.", shown)
                    : this.tf("UI_TruncService", "⚠ Partial data: {0} rows. Power BI's 100 MB data limit was reached — reduce bound tooltip measures or narrow the filter.", shown));
        }
    }

    /** Shorten an SVG text with an ellipsis until it fits. */
    private fitText(node: SVGTextElement | null, maxW: number): void {
        if (!node || maxW <= 0 || typeof node.getComputedTextLength !== "function") return;
        let txt = node.textContent ?? "";
        if (node.getComputedTextLength() <= maxW) return;
        while (txt.length > 1 && node.getComputedTextLength() > maxW) {
            txt = txt.slice(0, -2);
            node.textContent = txt + "…";
        }
    }

    /** Threshold of the summary: reference line 1 when on, else the threshold colour, else 80%. */
    private summaryTarget(): number {
        const s = this.settings;
        return Math.min(99, Math.max(1, s.showRef1 ? s.ref1Value : (s.thShow ? s.thValue : 80)));
    }

    /**
     * The one sentence a reader wants from a Pareto: how many entities make the
     * threshold share. Counted entity by entity, so it is exact at any bin size —
     * with 20% bins the bars alone can only say "between 20% and 40%".
     *
     * With a comparison, the same count in the other period: fewer entities
     * needed means more concentration.
     */
    private summaryText(p: PanelDatum): string {
        const share = (k: number) => (100 * k) / Math.max(1, p.nEntities);
        let text = this.tf("UI_Summary", "{0} of {1} entities ({2}) make {3} of the total",
            this.int(p.need), this.int(p.nEntities), this.pct(share(p.need), 1), this.pct(p.target, 0));
        if (p.hasCmp && p.cmpNeed != null) {
            // Two counts, no pp: here fewer entities means MORE concentration, the
            // opposite sign of the bar pills, and two opposite signs on one chart mislead.
            text += this.tf("UI_SummaryCmp", " · comparison: {0} entities ({1})",
                this.int(p.cmpNeed), this.pct(share(p.cmpNeed), 1));
            if (p.leftVital && p.leftVital.length) {
                text += this.tf("UI_SummaryLeft", " · {0} no longer among them", this.int(p.leftVital.length));
            }
        }
        return text;
    }

    /** "▲3", "▼2", "new" or "" for a named bar with a comparison. */
    private rankMark(b: BinDatum): string {
        if (b.prevRank == null) return "";
        if (b.prevRank === 0) return this.t("UI_RankNew", "new");
        const d = b.prevRank - b.rank;
        return d > 0 ? "▲" + d : d < 0 ? "▼" + (-d) : "";
    }

    /** Tooltip rows for a bin: the bin, its value, the comparison, extra measures. */
    private tipItems(b: BinDatum, withCount = true): powerbi.extensibility.VisualTooltipDataItem[] {
        const items: powerbi.extensibility.VisualTooltipDataItem[] = [];
        const p = this.panels[b.panel];
        if (p && p.value !== null && p.value !== undefined) {
            items.push({ displayName: this.t("UI_TipPanel", "Panel"), value: p.title });
        }
        items.push({ displayName: this.t("UI_TipEntities", "Entities"), value: b.label });
        if (withCount) items.push({ displayName: this.t("UI_TipCount", "Count"), value: this.int(b.nEntities) });
        items.push({ displayName: this.t("UI_TipValue", "Value"), value: this.fmtValue(b.value, this.measureFormat) });
        items.push({ displayName: this.t("UI_TipShare", "% of total value"), value: this.pct(b.pctShare, 2) });
        if (b.avgDiv > 1) items.push({ displayName: this.t("UI_TipAvg", "Average per entity (bar height)"), value: this.pct(b.pctShare / b.avgDiv, 2) });
        items.push({ displayName: this.t("UI_TipCum", "Cumulative"), value: this.pct(b.cumPct, 2) });
        if (b.hlShare !== null) {
            items.push({ displayName: this.t("UI_TipHl", "Highlighted share"), value: this.pct(b.hlShare, 2) });
        }
        if (b.cmpShare != null && b.cmpCum != null && b.cmpValue != null) {
            items.push({ displayName: this.t("UI_TipCmpValue", "Comparison value"), value: this.fmtValue(b.cmpValue, this.cmpFormat ?? this.measureFormat) });
            items.push({ displayName: this.t("UI_TipCmpShare", "Comparison share"), value: this.pct(b.cmpShare, 2) });
            items.push({ displayName: this.t("UI_TipChange", "Change in share"), value: this.pp(b.pctShare - b.cmpShare) });
            items.push({ displayName: this.t("UI_TipCmpCum", "Comparison cumulative"), value: this.pct(b.cmpCum, 2) });
            if (b.prevRank != null) {
                items.push({ displayName: this.t("UI_TipRank", "Rank"), value: b.prevRank === 0
                    ? this.tf("UI_TipRankNew", "#{0} (new: no value in the comparison period)", this.int(b.rank))
                    : this.tf("UI_TipRankWas", "#{0} (was #{1})", this.int(b.rank), this.int(b.prevRank)) });
            }
        }
        const extra: powerbi.extensibility.VisualTooltipDataItem[] = b.notes.map(n => ({
            displayName: this.t("UI_TipNote", "Note"), value: b.named ? n.text : `${n.name}: ${n.text}` }));
        if (b.nNotes > b.notes.length) extra.push({ displayName: "", value: this.tf("UI_NoteMore", "+{0} more", this.int(b.nNotes - b.notes.length)) });
        if (this.zoomOn && b.nEntities > 1) extra.push({ displayName: this.t("UI_TipOpen", "Double-click"), value: this.tf("UI_TipOpenWhat", "see the {0} inside", this.int(b.nEntities)) });
        return items.concat(b.customTooltips || [], extra);
    }

    private showTip(event: MouseEvent, b: BinDatum, move = false): void {
        const args = {
            dataItems: this.tipItems(b),
            identities: b.indices.length && this.lastCatCol ? this.binSelIds(b, 1) : [],
            coordinates: [event.clientX, event.clientY],
            isTouchEvent: false,
        };
        if (move) this.host.tooltipService?.move(args);
        else      this.host.tooltipService?.show(args);
    }

    private drawPanel(
        g: d3.Selection<SVGGElement, unknown, null, undefined>,
        p: PanelDatum, VW: number, VH: number, yMax: number, ctx: RenderCtx, ox = 0, oy = 0
    ): void {
        const s = this.settings;
        const bins = p.bins;
        if (!bins.length) return;
        // ── Adaptive layout ────────────────────────────────────────────────────
        // A fixed margin spends most of a small dashboard tile on chrome. Scale the
        // chrome with the viewport and drop whatever no longer earns its space.
        const compact = VW < 360 || VH < 240;
        const tiny    = VW < 240 || VH < 170;

        const fs = tiny    ? Math.max(s.minText, s.axisFontSize - 3)
                 : compact ? Math.max(s.minText, s.axisFontSize - 2)
                 : s.axisFontSize;

        const showXLabel    = s.showXLabel && !compact;
        const showYLabel    = s.showYLabel && !compact;
        // The cumulative line, its dots and the reference lines live on the 0–100%
        // scale. Without the right axis they were read against the left one and
        // looked wrong: a 52% first bar with its cumulative dot at "42%".
        const showRightAxis = true;
        const showSummary   = s.sumShow && VH >= 120 && VW >= 200;
        const sumFs         = compact ? Math.max(s.minText, s.sumFontSize - 2) : s.sumFontSize;
        const summaryH      = showSummary ? sumFs + 10 : 0;

        const mTop = (tiny ? 10 : compact ? 16 : MARGIN.top) + summaryH;
        // Margins were drawn for 12 px axis text (9 pt). A larger one (chosen, or held by the minimum text size while the
        // chart shrinks) gets the room it needs, instead of running off the edge.
        const masFs = Math.max(0, fs - 12);
        const baseBottom0 = (tiny ? 26 : compact ? 40 : 52) + (showXLabel ? 16 + masFs : 0) + Math.round(masFs * 2.2);
        // Range bar (1.7), under the axis title. Not in a small tile (~220×160), nor when it would leave the bars
        // less than 70 px. The rotated tick labels reach further down with long names: the bar goes below them.
        let rangeOn = this.rangeAllowedNow && VW >= 220 && VH >= 160;
        // Without interactions (an embed that forbids them) only a range in force is worth the space: it can still be
        // out of date, and that has to be said. In format mode the bar stays, to be picked on the canvas.
        if (rangeOn && !this.canInteract && !this.formatMode && !this.readRange(p)) rangeOn = false;
        let baseBottom = baseBottom0;
        if (rangeOn) {
            const longest = Math.min(16, d3.max(bins, b => b.label.length + (this.rankMark(b) ? 3 : 0)) ?? 0);
            baseBottom = Math.max(baseBottom0, Math.ceil(longest * fs * 0.55 * 0.643 + fs + 10) + (showXLabel ? 18 : 2));
        }
        // The shortcuts show to whoever can use them, and to an author without a licence as part of the Pro preview.
        // A reader without a licence gets the free bar alone.
        let shortcutsOn = rangeOn && s.rangeShortcuts && VW >= 380 && VH >= 260 && this.canInteract && (this.isPro || this.proPreview);
        let rangeBandH = rangeOn ? 34 + (shortcutsOn ? 24 : 0) : 0;
        // The shortcuts go before the bar: below 110 px of bars they cost more chart than they give.
        if (shortcutsOn && VH - mTop - baseBottom - rangeBandH < 110) { shortcutsOn = false; rangeBandH = 34; }
        if (rangeOn && VH - mTop - baseBottom - rangeBandH < 70) {
            rangeOn = false; shortcutsOn = false; baseBottom = baseBottom0; rangeBandH = 0;
        }

        const M = {
            top:    mTop,
            right:  Math.max(tiny ? 30 : compact ? 36 : MARGIN.right, Math.ceil(10 + fs * 2.6)),   // "100%" entero
            bottom: baseBottom + rangeBandH,
            left:   (tiny ? 28 + Math.max(0, fs - 9) : compact ? 38 : 48) + Math.round(masFs * 2.4) + (showYLabel ? 16 + masFs : 0),
        };

        const W  = VW - M.left - M.right;
        const H  = VH - M.top  - M.bottom;
        if (W <= 0 || H <= 0) return;

        const { isHC, hcFg, hcBg, barColor, lineColor, axisColor, gridColor, dotColor, cmpBar, cmpLine } = ctx;

        if (showSummary) {
            const st = g.append("text").classed("pareto-summary", true)
                .attr("x", 0).attr("y", sumFs)
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", sumFs + "px")
                .style("font-family", this.fuente(s.sumFont))
                .style("fill", isHC ? hcFg : s.sumColor)
                .text(this.summaryText(p));
            this.fitText(st.node(), VW - (this.panels.length > 1 ? 0 : this.zoomW));
            // Who left the vital few, on hover (the sentence only counts them).
            if (p.leftVital && p.leftVital.length) {
                const lista = p.leftVital.slice(0, 20).join(", ") + (p.leftVital.length > 20 ? ", …" : "");
                st.append("title").text(this.tf("UI_LeftTitle", "No longer among the vital few: {0}", lista));
            }
        }

        const hasHL    = bins.some(b => b.hlShare !== null);
        const padding  = Math.max(0.05, Math.min(0.4, s.barGap / 100));

        const gp = g.append("g")
            .attr("transform", `translate(${M.left},${M.top})`);
        this.plots.push({ p, x: ox + M.left, y: oy + M.top, w: W, h: H });

        // Scales
        const xScale = d3.scaleBand()
            .domain(bins.map(b => b.key))
            .range([0, W])
            .padding(padding);

        const yL = d3.scaleLinear()
            .domain([0, yMax])
            .range([H, 0]).nice();
        const yR = d3.scaleLinear().domain([0, 100]).range([H, 0]);

        // As many ticks as fit one above the other: in a low tile six of them overlapped.
        const nTicks = Math.max(2, Math.min(6, Math.floor(H / (fs * 2.4))));

        // Grid lines
        gp.selectAll(".grid-line")
            .data(yL.ticks(nTicks))
            .enter().append("line")
            .classed("grid-line", true)
            .attr("x1", 0).attr("x2", W)
            .attr("y1", d => yL(d)).attr("y2", d => yL(d))
            .attr("stroke", gridColor)
            .attr("stroke-width", isHC ? 1 : 0.5);

        // ABC zones (Pro): shaded behind everything, split at the exact entity where
        // the cumulative crosses each cut. The entity axis runs evenly from 0 to W, so
        // a fraction of entities maps straight to a position.
        if (p.abcA !== null && p.abcAB !== null && p.nEntities > 0) {
            const xZ = (r: number) => W * Math.max(0, Math.min(1, (r - p.z0) / (p.z1 - p.z0)));
            const xA = xZ(p.abcA);
            const xB = xZ(p.abcAB);
            const zones = [
                { cls: "A", x0: 0,  x1: xA, n: p.abcA,                color: s.abcAColor },
                { cls: "B", x0: xA, x1: xB, n: p.abcAB - p.abcA,      color: s.abcBColor },
                { cls: "C", x0: xB, x1: W,  n: p.nEntities - p.abcAB, color: s.abcCColor },
            ].filter(z => z.x1 - z.x0 > 0.5);
            const zg = gp.append("g").classed("abc-zones", true).style("pointer-events", "none");
            zg.selectAll("rect").data(zones).enter().append("rect")
                .attr("x", z => z.x0).attr("y", 0)
                .attr("width", z => z.x1 - z.x0).attr("height", H)
                .attr("fill", z => isHC ? "none" : z.color)
                .attr("fill-opacity", Math.max(0, Math.min(100, s.abcZoneOpacity)) / 100)
                .attr("stroke", isHC ? hcFg : "none")
                .attr("stroke-dasharray", isHC ? "3,3" : null);
            if (s.abcLabels) {
                const lfs = Math.max(s.minText, s.abcLabelSize);   // sin suelo fijo de 7 px: el del panel
                const bgOp = isHC ? 1 : Math.max(0, Math.min(100, s.abcLabelBgOpacity)) / 100;
                const bg = isHC ? hcBg : (s.abcLabelBg || "#FFFFFF");
                const etiquetas = zg.selectAll("g.abc-label").data(zones.filter(z => z.x1 - z.x0 > lfs * 3.4)).enter()
                    .append("g").classed("abc-label", true);
                const textos = etiquetas.append("text")
                    .attr("x", z => z.x0 + 4 + 3).attr("y", lfs + 3)
                    // tipografia: px (readSettings ya pasó a px los pt del panel)
                    .style("font-size", lfs + "px").style("font-family", this.fuente(s.abcFont)).style("font-weight", "700")
                    .style("fill", z => isHC ? hcFg : (s.abcLabelColor || z.color))
                    // Without a background, a halo of the page colour: the cumulative line crosses zone C up there.
                    .style("paint-order", "stroke").style("stroke", bgOp > 0 ? "none" : bg)
                    .style("stroke-width", "3px").style("stroke-linejoin", "round")
                    .text(z => (z.x1 - z.x0 > lfs * 11)
                        ? this.tf("UI_AbcLabel", "{0} · {1} of entities", z.cls, this.pct(100 * z.n / p.nEntities, 1))
                        : z.cls);
                // Background behind each label (as in Bubble & Scatter), sized to its text.
                if (bgOp > 0) {
                    textos.each(function () {
                        const t = this as SVGTextElement;
                        let bb: DOMRect | null = null;
                        try { bb = t.getBBox(); } catch { bb = null; }
                        if (!bb || !bb.width) return;
                        d3.select(t.parentNode as SVGGElement).insert("rect", "text")
                            .attr("x", bb.x - 3).attr("y", bb.y - 1.5).attr("width", bb.width + 6).attr("height", bb.height + 3)
                            .attr("rx", 3).attr("fill", bg).attr("fill-opacity", bgOp)
                            .attr("stroke", isHC ? hcFg : "none");
                    });
                }
            }
        }

        // Axes
        const xAxis = gp.append("g").classed("axis", true)
            .attr("transform", `translate(0,${H})`)
            .call(d3.axisBottom(xScale).tickFormat(k => {
                const b = bins.find(x => x.key === k);
                const lab = b?.label ?? "";
                const mark = b ? this.rankMark(b) : "";
                const max = mark ? 13 : 16;
                return (lab.length > max ? lab.slice(0, max - 1) + "…" : lab) + (mark ? " " + mark : "");
            }));
        // Thin the tick labels when the bands get too narrow to read them.
        const bandPx   = xScale.step();   // band + gap: the space one label owns
        const everyNth = Math.max(1, Math.ceil((fs * 2.6) / Math.max(1, bandPx)));
        xAxis.selectAll("text")
            .attr("transform", "rotate(-40)")
            .style("text-anchor", "end")
            // tipografia: px (readSettings ya pasó a px los pt del panel)
            .style("font-size", fs + "px")
            .style("fill", axisColor)
            .style("display", (_d, i) => (i % everyNth === 0 ? null : "none"));
        xAxis.selectAll("line, path").style("stroke", axisColor);

        const yAxisL = gp.append("g").classed("axis", true)
            .call(d3.axisLeft(yL).ticks(nTicks).tickFormat(d => this.pct(Number(d), 0)));
        // tipografia: px (readSettings ya pasó a px los pt del panel)
        yAxisL.selectAll("text").style("fill", axisColor).style("font-size", fs + "px");
        yAxisL.selectAll("line, path").style("stroke", axisColor);

        if (showRightAxis) {
            const yAxisR = gp.append("g").classed("axis", true)
                .attr("transform", `translate(${W},0)`)
                .call(d3.axisRight(yR).ticks(Math.min(nTicks, tiny ? 2 : compact ? 3 : 5)).tickFormat(d => this.pct(Number(d), 0)));
            // tipografia: px (readSettings ya pasó a px los pt del panel)
            yAxisR.selectAll("text").style("fill", axisColor).style("font-size", fs + "px");
            yAxisR.selectAll("line, path").style("stroke", axisColor);
        }

        // d3 writes font-family="sans-serif" on each axis: the tick labels ignored the chart's font (and Power BI's).
        gp.selectAll(".axis").attr("font-family", null);

        // Axis labels
        if (showYLabel) {
            gp.append("text")
                .attr("transform", `rotate(-90)`)
                .attr("x", -H / 2).attr("y", -(M.left - 14 - masFs))
                .attr("text-anchor", "middle")
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", fs + "px").style("fill", axisColor)
                .text(this.t("UI_AxisY", "% of total value"));
        }
        if (showXLabel) {
            gp.append("text")
                .attr("x", W / 2).attr("y", H + baseBottom - 10)
                .attr("text-anchor", "middle")
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", fs + "px").style("fill", axisColor)
                .text(bins[0]?.named || p.z1 - p.z0 < p.nEntities
                    ? (this.lastCatCol?.source?.displayName ?? "")
                    : this.t("UI_AxisX", "% of entities (best → worst)"));
        }

        // ── Bar fill resolution ────────────────────────────────────────────────
        // Precedence, highest first:
        //   1. high contrast   — meaning may not be encoded in fill
        //   2. IBCS-style monochrome — neutral palette inspired by IBCS notation
        //   3. threshold colors — explicit opt-in, applies to every bar
        //   4. a single colour across every category — a constant the user picked
        //   5. fx rule color   — resolved per bin from its top-ranked entity
        //   6. the constant Bar color from metadata.objects
        const crossingIdx = s.thShow && p.cumBefore < s.thValue
            ? bins.findIndex(b => b.cumPct >= Math.min(100, Math.max(0, s.thValue)))
            : -1;

        const binFill = (b: BinDatum, i: number): string => {
            if (isHC) return barColor;
            if (s.ibcsMode) return barColor;
            if (s.thShow) {
                if (s.thHighlightCrossing && i === crossingIdx) return s.thCrossingColor;
                if (p.cumBefore >= s.thValue) return s.thBeyondColor;   // zoom past the crossing
                if (crossingIdx === -1) return s.thWithinColor;
                return i <= crossingIdx ? s.thWithinColor : s.thBeyondColor;
            }
            // La constante del usuario va antes que el color por bin: si solo hay un
            // color en los objects, no hay regla que respetar y pintarlo bin a bin
            // dejaria fuera las categorias sin objects entregados.
            if (this.uniformBarColor) return this.uniformBarColor;
            return b.ruleColor ?? barColor;
        };

        // Comparison bars sit behind and to the left of the current ones, the IBCS
        // way of drawing a previous period: the eye reads the pair, not two charts.
        const cmpBars = p.hasCmp && s.cmpShowBars;
        const band    = xScale.bandwidth();
        const curW    = cmpBars ? band * 0.78 : band;
        const curX    = (b: BinDatum) => xScale(b.key) + (cmpBars ? band - curW : 0);
        // Drawn heights (see avgDiv): the true shares stay in the data, the line and the tooltip.
        const hS = (b: BinDatum) => b.pctShare / b.avgDiv;
        const hC = (b: BinDatum) => (b.cmpShare as number) / b.avgDiv;
        const barTop  = (b: BinDatum) => yL(Math.max(hS(b), cmpBars && b.cmpShare != null ? hC(b) : 0));

        if (cmpBars) {
            gp.selectAll(".cmp-bar")
                .data(bins.filter(b => b.cmpShare != null))
                .enter().append("rect")
                .classed("cmp-bar", true)
                .attr("x",      b => xScale(b.key))
                .attr("y",      b => yL(hC(b)))
                .attr("width",  curW)
                .attr("height", b => Math.max(0, H - yL(hC(b))))
                .attr("fill",   s.ibcsMode && !isHC ? "#FFFFFF" : cmpBar)
                .attr("fill-opacity", s.ibcsMode || isHC ? 1 : 0.35)
                .attr("stroke", cmpBar)
                .attr("stroke-width", isHC ? 2 : 1)
                .style("pointer-events", "none");
        }

        // A knockout under each current bar where it overlaps the comparison bar:
        // the current bar is translucent (Bar opacity), and the grey showing through
        // split every bar into two blues.
        if (cmpBars) {
            gp.selectAll(".bar-knockout")
                .data(bins)
                .enter().append("rect")
                .classed("bar-knockout", true)
                .attr("x",      b => curX(b))
                .attr("y",      b => yL(hS(b)))
                .attr("width",  curW)
                .attr("height", b => Math.max(0, H - yL(hS(b))))
                .attr("fill",   isHC ? hcBg : "#FFFFFF")
                .style("pointer-events", "none");
        }

        // Bars
        const bw = s.borderWidth > 0 ? s.borderWidth : 0;
        const borderStroke = this.resolveColor(s.borderColor, hcFg, isHC);

        gp.selectAll(".bar")
            .data(bins)
            .enter().append("rect")
            .classed("bar", true)
            .attr("x",      b => curX(b))
            .attr("y",      b => yL(hS(b)))
            .attr("width",  curW)
            .attr("height", b => Math.max(0, H - yL(hS(b))))
            .attr("fill",   (b, i) => binFill(b, i))
            // The rank ranges after the names, lighter: an average, not one entity.
            .attr("opacity", b => (hasHL ? s.barOpacity * 0.3 : s.barOpacity) * (b.avgDiv > 1 && !isHC ? 0.55 : 1))
            .attr("stroke",       (bw > 0 || isHC) ? borderStroke : "none")
            .attr("stroke-width", isHC ? 2 : bw)
            .style("cursor", "pointer");

        // Highlight from another visual: the part of each bar that belongs to the
        // highlighted entities, opaque, over the dimmed full bar.
        if (hasHL) {
            gp.selectAll(".bar-hl")
                .data(bins.filter(b => (b.hlShare ?? 0) > 0))
                .enter().append("rect")
                .classed("bar-hl", true)
                .attr("x",      b => curX(b))
                .attr("y",      b => yL((b.hlShare as number) / b.avgDiv))
                .attr("width",  curW)
                .attr("height", b => Math.max(0, H - yL((b.hlShare as number) / b.avgDiv)))
                .attr("fill",   (b, i) => binFill(b, bins.indexOf(b)))
                .attr("opacity", s.barOpacity)
                .style("pointer-events", "none");
        }

        // Value labels (Pro)
        let labelH = 0, pillH = 0;
        // Solo si caben en su barra: en un mosaico estrecho se pisaban ("3.5%3.5%…"). El dato sigue en el tooltip.
        // Accesibilidad (1.8): el tamaño mínimo manda también sobre el ajuste al ancho de la barra.
        const lfsPrev = Math.max(s.minText, Math.min(s.labelFontSize, curW * 0.4));
        const caben   = bins.every(b => (s.showPercent ? this.pct(b.pctShare, 1) : this.formatter("0.0").format(b.pctShare)).length * lfsPrev * 0.58 <= curW + 2);
        if (s.showLabels && this.previewOf("value labels") && caben) {
            const labelColor = this.resolveColor(s.labelColor, hcFg, isHC);
            const lfs = lfsPrev;
            labelH = lfs + 2;
            gp.selectAll(".bar-label")
                .data(bins)
                .enter().append("text")
                .classed("bar-label", true)
                .attr("x", b => curX(b) + curW / 2)
                .attr("y", b => barTop(b) - 4)
                .attr("text-anchor", "middle")
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", lfs + "px")
                .style("font-family", this.fuente(s.labelFont))
                .style("fill", labelColor)
                .text(b => (b.avgDiv > 1 ? "ø " : "") + (s.showPercent ? this.pct(hS(b), 1) : this.formatter("0.0").format(hS(b))));
        }

        // Change pills (Pro): the change in each bar's share, in percentage points.
        // pp, not %: going from a 20% share to 23% is +3 pp, while "+3%" would read
        // as a 3% relative growth. Hidden when they do not fit the bars at all.
        if (p.hasCmp && s.cmpShowPills) {
            const texts = bins.map(b => b.cmpShare != null ? this.pp(b.pctShare - b.cmpShare) : "");
            const longest = d3.max(texts, x => x.length) ?? 0;
            // 1.9: su propio tamaño (antes el de los ejes − 1) como MÁXIMO: si no cabe en la barra, encoge hasta caber, y
            // solo se omite si ni con el mínimo de Accesibilidad entra (al estrenar el tamaño propio, 9 pt no cabía en
            // barras estrechas y las píldoras desaparecían; Tino, 01-12-2026).
            const cabePfs = longest > 0 ? (xScale.step() + 2 - 8) / (longest * 0.58) : s.cmpPillSize;
            const pfs = Math.max(s.minText, Math.min(s.cmpPillSize, cabePfs));
            const pillW = longest * pfs * 0.58 + 8;
            if (pillW <= xScale.step() + 2) {
                pillH = pfs + 8;
                const pill = gp.selectAll(".cmp-pill")
                    .data(bins.map((b, i) => ({ b, txt: texts[i] })).filter(d => d.txt))
                    .enter().append("g").classed("cmp-pill", true)
                    .attr("transform", d =>
                        `translate(${xScale(d.b.key) + band / 2},${barTop(d.b) - 4 - labelH - (pfs + 4) / 2})`)
                    .style("pointer-events", "none");
                const deltaOf = (b: BinDatum) => b.pctShare - (b.cmpShare as number);
                pill.append("rect")
                    .attr("x", -pillW / 2).attr("y", -(pfs + 4) / 2)
                    .attr("width", pillW).attr("height", pfs + 4)
                    .attr("rx", (pfs + 4) / 2)
                    .attr("fill", d => isHC ? hcBg : (deltaOf(d.b) >= 0.05 ? s.cmpUpColor : deltaOf(d.b) <= -0.05 ? s.cmpDownColor : "#8C8C8C"))
                    .attr("stroke", isHC ? hcFg : "none");
                pill.append("text")
                    .attr("text-anchor", "middle").attr("dy", "0.35em")
                    // tipografia: px (readSettings ya pasó a px los pt del panel)
                    .style("font-size", pfs + "px").style("font-family", this.fuente(s.cmpPillFont)).style("font-weight", s.cmpPillBold ? "600" : "400")
                    .style("fill", isHC ? hcFg : "#FFFFFF")
                    .text(d => d.txt);
            }
        }

        // Cumulative line
        const centre = (b: BinDatum) => xScale(b.key) + band / 2;
        const lineGen = d3.line<BinDatum>()
            .x(b => centre(b))
            .y(b => yR(b.cumPct))
            .curve(d3.curveMonotoneX);

        // Comparison cumulative line, dashed, under the current one.
        if (p.hasCmp && s.cmpShowLine) {
            const cmpGen = d3.line<BinDatum>()
                .defined(b => b.cmpCum != null)
                .x(b => centre(b))
                .y(b => yR(b.cmpCum as number))
                .curve(d3.curveMonotoneX);
            gp.append("path")
                .datum(bins)
                .classed("cmp-line", true)
                .attr("fill", "none")
                .attr("stroke", cmpLine)
                .attr("stroke-width", isHC ? Math.max(s.lineWidth, 2) : Math.max(1, s.lineWidth - 0.5))
                .attr("stroke-dasharray", "5,4")
                .attr("d", cmpGen)
                .style("pointer-events", "none");
        }

        gp.append("path").classed("cum-line", true)
            .datum(bins)
            .attr("fill", "none")
            .attr("stroke", lineColor)
            .attr("stroke-width", isHC ? Math.max(s.lineWidth, 2) : s.lineWidth)
            .attr("d", lineGen);

        if (s.showDots) {
            gp.selectAll(".cum-dot")
                .data(bins)
                .enter().append("circle")
                .attr("cx", b => centre(b))
                .attr("cy", b => yR(b.cumPct))
                // El punto no puede ser más ancho que su barra: en un mosaico pequeño tapaba la curva.
                .attr("r", Math.max(1.5, Math.min(isHC ? Math.max(s.dotRadius, 5) : s.dotRadius, curW * 0.3)))
                .attr("fill", dotColor)
                .attr("stroke", isHC ? hcBg : "#fff")
                .attr("stroke-width", 1.5)
                .style("cursor", "crosshair")
                .on("mouseover", (event: MouseEvent, b: BinDatum) => this.showTip(event, b))
                .on("mousemove", (event: MouseEvent, b: BinDatum) => this.showTip(event, b, true))
                .on("mouseout", () =>
                    this.host.tooltipService?.hide({ immediately: false, isTouchEvent: false })
                );
        }

        // Reference lines
        const refLines = [
            { show: s.showRef1, value: s.ref1Value, color: s.ref1Color, label: s.ref1Label, width: s.ref1Width },
            { show: s.showRef2, value: s.ref2Value, color: s.ref2Color, label: s.ref2Label, width: s.ref2Width },
            { show: s.showRef3 && this.previewOf("a third reference line"), value: s.ref3Value, color: s.ref3Color, label: s.ref3Label, width: s.ref3Width },
        ];

        // Etiquetas: su tamaño (1.9), reducido como los ejes en un panel pequeño (fs/axisFontSize), nunca bajo el mínimo.
        const refFs = Math.max(s.minText, s.refFontSize * (s.axisFontSize > 0 ? fs / s.axisFontSize : 1));
        refLines.forEach(ref => {
            if (!ref.show || ref.value <= 0 || ref.value >= 100) return;

            const refColor = this.resolveColor(ref.color, hcFg, isHC);
            const yH = yR(ref.value);

            this.drawDashedLine(gp, 0, W, yH, yH, refColor, ref.width);   // 1.9: grosor del panel (antes fijo 1,5)

            // Inside the plot, at the right end and just above the line. At x = -4 it
            // sat on top of the left axis tick labels and neither could be read.
            gp.append("text")
                .classed("ref-label", true)
                .attr("x", W - 4).attr("y", yH - 4)
                .attr("text-anchor", "end")
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", refFs + "px").style("font-family", this.fuente(s.refFont)).style("font-weight", s.refBold ? "600" : "400").style("fill", refColor)
                .style("paint-order", "stroke").style("stroke", isHC ? hcBg : this.fondoEstilo)   // halo del fondo del estilo (blanco sobre Boardroom/Aurora era una mancha)
                .style("stroke-width", "3px").style("stroke-linejoin", "round")
                .text(ref.label || this.pct(ref.value, 0));

            const crossBin = p.cumBefore < ref.value ? bins.find(b => b.cumPct >= ref.value) : undefined;   // fuera del tramo ampliado no se marca
            if (crossBin) {
                const xV = centre(crossBin);
                this.drawDashedLine(gp, xV, xV, 0, H, refColor, ref.width, true);

                gp.append("text")
                    .attr("x", xV).attr("y", -4)
                    .attr("text-anchor", "middle")
                    // tipografia: px (readSettings ya pasó a px los pt del panel)
                    .style("font-size", refFs + "px").style("font-family", this.fuente(s.refFont)).style("font-weight", s.refBold ? "600" : "400").style("fill", refColor)
                    .text(crossBin.label);
            }
        });

        // Las pastillas de cambio y las etiquetas ABC, encima de todo: la curva, sus puntos y las líneas
        // de referencia (que cruzan en vertical justo por la barra donde se alcanza el valor) las tapaban.
        const gpNodo = gp.node() as SVGGElement;
        gp.selectAll<SVGElement, unknown>(".cmp-pill, .abc-label").each(function () { gpNodo.appendChild(this); });

        this.drawNotes(gp, bins, W, H, ctx, b => ({ x: centre(b), y: barTop(b) - labelH - pillH, x0: xScale(b.key) ?? 0, x1: (xScale(b.key) ?? 0) + band }),
            b => yR(b.cumPct), refLines.filter(r => r.show && r.value > 0 && r.value < 100).map(r => yR(r.value)), refFs);

        if (rangeOn) this.drawRange(gp, p, bins, xScale, W, H, H + baseBottom + 4, shortcutsOn, ctx, fs, ox + M.left, oy + M.top);

        // The Free tier upsell caption used to live here. Removed: Microsoft is
        // explicit that a visual "shouldn't display its own licensing UX, instead
        // use one of Power BI supported predefined notifications". The Pro
        // settings now carry "(Pro)" in the format pane and reaching for one
        // raises the platform's own banner, which — unlike a grey caption in a
        // corner — the user can actually act on.
    }

    /**
     * Notes (1.10, Pro): the text of the Annotation field, written in the free space over its bar and tied to it with a
     * line. The best ranked bars go first, up to the maximum of the card. One that finds no free space (or is over the
     * maximum) leaves only its dot; its text is in the tooltip and in the bar's description.
     */
    private drawNotes(
        gp: d3.Selection<SVGGElement, unknown, null, undefined>, bins: BinDatum[], W: number, H: number, ctx: RenderCtx,
        bar: (b: BinDatum) => { x: number; y: number; x0: number; x1: number }, lineY: (b: BinDatum) => number, refs: number[], refFs: number
    ): void {
        const con = bins.filter(b => b.nNotes > 0);
        if (!con.length) return;
        const s = this.settings, fs = s.annSize, lh = Math.round(fs * 1.25), padX = 6, padY = 4;
        const ink = ctx.isHC ? ctx.hcFg : s.annColor, line = ctx.isHC ? ctx.hcFg : s.annLine, bg = ctx.isHC ? ctx.hcBg : s.annBg;
        const g = gp.append("g").classed("pc-notes", true).style("pointer-events", "none").attr("aria-hidden", "true");

        const regla = g.append("text").style("font-size", fs + "px").style("font-family", this.fuente(s.annFont)).style("visibility", "hidden");
        const mide = (t: string): number => {
            const n = regla.text(t).node() as SVGTextElement;
            return (typeof n.getComputedTextLength === "function" && n.getComputedTextLength()) || t.length * fs * 0.55;
        };
        const ancho = Math.min(W * 0.4, Math.max(W * 0.22, fs * 11));
        const partir = (t: string): string[] => {
            const out: string[] = [];
            let act = "";
            for (const w of t.split(" ")) {
                const p = act ? act + " " + w : w;
                if (!act || mide(p) <= ancho) act = p; else { out.push(act); act = w; }
            }
            if (act) out.push(act);
            const r = out.slice(0, 3);
            if (out.length > 3) r[2] += "…";
            // A single word wider than the note (or the ellipsis): shortened letter by letter.
            return r.map(l => { let x = l; while (x.length > 2 && mide(x) > ancho) x = x.replace(/…$/, "").slice(0, -1) + "…"; return x; });
        };

        type Caja = { x: number; y: number; w: number; h: number };
        const pisa = (a: Caja, b: Caja, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
        const hilo = (x: number, y: number, f: [number, number]): Caja => ({ x: Math.min(x, f[0]) - 1, y: Math.min(y, f[1]), w: Math.abs(x - f[0]) + 2, h: Math.abs(y - f[1]) });
        const barras: Caja[] = bins.map(b => { const r = bar(b); return { x: r.x0, y: r.y, w: r.x1 - r.x0, h: H - r.y }; });
        const curva: [number, number][] = [];
        bins.forEach((b, i) => {
            const x = bar(b).x, y = lineY(b);
            if (i) { const [px, py] = [bar(bins[i - 1]).x, lineY(bins[i - 1])]; for (let k = 1; k < 8; k++) curva.push([px + (x - px) * k / 8, py + (y - py) * k / 8]); }
            curva.push([x, y]);
        });
        const puestas: Caja[] = refs.map(y => ({ x: W - refFs * 4, y: y - 4 - refFs, w: refFs * 4, h: refFs + 4 }));   // las etiquetas de referencia
        gp.selectAll<SVGGElement, unknown>(".abc-label").each(function () {
            try { const bb = this.getBBox(); if (bb.width) puestas.push({ x: bb.x, y: bb.y, w: bb.width, h: bb.height }); } catch { /* sin medida */ }
        });

        let escritas = 0;
        for (const b of con) {
            const r = bar(b), ay = Math.max(4, r.y - 5);
            let mejor: Caja | null = null, fin: [number, number] = [0, 0], coste = Infinity, lineas: string[] = [];
            if (escritas < s.annMax) {
                const n0 = b.notes[0];
                lineas = partir((b.named ? n0.text : `${n0.name}: ${n0.text}`) + (b.nNotes > 1 ? ` (+${this.int(b.nNotes - 1)})` : ""));
                const w = Math.max(...lineas.map(mide)) + 2 * padX, h = lineas.length * lh + 2 * padY;
                for (const dx of [-w / 2, -14, -w * 0.25, -w * 0.75, 14 - w, 10, 34, -w - 10, r.x1 - r.x + 10]) {
                    const x = Math.max(0, Math.min(W - w, r.x + dx));
                    // Above its bar or, when there is no room there (the tallest one), to its right at the same height.
                    for (let y = ay + 8; y >= -2; y -= 4) {
                        const c: Caja = { x, y, w, h }, encima = y + h <= ay - 8;
                        if (!encima && x < r.x1 + 5) continue;
                        if (barras.some(o => pisa(c, o)) || puestas.some(o => pisa(c, o, 4))) continue;
                        // Nor may its line run behind another note.
                        const f: [number, number] = encima ? [Math.max(x + 4, Math.min(x + w - 4, r.x)), y + h] : [x, Math.max(y + 4, Math.min(y + h - 4, ay))];
                        if (puestas.some(o => pisa(hilo(r.x, ay, f), o))) continue;
                        // Nor may the note hide a stretch of the cumulative line: better only the dot.
                        const tapa = curva.filter(([px, py]) => px > x - 4 && px < x + w + 4 && py > y - 5 && py < y + h + 5).length;
                        if (tapa > 2) continue;
                        let k = (encima ? 0 : 80) + tapa * 120 + Math.abs(ay - y - h) + Math.abs(x + w / 2 - r.x) * 0.5;
                        k += refs.filter(q => q > y - 2 && q < y + h + 2).length * 40;
                        if (k < coste) { coste = k; mejor = c; fin = f; }
                    }
                }
            }
            if (mejor) {
                const c = mejor;
                const ng = g.append("g").classed("pc-note", true);
                ng.append("line").attr("x1", r.x).attr("y1", ay).attr("x2", fin[0]).attr("y2", fin[1]).attr("stroke", line).attr("stroke-width", 1);
                ng.append("rect").attr("x", c.x).attr("y", c.y).attr("width", c.w).attr("height", c.h).attr("rx", 3)
                    .attr("fill", bg).attr("stroke", line).attr("stroke-width", ctx.isHC ? 2 : 0.75);
                lineas.forEach((l, i) => ng.append("text").attr("x", c.x + padX).attr("y", c.y + padY + lh * i + fs * 0.95)
                    // tipografia: px (readSettings ya pasó a px los pt del panel)
                    .style("font-size", fs + "px").style("font-family", this.fuente(s.annFont)).style("fill", ink).text(l));
                puestas.push(c, hilo(r.x, ay, fin));
                escritas++;
            }
            g.append("circle").classed("pc-note-dot", true).attr("cx", r.x).attr("cy", ay).attr("r", mejor ? 2.5 : 3.5)
                .attr("fill", line).attr("stroke", bg).attr("stroke-width", 1);
        }
        regla.remove();
    }

    /**
     * Pointer, keyboard and ARIA for every bar of every panel, in one pass: the
     * whole chart stays a single Tab stop and the arrows walk the bars panel by
     * panel, in the same order as this.bins.
     */
    private wireBars(): void {
        const barSel = this.svg.selectAll<SVGRectElement, BinDatum>(".bar");
        const total  = this.bins.length;

        barSel
            .on("click", (event: MouseEvent, b: BinDatum) => {
                // En modo formato el clic es para elegir qué formatear: tiene que llegar al ayudante de
                // subselección, que escucha más arriba. Cortarlo aquí dejaba las barras sin formato en el lienzo.
                if (this.formatMode) return;
                event.stopPropagation();
                const multi = event.ctrlKey || event.metaKey;
                if (!this.zoomOn || b.nEntities < 2 || multi) { this.toggleBinSelection(b, multi); return; }
                // With zoom on, a double click opens the bar: wait for it, or the page would be filtered and unfiltered on the way.
                if (this.clicEspera !== null) window.clearTimeout(this.clicEspera);
                this.clicEspera = event.detail > 1 ? null : window.setTimeout(() => { this.clicEspera = null; this.toggleBinSelection(b, false); }, 280);
            })
            .on("mouseover", (event: MouseEvent, b: BinDatum) => this.showTip(event, b))
            .on("mousemove", (event: MouseEvent, b: BinDatum) => this.showTip(event, b, true))
            .on("mouseout", () =>
                this.host.tooltipService?.hide({ immediately: false, isTouchEvent: false })
            );

        // ── Accessibility ──────────────────────────────────────────────────────
        // The chart is a single Tab stop (roving tabindex); arrows move between
        // bins. capabilities.supportsKeyboardFocus is only honest with this here.
        this.svg
            .attr("role", "listbox")
            .attr("aria-multiselectable", "true")
            .attr("aria-label", this.panels.length > 1
                ? this.tf("UI_AriaChartMulti", "Pareto chart, {0} panels, {1} bins of ranked entities, highest contribution first.",
                    String(this.panels.length), String(total))
                : this.tf("UI_AriaChart", "Pareto chart. {0} bins of ranked entities, highest contribution first.", String(total)));

        this.focusedBin = Math.max(0, Math.min(this.focusedBin, total - 1));

        barSel
            .attr("role", "option")
            .attr("tabindex", (_d, i) => (i === this.focusedBin ? 0 : -1))
            .attr("aria-selected", b => (this.selectedBins.has(b.key) ? "true" : "false"))
            .attr("aria-label", b => {
                const p = this.panels[b.panel];
                const inPanel = p.bins.indexOf(b);
                let txt = (this.panels.length > 1 ? `${p.title}. ` : "") +
                    this.tf("UI_AriaBin", "Bin {0} of {1}. Entities {2}. {3} of total value. Cumulative {4}. {5} entities.",
                        String(inPanel + 1), String(p.bins.length), b.label,
                        this.pct(b.pctShare, 1), this.pct(b.cumPct, 1), this.int(b.nEntities));
                if (b.cmpShare != null && b.cmpCum != null) {
                    txt += " " + this.tf("UI_AriaCmp", "Comparison {0}, change {1}.",
                        this.pct(b.cmpShare, 1), this.pp(b.pctShare - b.cmpShare));
                }
                for (const n of b.notes) txt += ` ${this.t("UI_TipNote", "Note")}: ${b.named ? n.text : `${n.name}: ${n.text}`}.`;
                return txt;
            });

        const focusBin = (i: number): void => {
            const clamped = Math.max(0, Math.min(total - 1, i));
            this.focusedBin = clamped;
            barSel.attr("tabindex", (_d, j) => (j === clamped ? 0 : -1));
            (barSel.nodes()[clamped] as SVGRectElement | undefined)?.focus();
        };

        const openMenu = (event: Event, b: BinDatum): void => {
            const rect = (event.currentTarget as SVGRectElement).getBoundingClientRect();
            const selId = b.indices.length === 1 && this.lastCatCol   // varias entidades: menú del visual
                ? (this.binSelIds(b, 1)[0] ?? null)
                : null;
            this.selectionManager.showContextMenu(selId, {
                x: rect.left + rect.width / 2,
                y: rect.top,
            });
        };

        barSel
            .on("keydown", (event: KeyboardEvent, b: BinDatum) => {
                if (!this.canInteract) return;
                const i = this.bins.indexOf(b);
                let handled = true;
                switch (event.key) {
                    case "ArrowRight": case "ArrowDown": focusBin(i + 1); break;
                    case "ArrowLeft":  case "ArrowUp":   focusBin(i - 1); break;
                    case "Home":                         focusBin(0); break;
                    case "End":                          focusBin(total - 1); break;
                    case "Enter": case " ": case "Spacebar":
                        this.toggleBinSelection(b, event.ctrlKey || event.metaKey);
                        break;
                    case "+":
                        this.restoreFocusAfterRender = handled = this.zoomOn && this.openBin(b);
                        if (handled) this.focusedBin = 0;
                        break;
                    case "Escape":
                        this.selectedBins.clear();
                        this.clearBinFilter();
                        this.selectionManager.clear()
                            .then(() => { this.applyOpacity([]); this.syncAria(); });
                        break;
                    case "ContextMenu":  openMenu(event, b); break;
                    case "F10":
                        if (event.shiftKey) openMenu(event, b); else handled = false;
                        break;
                    default: handled = false;
                }
                if (handled) { event.preventDefault(); event.stopPropagation(); }
            })
            // A tooltip that only appears on hover is invisible to keyboard users.
            .on("focus", (event: FocusEvent, b: BinDatum) => {
                const rect = (event.currentTarget as SVGRectElement).getBoundingClientRect();
                this.host.tooltipService?.show({
                    dataItems: this.tipItems(b),
                    identities: b.indices.length && this.lastCatCol ? this.binSelIds(b, 1) : [],
                    coordinates: [rect.left + rect.width / 2, rect.top],
                    isTouchEvent: false,
                });
            })
            .on("blur", () =>
                this.host.tooltipService?.hide({ immediately: false, isTouchEvent: false })
            );

        // A re-render destroys the focused node; put focus back where it was.
        if (this.restoreFocusAfterRender && !this.rangeFocus) {
            this.restoreFocusAfterRender = false;
            (barSel.nodes()[this.focusedBin] as SVGRectElement | undefined)?.focus();
        }
    }

    // ── Range bar (1.7) ───────────────────────────────────────────────────────
    /**
     * The range bar under the axis: two handles over the ranking, in entities by rank, not in values. Free: dragging
     * to the entity, the keyboard and the slider ARIA. Pro: Vital few, A, B, C and Tail in one click, and what the
     * range holds. It is HTML over the chart: the svg is a listbox of bars and a slider inside it would be invalid
     * ARIA. The stretch of bars it covers is lit in the svg. Dragging repaints only this band and that overlay — no
     * update(), so no rendering events; the report is filtered on release.
     */
    private drawRange(
        gp: d3.Selection<SVGGElement, unknown, null, undefined>, p: PanelDatum, bins: BinDatum[],
        xScale: d3.ScaleBand<string>, W: number, H: number, y: number, shortcutsOn: boolean,
        ctx: RenderCtx, fs: number, left: number, top: number
    ): void {
        const tn = p.order.length;
        if (tn < 2 || !bins.length) return;
        const pal: any = this.pal();
        const isHC = ctx.isHC;
        const accent = isHC ? (pal?.foregroundSelected?.value ?? ctx.hcFg) : (this.settings.rangeColor || ctx.lineColor);
        const knob = isHC ? ctx.hcBg : "#FFFFFF";
        const txt = ctx.axisColor;
        const interactive = this.canInteract;
        const read = this.readRange(p);
        const stale = !!read?.stale;
        let active = !!read && !read.stale;
        // With zoom and no range, the handles start at the ends of what is drawn.
        let lo = read ? read.lo : p.z0, hi = read ? read.hi : p.z1;
        // Being dragged or keyed: the band shows what is asked, not what is in force.
        let touched = false;

        // Rank → x, bar by bar: a named bar holds one entity and a rank range thousands, so a handle sits under the
        // bar whose entities it bounds. A boundary r sits between rank r and rank r + 1 (0-based).
        const half = (xScale.step() - xScale.bandwidth()) / 2;
        const E = bins.map(b => (xScale(b.key) ?? 0) - half);
        E.push((xScale(bins[bins.length - 1].key) ?? 0) + xScale.bandwidth() + half);
        const S0 = bins.map(b => b.rank - 1), N = bins.map(b => b.nEntities);
        const xOf = (r: number): number => {
            for (let k = 0; k < bins.length; k++) {
                if (r <= S0[k] + N[k]) return E[k] + (E[k + 1] - E[k]) * Math.max(0, r - S0[k]) / Math.max(1, N[k]);
            }
            return E[bins.length];
        };
        const rOf = (x: number): number => {
            if (x <= E[0]) return p.z0;
            for (let k = 0; k < bins.length; k++) {
                if (x < E[k + 1]) return S0[k] + Math.round(N[k] * (x - E[k]) / Math.max(1e-6, E[k + 1] - E[k]));
            }
            return p.z1;
        };

        // The stretch of the bars inside the range, at full strength over the dimmed bars: a range can end inside a bar.
        const barsSel = gp.selectAll<SVGRectElement, BinDatum>(".bar");
        // The bar's own strength (not what it shows now, which a selection may have dimmed already).
        const opPropia = (d: BinDatum) => this.settings.barOpacity * (d && d.avgDiv > 1 && !this.pal()?.isHighContrast ? 0.55 : 1);
        barsSel.attr("data-op", d => String(opPropia(d)));
        const clipId = `pc-range-clip-${this.uid}`;
        const clipRect = gp.append("clipPath").attr("id", clipId).append("rect").attr("y", -2).attr("height", H + 4);
        const over = gp.insert("g", ".bar-hl, .bar-label, .cmp-pill, .cmp-line, .cum-line")
            .attr("class", "pc-range-over").attr("clip-path", `url(#${clipId})`)
            .attr("pointer-events", "none").attr("aria-hidden", "true");
        const overNode = over.node() as SVGGElement;
        // The selected stretch has to read as a zone, ABC shading included: a veil of the page colour over what is
        // outside, and a line at each edge. The cumulative line stays on top, unveiled.
        const pageBg = isHC ? (pal?.background?.value ?? "#000000")
            : (STYLE_LOOK[this.tplEfectiva]?.bg ?? (STYLE_LOOK[this.tplEfectiva]?.grad ? "#10395E" : (pal?.background?.value ?? "#FFFFFF")));
        const veil = gp.insert("g", ".pc-range-over").attr("class", "pc-range-veil")
            .attr("pointer-events", "none").attr("aria-hidden", "true");
        const veilL = veil.append("rect").attr("y", -2).attr("height", H + 4).attr("fill", pageBg).attr("fill-opacity", isHC ? 0.75 : 0.6);
        const veilR = veil.append("rect").attr("y", -2).attr("height", H + 4).attr("fill", pageBg).attr("fill-opacity", isHC ? 0.75 : 0.6);
        const edgeL = veil.append("line").attr("y1", 0).attr("y2", H).attr("stroke", accent).attr("stroke-width", 1.5).attr("stroke-dasharray", "4,3");
        const edgeR = veil.append("line").attr("y1", 0).attr("y2", H).attr("stroke", accent).attr("stroke-width", 1.5).attr("stroke-dasharray", "4,3");
        // Inside the range the bars are drawn at their full strength, whatever the base bar has now: the clone used to
        // keep the base's opacity, already dimmed by the selection, so the chosen range read as faint as the rest.
        const hcRange = !!this.pal()?.isHighContrast;
        barsSel.each(function (d: BinDatum) {
            const c = this.cloneNode(false) as SVGRectElement;
            for (const a of ["class", "tabindex", "role", "aria-label", "aria-selected"]) c.removeAttribute(a);
            c.style.cursor = "";
            // Full strength inside the range, whatever "Bar opacity" says: at 50 % the selection would not stand out.
            c.setAttribute("opacity", String(d && d.avgDiv > 1 && !hcRange ? 0.7 : 1));
            overNode.appendChild(c);
        });

        const band = this.lienzo.append("div").classed("pc-range", true)
            .style("position", "absolute").style("left", `${left}px`).style("top", `${top + y}px`)
            .style("width", `${W}px`).style("height", `${shortcutsOn ? 58 : 34}px`).style("z-index", "3")
            // tipografia: px (readSettings ya pasó a px los pt del panel)
            .style("font-size", `${Math.max(this.settings.minText, fs - 1)}px`).style("line-height", "1").style("color", txt)
            .on("click", (e: MouseEvent) => e.stopPropagation());
        const abs = (cls: string) => band.append("div").classed(cls, true).style("position", "absolute");
        const trackY = 8;
        abs("pc-range-track").style("left", "0").style("width", `${W}px`).style("top", `${trackY - 1.5}px`)
            .style("height", "3px").style("border-radius", "2px").style("background", txt).style("opacity", "0.35");
        const seg = abs("pc-range-seg").style("top", `${trackY - 1.5}px`).style("height", "3px").style("border-radius", "2px");
        const dashed = `repeating-linear-gradient(90deg, ${accent} 0 5px, transparent 5px 9px)`;

        // Grab area: a press near a handle moves it, inside the range moves both, anywhere else brings the nearest
        // handle there.
        const hit = interactive
            ? abs("pc-range-hit").style("left", "-10px").style("top", "-4px").style("width", `${W + 20}px`).style("height", "24px")
                .style("cursor", "ew-resize").style("touch-action", "none")
            : null;

        const handle = (side: "lo" | "hi", aria: string) => {
            const h = abs(`pc-handle pc-handle-${side}`).style("top", `${trackY - 7}px`).style("width", "10px").style("height", "14px")
                .style("box-sizing", "border-box").style("border-radius", "4px").style("background", knob)
                .style("border", `2px solid ${accent}`).style("pointer-events", "none");
            if (interactive) {
                h.attr("tabindex", 0).attr("role", "slider").attr("aria-label", aria)
                    .attr("aria-valuemin", 1).attr("aria-valuemax", tn).attr("aria-orientation", "horizontal");
            } else h.attr("aria-hidden", "true");
            return h;
        };
        const hLo = handle("lo", this.t("UI_RangeFirst", "Range: first rank"));
        const hHi = handle("hi", this.t("UI_RangeLast", "Range: last rank"));

        const label = abs("pc-range-label").style("top", `${trackY + 9}px`).style("white-space", "nowrap")
            .style("transform", "translateX(-50%)").style("pointer-events", "none");
        const share = (r: number) => this.pct(100 * r / tn, 1);

        // A fixed list that no longer matches its ranks: said on the bar, in reading view too. Reapply only on a click.
        let staleRow: d3.Selection<HTMLDivElement, unknown, null, undefined> | null = null;
        const pill = (parent: d3.Selection<HTMLDivElement, unknown, null, undefined>, text: string, on: boolean) => {
            const b = parent.append("button").attr("type", "button").text(text)
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font", "inherit").style("font-size", this.fl(10) + "px").style("line-height", "1").style("height", "18px")
                .style("padding", "0 8px").style("border-radius", "9px").style("cursor", "pointer").style("white-space", "nowrap")
                .style("border", `1px solid ${on ? accent : txt}`).style("background", on ? accent : "transparent")
                .style("color", on ? Visual.onColor(accent, isHC, ctx.hcBg) : txt)
                .style("opacity", on ? "1" : "0.85");
            b.on("keydown", (e: KeyboardEvent) => e.stopPropagation());
            return b;
        };
        if (stale && read) {
            staleRow = band.append("div").classed("pc-range-stale", true).attr("role", "status")
                .style("position", "absolute").style("left", "0").style("top", `${trackY + 6}px`)
                .style("display", "flex").style("gap", "6px").style("align-items", "center").style("white-space", "nowrap");
            staleRow.append("span").text("⚠").style("color", isHC ? txt : "#E8A020").attr("aria-hidden", "true");
            staleRow.append("span").text(this.t("UI_RangeStale", "Range out of date"))
                .attr("title", this.t("UI_RangeStaleWhy", "The filter keeps the entities picked then; with the data shown now, those ranks hold others."));
            if (interactive) {
                pill(staleRow, this.t("UI_RangeReapply", "Reapply"), true)
                    .on("click", (e: MouseEvent) => { e.stopPropagation(); this.applyRange(p, read.lo, read.hi); });
                pill(staleRow, this.t("UI_RangeClear", "Clear"), false)
                    .on("click", (e: MouseEvent) => { e.stopPropagation(); this.clearRange(); });
            }
        }

        const paint = () => {
            const a = xOf(lo), b = xOf(hi);
            seg.style("left", `${a}px`).style("width", `${Math.max(0, b - a)}px`)
                .style("display", active || stale || touched ? null : "none")
                .style("background", stale && !touched ? dashed : accent);
            hLo.style("left", `${a - 5}px`).attr("aria-valuenow", lo + 1)
                .attr("aria-valuetext", this.tf("UI_RangeHandle", "#{0} · {1} of entities", this.int(lo + 1), share(lo)));
            hHi.style("left", `${b - 5}px`).attr("aria-valuenow", hi)
                .attr("aria-valuetext", this.tf("UI_RangeHandle", "#{0} · {1} of entities", this.int(hi), share(hi)));
            clipRect.attr("x", a).attr("width", Math.max(0, b - a));
            over.attr("display", active || touched ? null : "none");
            veil.attr("display", active || touched ? null : "none");
            veilL.attr("x", 0).attr("width", Math.max(0, a));
            veilR.attr("x", b).attr("width", Math.max(0, W - b));
            edgeL.attr("x1", a).attr("x2", a);
            edgeR.attr("x1", b).attr("x2", b);
            // Everything outside the range, dimmed (also with a range already in force: the base bars of a bin that is
            // only partly inside must not stay at full strength outside the clip).
            if (touched || active) barsSel.attr("opacity", function () { return String(Number(this.getAttribute("data-op") ?? 1) * 0.25); });
            const showLabel = (active && !stale) || touched;
            label.style("display", showLabel ? null : "none")
                .style("left", `${Math.max(70, Math.min(W - 70, (a + b) / 2))}px`)
                .text(this.tf("UI_RangeLabel", "#{0}–#{1} · {2} of entities", this.int(lo + 1), this.int(hi), share(hi - lo)));
            staleRow?.style("display", stale && !touched ? "flex" : "none");
        };

        // What is in force again, after a refused range (over the cap) or a range that ended where it began.
        const revert = () => {
            lo = read ? read.lo : p.z0; hi = read ? read.hi : p.z1; touched = false;
            active = !!read && !read.stale;
            this.applyOpacity();
            paint();
        };
        const commit = () => {
            if (lo <= 0 && hi >= tn) {
                active = false; touched = false;
                if (read) this.clearRange(); else this.applyOpacity();
                lo = 0; hi = tn;
                paint();
                return;
            }
            if (read && !stale && lo === read.lo && hi === read.hi) { revert(); return; }
            if (!read && lo === p.z0 && hi === p.z1) { revert(); return; }
            if (!this.applyRange(p, lo, hi)) revert();
        };

        if (hit) {
            let mode: "lo" | "hi" | "move" | null = null, grab = 0;
            const px = (e: PointerEvent) => (e.clientX - (hit.node() as HTMLDivElement).getBoundingClientRect().left) / this.escala - 10;
            hit.on("pointerdown", (e: PointerEvent) => {
                if (e.button) return;
                e.preventDefault(); e.stopPropagation();
                this.rangeFocus = null;
                const x = px(e), a = xOf(lo), b = xOf(hi), on = active || stale;
                if (on && Math.abs(x - a) <= 8) mode = "lo";
                else if (on && Math.abs(x - b) <= 8) mode = "hi";
                else if (on && x > a && x < b) { mode = "move"; grab = rOf(x) - lo; }
                else if (Math.abs(x - a) <= Math.abs(x - b)) { mode = "lo"; lo = Math.max(0, Math.min(rOf(x), hi - 1)); }
                else { mode = "hi"; hi = Math.min(tn, Math.max(rOf(x), lo + 1)); }
                touched = true;
                (hit.node() as HTMLDivElement).setPointerCapture?.(e.pointerId);
                paint();
            }).on("pointermove", (e: PointerEvent) => {
                if (!mode) return;
                const r = rOf(px(e));
                if (mode === "lo") lo = Math.max(0, Math.min(r, hi - 1));
                else if (mode === "hi") hi = Math.min(tn, Math.max(r, lo + 1));
                else {
                    const w = hi - lo, n0 = Math.max(0, Math.min(tn - w, r - grab));
                    lo = n0; hi = n0 + w;
                }
                paint();
            }).on("pointerup pointercancel", () => {
                if (!mode) return;
                mode = null;
                commit();
            });

            // Keyboard: the arrows move a handle by one entity, Shift and Page keys by a tenth of them.
            const keys = (side: "lo" | "hi") => (e: KeyboardEvent) => {
                const big = Math.max(1, Math.round(tn / 10));
                let v = side === "lo" ? lo : hi, handled = true;
                switch (e.key) {
                    case "ArrowRight": case "ArrowUp":   v += e.shiftKey ? big : 1; break;
                    case "ArrowLeft":  case "ArrowDown": v -= e.shiftKey ? big : 1; break;
                    case "PageUp":   v += big; break;
                    case "PageDown": v -= big; break;
                    case "Home": v = 0; break;
                    case "End":  v = tn; break;
                    case "Escape":
                        e.preventDefault(); e.stopPropagation();
                        this.rangeFocus = side;
                        if (this.rangeTimer !== null) { window.clearTimeout(this.rangeTimer); this.rangeTimer = null; }
                        lo = 0; hi = tn; touched = false; active = false;
                        if (read) this.clearRange();
                        paint();
                        return;
                    default: handled = false;
                }
                if (!handled) return;
                e.preventDefault(); e.stopPropagation();
                if (side === "lo") lo = Math.max(0, Math.min(v, hi - 1)); else hi = Math.min(tn, Math.max(v, lo + 1));
                touched = true; this.rangeFocus = side;
                paint();
                if (this.rangeTimer !== null) window.clearTimeout(this.rangeTimer);
                this.rangeTimer = window.setTimeout(() => { this.rangeTimer = null; commit(); }, 350);
            };
            for (const [h, side] of [[hLo, "lo"], [hHi, "hi"]] as [typeof hLo, "lo" | "hi"][]) {
                h.on("keydown", keys(side))
                 .on("blur", () => { if (this.rangeFocus === side && !this.painting) this.rangeFocus = null; });
            }
        }
        paint();

        if (!shortcutsOn) return;

        // Pro: the classic cuts in one click, and what the range holds. Without a licence they show only while editing,
        // as part of the preview; using one puts the watermark up.
        const row = band.append("div").classed("pc-range-chips", true)
            .style("position", "absolute").style("left", "0").style("top", "34px")
            .style("display", "inline-flex").style("gap", "5px").style("white-space", "nowrap");
        const cuts: [string, number, number][] = [
            [this.t("UI_ShortVital", "Vital few"), 0, p.need],
            ["A", 0, p.cutA], ["B", p.cutA, p.cutAB], ["C", p.cutAB, tn],
            [this.t("UI_ShortTail", "Tail"), p.need, tn],
        ];
        for (const [name, a, b] of cuts) {
            if (b <= a || (a <= 0 && b >= tn)) continue;
            const on = active && lo === a && hi === b;
            const btn = pill(row, name, on).attr("aria-pressed", on ? "true" : "false")
                .attr("title", `${name} · #${this.int(a + 1)}–#${this.int(b)} · ${share(b - a)}`);
            btn.on("click", (e: MouseEvent) => {
                e.stopPropagation();
                if (on) { this.clearRange(); return; }
                if (!this.isPro) this.shortcutTried = true;
                if (!this.applyRange(p, a, b)) revert();
                this.updateWatermark();
                this.notifyProFeatureBlocked();
            });
        }
        if (active && (this.isPro || (this.proPreview && this.shortcutTried))) {
            let sum = 0;
            for (let r = lo; r < hi; r++) sum += p.orderVals[r];
            const who = this.lastCatCol?.source?.displayName || this.t("UI_TipEntities", "Entities");
            const parts = [`${this.int(hi - lo)} ${who}`, this.pct(100 * sum / Math.max(1e-12, p.total), 1), this.fmtValue(sum, this.measureFormat)];
            const line = band.append("div").classed("pc-range-sum", true)
                .style("position", "absolute").style("right", "0").style("top", "37px")
                .style("font-weight", "600").style("white-space", "nowrap").text(parts.join(" · "));
            const room = () => W - ((row.node() as HTMLDivElement).offsetWidth || 0) - 10;
            if (((line.node() as HTMLDivElement).offsetWidth || 0) > room()) line.text(parts.slice(0, 2).join(" · "));
            if (((line.node() as HTMLDivElement).offsetWidth || 0) > room()) line.remove();
        }
    }

    /** Text on an accent fill: dark when the accent is light. */
    private static onColor(accent: string, hc: boolean, hcBg: string): string {
        if (hc) return hcBg;
        const m = /^#?([0-9a-f]{6})$/i.exec(accent.trim());
        if (!m) return "#FFFFFF";
        const n = parseInt(m[1], 16);
        return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? "#111111" : "#FFFFFF";
    }

    // ── Draw dashed line ──────────────────────────────────────────────────────
    private drawDashedLine(
        g: d3.Selection<SVGGElement, unknown, null, undefined>,
        x1: number, x2: number, y1: number, y2: number,
        color: string, width: number, vertical = false
    ): void {
        const dash = Math.max(7, width * 3);   // el trazo crece con el grosor (1.9): una línea gruesa se sigue leyendo discontinua
        const len  = vertical ? Math.abs(y2 - y1) : Math.abs(x2 - x1);
        for (let i = 0; i <= len; i += dash * 2) {
            const end = Math.min(i + dash, len);
            g.append("line")
                .attr("x1", vertical ? x1       : x1 + i)
                .attr("x2", vertical ? x2       : x1 + end)
                .attr("y1", vertical ? y1 + i   : y1)
                .attr("y2", vertical ? y1 + end : y2)
                .attr("stroke", color)
                .attr("stroke-width", width);
        }
    }

    // ── Filter-in opacity ─────────────────────────────────────────────────────

    /**
     * A BasicFilter over every entity in the given bins — plus, with small
     * multiples, a second one on the panel field, so clicking bin 1 of plant A
     * filters plant A's top entities and not the same customers in every plant.
     *
     * This is what makes bin filtering exact. selectionManager.select() needs one
     * selection ID per entity — each carrying a full scope identity — so a bin of
     * 3,000 customers either builds 3,000 heavy objects or gets capped and filters
     * a subset. A BasicFilter carries plain scalars instead, which is the same
     * mechanism native slicers use for large value lists, so there is no cap.
     *
     * Returns null when a column cannot be split into a table/column target —
     * drilldown levels and some model shapes do not expose one. The caller falls
     * back to selection IDs in that case, so behavior degrades to the previous
     * mechanism instead of breaking.
     */
    private buildBinFilter(bins: BinDatum[]): powerbi.IFilter | powerbi.IFilter[] | null {
        const cat = this.lastCatCol;
        if (!cat) return null;
        const target = this.columnTarget(cat.source);
        if (!target) return null;

        const values: powerbi.PrimitiveValue[] = [];
        const seen = new Set<string>();
        for (const b of bins) {
            for (const i of b.indices) {
                const v = cat.values[i];
                if (v === null || v === undefined) continue;
                const key = String(v);
                if (seen.has(key)) continue;
                seen.add(key);
                values.push(v);
            }
        }
        if (!values.length) return null;

        const basic = (t: { table: string; column: string }, vs: powerbi.PrimitiveValue[]) => ({
            $schema: "https://powerbi.com/product/schema#basic",
            filterType: 1,                    // FilterType.Basic
            target: t,
            operator: "In",
            values: vs,
        } as unknown as powerbi.IFilter);

        const entityFilter = basic(target, values);
        const panel = this.panels[bins[0].panel];
        if (!panel || panel.value === null || panel.value === undefined) return entityFilter;

        // Small multiples: the panel half is mandatory. Without a usable target the
        // entity filter alone would select those customers in every panel, so fall
        // back to selection IDs, which carry the panel in their scope.
        const pTarget = this.columnTarget(this.panelSource);
        if (!pTarget) return null;
        return [entityFilter, basic(pTarget, [panel.value])];
    }

    /** FilterAction is a const enum — the literals are required at runtime. */
    private readonly FILTER_MERGE  = 0;
    private readonly FILTER_REMOVE = 1;

    private clearBinFilter(): void {
        this.askedRange = null;
        this.setOwnFilter(null);
        if (this.shortcutTried) {
            this.shortcutTried = false;
            this.updateWatermark();
            this.notifyProFeatureBlocked();
        }
    }

    private static filterSig(filters: any[] | undefined): string {
        return (filters ?? []).map(f => `${f?.target?.column}:${(f?.values ?? []).map(String).sort().join("")}`).sort().join("");
    }

    /** Applies the filter and remembers it, so an update that still carries the previous one does not undo it. */
    private setOwnFilter(filter: powerbi.IFilter | powerbi.IFilter[] | null): void {
        const filters: any[] = !filter ? [] : Array.isArray(filter) ? filter : [filter];
        this.ownFilter = { sig: Visual.filterSig(filters), at: Date.now(), filters };
        this.curFilters = filters;
        this.host.applyJsonFilter(filter as any, "general", "filter", filter ? this.FILTER_MERGE : this.FILTER_REMOVE);
    }

    /**
     * The range in force, read back from the filter: a click on a bar, a bookmark or a reopened report arrive the
     * same way. The filter is a fixed list of entities; the range is a stretch of ranks. When the ranking has moved
     * (another slicer, new data) and those ranks hold other entities now, the range is out of date — said, never
     * fixed behind the user's back.
     *
     * The stretch asked for is exact when this session applied the filter (askedRange); otherwise it is inferred:
     * as many ranks as the filter holds entities, from the best-ranked of them still present. Whole bars picked with
     * Ctrl are a selection of bars, not a range.
     */
    private readRange(p: PanelDatum): RangeRead | null {
        const filters = this.curFilters;
        const cat = this.lastCatCol;
        if (!filters?.length || !cat) return null;
        const want = new Set<string>();
        for (const f of filters) {
            const vs = f?.values;
            if (Array.isArray(vs)) for (const v of vs) want.add(String(v));
        }
        if (!want.size) return null;
        const tn = p.order.length;
        let a = -1, b = -1, cnt = 0;
        for (let r = 0; r < tn; r++) {
            if (want.has(String(cat.values[p.order[r]]))) { if (a < 0) a = r; b = r + 1; cnt++; }
        }
        const missing = want.size - cnt;
        const contiguous = cnt > 0 && b - a === cnt;
        const asked = this.askedRange && this.askedRange.sig === Visual.filterSig(filters) ? this.askedRange : null;
        let lo: number, hi: number;
        if (asked) {
            hi = Math.min(asked.hi, tn);
            lo = Math.min(asked.lo, hi - 1);
        } else {
            if (contiguous && missing === 0) return { lo: a, hi: b, stale: false };
            if (missing === 0) {
                let whole = 0;
                for (const bin of p.bins) if (this.selectedBins.has(bin.key)) whole += bin.nEntities;
                if (whole === cnt) return null;
            }
            lo = Math.max(0, Math.min(a, tn - 1));
            hi = Math.min(tn, lo + want.size);
        }
        if (hi <= lo) return null;
        const fresh = missing === 0 && contiguous && a === lo && b === hi;
        return { lo, hi, stale: !fresh };
    }

    /**
     * Filters the report to the entities ranked lo..hi-1: the same exact filter as a bar. Above the cap it declines
     * and says so — a subset would be a silently wrong answer. False when nothing was applied.
     */
    private applyRange(p: PanelDatum, lo: number, hi: number): boolean {
        if (!this.canInteract) return false;
        const tn = p.order.length;
        if (lo <= 0 && hi >= tn) { this.clearRange(); return true; }
        const n = hi - lo;
        if (n <= 0) return false;
        if (n > MAX_FILTER_VALUES) {
            this.oversizedSelection = n;
            this.renderOversizedNotice(true);
            return false;
        }
        const pseudo = { indices: p.order.slice(lo, hi), panel: Math.max(0, this.panels.indexOf(p)) } as BinDatum;
        const filter = this.buildBinFilter([pseudo]);
        if (!filter) return false;
        this.oversizedSelection = 0;
        this.setOwnFilter(filter);
        this.askedRange = { lo, hi, sig: Visual.filterSig(Array.isArray(filter) ? filter : [filter]) };
        return true;
    }

    private clearRange(): void {
        if (!this.canInteract) return;
        this.selectedBins.clear();
        this.clearBinFilter();
        this.selectionManager.clear().then(() => { this.applyOpacity([]); this.syncAria(); });
    }

    /**
     * Selection IDs for the entities of a bin, built on demand.
     *
     * History, because this function has been wrong in both directions:
     *   1.1.0.0 built one ID per row eagerly at parse time — 30k+ objects per
     *           update, and no deduplication, which is what produced
     *           "The DataSet 'DS0' contains a filter with duplicate columns".
     *   1.2.0.0 fixed the cost and the duplicates by returning a single ID for
     *           indices[0], ignoring `max` entirely. That traded a visible error
     *           for silently filtering one entity instead of the whole bin.
     *
     * This version keeps the laziness, deduplicates by category value (the
     * actual DS0 cause), builds a fresh builder per ID — reusing one across
     * categories accumulates selectors — and honors the cap. With small multiples
     * each ID also carries the panel category, so it scopes to that panel only.
     *
     * NOTE: the cap means a bin holding more entities than `max` cross-filters
     * only the first `max` of them. Pre-grouping entities with a DAX quantile
     * column keeps bins well under it; see docs/TIPS-AND-HINTS.md.
     */
    private binSelIds(b: BinDatum, max: number = MAX_SEL_IDS_PER_BIN): ISelectionId[] {
        if (!this.lastCatCol || !b.indices.length) return [];
        const cat    = this.lastCatCol;
        const panCol = this.panels[b.panel]?.value !== null && this.panels[b.panel]?.value !== undefined
            ? this.lastPanCol : null;
        const out  = [] as ISelectionId[];
        const seen = new Set<string>();

        for (const i of b.indices) {
            if (out.length >= max) break;
            const key = String(cat.values[i]);
            if (seen.has(key)) continue;
            seen.add(key);
            let builder = this.host.createSelectionIdBuilder().withCategory(cat, i);
            if (panCol) builder = builder.withCategory(panCol, i);
            out.push(builder.createSelectionId());
        }
        return out;
    }

    /**
     * Bar opacity from two independent sources, in precedence order:
     *   1. our own bin selection
     *   2. highlights pushed in by other visuals (filter-in)
     * Without the second branch, calling this with an empty selection erased the
     * incoming highlight dimming that renderChart had just applied.
     */
    private applyOpacity(_selectedIds?: ISelectionId[]): void {
        const opacity = this.settings.barOpacity;
        const hasSel  = this.selectedBins.size > 0;
        const hasHL   = this.bins.some(b => b.hlShare !== null);

        this.svg.selectAll<SVGRectElement, BinDatum>(".bar")
            .attr("opacity", b => {
                if (hasSel) return this.selectedBins.has(b.key) ? opacity : opacity * 0.25;
                if (hasHL)  return opacity * 0.3;   // the highlighted part is drawn on top
                return opacity;
            });
    }


    /** Says why a click did nothing, and what lever fixes it. */
    private renderOversizedNotice(isRange = false): void {
        this.container.selectAll(".oversized-notice").remove();
        const n   = this.int(this.oversizedSelection);
        const cap = this.int(MAX_FILTER_VALUES);
        const pal: any = this.pal();
        const hc = !!pal?.isHighContrast;

        const note = this.container.append("div")
            .classed("oversized-notice", true)
            .attr("role", "status")
            .style("position", "absolute").style("left", "0").style("right", "0")
            .style("bottom", "0").style("padding", "8px 12px").style("z-index", "4")
            .style("background", hc ? (pal.background?.value ?? "#000000") : "#FDF3E7")
            .style("border-top", `1px solid ${hc ? (pal.foreground?.value ?? "#FFFFFF") : "#E8A020"}`)
            // tipografia: px (readSettings ya pasó a px los pt del panel)
            .style("font-size", this.fz(11) + "px").style("color", hc ? (pal.foreground?.value ?? "#FFFFFF") : "#7A4E12")
            .style("line-height", "1.4");

        if (isRange) {
            note.append("div").text(this.tf("UI_OversizedRange",
                "This range holds {0} entities — more than the {1} Power BI can cross-filter at once. Narrow it.", n, cap));
            setTimeout(() => this.container.selectAll(".oversized-notice").remove(), 6000);
            return;
        }
        note.append("div").text(this.tf("UI_Oversized",
            "This bin holds {0} entities — more than the {1} Power BI can cross-filter at once.", n, cap));
        note.append("div").text(
            this.isPro
                ? this.t("UI_OversizedPro", "Reduce the bin size (Pareto → Bin size %) so each bar covers fewer entities.")
                : this.t("UI_OversizedFree", "Pro lets you reduce the bin size so each bar covers fewer entities."));

        setTimeout(() => this.container.selectAll(".oversized-notice").remove(), 6000);
    }

    // ── Loading indicator (shown while fetchMoreData segments arrive) ──────────
    private renderLoadingIndicator(loadedCount: number): void {
        this.container.selectAll(".landing-page").remove();

        let indicator = this.container.select<HTMLDivElement>(".loading-indicator");
        if (indicator.empty()) {
            indicator = this.container
                .append("div").classed("loading-indicator", true)
                .style("position", "absolute").style("top", "0").style("left", "0")
                .style("width", "100%").style("height", "100%")
                .style("display", "flex").style("align-items", "center")
                .style("justify-content", "center");

            const wrapper = indicator.append("div").style("text-align", "center");
            // tipografia: px (readSettings ya pasó a px los pt del panel)
            wrapper.append("div").style("font-size", "28px").style("margin-bottom", "8px").text("⏳");
            wrapper.append("div")
                .classed("loading-text", true)
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", this.fz(13) + "px")
                .style("color", "#888");
        }

        indicator.select<HTMLDivElement>(".loading-text")
            .text(this.tf("UI_Loading", "Loading data… {0} rows", this.int(loadedCount)));
    }

    // ── Landing page ──────────────────────────────────────────────────────────
    /**
     * Pantalla de inicio (1.6), la de la serie: qué es, cómo empezar con los pozos reales, ayuda y qué añade el Pro.
     * Tres tamaños. Los enlaces solo se abren con un clic (host.launchUrl); el Pro es texto, sin botón de compra.
     */
    private renderLandingPage(): void {
        this.svg.selectAll("*").remove();
        this.container.selectAll(".pc-range").remove();
        this.container.selectAll(".landing-page").remove();
        if (this.guideEl) this.guideEl.style.display = "none";
        const nodo = this.container.node() as HTMLElement;
        const w = nodo.clientWidth || 0, h = nodo.clientHeight || 0;
        const size = (w >= 600 && h >= 340) ? "l" : (w >= 360 && h >= 220) ? "m" : "s";
        const pal: any = this.pal();
        const hc = !!pal?.isHighContrast;
        const fg = hc ? (pal.foreground?.value || "#FFFFFF") : "";
        const bg = hc ? (pal.background?.value || "#000000") : "";
        const el = document.createElement("div");
        el.className = "landing-page pc-landing pc-landing-" + size;
        if (hc) el.style.background = bg;
        const mk = (tag: string, cls?: string, text?: string): HTMLElement => {
            const n = document.createElement(tag);
            if (cls) n.className = cls;
            if (text !== undefined) n.textContent = text;
            if (fg) n.style.color = fg;
            return n;
        };
        const ent = this.t("Role_category", "Entity"), val = this.t("Role_measure", "Value"), cmp = this.t("Role_comparison", "Comparison value (Pro)");
        const head = mk("div", "pc-l-head");
        const img = document.createElement("img");
        img.src = LANDING_ICON; img.alt = ""; img.className = "pc-l-icon";
        head.appendChild(img);
        const titles = mk("div");
        titles.appendChild(mk("div", "pc-l-title", "Pareto Chart Pro"));
        if (size !== "s") {
            titles.appendChild(mk("div", "pc-l-tag", size === "l"
                ? this.t("Landing_Tagline", "Which few make most of the total: the 80/20, measured, not guessed.")
                : this.t("Landing_TaglineShort", "The 80/20, measured.")));
        }
        head.appendChild(titles);
        el.appendChild(head);
        const link = (txt: string, url: string, cls: string): HTMLElement => {
            const a = mk("a", cls) as HTMLAnchorElement;
            a.href = url; a.tabIndex = 0; a.textContent = txt;
            if (hc) { a.style.background = "transparent"; a.style.borderColor = fg; }
            const open = (e: Event) => { e.preventDefault(); e.stopPropagation(); if (this.canInteract) this.host.launchUrl(url); };
            a.addEventListener("click", open);
            a.addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") open(e); });
            return a;
        };
        const links: [string, string, string][] = [
            [this.t("Landing_Guide", "Guide"), this.t("Landing_GuideSub", "support page"), URL_GUIDE],
            [this.t("Landing_Product", "Product page"), "tcviz.com", URL_PRODUCT],
            [this.t("Landing_Video", "Video"), "YouTube", URL_VIDEO],
        ];
        if (size === "s") {
            el.appendChild(mk("p", "pc-l-do", this.tf("Landing_Small", "Add {0} and {1}.", ent, val)));
            const row = mk("div", "pc-l-inline");
            row.appendChild(link(links[0][0], links[0][2], "pc-l-a"));
            el.appendChild(row);
            (this.container.node() as HTMLElement).appendChild(el);
            return;
        }
        const L = size === "l";
        const steps = mk("ol", "pc-l-steps");
        const step = (n: number, well: string, txt: string) => {
            const li = mk("li");
            const num = mk("b", "pc-l-n", String(n));
            if (hc) { num.style.background = fg; num.style.color = bg; }
            li.appendChild(num);
            const sp = mk("span");
            sp.appendChild(mk("strong", "pc-l-well", well));
            sp.appendChild(document.createTextNode(" · " + txt));
            li.appendChild(sp);
            steps.appendChild(li);
        };
        step(1, ent, L ? this.t("Landing_Step1", "customers, products or causes — one row each") : this.t("Landing_Step1Short", "one row per item"));
        step(2, val, L ? this.t("Landing_Step2", "sales, cost or defects: the chart ranks and adds them up") : this.t("Landing_Step2Short", "what each one contributes"));
        step(3, cmp, L ? this.t("Landing_Step3", "optional: last year or plan, the change in share per bar") : this.t("Landing_Step3Short", "optional: last year or plan"));
        if (L) {
            const cols = mk("div", "pc-l-cols");
            const c1 = mk("div");
            c1.appendChild(mk("div", "pc-l-lbl", this.t("Landing_Start", "Start in 3 steps")));
            c1.appendChild(steps);
            const c2 = mk("div");
            c2.appendChild(mk("div", "pc-l-lbl", this.t("Landing_Help", "Help")));
            const list = mk("div", "pc-l-links");
            for (const [txt, sub, url] of links) {
                const a = link(txt, url, "pc-l-card");
                a.appendChild(mk("small", "pc-l-sub", sub));
                list.appendChild(a);
            }
            c2.appendChild(list);
            cols.appendChild(c1); cols.appendChild(c2);
            el.appendChild(cols);
        } else {
            el.appendChild(steps);
            const row = mk("div", "pc-l-inline");
            for (const l of links) row.appendChild(link(l[1] === "tcviz.com" ? "tcviz.com" : l[0], l[2], "pc-l-a"));
            el.appendChild(row);
        }
        if (!this.isPro) {
            const pro = mk("div", "pc-l-pro");
            const chip = mk("span", "pc-l-chip", "Pro");
            if (hc) { chip.style.background = "transparent"; chip.style.border = "1px solid " + fg; }
            pro.appendChild(chip);
            pro.appendChild(mk("span", undefined, L
                ? this.t("Landing_Pro", "Finer bars, ABC zones, comparison with last year or plan, small multiples and value labels.")
                : this.t("Landing_ProShort", "Finer bars, ABC zones, comparison.")));
            el.appendChild(pro);
        }
        (this.container.node() as HTMLElement).appendChild(el);
    }

    // ── Format Pane (new Formatting Model API) ────────────────────────────────
    public getFormattingModel(): powerbi.visuals.FormattingModel {
        const model = this.formattingSettingsService.populateFormattingSettingsModel(
            ParetoFormattingSettings,
            this.lastDataView
        );

        // Pro slices stay visible for everyone. Hiding them meant a Free user
        // could not discover that custom bin size, outlier filtering, value
        // labels or a third reference line existed at all — and nobody buys
        // what they don't know is there. Every one of these already carries
        // "(Pro)" in its display name, and using one triggers Power BI's own
        // "feature blocked" banner, which carries the purchase path.

        // Show the bar colour the chart is actually painting.
        //
        // barColor carries a dataViewWildcard selector so Power BI has a scope to
        // write fx-resolved colours into. The side effect is that a plain colour
        // picked by the user is persisted under that wildcard too, landing in
        // categorical.categories[0].objects rather than in metadata.objects — and
        // populateFormattingSettingsModel only reads the latter. The chart honoured
        // the new colour while the swatch kept showing the default, which reads as
        // the setting not having been applied.
        //
        // A single distinct colour across every category is a constant the user
        // chose. Several distinct colours mean an fx rule is driving them, and then
        // the rule dialog — not the swatch — is what represents the state.
        const catObjs = this.lastDataView?.categorical?.categories?.[0]?.objects;
        if (catObjs?.length) {
            const seen = new Set<string>();
            for (const o of catObjs) {
                const c = (o?.["pareto"]?.["barColor"] as powerbi.Fill)?.solid?.color;
                if (c) seen.add(c);
                if (seen.size > 1) break;
            }
            if (seen.size === 1) {
                model.pareto.barColor.value = { value: seen.values().next().value };
            }
        }

        // Plantilla: el panel enseña lo que se pinta. Lo escrito por el usuario ya lo ha puesto populate.
        const objs: any = this.lastDataView?.metadata?.objects ?? {};
        const tplM = TEMPLATES[this.tplEfectiva] ?? {};
        for (const g of Object.keys(tplM)) {
            for (const p of Object.keys(tplM[g])) {
                if (objs?.[g]?.[p] !== undefined) continue;
                const slice: any = (model as any)[g]?.[p];
                if (!slice) continue;
                const val = tplM[g][p];
                slice.value = typeof val === "string" && val.startsWith("#") ? { value: val } : val;
            }
        }

        // Range colour: with none saved the bar takes the cumulative line's; show that one.
        if (objs?.rangeBar?.color === undefined) model.rangeBar.color.value = { value: this.settings.lineColor };

        // Threshold color slices are noise until the toggle is on.
        const th = model.thresholdColors;
        th.thresholdValue.visible    = th.show.value;
        th.withinColor.visible       = th.show.value;
        th.beyondColor.visible       = th.show.value;
        th.highlightCrossing.visible = th.show.value;
        th.crossingColor.visible     = th.show.value && th.highlightCrossing.value;

        return this.formattingSettingsService.buildFormattingModel(model);
    }

    /**
     * Leyenda (1.6): una para todo el visual. Las barras con el nombre de la medida, la curva acumulada y, si están
     * activas, la comparación y las clases ABC. Centrada; si no cabe, recorta lo último antes que solaparse.
     */
    private drawLegend(VW: number, y: number, fs: number, ctx: RenderCtx): void {
        const s = this.settings;
        const isHC = ctx.isHC;
        const txt = isHC ? ctx.hcFg : s.legColor;
        const items: { label: string; kind: "bar" | "line" | "dash" | "swatch"; color: string }[] = [
            { label: this.measureName || this.t("Role_measure", "Value"), kind: "bar", color: ctx.barColor },
            { label: this.t("Legend_Cumulative", "Cumulative %"), kind: "line", color: ctx.lineColor },
        ];
        if (this.panels.some(p => p.hasCmp) && this.previewOf("comparison")) {
            items.push({ label: this.cmpName || this.t("Role_comparison", "Comparison value (Pro)"), kind: "dash", color: ctx.cmpLine });
        }
        if (s.abcShow && this.previewOf("ABC zones")) {
            items.push({ label: "A", kind: "swatch", color: isHC ? ctx.hcFg : s.abcAColor });
            items.push({ label: "B", kind: "swatch", color: isHC ? ctx.hcFg : s.abcBColor });
            items.push({ label: "C", kind: "swatch", color: isHC ? ctx.hcFg : s.abcCColor });
        }
        const g = this.svg.append("g").classed("pc-legend", true).attr("role", "list");
        const mide = (t: string) => t.length * fs * 0.58;
        const titulo = s.legTitle, anchoT = titulo ? mide(titulo) * 1.08 + 14 : 0;
        const ancho = anchoT + items.reduce((acc, it) => acc + 18 + mide(it.label) + 14, 0);
        let x = Math.max(4, (VW - ancho) / 2);
        const cy = y + fs / 2 + 6;
        if (titulo) {
            const tt = g.append("text").classed("pc-legend-title", true).attr("x", x).attr("y", cy).attr("dominant-baseline", "central")
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", fs + "px").style("font-weight", "600").style("font-family", fontStack(s.legFont || s.chartFont || this.fuenteEstilo))
                .style("fill", txt).text(titulo);
            this.fitText(tt.node(), VW * 0.5);
            x += Math.min(anchoT, VW * 0.5 + 14);
        }
        for (const it of items) {
            const w = 18 + mide(it.label);
            if (x + w > VW) break;
            const ig = g.append("g").attr("role", "listitem");
            if (it.kind === "bar" || it.kind === "swatch") {
                ig.append("rect").attr("x", x).attr("y", cy - 5).attr("width", 12).attr("height", 10).attr("rx", 2)
                    .attr("fill", it.color).attr("fill-opacity", it.kind === "swatch" ? 0.35 : 1)
                    .attr("stroke", isHC ? ctx.hcFg : "none");
            } else {
                ig.append("line").attr("x1", x).attr("x2", x + 12).attr("y1", cy).attr("y2", cy)
                    .attr("stroke", it.color).attr("stroke-width", 2).attr("stroke-dasharray", it.kind === "dash" ? "4,3" : null);
                if (it.kind === "line") ig.append("circle").attr("cx", x + 6).attr("cy", cy).attr("r", 2.5).attr("fill", it.color);
            }
            ig.append("text").attr("x", x + 16).attr("y", cy).attr("dominant-baseline", "central")
                // tipografia: px (readSettings ya pasó a px los pt del panel)
                .style("font-size", fs + "px").style("font-family", fontStack(s.legFont || s.chartFont || this.fuenteEstilo)).style("fill", txt).text(it.label);
            x += w + 14;
        }
    }

    // ── Formato desde el lienzo (on-object) ───────────────────────────────────

    private cardLabel(obj: string): string {
        const m: Record<string, [string, string]> = {
            pareto: ["Obj_pareto", "Pareto"], cumulativeLine: ["Obj_cumulativeLine", "Cumulative Line"], summary: ["Obj_summary", "Summary"],
            axes: ["Obj_axes", "Axes"], valueLabels: ["Obj_valueLabels", "Value Labels (Pro)"], abcZones: ["Obj_abcZones", "ABC zones (Pro)"],
            referenceLines: ["Obj_referenceLines", "Reference Lines"], comparison: ["Obj_comparison", "Comparison (Pro)"],
            annotations: ["Obj_annotations", "Annotations (Pro)"], legend: ["Obj_legend", "Legend"], rangeBar: ["Obj_rangeBar", "Range bar"],
        };
        return this.t(m[obj]?.[0] ?? obj, m[obj]?.[1] ?? obj);
    }

    private propLabel(obj: string, prop: string, def: string): string {
        return this.t(`Prop_${obj}_${prop}`, def);
    }

    /** Marca lo que se puede elegir en modo formato. Fuera de él, no deja rastro. */
    private markSubSelectables(): void {
        const raiz = this.container.node() as HTMLElement;
        const marcar = (sel: string, objeto: string, tipo: powerbi.visuals.SubSelectionStylesType) => {
            raiz.querySelectorAll(sel).forEach(el => {
                if (!this.formatMode) { el.classList.remove(HtmlSubSelectableClass); return; }
                el.classList.add(HtmlSubSelectableClass);
                (el as HTMLElement).style.pointerEvents = "all";   // pastillas, notas y etiquetas ABC no reciben el ratón al leer
                el.setAttribute(SubSelectableObjectNameAttribute, objeto);
                el.setAttribute(SubSelectableDisplayNameAttribute, this.cardLabel(objeto));
                el.setAttribute(SubSelectableTypeAttribute, String(tipo));
            });
        };
        marcar(".bar", "pareto", powerbi.visuals.SubSelectionStylesType.Shape);
        marcar(".cum-line", "cumulativeLine", powerbi.visuals.SubSelectionStylesType.Shape);
        marcar(".pareto-summary", "summary", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".axis", "axes", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".bar-label", "valueLabels", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".abc-label", "abcZones", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".pc-note", "annotations", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".ref-label", "referenceLines", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".cmp-pill", "comparison", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".pc-legend", "legend", powerbi.visuals.SubSelectionStylesType.Text);
        marcar(".pc-range", "rangeBar", powerbi.visuals.SubSelectionStylesType.Shape);
    }

    private getSubSelectionStyles(subs: powerbi.visuals.CustomVisualSubSelection[]): powerbi.visuals.SubSelectionStyles | undefined {
        const name = subs[0]?.customVisualObjects[0]?.objectName;
        const ref = (o: string, p: string, def: string) => ({ reference: { objectName: o, propertyName: p }, label: this.propLabel(o, p, def) });
        switch (name) {
            case "pareto":
                return { type: powerbi.visuals.SubSelectionStylesType.Shape, fill: ref("pareto", "barColor", "Bar color"), stroke: ref("pareto", "borderColor", "Border color") } as any;
            case "cumulativeLine":
                return { type: powerbi.visuals.SubSelectionStylesType.Shape, stroke: ref("cumulativeLine", "lineColor", "Line color") } as any;
            case "summary":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("summary", "fontFamily", "Font"), fontSize: ref("summary", "fontSize", "Font size"), fontColor: ref("summary", "color", "Color") } as any;
            case "axes":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("axes", "fontFamily", "Font"), fontSize: ref("axes", "fontSize", "Font size"), fontColor: ref("axes", "axisColor", "Axis text color") } as any;
            case "valueLabels":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("valueLabels", "fontFamily", "Font"), fontSize: ref("valueLabels", "fontSize", "Font size"), fontColor: ref("valueLabels", "color", "Color") } as any;
            case "abcZones":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("abcZones", "labelFontFamily", "Label font"),
                    fontSize: ref("abcZones", "labelSize", "Label font size"), fontColor: ref("abcZones", "aColor", "Class A color") } as any;
            case "annotations":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("annotations", "fontFamily", "Font"),
                    fontSize: ref("annotations", "fontSize", "Font size"), fontColor: ref("annotations", "color", "Text color"),
                    background: ref("annotations", "background", "Note background") } as any;
            case "referenceLines":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("referenceLines", "labelFontFamily", "Label font"),
                    fontSize: ref("referenceLines", "labelFontSize", "Label font size"), bold: ref("referenceLines", "labelBold", "Bold label") } as any;
            case "comparison":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("comparison", "pillFontFamily", "Change font"),
                    fontSize: ref("comparison", "pillFontSize", "Change font size"), bold: ref("comparison", "pillBold", "Bold change") } as any;
            case "legend":
                return { type: powerbi.visuals.SubSelectionStylesType.Text, fontFamily: ref("legend", "fontFamily", "Font"), fontSize: ref("legend", "fontSize", "Font size"), fontColor: ref("legend", "color", "Text color") } as any;
            case "rangeBar":
                return { type: powerbi.visuals.SubSelectionStylesType.Shape, fill: ref("rangeBar", "color", "Range color") } as any;
        }
        return undefined;
    }

    private getSubSelectionShortcuts(subs: powerbi.visuals.CustomVisualSubSelection[]): powerbi.visuals.VisualSubSelectionShortcuts | undefined {
        const name = subs[0]?.customVisualObjects[0]?.objectName;
        const id = (o: string, p: string) => ({ objectName: o, propertyName: p });
        const toggle = (o: string, p: string, def: string) => ({ type: powerbi.visuals.VisualShortcutType.Toggle, ...id(o, p),
            relatedToggledFormattingIds: [id(o, p)], disabledLabel: this.propLabel(o, p, def), enabledLabel: this.propLabel(o, p, def) });
        const reset = (o: string, props: string[]) => ({ type: powerbi.visuals.VisualShortcutType.Reset, relatedResetFormattingIds: props.map(p => id(o, p)) });
        const nav = (o: string) => ({ type: powerbi.visuals.VisualShortcutType.Navigate, destinationInfo: { cardUid: "Visual-" + o + "-card" }, label: this.cardLabel(o) });
        const div = { type: powerbi.visuals.VisualShortcutType.Divider };
        switch (name) {
            case "pareto":
                return [toggle("abcZones", "show", "Show ABC zones"), toggle("valueLabels", "show", "Show"), div,
                    reset("pareto", ["barColor", "barOpacity", "borderColor", "borderWidth", "barGap"]), nav("pareto")] as any;
            case "cumulativeLine":
                return [toggle("cumulativeLine", "showDots", "Show dots"), div, reset("cumulativeLine", ["lineColor", "lineWidth", "dotRadius"]), nav("cumulativeLine")] as any;
            case "summary":
                return [toggle("summary", "show", "Show summary"), div, reset("summary", ["fontSize", "color"]), nav("summary")] as any;
            case "axes":
                return [toggle("axes", "showXLabel", "Show X axis label"), toggle("axes", "showYLabel", "Show Y axis label"), div,
                    reset("axes", ["fontSize", "axisColor", "gridColor"]), nav("axes")] as any;
            case "valueLabels":
                return [toggle("valueLabels", "showPercent", "Show % sign"), div, reset("valueLabels", ["fontSize", "color"]), nav("valueLabels")] as any;
            case "abcZones":
                return [toggle("abcZones", "showLabels", "Show zone labels"), div, reset("abcZones", ["aColor", "bColor", "cColor"]), nav("abcZones")] as any;
            case "legend":
                return [{ type: powerbi.visuals.VisualShortcutType.Picker, ...id("legend", "position"), label: this.propLabel("legend", "position", "Position") },
                    toggle("legend", "show", "Show legend"), div, reset("legend", ["title", "fontFamily", "fontSize", "color"]), nav("legend")] as any;
            case "annotations":
                return [toggle("annotations", "show", "Show annotations"), div,
                    reset("annotations", ["fontFamily", "fontSize", "color", "background", "lineColor"]), nav("annotations")] as any;
            case "referenceLines":
                return [toggle("referenceLines", "labelBold", "Bold label"), div,
                    reset("referenceLines", ["labelFontFamily", "labelFontSize", "labelBold"]), nav("referenceLines")] as any;
            case "comparison":
                return [toggle("comparison", "showPills", "Show change (pp) per bar"), div,
                    reset("comparison", ["pillFontFamily", "pillFontSize", "pillBold", "upColor", "downColor"]), nav("comparison")] as any;
            case "rangeBar":
                return [toggle("rangeBar", "shortcuts", "Shortcuts and summary (Pro)"), toggle("rangeBar", "show", "Show range bar"), div,
                    reset("rangeBar", ["color"]), nav("rangeBar")] as any;
        }
        return undefined;
    }

    // ── Plantillas y asistente (1.6) ──────────────────────────────────────────

    /**
     * Elegir una plantilla borra los ajustes que ella define. Pero la plantilla también cambia al pegar un formato y al
     * deshacer o rehacer, y ahí los ajustes guardados son los buenos: no se tocan. `pegado` avisa del pegado en curso, y
     * `estados` recuerda lo ya visto en esta sesión, que es a lo que vuelve Ctrl+Z.
     */
    private vigilarPlantilla(ahora: string, objetos: any): void {
        const firma = Visual.firmaFormato(objetos);
        const cambia = this.tplVisto !== null && this.tplVisto !== ahora;
        const pegando = !!this.pegado && this.pegado.tpl === ahora && Date.now() - this.pegado.en < 5000;
        if (pegando) this.pegado = null;
        if (this.editing && cambia && !pegando && this.estados.indexOf(firma) < 0) {
            this.disparos.push(firma);
            if (this.disparos.length > 50) this.disparos.shift();
            this.aplicarPlantilla(ahora);
        } else if (this.estados.indexOf(firma) < 0 && this.disparos.indexOf(firma) < 0) {
            // El estado de paso (plantilla nueva con los ajustes viejos) no cuenta como visto: al volver a elegirla, se borra.
            this.estados.push(firma);
            if (this.estados.length > 50) this.estados.shift();
        }
        this.tplVisto = ahora;
    }

    private static firmaFormato(objetos: any): string {
        return JSON.stringify(Object.keys(objetos).filter(o => o !== "general").sort()
            .map(o => [o, Object.keys(objetos[o] ?? {}).filter(p => o !== "style" || p === "template").sort().map(p => [p, objetos[o][p]])])
            .filter(x => (x[1] as any[]).length));
    }

    /**
     * Copiar y pegar formato (1.10, pieza común). Viaja el aspecto; se queda lo que cambia la cifra o qué se cuenta: los
     * nombres y los grupos, las exclusiones, los umbrales, los cortes ABC, los textos y la accesibilidad.
     */
    private static readonly FORMATO_FUERA = ["style.guide", "style.copyFormat", "pareto.namedBars", "pareto.namedMax", "pareto.binSizePct",
        "pareto.trimLower", "pareto.trimUpper", "thresholdColors.thresholdValue", "referenceLines.ref1Value", "referenceLines.ref2Value",
        "referenceLines.ref3Value", "abcZones.aCut", "abcZones.bCut", "accessibility"];

    private renderFormatPanel(): void {
        const objs: any = this.lastDataView?.metadata?.objects ?? {};
        const pedido = this.editing && !this.formatMode && this.canInteract && objs?.style?.copyFormat === true;
        if (!pedido) { this.panelFormato?.el.remove(); this.panelFormato = null; return; }   // al cerrarlo se olvida lo pegado
        const spec = () => especificarFormato(new ParetoFormattingSettings().cards as any[], Visual.FORMATO_FUERA,
            { "style.template": Object.keys(TEMPLATES), "legend.position": ["top", "bottom"], "smallMultiples.titleAlign": ["left", "center"] });
        const objetos = () => this.lastDataView?.metadata?.objects as any;
        if (!this.panelFormato) {
            this.panelFormato = crearPanelFormato({
                visual: "pareto", nombre: "Pareto Chart Pro", locale: String(this.host?.locale || "en-US"), spec, objetos,
                aplicar: nuevo => this.pegarFormato(nuevo, spec()),
                cerrar: () => this.persistir("style", { copyFormat: false })
            });
            (this.container.node() as HTMLElement).appendChild(this.panelFormato.el);
        }
        const pal: any = this.pal();
        this.panelFormato.colores(pal?.isHighContrast ? { fondo: pal.background?.value || "#000000", texto: pal.foreground?.value || "#FFFFFF",
            borde: pal.foregroundSelected?.value || "#FFFF00" } : null);
    }

    private pegarFormato(nuevo: any, spec: EspecificacionFormato): void {
        const c: any = cambiosFormato(nuevo, this.lastDataView?.metadata?.objects as any, spec, { style: { copyFormat: false } });
        const tpl = String(nuevo?.style?.template ?? "report");
        this.pegado = { tpl, en: Date.now() };
        // Informes de antes de la 1.6: el color fijo de barra se guardó entidad a entidad y ganaría al pegado. Una regla fx
        // (varios colores) se respeta.
        if (this.uniformBarColor) {
            (c.remove = c.remove || []).push({ objectName: "pareto", properties: { barColor: null },
                selector: dataViewWildcard.createDataViewWildcardSelector(dataViewWildcard.DataViewWildcardMatchingOption.InstancesAndTotals) });
        }
        this.host.persistProperties(c);
    }

    /** Quita los ajustes guardados que la plantilla define, para que se vea. Lo demás se queda como estaba. */
    private aplicarPlantilla(nombre: string): void {
        const t = TEMPLATES[nombre] ?? {};
        const remove: any[] = Object.keys(t).map(obj => ({
            objectName: obj, selector: null,
            properties: Object.keys(t[obj]).reduce((acc: any, p) => { acc[p] = null; return acc; }, {})
        }));
        // 1.8: el color de barra también vive con selector comodín (regla fx o fijo de informes anteriores a la 1.6,
        // repetido entidad a entidad). Ese color gana al del estilo (uniformBarColor), así que Boardroom salía con las
        // barras del color viejo. Al ELEGIR un estilo que define el color de barra, se borra también ahí.
        if (t.pareto?.barColor !== undefined) {
            remove.push({ objectName: "pareto", properties: { barColor: null },
                selector: dataViewWildcard.createDataViewWildcardSelector(dataViewWildcard.DataViewWildcardMatchingOption.InstancesAndTotals) });
        }
        if (remove.length) this.host.persistProperties({ remove });
    }

    private persistir(objectName: string, properties: any): void {
        this.host.persistProperties({ merge: [{ objectName, selector: null as any, properties }] });
    }

    /**
     * Asistente, solo editando y con datos: (1) los campos, (2) "Pruébalo con tus datos": las funciones Pro se encienden
     * y apagan con un clic y se ven funcionando (sin licencia, bajo la marca de agua y con el aviso de Power BI), (3) las
     * plantillas. No toca los pozos. persistProperties solo desde un clic. ✕ o Terminar lo cierran (style.guide = false);
     * se reabre en Formato → Plantilla de estilo.
     */
    private renderGuide(): void {
        const host = this.container.node() as HTMLElement;
        if (!this.guideEl) {
            this.guideEl = document.createElement("div");
            this.guideEl.className = "pc-guide";
            host.appendChild(this.guideEl);
        } else if (this.guideEl.parentNode !== host) {
            host.appendChild(this.guideEl);
        }
        const el = this.guideEl;
        while (el.firstChild) el.removeChild(el.firstChild);
        el.style.display = "none";
        const objs: any = this.lastDataView?.metadata?.objects ?? {};
        const on = objs?.style?.guide !== false;
        if (!this.editing || this.formatMode || !on || !this.canInteract || this.panelFormato) return;
        const pal: any = this.pal();
        const hc = !!pal?.isHighContrast;
        const azul = hc ? (pal.foregroundSelected?.value || "#FFFF00") : "#2B6CB0";
        const fg = hc ? (pal.foreground?.value || "#FFFFFF") : "#252423";
        const muted = hc ? fg : "#605E5C";
        el.style.display = "block";
        el.style.background = hc ? (pal.background?.value || "#000000") : "#FFFFFF";
        el.style.borderColor = azul;
        el.style.color = fg;
        el.setAttribute("role", "dialog");
        el.setAttribute("aria-label", this.t("Guide_Title", "Setup guide"));
        el.onclick = e => e.stopPropagation();
        el.onkeydown = e => e.stopPropagation();
        const mk = (tag: string, cls: string, text?: string): HTMLElement => {
            const n = document.createElement(tag); n.className = cls; if (text !== undefined) n.textContent = text; return n;
        };
        const boton = (texto: string, principal: boolean, accion: () => void): HTMLButtonElement => {
            const b = mk("button", "pc-g-btn", texto) as HTMLButtonElement;
            b.type = "button";
            b.style.borderColor = azul;
            b.style.background = principal ? azul : "transparent";
            b.style.color = principal ? (hc ? (pal.background?.value || "#000000") : "#FFFFFF") : azul;
            b.addEventListener("click", accion);
            return b;
        };
        const terminar = () => { this.guideStep = 1; this.persistir("style", { guide: false }); };
        const cab = mk("div", "pc-g-head");
        const paso = mk("div", "", this.tf("Guide_Step", "Setup · step {0} of 3", String(this.guideStep)));
        paso.style.color = azul;
        const cerrar = mk("button", "pc-g-close", "✕") as HTMLButtonElement;
        cerrar.type = "button";
        cerrar.title = this.t("Guide_Close", "Close the guide");
        cerrar.setAttribute("aria-label", cerrar.title);
        cerrar.style.color = muted;
        cerrar.addEventListener("click", terminar);
        cab.appendChild(paso); cab.appendChild(cerrar);
        el.appendChild(cab);
        const titulo = mk("div", "pc-g-title");
        el.appendChild(titulo);
        const pie = mk("div", "pc-g-foot");
        const fila = (hecho: boolean, nombre: string, porque: string) => {
            const f = mk("div", "pc-g-item");
            const marca = mk("span", "", hecho ? "✓" : "○");
            marca.setAttribute("aria-label", hecho ? this.t("Guide_Done", "added") : this.t("Guide_Todo", "not added"));
            marca.style.color = hecho ? (hc ? fg : "#107C10") : muted;
            const txt = mk("span", "");
            txt.appendChild(mk("b", "", nombre));
            txt.appendChild(document.createTextNode(" — " + porque));
            txt.style.color = hecho ? muted : fg;
            f.appendChild(marca); f.appendChild(txt);
            el.appendChild(f);
        };
        if (this.guideStep === 1) {
            titulo.textContent = this.t("Guide_Fields", "Your data");
            fila(true, this.t("Role_category", "Entity"), this.t("Guide_EntityWhy", "customers, products, causes — one ranked list"));
            fila(true, this.t("Role_measure", "Value"), this.t("Guide_ValueWhy", "sales, cost, defects — what each one contributes"));
            fila(this.hasCmpField, this.t("Role_comparison", "Comparison value (Pro)"), this.t("Guide_CmpWhy", "last year or plan: the change in share on every bar"));
            fila(this.hasNoteField, this.t("Role_annotation", "Annotation (Pro)"), this.t("Guide_NoteWhy", "a text measure: a note on the bars you choose"));
            fila(this.hasPanelField, this.t("Role_panel", "Small multiples (Pro)"), this.t("Guide_PanelWhy", "one Pareto per region, team or year"));
            const nota = mk("div", "pc-g-note", this.t("Guide_Wells", "Drag the fields into the field wells; this list updates by itself."));
            nota.style.color = muted;
            el.appendChild(nota);
            pie.appendChild(boton(this.t("Guide_Next", "Next"), true, () => { this.guideStep = 2; this.renderGuide(); }));
        } else if (this.guideStep === 2) {
            titulo.textContent = this.isPro ? this.t("Guide_TryPro2", "Pro features on your data") : this.t("Guide_TryPro", "Try Pro on your data");
            const s = this.settings;
            const pruebas: [string, string, boolean, () => void][] = [
                [this.t("Guide_TryVital", "Vital few by name"), this.t("Guide_TryVitalWhy", "every customer up to 80%, by name"),
                    objs?.pareto?.namedBars === "vitalFew",
                    () => this.persistir("pareto", { namedBars: objs?.pareto?.namedBars === "vitalFew" ? "top15" : "vitalFew" })],
                [this.t("Guide_TryBins", "Finer bars: 20 bins of 5%"), this.t("Guide_TryBinsWhy", "see exactly where the 80% is reached"),
                    objs?.pareto?.binSizePct !== undefined && Number(objs.pareto.binSizePct) !== 20 && (objs?.pareto?.namedBars ?? "bins") === "bins",
                    // 1.7: finer bins only show in "Bins of entities". A visual inserted in 1.7 starts in Top 15, so the
                    // Try switches it to bins and back; a report made before 1.7 (no namedBars saved) only changes the size.
                    () => {
                        const nuevo = objs?.pareto?.namedBars !== undefined;
                        const activo = objs?.pareto?.binSizePct !== undefined && (objs?.pareto?.namedBars ?? "bins") === "bins";
                        if (activo) {
                            this.host.persistProperties({ remove: [{ objectName: "pareto", selector: null as any, properties: { binSizePct: null } }] });
                            if (nuevo) this.persistir("pareto", { namedBars: "top15" });
                        } else {
                            this.persistir("pareto", nuevo ? { binSizePct: 5, namedBars: "bins" } : { binSizePct: 5 });
                        }
                    }],
                [this.t("Guide_TryAbc", "ABC classes"), this.t("Guide_TryAbcWhy", "classes A, B and C shaded on the chart"),
                    objs?.abcZones?.show === true, () => this.persistir("abcZones", { show: objs?.abcZones?.show !== true })],
                [this.t("Guide_TryZoom", "Zoom and pan"), this.t("Guide_TryZoomWhy", "double-click a bar to see who is inside, and drag along the ranking"),
                    objs?.zoom?.show === true, () => this.persistir("zoom", { show: objs?.zoom?.show !== true })],
                [this.t("Guide_TryLabels", "Value labels"), this.t("Guide_TryLabelsWhy", "the share of every bar, written on it"),
                    objs?.valueLabels?.show === true, () => this.persistir("valueLabels", { show: objs?.valueLabels?.show !== true })],
                [this.t("Guide_TryRef3", "A third reference line"), this.t("Guide_TryRef3Why", "for example 50%, next to 80%"),
                    s.showRef3 && objs?.referenceLines?.showRef3 === true, () => this.persistir("referenceLines", { showRef3: objs?.referenceLines?.showRef3 !== true })],
            ];
            for (const [nombre, porque, activa, accion] of pruebas) {
                const f = mk("div", "pc-g-try");
                const txt = mk("span", "");
                txt.appendChild(mk("b", "", nombre));
                if (!this.isPro) {
                    const chip = mk("span", "pc-g-chip", "Pro");
                    if (hc) { chip.style.background = "transparent"; chip.style.border = "1px solid " + fg; chip.style.color = fg; }
                    txt.appendChild(chip);
                }
                txt.appendChild(document.createTextNode(" — " + porque));
                const b = boton(activa ? this.t("Guide_On", "On") : this.t("Guide_Try", "Try"), activa, accion);
                b.setAttribute("aria-pressed", String(activa));
                f.appendChild(txt); f.appendChild(b);
                el.appendChild(f);
            }
            if (!this.isPro) {
                const nota = mk("div", "pc-g-note", this.t("Guide_TryNote", "Without a licence they show under a watermark while you edit; reading view shows the free chart."));
                nota.style.color = muted;
                el.appendChild(nota);
            }
            pie.appendChild(boton(this.t("Guide_Back", "Back"), false, () => { this.guideStep = 1; this.renderGuide(); }));
            pie.appendChild(boton(this.t("Guide_Next", "Next"), true, () => { this.guideStep = 3; this.renderGuide(); }));
        } else {
            titulo.textContent = this.t("Guide_Style", "Pick a style");
            const actual = String(objs?.style?.template ?? "report");
            const rejilla = mk("div", "pc-g-grid");
            // Report theme, Classic (Clean) and IBCS, free; the six collection styles, Pro. Minimal, Contrast, Soft and
            // Compact stay in the Format pane for the reports that use them.
            const nombres: [string, string, string][] = [["report", "Enum_tpl_report", "Report theme"], ["clean", "Enum_tpl_clean", "Clean"],
                ["ibcs", "Enum_tpl_ibcs", "IBCS style"],
                ...NUEVOS_GUIA];
            for (const [nombre, clave, def] of nombres) {
                const chip = mk("button", "pc-g-tpl") as HTMLButtonElement;
                chip.type = "button";
                chip.setAttribute("aria-pressed", String(nombre === actual));
                chip.style.borderColor = nombre === actual ? azul : "#C8C6C4";
                chip.style.borderWidth = nombre === actual ? "2px" : "1px";
                chip.appendChild(this.miniPareto(nombre, hc));
                chip.appendChild(mk("div", "", this.t(clave, def)));
                chip.addEventListener("click", () => this.persistir("style", { template: nombre }));
                rejilla.appendChild(chip);
            }
            el.appendChild(rejilla);
            pie.appendChild(boton(this.t("Guide_Back", "Back"), false, () => { this.guideStep = 2; this.renderGuide(); }));
            pie.appendChild(boton(this.t("Guide_Finish", "Finish"), true, terminar));
        }
        el.appendChild(pie);
    }

    /** Miniatura de una plantilla: barras decrecientes y la curva acumulada con los colores de la plantilla. */
    private miniPareto(nombre: string, hc: boolean): SVGSVGElement {
        const t: any = TEMPLATES[nombre] ?? {};
        const ibcs = t.pareto?.ibcsMode === true;
        const bar = hc ? "#FFFFFF" : (ibcs ? "#404040" : (t.pareto?.barColor ?? this.settings.barColor));
        const line = hc ? "#FFFFFF" : (ibcs ? "#262626" : (t.cumulativeLine?.lineColor ?? this.settings.lineColor));
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg") as SVGSVGElement;
        svg.setAttribute("width", "64"); svg.setAttribute("height", "40"); svg.setAttribute("aria-hidden", "true");
        const fondo = STYLE_LOOK[nombre];
        if (fondo && !hc) svg.style.background = fondo.grad ?? fondo.bg ?? "";
        [30, 20, 13, 8, 5].forEach((h, i) => {
            const r = document.createElementNS(NS, "rect");
            r.setAttribute("x", String(4 + i * 12)); r.setAttribute("y", String(38 - h)); r.setAttribute("width", "10"); r.setAttribute("height", String(h));
            r.setAttribute("fill", bar);
            svg.appendChild(r);
        });
        const p = document.createElementNS(NS, "polyline");
        p.setAttribute("points", "9,20 21,10 33,6 45,4 57,3");
        p.setAttribute("fill", "none"); p.setAttribute("stroke", line); p.setAttribute("stroke-width", "2");
        svg.appendChild(p);
        return svg;
    }

    public destroy(): void {
        // Un timeout vivo sobre un visual retirado dispararía un aviso de compra
        // sin visual al que pertenecer.
        this.cancelLicenseIcon();
        if (this.rangeTimer !== null) { window.clearTimeout(this.rangeTimer); this.rangeTimer = null; }
        if (this.zoomFrame !== null) { window.cancelAnimationFrame(this.zoomFrame); this.zoomFrame = null; }
        this.container.remove();
    }
}
