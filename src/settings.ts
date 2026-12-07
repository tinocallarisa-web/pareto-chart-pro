"use strict";

import powerbi from "powerbi-visuals-api";
import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";
import { FONT_STACK, TEXT_DEFAULTS } from "./comun/tipografia";
import { dataViewWildcard } from "powerbi-visuals-utils-dataviewutils";

/** Limits of a number in the panel: the pasted format respects them too. */
const rango = (min: number, max: number) => ({
    minValue: { type: powerbi.visuals.ValidatorType.Min as const, value: min }, maxValue: { type: powerbi.visuals.ValidatorType.Max as const, value: max }
});

// ─── Aliases ──────────────────────────────────────────────────────────────────
import SimpleCard   = formattingSettings.SimpleCard;
import ColorPicker  = formattingSettings.ColorPicker;
import ToggleSwitch = formattingSettings.ToggleSwitch;
import NumUpDown    = formattingSettings.NumUpDown;
import TextInput    = formattingSettings.TextInput;
import Model        = formattingSettings.Model;
import AutoDropdown = formattingSettings.AutoDropdown;
import FontPicker   = formattingSettings.FontPicker;

// Every card and slice carries a displayNameKey: FormattingSettingsService gets the
// localization manager, and the key resolves against stringResources/<locale>. The
// English displayName stays as the fallback. Keys follow capabilities.json:
// Obj_<card> and Prop_<card>_<property>.

// ─── Pareto Card ──────────────────────────────────────────────────────────────
export class ParetoCard extends SimpleCard {
    name        = "pareto";
    displayName = "Pareto";
    displayNameKey = "Obj_pareto";

    // No value saved = a report made before 1.7: bins, as it was. A visual inserted in 1.7–1.9 saved "top15"; from 1.10, "bins".
    namedBars   = new AutoDropdown({ name: "namedBars", displayName: "Bars with names", displayNameKey: "Prop_pareto_namedBars", value: "bins" });
    namedMax    = new NumUpDown({ name: "namedMax", displayName: "Max named bars (Pro)", displayNameKey: "Prop_pareto_namedMax", value: 40 });
    binSizePct  = new NumUpDown({ name: "binSizePct",  displayName: "Bin size % of entities (Pro)", displayNameKey: "Prop_pareto_binSizePct", value: 5 });
    trimLower   = new NumUpDown({ name: "trimLower",   displayName: "Exclude bottom % entities (Pro)", displayNameKey: "Prop_pareto_trimLower", value: 0 });
    trimUpper   = new NumUpDown({ name: "trimUpper",   displayName: "Exclude top % entities (Pro)", displayNameKey: "Prop_pareto_trimUpper", value: 0 });
    // Conditional formatting needs BOTH of these, and instanceKind alone is the
    // trap: it makes the fx button appear while Power BI still has no scope to
    // write the resolved rule into, so nothing ever reaches the dataView.
    //
    //   instanceKind 3 = VisualEnumerationInstanceKinds.ConstantOrRule
    //                    (const enum — cannot be referenced at runtime)
    //   selector       = dataViewWildcard.createDataViewWildcardSelector(
    //                        DataViewWildcardMatchingOption.InstancesAndTotals)
    //                    inlined verbatim so we do not pull in
    //                    powerbi-visuals-utils-dataviewutils for one object literal.
    //
    // With the wildcard selector in place, Power BI resolves the rule per entity
    // and hands the colors back on categorical.categories[0].objects[i].
    barColor    = new ColorPicker({
        name: "barColor",
        displayName: "Bar color",
        displayNameKey: "Prop_pareto_barColor",
        value: { value: "#4472C4" },
        // 1.8: el selector se crea con la función de Microsoft (OKviz solo reconoce el fx así; el resultado es el mismo).
        selector: dataViewWildcard.createDataViewWildcardSelector(dataViewWildcard.DataViewWildcardMatchingOption.InstancesAndTotals),
        instanceKind: 3,
        // 1.6: el color FIJO se guarda a nivel general (metadata.objects); solo las reglas se evalúan por entidad.
        // Sin esto el fijo se guardaba entidad a entidad (ver uniformBarColor en visual.ts, que se queda para los
        // informes guardados antes de la 1.6).
        altConstantSelector: null as any,
    });
    barOpacity  = new NumUpDown({ name: "barOpacity",  displayName: "Bar opacity %", displayNameKey: "Prop_pareto_barOpacity", value: 85, options: rango(0, 100) });
    borderColor = new ColorPicker({ name: "borderColor", displayName: "Border color", displayNameKey: "Prop_pareto_borderColor", value: { value: "#2E5BA8" } });
    borderWidth = new NumUpDown({ name: "borderWidth", displayName: "Border width", displayNameKey: "Prop_pareto_borderWidth", value: 0, options: rango(0, 10) });
    barGap      = new NumUpDown({ name: "barGap",      displayName: "Bar gap px",   displayNameKey: "Prop_pareto_barGap", value: 2, options: rango(0, 40) });
    ibcsMode    = new ToggleSwitch({ name: "ibcsMode",  displayName: "IBCS-style monochrome", displayNameKey: "Prop_pareto_ibcsMode", value: false });

    slices = [
        this.namedBars, this.namedMax, this.binSizePct, this.trimLower, this.trimUpper,
        this.barColor, this.barOpacity,
        this.borderColor, this.borderWidth, this.barGap,
        this.ibcsMode,
    ];
}

// ─── Threshold Colors Card ────────────────────────────────────────────────────
export class ThresholdColorsCard extends SimpleCard {
    name        = "thresholdColors";
    displayName = "Threshold Colors";
    displayNameKey = "Obj_thresholdColors";

    show           = new ToggleSwitch({ name: "show",           displayName: "Color bars by threshold", displayNameKey: "Prop_thresholdColors_show", value: false });
    thresholdValue = new NumUpDown({    name: "thresholdValue", displayName: "Threshold (cumulative %)", displayNameKey: "Prop_thresholdColors_thresholdValue", value: 80 });
    withinColor    = new ColorPicker({  name: "withinColor",    displayName: "Within threshold",  displayNameKey: "Prop_thresholdColors_withinColor", value: { value: "#4472C4" } });
    beyondColor    = new ColorPicker({  name: "beyondColor",    displayName: "Beyond threshold",  displayNameKey: "Prop_thresholdColors_beyondColor", value: { value: "#C6CFDF" } });
    highlightCrossing = new ToggleSwitch({ name: "highlightCrossing", displayName: "Highlight crossing bin", displayNameKey: "Prop_thresholdColors_highlightCrossing", value: true });
    crossingColor  = new ColorPicker({  name: "crossingColor",  displayName: "Crossing bin color", displayNameKey: "Prop_thresholdColors_crossingColor", value: { value: "#ED7D31" } });

    slices = [
        this.show, this.thresholdValue,
        this.withinColor, this.beyondColor,
        this.highlightCrossing, this.crossingColor,
    ];
}

// ─── Axes Card ────────────────────────────────────────────────────────────────
export class AxesCard extends SimpleCard {
    name        = "axes";
    displayName = "Axes";
    displayNameKey = "Obj_axes";

    axisColor  = new ColorPicker({ name: "axisColor",  displayName: "Axis text color", displayNameKey: "Prop_axes_axisColor", value: { value: "#444444" } });
    gridColor  = new ColorPicker({ name: "gridColor",  displayName: "Grid color",      displayNameKey: "Prop_axes_gridColor", value: { value: "#e0e0e0" } });
    fontSize   = new NumUpDown({ name: "fontSize",     displayName: "Font size",       displayNameKey: "Prop_axes_fontSize", value: TEXT_DEFAULTS.axis, options: rango(6, 60) });   // pt (antes px)
    fontFamily = new FontPicker({ name: "fontFamily", displayName: "Font", displayNameKey: "Prop_axes_fontFamily", value: FONT_STACK });
    showXLabel = new ToggleSwitch({ name: "showXLabel", displayName: "Show X axis label", displayNameKey: "Prop_axes_showXLabel", value: true });
    showYLabel = new ToggleSwitch({ name: "showYLabel", displayName: "Show Y axis label", displayNameKey: "Prop_axes_showYLabel", value: true });

    slices = [this.axisColor, this.gridColor, this.fontFamily, this.fontSize, this.showXLabel, this.showYLabel];
}

// ─── Range bar (1.7) ──────────────────────────────────────────────────────────
export class RangeBarCard extends SimpleCard {
    name        = "rangeBar";
    displayName = "Range bar";
    displayNameKey = "Obj_rangeBar";

    show      = new ToggleSwitch({ name: "show",      displayName: "Show range bar", displayNameKey: "Prop_rangeBar_show", value: true });
    shortcuts = new ToggleSwitch({ name: "shortcuts", displayName: "Shortcuts and summary (Pro)", displayNameKey: "Prop_rangeBar_shortcuts", value: true });
    // No colour saved = the cumulative line's colour (getFormattingModel shows the one painted).
    color     = new ColorPicker({  name: "color",     displayName: "Range color", displayNameKey: "Prop_rangeBar_color", value: { value: "#ED7D31" } });

    slices = [this.show, this.shortcuts, this.color];
}

// ─── Cumulative Line Card ─────────────────────────────────────────────────────
export class CumulativeLineCard extends SimpleCard {
    name        = "cumulativeLine";
    displayName = "Cumulative Line";
    displayNameKey = "Obj_cumulativeLine";

    lineColor = new ColorPicker({ name: "lineColor", displayName: "Line color", displayNameKey: "Prop_cumulativeLine_lineColor", value: { value: "#ED7D31" } });
    lineWidth = new NumUpDown({ name: "lineWidth",   displayName: "Line width", displayNameKey: "Prop_cumulativeLine_lineWidth", value: 2, options: rango(0, 12) });
    showDots  = new ToggleSwitch({ name: "showDots", displayName: "Show dots",  displayNameKey: "Prop_cumulativeLine_showDots", value: true });
    dotRadius = new NumUpDown({ name: "dotRadius",   displayName: "Dot radius", displayNameKey: "Prop_cumulativeLine_dotRadius", value: 4, options: rango(0, 20) });

    slices = [this.lineColor, this.lineWidth, this.showDots, this.dotRadius];
}

// ─── Reference Lines Card ─────────────────────────────────────────────────────
export class ReferenceLinesCard extends SimpleCard {
    name        = "referenceLines";
    displayName = "Reference Lines";
    displayNameKey = "Obj_referenceLines";

    showRef1  = new ToggleSwitch({ name: "showRef1", displayName: "Show line 1", displayNameKey: "Prop_referenceLines_showRef1", value: true });
    ref1Value = new NumUpDown({ name: "ref1Value",   displayName: "Line 1 — cumulative % threshold", displayNameKey: "Prop_referenceLines_ref1Value", value: 80 });
    ref1Color = new ColorPicker({ name: "ref1Color", displayName: "Line 1 color", displayNameKey: "Prop_referenceLines_ref1Color", value: { value: "#E84444" } });
    ref1Label = new TextInput({ name: "ref1Label",   displayName: "Line 1 label", displayNameKey: "Prop_referenceLines_ref1Label", value: "80%", placeholder: "80%" });
    ref1Width = new NumUpDown({ name: "ref1Width",   displayName: "Line 1 width", displayNameKey: "Prop_referenceLines_ref1Width", value: 1.5, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 0.5 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 6 } } });

    showRef2  = new ToggleSwitch({ name: "showRef2", displayName: "Show line 2", displayNameKey: "Prop_referenceLines_showRef2", value: false });
    ref2Value = new NumUpDown({ name: "ref2Value",   displayName: "Line 2 — cumulative % threshold", displayNameKey: "Prop_referenceLines_ref2Value", value: 60 });
    ref2Color = new ColorPicker({ name: "ref2Color", displayName: "Line 2 color", displayNameKey: "Prop_referenceLines_ref2Color", value: { value: "#9B59B6" } });
    ref2Label = new TextInput({ name: "ref2Label",   displayName: "Line 2 label", displayNameKey: "Prop_referenceLines_ref2Label", value: "60%", placeholder: "60%" });
    ref2Width = new NumUpDown({ name: "ref2Width",   displayName: "Line 2 width", displayNameKey: "Prop_referenceLines_ref2Width", value: 1.5, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 0.5 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 6 } } });

    showRef3  = new ToggleSwitch({ name: "showRef3", displayName: "Show line 3 (Pro)", displayNameKey: "Prop_referenceLines_showRef3", value: false });
    ref3Value = new NumUpDown({ name: "ref3Value",   displayName: "Line 3 — cumulative % threshold (Pro)", displayNameKey: "Prop_referenceLines_ref3Value", value: 50 });
    ref3Color = new ColorPicker({ name: "ref3Color", displayName: "Line 3 color (Pro)", displayNameKey: "Prop_referenceLines_ref3Color", value: { value: "#27AE60" } });
    ref3Label = new TextInput({ name: "ref3Label",   displayName: "Line 3 label (Pro)", displayNameKey: "Prop_referenceLines_ref3Label", value: "50%", placeholder: "50%" });
    // 1.9: fuente y tamaño de las etiquetas (antes los de los ejes; sin elegir, los siguen).
    labelFontFamily = new FontPicker({ name: "labelFontFamily", displayName: "Label font", displayNameKey: "Prop_referenceLines_labelFontFamily", value: FONT_STACK });
    labelFontSize   = new NumUpDown({ name: "labelFontSize", displayName: "Label font size", displayNameKey: "Prop_referenceLines_labelFontSize", value: TEXT_DEFAULTS.axis, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 6 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 60 } } });
    labelBold       = new ToggleSwitch({ name: "labelBold", displayName: "Bold label", displayNameKey: "Prop_referenceLines_labelBold", value: true });
    ref3Width = new NumUpDown({ name: "ref3Width",   displayName: "Line 3 width (Pro)", displayNameKey: "Prop_referenceLines_ref3Width", value: 1.5, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 0.5 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 6 } } });

    slices = [
        this.showRef1, this.ref1Value, this.ref1Color, this.ref1Label, this.ref1Width,
        this.showRef2, this.ref2Value, this.ref2Color, this.ref2Label, this.ref2Width,
        this.showRef3, this.ref3Value, this.ref3Color, this.ref3Label, this.ref3Width,
        this.labelFontFamily, this.labelFontSize, this.labelBold,
    ];
}

// ─── Summary Card (Free) ──────────────────────────────────────────────────────
export class SummaryCard extends SimpleCard {
    name        = "summary";
    displayName = "Summary";
    displayNameKey = "Obj_summary";

    show     = new ToggleSwitch({ name: "show",     displayName: "Show summary", displayNameKey: "Prop_summary_show", value: true });
    fontSize = new NumUpDown({    name: "fontSize", displayName: "Font size",    displayNameKey: "Prop_summary_fontSize", value: TEXT_DEFAULTS.dataLabel, options: rango(6, 60) });   // pt (antes 12 px)
    fontFamily = new FontPicker({ name: "fontFamily", displayName: "Font", displayNameKey: "Prop_summary_fontFamily", value: FONT_STACK });
    color    = new ColorPicker({  name: "color",    displayName: "Color",        displayNameKey: "Prop_summary_color", value: { value: "#333333" } });

    slices = [this.show, this.fontFamily, this.fontSize, this.color];
}

// ─── Comparison Card (Pro) ────────────────────────────────────────────────────
export class ComparisonCard extends SimpleCard {
    name        = "comparison";
    displayName = "Comparison (Pro)";
    displayNameKey = "Obj_comparison";

    showBars  = new ToggleSwitch({ name: "showBars",  displayName: "Show comparison bars", displayNameKey: "Prop_comparison_showBars", value: true });
    barColor  = new ColorPicker({  name: "barColor",  displayName: "Comparison bar color", displayNameKey: "Prop_comparison_barColor", value: { value: "#8C8C8C" } });
    showLine  = new ToggleSwitch({ name: "showLine",  displayName: "Show comparison line", displayNameKey: "Prop_comparison_showLine", value: true });
    lineColor = new ColorPicker({  name: "lineColor", displayName: "Comparison line color", displayNameKey: "Prop_comparison_lineColor", value: { value: "#8C8C8C" } });
    showPills = new ToggleSwitch({ name: "showPills", displayName: "Show change (pp) per bar", displayNameKey: "Prop_comparison_showPills", value: true });
    upColor   = new ColorPicker({  name: "upColor",   displayName: "Increase color", displayNameKey: "Prop_comparison_upColor", value: { value: "#2E7D32" } });
    downColor = new ColorPicker({  name: "downColor", displayName: "Decrease color", displayNameKey: "Prop_comparison_downColor", value: { value: "#C62828" } });
    // 1.9: los valores de cambio (pp) se configuran como cualquier texto: fuente, tamaño (pt) y negrita.
    pillFontFamily = new FontPicker({ name: "pillFontFamily", displayName: "Change font", displayNameKey: "Prop_comparison_pillFontFamily", value: FONT_STACK });
    pillFontSize   = new NumUpDown({  name: "pillFontSize",   displayName: "Change font size", displayNameKey: "Prop_comparison_pillFontSize", value: TEXT_DEFAULTS.dataLabel, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 6 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 60 } } });
    pillBold       = new ToggleSwitch({ name: "pillBold",     displayName: "Bold change", displayNameKey: "Prop_comparison_pillBold", value: true });

    slices = [this.showBars, this.barColor, this.showLine, this.lineColor, this.showPills, this.pillFontFamily, this.pillFontSize, this.pillBold, this.upColor, this.downColor];
}

// ─── Small Multiples Card (Pro) ───────────────────────────────────────────────
export class SmallMultiplesCard extends SimpleCard {
    name        = "smallMultiples";
    displayName = "Small multiples (Pro)";
    displayNameKey = "Obj_smallMultiples";

    // The 9 options common to the collection (05-11-2026), with Histogram's internal names. Gap keeps 14, Pareto's
    // spacing before 1.7, and the title stays bold as it was.
    columns       = new NumUpDown({   name: "columns",       displayName: "Columns (0 = automatic)", displayNameKey: "Prop_smallMultiples_columns", value: 0, options: rango(0, 20) });
    gap           = new NumUpDown({   name: "gap",           displayName: "Space between panels", displayNameKey: "Prop_smallMultiples_gap", value: 14, options: rango(0, 60) });
    titleFontSize = new NumUpDown({   name: "titleFontSize", displayName: "Title size", displayNameKey: "Prop_smallMultiples_titleFontSize", value: TEXT_DEFAULTS.smTitle, options: rango(6, 60) });   // pt
    titleFontFamily = new FontPicker({ name: "titleFontFamily", displayName: "Title font", displayNameKey: "Prop_smallMultiples_titleFontFamily", value: FONT_STACK });
    titleColor    = new ColorPicker({ name: "titleColor",    displayName: "Title color", displayNameKey: "Prop_smallMultiples_titleColor", value: { value: "#333333" } });
    titleBold     = new ToggleSwitch({ name: "titleBold",    displayName: "Bold title", displayNameKey: "Prop_smallMultiples_titleBold", value: true });
    titleAlign    = new AutoDropdown({ name: "titleAlign",   displayName: "Title alignment", displayNameKey: "Prop_smallMultiples_titleAlign", value: "left" });
    background    = new ColorPicker({ name: "background",    displayName: "Panel background", displayNameKey: "Prop_smallMultiples_background", value: { value: "" } });
    border        = new ToggleSwitch({ name: "border",       displayName: "Panel border", displayNameKey: "Prop_smallMultiples_border", value: false });
    borderColor   = new ColorPicker({ name: "borderColor",   displayName: "Panel border color", displayNameKey: "Prop_smallMultiples_borderColor", value: { value: "#E1DFDD" } });

    slices = [this.columns, this.gap, this.titleFontFamily, this.titleFontSize, this.titleColor, this.titleBold, this.titleAlign,
        this.background, this.border, this.borderColor];
}

// ─── ABC Zones Card (Pro) ─────────────────────────────────────────────────────
export class AbcZonesCard extends SimpleCard {
    name        = "abcZones";
    displayName = "ABC zones (Pro)";
    displayNameKey = "Obj_abcZones";

    show       = new ToggleSwitch({ name: "show",       displayName: "Show ABC zones", displayNameKey: "Prop_abcZones_show", value: false });
    aCut       = new NumUpDown({    name: "aCut",       displayName: "Class A up to (cumulative %)", displayNameKey: "Prop_abcZones_aCut", value: 80 });
    bCut       = new NumUpDown({    name: "bCut",       displayName: "Class B up to (cumulative %)", displayNameKey: "Prop_abcZones_bCut", value: 95 });
    aColor     = new ColorPicker({  name: "aColor",     displayName: "Class A color", displayNameKey: "Prop_abcZones_aColor", value: { value: "#2B6CB0" } });
    bColor     = new ColorPicker({  name: "bColor",     displayName: "Class B color", displayNameKey: "Prop_abcZones_bColor", value: { value: "#3E9C5B" } });
    cColor     = new ColorPicker({  name: "cColor",     displayName: "Class C color", displayNameKey: "Prop_abcZones_cColor", value: { value: "#A0A0A0" } });
    // 1.7, as in Bubble & Scatter: on a strong panel background the tint muddies the chart; 0 leaves only the labels.
    zoneOpacity = new NumUpDown({ name: "zoneOpacity", displayName: "Zone opacity %", displayNameKey: "Prop_abcZones_zoneOpacity", value: 12, options: rango(0, 100) });
    showLabels = new ToggleSwitch({ name: "showLabels", displayName: "Show zone labels", displayNameKey: "Prop_abcZones_showLabels", value: true });
    // 1.7, as in Bubble & Scatter: the labels sit over the bars and the line, so their size and background matter.
    labelSize      = new NumUpDown({   name: "labelSize",      displayName: "Label font size", displayNameKey: "Prop_abcZones_labelSize", value: TEXT_DEFAULTS.dataLabel, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 6 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 60 } } });   // pt (antes 10 px)
    labelFontFamily = new FontPicker({ name: "labelFontFamily", displayName: "Label font", displayNameKey: "Prop_abcZones_labelFontFamily", value: FONT_STACK });
    labelColor     = new ColorPicker({ name: "labelColor",     displayName: "Label colour", displayNameKey: "Prop_abcZones_labelColor", value: { value: "" } });
    labelBg        = new ColorPicker({ name: "labelBg",        displayName: "Label background", displayNameKey: "Prop_abcZones_labelBg", value: { value: "#FFFFFF" } });
    labelBgOpacity = new NumUpDown({   name: "labelBgOpacity", displayName: "Label background opacity %", displayNameKey: "Prop_abcZones_labelBgOpacity", value: 85, options: rango(0, 100) });

    slices = [this.show, this.aCut, this.bCut, this.aColor, this.bColor, this.cColor, this.zoneOpacity, this.showLabels,
        this.labelFontFamily, this.labelSize, this.labelColor, this.labelBg, this.labelBgOpacity];
}

// ─── Annotations Card (Pro, 1.10) ─────────────────────────────────────────────
// The text comes from the Annotation field; this card only says how it looks.
export class AnnotationsCard extends SimpleCard {
    name        = "annotations";
    displayName = "Annotations (Pro)";
    displayNameKey = "Obj_annotations";

    show       = new ToggleSwitch({ name: "show",       displayName: "Show annotations", displayNameKey: "Prop_annotations_show", value: true });
    maxNotes   = new NumUpDown({    name: "maxNotes",   displayName: "Notes written on the chart (max)", displayNameKey: "Prop_annotations_maxNotes", value: 5, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 0 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 12 } } });
    fontFamily = new FontPicker({   name: "fontFamily", displayName: "Font", displayNameKey: "Prop_annotations_fontFamily", value: FONT_STACK });
    fontSize   = new NumUpDown({    name: "fontSize",   displayName: "Font size", displayNameKey: "Prop_annotations_fontSize", value: TEXT_DEFAULTS.dataLabel, options: { minValue: { type: powerbi.visuals.ValidatorType.Min, value: 6 }, maxValue: { type: powerbi.visuals.ValidatorType.Max, value: 24 } } });
    color      = new ColorPicker({  name: "color",      displayName: "Text color", displayNameKey: "Prop_annotations_color", value: { value: "#252423" } });
    background = new ColorPicker({  name: "background", displayName: "Note background", displayNameKey: "Prop_annotations_background", value: { value: "#FFFFFF" } });
    lineColor  = new ColorPicker({  name: "lineColor",  displayName: "Note line color", displayNameKey: "Prop_annotations_lineColor", value: { value: "#605E5C" } });

    slices = [this.show, this.maxNotes, this.fontFamily, this.fontSize, this.color, this.background, this.lineColor];
}

// ─── Value Labels Card ────────────────────────────────────────────────────────
export class ValueLabelsCard extends SimpleCard {
    name        = "valueLabels";
    displayName = "Value Labels (Pro)";
    displayNameKey = "Obj_valueLabels";

    show        = new ToggleSwitch({ name: "show",        displayName: "Show",        displayNameKey: "Prop_valueLabels_show", value: true });
    fontSize    = new NumUpDown({ name: "fontSize",       displayName: "Font size",   displayNameKey: "Prop_valueLabels_fontSize", value: TEXT_DEFAULTS.dataLabel, options: rango(6, 60) });   // pt
    fontFamily  = new FontPicker({ name: "fontFamily", displayName: "Font", displayNameKey: "Prop_valueLabels_fontFamily", value: FONT_STACK });
    color       = new ColorPicker({ name: "color",        displayName: "Color",       displayNameKey: "Prop_valueLabels_color", value: { value: "#444444" } });
    showPercent = new ToggleSwitch({ name: "showPercent", displayName: "Show % sign", displayNameKey: "Prop_valueLabels_showPercent", value: true });

    slices = [this.show, this.fontFamily, this.fontSize, this.color, this.showPercent];
}

// ─── Root Model ───────────────────────────────────────────────────────────────
// ─── Style template (1.6) ─────────────────────────────────────────────────────
// Las opciones y su traducción salen del enum de capabilities.json (AutoDropdown).
export class StyleCard extends SimpleCard {
    name = "style";
    displayName = "Style template";
    displayNameKey = "Obj_style";
    template = new AutoDropdown({ name: "template", displayName: "Template", displayNameKey: "Prop_style_template", value: "report" });
    guide    = new ToggleSwitch({ name: "guide", displayName: "Setup guide", displayNameKey: "Prop_style_guide", value: true });
    // 1.10: abre el panel de copiar y pegar formato (src/comun/plantilla.ts). Se apaga solo al aplicar o cerrar.
    copyFormat = new ToggleSwitch({ name: "copyFormat", displayName: "Copy or paste format", displayNameKey: "Prop_style_copyFormat", value: false });
    slices = [this.template, this.copyFormat, this.guide];
}

// ─── Legend (1.6) ─────────────────────────────────────────────────────────────
export class LegendCard extends SimpleCard {
    name = "legend";
    displayName = "Legend";
    displayNameKey = "Obj_legend";
    show     = new ToggleSwitch({ name: "show", displayName: "Show legend", displayNameKey: "Prop_legend_show", value: false });
    position = new AutoDropdown({ name: "position", displayName: "Position", displayNameKey: "Prop_legend_position", value: "top" });
    title    = new TextInput({ name: "title", displayName: "Title", displayNameKey: "Prop_legend_title", value: "", placeholder: "" });
    fontSize = new NumUpDown({ name: "fontSize", displayName: "Font size", displayNameKey: "Prop_legend_fontSize", value: TEXT_DEFAULTS.legend, options: rango(6, 60) });   // pt
    fontFamily = new FontPicker({ name: "fontFamily", displayName: "Font", displayNameKey: "Prop_legend_fontFamily", value: FONT_STACK });
    color    = new ColorPicker({ name: "color", displayName: "Text color", displayNameKey: "Prop_legend_color", value: { value: "#605E5C" } });
    slices = [this.show, this.position, this.title, this.fontFamily, this.fontSize, this.color];
}

// ─── Accessibility (1.8) ──────────────────────────────────────────────────────
// La misma tarjeta que Box & Whisker, Radar, Bullet y Histogram. Gratis.
export class AccessibilityCard extends SimpleCard {
    name = "accessibility";
    displayName = "Accessibility";
    displayNameKey = "Obj_accessibility";
    highContrast = new AutoDropdown({ name: "highContrast", displayName: "High contrast", displayNameKey: "Prop_accessibility_highContrast", value: "auto" });
    focusColor   = new ColorPicker({ name: "focusColor", displayName: "Focus color", displayNameKey: "Prop_accessibility_focusColor", value: { value: "#000000" } });
    focusWidth   = new NumUpDown({ name: "focusWidth", displayName: "Focus width", displayNameKey: "Prop_accessibility_focusWidth", value: 3 });
    minTextSize  = new NumUpDown({ name: "minTextSize", displayName: "Minimum text size", displayNameKey: "Prop_accessibility_minTextSize", value: TEXT_DEFAULTS.minText });   // pt
    slices = [this.highContrast, this.focusColor, this.focusWidth, this.minTextSize];
}

export class ParetoFormattingSettings extends Model {
    style           = new StyleCard();
    pareto          = new ParetoCard();
    summary         = new SummaryCard();
    thresholdColors = new ThresholdColorsCard();
    axes            = new AxesCard();
    rangeBar        = new RangeBarCard();
    cumulativeLine  = new CumulativeLineCard();
    referenceLines  = new ReferenceLinesCard();
    comparison      = new ComparisonCard();
    smallMultiples  = new SmallMultiplesCard();
    abcZones        = new AbcZonesCard();
    annotations     = new AnnotationsCard();
    valueLabels     = new ValueLabelsCard();
    legend          = new LegendCard();
    accessibility   = new AccessibilityCard();

    // Common order of the collection (05-11-2026): Style template, the visual's own cards from most to least used,
    // axes, legend, small multiples. Only the order shown changes: no object or property was renamed.
    cards = [
        this.style,
        this.pareto,
        this.summary,
        this.cumulativeLine,
        this.referenceLines,
        this.thresholdColors,
        this.abcZones,
        this.valueLabels,
        this.annotations,
        this.comparison,
        this.rangeBar,
        this.axes,
        this.legend,
        this.smallMultiples,
        this.accessibility,
    ];
}
