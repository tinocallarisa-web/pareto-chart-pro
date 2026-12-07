# Tips & Hints — Pareto Chart Pro (v1.10.0.0)

## Getting started
1. **Entity** — a categorical dimension (Customer, Product, SKU, Supplier). A hierarchy here enables drilldown.
2. **Value** — a numeric measure (Sales, Revenue, Liters, Defect count).
3. **Tooltips** — up to 10 extra measures (Profit, Margin %, Quantity) shown on hover and on keyboard focus.
4. **Comparison value** *(Pro)* — last year's measure, to compare concentration between periods.
5. **Small multiples** *(Pro)* — a field such as Region or Plant, for one Pareto per value.
6. **Annotation** *(Pro)* — a text measure: the note to write on that entity's bar, blank for the rest.

No pre-sorting, no cumulative measure in DAX. Ranking, named bars and the cumulative line are automatic.

## New in 1.10.0.0

- **A new visual starts in bins of entities** (free): each bar is 20 % of your customers, best first. The line passes
  through the real cumulative of each customer and the 80 % line crosses at the exact share, the figure in the summary
  sentence. For names, *Format → Pareto → Bars with names → Top 15 by name + rest*.
- **Two Paretos, one filters the other** (free). Same Entity and Value in both. Click a bar of the first, or drag its
  range bar, and the second is recalculated with only those customers. In the second choose *Format → Pareto → Bars with
  names → Top 15 by name + rest* to read who they are, and title it *Within the selection*: its percentages are of the
  selection, not of the total.
- **Annotations** *(Pro)*. A text measure in **Annotation** writes a note on the bars you choose, for example
  `Note = SWITCH ( SELECTEDVALUE ( Sales[Customer ID] ), "C00574", "Price up 6% since May" )`. Use the column you have in
  Entity. A dot instead of a note means there was no room: hover the bar.
- **Copy and paste format** (free). *Format → Style template → Copy or paste format*, **Copy this format**; on the other
  Pareto, the same switch, Ctrl+V and **Apply**. Same report or a different one. Data, texts, fx rules, thresholds and how
  entities are grouped are not copied, nor Power BI's *General* tab (title, background, border).
- **Small tiles:** below about 760 × 440 the whole chart shrinks, not only the text. If the text is still large, lower
  *Minimum text size*.
- **Legend title** (*Format → Legend → Title*).
- **Rank bars as wide as their entities.** With *Top 15 by name + rest*, a bar like *#16–62* is as wide as the entities
  it holds and as tall as their average: its area is its real total. The 80 % line crosses at the exact entity, labelled
  with its rank (*#32*).

## New in 1.9.0.0

- **A font for every text** — axes, value labels, summary, ABC zone labels, reference-line labels, comparison changes, legend and panel titles. A text without its own font takes the axes font.
- **Sizes in points**, like the native visuals (9 pt; panel titles 10 pt; minimum 7 pt). Below about 760 × 440 the whole chart's text shrinks with the visual, never below *Minimum text size*.
- **Reference lines:** a width per line, and label font, size and bold.
- **Comparison changes (Pro):** font, size and bold; on narrow bars they shrink to fit.
- **Right-click on a bar that groups several entities** opens the visual's menu (it used to act on the first entity only).
- **Text looks larger after updating?** Lower the size (12 → 9). **Smaller on a small tile?** It shrinks with the visual down to Minimum text size; raise that.
- **Updating from 1.8:** a size you set by hand looks a third larger — lower it (e.g. 12 → 9).

## New in 1.8.0.0

- **Accessibility card** (*Format → Accessibility*, the last card, free). **High contrast**: *Automatic*
  follows the Windows contrast theme; **On** draws the chart in black on white for everyone, whatever their
  Windows setting — use it for a report that will be projected, printed or read by someone who needs it.
  **Focus color** and **Focus width** (1–6 px, 3 by default) set the ring around the bar that has the keyboard
  focus. **Minimum text size** (6–24, 6 by default): the axes, value labels, summary, legend, small-multiple
  titles, ABC zone labels, reference-line labels and the visual's own small notices are never drawn smaller.
- **Pro preview watermark:** the same as every TCViz visual — "Pro preview" and the Pro features in use,
  centred, never over your data. Only while you edit without a licence.
- **"IBCS Mode (Standardized)" is now called "IBCS-style monochrome".** Same switch in the Pareto card, same
  look; reports that use it do not change.

### Troubleshooting 1.8

- **I cannot find "IBCS Mode" any more.** It is the same switch, now labelled *IBCS-style monochrome*, in
  *Format → Pareto*.
- **The chart turned black and white.** *Format → Accessibility → High contrast* is set to **On**. Set it
  back to *Automatic* to follow Windows again.
- **I lowered a font size and the text did not shrink.** *Minimum text size* in the Accessibility card wins
  over the other cards and the style templates. Lower it (6 is the smallest).
- **I cannot see which bar has the keyboard focus.** Raise *Focus width* or pick a *Focus color* that
  contrasts with your bars. In a Windows contrast theme the ring takes the theme's selection colour.
- **The watermark appeared in the middle of the chart.** You are editing without a licence and a Pro
  setting is on; the watermark lists which. It never covers the data and is not shown in reading view.

## New in 1.7.0.0

- **Bars with names** (*Format → Pareto → Bars with names*), with more than 30 entities. **Top 15 by name +
  rest** (free, the default for new visuals in 1.7–1.9): the 15 largest by name, then up to four bars by rank
  (*#16–62*), drawn lighter at the **average share per entity** so the curve keeps falling; the cumulative
  line and the tooltip keep the real totals. **Vital few by name + rest** *(Pro)*: every entity up to the
  threshold by name, capped by *Max named bars* (10–50, 40 by default). **Bins of entities** is the chart of
  earlier versions, and reports made before 1.7 keep it.
- **Range bar.** Two handles under the chart, by rank: drag them (or use the arrow keys) and, when you let go,
  the page is filtered to exactly those entities. *(Pro)* Vital few, A, B, C and Tail in one click, and a
  summary of the range. If another filter changes the data, it says **Range out of date** with Reapply /
  Clear — it never reapplies by itself. Not shown with small multiples.
- **Comparison** *(Pro)* on named bars: ▲3 / ▼2 / new next to each name, "Rank #4 (was #7)" in the tooltip,
  and "· N no longer among them" in the summary — hover it for the names.
- **Report theme** is the default style: your report's theme colours. Choose **Clean** for the look of 1.6.
  Six collection styles in Pro: Boardroom, Ledger, Editorial, Signal, Aurora, Terrace.
- **ABC zones** *(Pro)*: zone opacity (0 = labels only) and label size, colour and background.
  **Small multiples** *(Pro)*: spacing, bold and aligned titles, panel background and border.

## New in 1.6.0.0

- **Setup guide.** While you edit, a panel in the corner lists your fields and lets you **try each Pro
  feature on your own data** with one click — finer 5% bins, ABC classes, value labels, a third reference
  line — then offers the style templates. Reopen it under *Format → Style template → Setup guide*.
- **Style templates:** Clean, Minimal, Contrast, Soft, Compact and IBCS style. Choosing one replaces the
  colours and sizes it defines; your other settings stay.
- **Legend** (*Format → Legend*), **format on the canvas**, **12 languages**, dynamic format strings.
- **Small tiles:** value labels that do not fit their bar are left out; the share is still in the tooltip.

## New in 1.5.0.0

- **Summary sentence.** *"1,120 of 5,000 entities (22.4%) make 80% of the total"* — counted entity by
  entity, so it is exact at any bin size. The threshold is reference line 1 (80% by default).
- **Named bars.** With 30 entities or fewer (segments, defect types, a drilled-down level) you get one
  bar per entity with its name — the classic Pareto. Above 30, bins.
- **Period comparison** *(Pro)*. Grey comparison bars, a dashed cumulative line and a pill per bar with
  the change in share in **percentage points** (20% → 23% is +3 pp, not +3%). With bins each period is
  ranked on its own — the first bar compares this year's top 20% with last year's top 20%, whoever they
  are. With named bars it is the same entity. New and lost customers count as zero in the year they
  have no value.
- **Small multiples** *(Pro)*. One Pareto per region, plant or product line, on a shared scale. Clicking
  a bar filters the report to those entities in that panel; Ctrl+click adds bars within the same panel.
- **ABC zones** *(Pro)*. Classes A (to 80%), B (to 95%) and C shaded behind the bars, cut at the exact
  entity, each labelled with its share of entities.
- **Highlighting from other visuals** draws the highlighted part of each bar. If you want the Pareto
  recalculated instead, set that interaction to *Filter* in **Format → Edit interactions**.
- **Number formats and language.** Tooltip values use the measure's format from the model; percentages
  follow the report's locale. Twelve languages since 1.6.

## Bin size is the scale control, not a cosmetic setting

Each bar is a bin holding a share of your ranked entities. Clicking a bar asks Power BI to filter the
rest of the report by **every entity behind it**, and Power BI carries that as a list of values. Past
roughly 10,000 values the query becomes too heavy, so the bin size decides whether a model of a given
size stays clickable:

```
maximum bin size % = 1,000,000 ÷ number of entities
```

| Entities | Largest filterable bin | Bars |
|---|---|---|
| up to 50,000 | 20% — no constraint | 5 |
| 100,000 | 10% | 10 |
| 250,000 | 4% | 25 |
| 500,000 | 2% | 50 |
| 1,000,000 | 1% | 100 |

Measured response, on a 500,000-entity model in Power BI Service:

| Entities per bar | Imported model | Live connection |
|---|---|---|
| up to 5,000 | instant | comfortable |
| 5,000 – 10,000 | fluid | slow but works |
| above 10,000 | the visual declines to filter and says so | |

A live connection sends the query to the remote model, so it is the slower case — and the one most
enterprise reports use. **Bind a numeric key where you have one**: an integer costs far less per value
than a long text code, both when streaming toward Power BI's 100 MB ceiling and when filtering.

A good working pattern for very large models: read the chart at a comfortable bin size, and drop to a
smaller one when you actually want to click through to detail.

## Scale, and why you probably do not need DAX pre-grouping

In **Power BI Service** the visual streams data in segments and has been verified at **500,000
entities with slicers re-ranking correctly**. Power BI's ceilings apply: 1,048,576 rows and 100 MB.

In **Power BI Desktop** segment streaming is unavailable and the visual stops at 30,000 rows. That is
a Desktop platform behaviour, identical in Free and Pro. Build in Desktop, measure in Service.

> **Earlier versions of this guide recommended a DAX quantile column for models above 30,000
> entities. That advice is withdrawn for any report with slicers.** A calculated column is evaluated
> at refresh, not against the current filter context, so the groups are frozen: filter to one region
> and every entity keeps its label from the global ranking. The chart then shows the global groups
> restricted to that region, which is not the Pareto of that region — and with a strong filter the
> bars stop descending at all. The visual's own binning recalculates on every update, from data Power
> BI has already filtered, so it is the correct choice whenever slicers are in play.
>
> Pre-grouping remains valid for one case only: when the Pareto must always be measured over the
> complete universe and must **not** respond to slicers.

## Trimming outliers

The Pro `Exclude top %` / `Exclude bottom %` controls remove entities before binning. Two things to
know before using them.

**The denominator changes.** The cumulative line is recomputed over what remains, so after trimming
"80% of the total" means 80% of the trimmed total, not of your business.

**Excluding from the top is rarely what you want.** With binning an extreme entity is already diluted
across its bin, so the usual reason for trimming — one giant wrecking the scale — mostly does not
apply here. If you want to set a dominant cluster aside, a cleaner method is to use small bins (5% or
less) and simply read, or exclude, the first bar: the cut lands on a visible, labelled boundary and
nothing is hidden.

**Excluding from the bottom has a real use.** A long tail of dormant entities with near-zero value
barely affects the total but badly distorts the entity axis — "the top 20% of customers" is
meaningless when three quarters of them never buy.

If you need a precise cut, make it in the model rather than in the visual, where you have entity-level
granularity and the exclusion stays visible:

```dax
Grupo Pareto =
VAR Corte         = 0.01                                     -- top 1% excluded
VAR LitrosCliente = CALCULATE ( SUM ( 'sales_data'[liters_sku] ) )
VAR TotalClientes = COUNTROWS ( ALL ( 'clientes' ) )
VAR Ranking =
    RANKX ( ALL ( 'clientes' ), CALCULATE ( SUM ( 'sales_data'[liters_sku] ) ),
            LitrosCliente, DESC, Skip )
VAR Excluidos = ROUNDUP ( TotalClientes * Corte, 0 )
RETURN IF ( Ranking <= Excluidos, "Excluido", "Incluido" )
```

Returning a labelled `"Excluido"` group rather than `BLANK()` keeps those entities visible and lets you
filter them out at page level, where the filter pane shows what was removed. Note this is a calculated
column and carries the same static-groups caveat as above; and in a live connection to a shared
semantic model you cannot add calculated columns at all.

## Coloring bars

- **Bar color + `fx`** — rule-based conditional formatting. Power BI resolves the rule per entity, so
  each bar takes the color of its **top-ranked entity**. On a gradient, a bar shows where its largest
  member sits, not the average of the bin.
  > **On very large models the `fx` rule stops short.** Power BI resolves the rule per entity and
  > hands the resolved colors back with the categories, but above roughly a hundred thousand
  > entities it only delivers them for part of the data. The bars whose entities did come back are
  > colored by the rule; the rest fall back to the constant Bar color, so the chart looks
  > half-painted. This is a platform limit, not a setting: the visual cannot recompute a rule it is
  > never given. Measured at 500,000 entities — 4 bars of 20 colored. Under a few thousand entities
  > the rule resolves for everything. **Use Threshold Colors at that size**, which the visual
  > computes itself from the aggregated bins and which works at any size.
- **Threshold Colors** — colors bars by their position relative to a cumulative threshold, with an
  optional highlight on the crossing bin. For a Pareto this is usually the more useful of the two,
  and on a large model it is the only one that colors every bar.
- **IBCS-style monochrome** (*Format → Pareto*; "IBCS Mode" before 1.8) — neutral charcoal bars so the
  cumulative line and reference lines carry the message. A style inspired by IBCS notation.
- Precedence: high contrast → IBCS-style monochrome → Threshold Colors → a single color across every entity (a
  constant you picked) → `fx` rule per bin → constant Bar color.

## Keyboard

The chart is a single Tab stop. `←` `→` `↑` `↓` move between bins, `Home`/`End` jump to the ends,
`Enter`/`Space` select, `Ctrl`/`Cmd`+`Enter` adds to the selection, `Escape` clears, `Shift`+`F10`
opens the context menu. Tooltips open on focus, not only on hover. The focus ring's colour and width are
in *Format → Accessibility*.

The range bar's two handles are sliders of their own: arrows move one entity, `Shift`+arrow or
`Page Up`/`Page Down` a tenth of them, `Home`/`End` the ends, `Escape` clears the range.

## Free vs Pro

| Feature | Free | Pro |
|---|---|---|
| Pareto bars & cumulative line | ✓ | ✓ |
| Reference lines | up to 2 | up to 3 |
| Conditional formatting (`fx`) & Threshold Colors | ✓ | ✓ |
| Tooltips field well (10 measures) | ✓ | ✓ |
| IBCS-style monochrome | ✓ | ✓ |
| Keyboard navigation, high contrast | ✓ | ✓ |
| Accessibility card (forced high contrast, focus ring, minimum text size) | ✓ | ✓ |
| Entities | Verified at 500,000 entities (Power BI Service); Power BI Desktop: up to 30,000 rows | same |
| Top 15 by name + rank ranges | ✓ | ✓ |
| Vital few by name (up to 50) | — | ✓ |
| Range bar (drag, keyboard, filter by rank) | ✓ | ✓ |
| Range bar shortcuts and summary | — | ✓ |
| Report theme + six style templates | ✓ | ✓ |
| Six collection styles | — | ✓ |
| Bin size (Bins of entities) | fixed 20% (5 bars) | 1–20% (up to 100 bars) |
| Outlier trimming (top/bottom %) | — | ✓ |
| Value labels on bars | — | ✓ |
| Bar border & gap styling | ✓ | ✓ |
| Summary sentence, named bars, partial highlighting | ✓ | ✓ |
| Number formats from the model, 12 languages, legend, setup guide | ✓ | ✓ |
| Copy and paste format | ✓ | ✓ |
| Annotations on the bars | — | ✓ |
| Period comparison | — | ✓ |
| Small multiples | — | ✓ |
| ABC zones | — | ✓ |

### Try Pro before you buy

While you are editing a report **without a licence**, a Pro setting you turn on is drawn **working**,
under a *Pro preview* watermark that names the Pro features in use (centred, never over the data), and Power BI shows its own notice with the
Upgrade option. Turn the setting back off and the watermark goes with it.

In **reading view** — and anywhere Power BI cannot check licences, such as Publish to Web, embedding
or export — the Free result is drawn with no watermark and no prompt, so a published report never
uses a feature you have not paid for. The preview applies only to the setting you actually changed,
not to every Pro option at once. Pro comes with a 30-day free trial on AppSource.

Because bin size governs how many entities sit behind a bar, cross-filtering a model above roughly
50,000 entities in Bins of entities requires reducing the bin size — which is a Pro control. The
visual rejects more than 10,000 entities per filter, because above that Power BI degrades over a
live connection (measured). On the free tier, named bars and the range bar (up to 10,000 entities)
stay filterable at any model size.
