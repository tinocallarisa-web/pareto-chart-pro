# Certification Notes — Pareto Chart Pro v1.10.0.0

> 1.8.0.0: the text pasted into Partner Center is `CERTIFICATION-NOTES-SHORT.txt`; the full list of changes is in
> CHANGELOG.md. The 1.8 section below is the long form; the 1.7 and 1.5 sections and the reference sections still hold.

## New in 1.10.0.0

Privileges unchanged (`[]`). Nothing renamed or removed. Added: data role `annotation` (measure, text, Pro) with the object
`annotations` (`show`, `maxNotes`, `fontFamily`, `fontSize`, `color`, `background`, `lineColor`); `style.copyFormat` (opens
the copy/paste panel in edit mode, free); `legend.title`. The panel writes the format settings as text; *Apply* accepts
only properties that exist in the format pane, with their type and range, and saves them in one `persistProperties` call
after the click. It never reads the clipboard and the text holds no data. The drawing scales as a whole (CSS transform,
0.6–1) below 760 × 440. The one-time save on inserting a new visual now writes `namedBars = bins` (1.7–1.9 wrote
`top15`); existing reports keep what they saved. In *Bins of entities* the cumulative line now passes through each
entity's real cumulative point (no new property).

## New in 1.9.0.0

No change to privileges or the Free/Pro split. Additions only, nothing renamed or removed: `axes.fontFamily`,
`valueLabels.fontFamily`, `summary.fontFamily`, `legend.fontFamily`, `abcZones.labelFontFamily`,
`smallMultiples.titleFontFamily`, `referenceLines.ref1Width/ref2Width/ref3Width/labelFontFamily/labelFontSize/labelBold`,
`comparison.pillFontFamily/pillFontSize/pillBold`. The default of `minTextSize` is now 7 (pt). Sizes in points converted once in `readSettings` (`ptToPx`), text that
scales with the viewport (0.6–1) with `accessibility.minTextSize` as the only floor; a `formatting.fontFamily` property
for every text (axes, valueLabels, summary, legend, abcZones, smallMultiples, referenceLines, comparison); reference
line width per line and label size/bold; comparison change size/bold; context menu without identity on a bar that
groups several entities. See CHANGELOG.md.

## New in 1.8.0.0 (paste-ready summary: `CERTIFICATION-NOTES-SHORT.txt`)
- **Capabilities, additions only (nothing renamed or removed):** new object `accessibility` (last card, Free):
  `highContrast` (enum `auto` / `on`), `focusColor` (fill, `#000000`), `focusWidth` (numeric, 3, clamped 1–6 px),
  `minTextSize` (numeric, 6, clamped 6–24). Only the display name of `pareto.ibcsMode` changed, to
  "IBCS-style monochrome": same property, same behaviour.
- **High contrast `on`.** Without a Windows contrast theme, the visual uses a black-on-white palette through the same
  high-contrast code path as `host.colorPalette.isHighContrast`. With a contrast theme active, the theme wins.
- **Focus ring.** `focusColor` and `focusWidth` drive the keyboard focus ring around a bar; in high contrast it takes
  the theme's `foregroundSelected`.
- **Minimum text size.** The axes, value labels, summary, legend, small-multiple titles, ABC zone labels,
  reference-line labels and the visual's own small notices take `max(minTextSize, size)`.
- **Conditional formatting on `pareto.barColor`:** selector created with `createDataViewWildcardSelector`;
  `altConstantSelector` null (fixed colour stored once). Same user-facing behaviour as 1.7.
- **Pro preview watermark:** the common TCViz component — "Pro preview" plus the Pro features in use, centred, never
  over the data. Edit mode without a licence only, as before.
- Free/Pro split unchanged. ESLint 0 problems (`npx eslint .`) and `npm audit` 0 vulnerabilities, both run on the 1.8
  source.

## New in 1.7.0.0 (paste-ready summary: `CERTIFICATION-NOTES-SHORT.txt`)
- **Capabilities, additions only (nothing renamed or removed):** `pareto.namedBars` (enum `bins` / `top15` /
  `vitalFew`), `pareto.namedMax` (numeric); new object `rangeBar` (`show`, `shortcuts`, `color`);
  `abcZones.zoneOpacity`, `labelSize`, `labelColor`, `labelBg`, `labelBgOpacity`; `smallMultiples.gap`,
  `titleBold`, `titleAlign`, `background`, `border`, `borderColor`; `style.template` gains `report` and
  `boardroom`, `ledger`, `editorial`, `signal`, `aurora`, `terrace`. Only the display name of
  `smallMultiples.titleFontSize` changed ("Title size").
- **Bars with names.** With more than 30 entities: `bins` (the 1.6 behaviour, and what a report saved before 1.7
  keeps, because `namedBars` has no saved value there), `top15` (Free: 15 named bars plus up to 4 rank ranges drawn
  at the average share per entity and, from 1.10, as wide as their entities — 35–45 % of the plot together — so a range's
  area is its total; the cumulative line runs through each entity's real point across the range; the tooltip keeps the real totals) or `vitalFew` (Pro: every
  entity up to the summary threshold by name, capped by `namedMax`, 10–50, default 40; without a licence, preview in
  edit mode and Top 15 in reading view). With 30 entities or fewer, every entity is named, as before.
- **Persistence.** Besides the setup guide clicks and a template change, `persistProperties` runs **once** when a new
  visual is inserted with no fields bound and no `namedBars` saved: it saves `namedBars = bins` (from 1.10; `top15` in 1.7–1.9). A pre-1.7 report
  always opens with its fields, so it never reaches that path and keeps bins. Never in the selection callback, never
  while dragging the range bar.
- **Range bar (Free; shortcuts and summary Pro).** HTML band under the axis with two slider handles by rank
  (`role="slider"`, `aria-valuetext`), mouse and keyboard (arrows, Shift/PageUp/PageDown, Home/End, Escape).
  Dragging repaints only the band and an overlay, without `update()`, so it adds no rendering events. On release:
  `applyJsonFilter` with the exact entity filter, the same path as a bar click. If other filters change the data, the
  bar shows "Range out of date" with Reapply / Clear; it never reapplies by itself. Over 10,000 entities it shows a
  notice and does not filter. Not drawn with small multiples, on a hierarchy level that can still drill down, when interactions are not
  allowed (`hostCapabilities.allowInteractions`) or in tiles below about 190 × 140 px.
- **Comparison (Pro), named bars:** rank-change mark next to the name (▲3, ▼2, new), a "Rank #x (was #y)" tooltip row,
  and "· N no longer among them" in the summary, omitted when there is a tie at either cut.
- **Styles.** Default template `report` (the report theme's colours via `host.colorPalette`); the six 1.6 templates
  stay free; the six collection styles are Pro with preview. A report that never chose a template now reads as Report
  theme; settings set by hand still win.
- **ABC zones** opacity and label options; **small multiples** with the nine options common to the collection.

## New in 1.5.0.0
- **Data roles added:** `comparison` (Measure, Pro) and `panel` (Grouping, Pro). `panel` is mapped as a
  second category column (`categories.select`), so each row is one entity × panel combination.
- **Comparison (Pro):** comparison bars, dashed cumulative line, change pills in percentage points.
- **Small multiples (Pro):** one Pareto per panel value; a bar click applies two `BasicFilter`s, on the
  entities and on the panel value. On the selection-ID fallback, IDs carry both categories.
- **ABC zones (Pro)**, a **summary sentence** and **named bars** when there are 30 entities or fewer (Free).
- **Highlights** draw the highlighted part of each bar.
- **Localization:** `stringResources` declared (en-US, es-ES); `displayNameKey` on every role, object and
  visible property; the formatting model receives the localization manager.
- **Number formats:** measure `source.format` and `host.locale` via powerbi-visuals-utils-formattingutils.
- **Rendering events:** a superseded update and an exception inside the licence promise now close their
  `renderingStarted` (`renderingFinished` / `renderingFailed`).
- Without a licence, in reading view, the panels are summed into one Pareto and the comparison is ignored.

## General Information
- **Visual Name:** Pareto Chart Pro
- **GUID:** ParetoChartPro1A2B3C4D5E6F7A8B9C0D
- **Version:** 1.10.0.0
- **Plan ID / spIdentifier:** `pareto-pro-2026` (on sale); the legacy `pareto-chart-pro-tcviz` is also accepted
- **Certification Branch:** https://github.com/tinocallarisa-web/pareto-chart-pro/tree/certification
- **Support URL:** https://tinocallarisa-web.github.io/pareto-chart-pro/support.html
- **Privacy URL:** https://tinocallarisa-web.github.io/pareto-chart-pro/privacy.html
- **Terms URL:** https://tinocallarisa-web.github.io/pareto-chart-pro/terms.html
- **Video Walkthrough:** https://www.youtube.com/watch?v=1LLgEmXuA_8

## What the visual does
Ranks the entities bound to `Entity` by the measure bound to `Value` and draws descending bars with a
cumulative percentage line and up to three reference thresholds. With 30 entities or fewer, one named
bar per entity. Above that, depending on `pareto.namedBars`: bins of a fixed percentage of the entity
population, or a head of named bars (top 15, or the vital few in Pro) followed by up to four bars by
rank range — which is what keeps the chart readable from tens to hundreds of thousands of entities.

## Privacy and network access
- **No external network calls of any kind.** The visual contains no telemetry, no analytics, no CDN
  references and no custom endpoints. All rendering and calculation happens locally in the browser.
- **The only host API that leaves the visual** is `IVisualLicenseManager` via
  `host.licenseManager.getAvailableServicePlans()`, which is Microsoft's own licensing
  infrastructure and carries no report data.
- **Nothing is persisted** outside the report. Filters (bar clicks and the range bar) go through
  `host.applyJsonFilter` into `general.filter`, the standard Power BI filter mechanism. Format
  properties are persisted only from setup guide clicks, a template change, *Apply* or closing the copy/paste format panel,
  and once on inserting a
  new visual (`pareto.namedBars = bins` from 1.10), as described in the 1.7 section.
- No local file access, no `localStorage`, no cookies.

## Licensing
- Resolution is deferred with `setTimeout(0)` **after** the first render, so a slow or failed licence
  check never blocks painting. On failure the visual stays on the Free tier and does not touch the DOM.
- The source in this branch is in production state: `isPro` is resolved by the licence manager and is
  not forced, `DEV_MODE` is `false`, and the GUID carries no suffix.
- Both `Active` and `Warning` states are accepted, per the licensing API: "only the active and warning
  states represent a usable license". `Warning` is a payment grace period, so a paying customer keeps
  their features while the issue is resolved. The **30-day free trial** configured on the plan
  resolves as `Active`, so a trial user takes the same code path as a paid licence, with no separate
  branch and no watermark.
- `isLicenseUnsupportedEnv` and `isLicenseInfoAvailable` are honoured. In Publish to Web, embedded,
  national clouds, PDF/PPT export, or when the user is offline or not signed in, a Pro customer reads
  as Free; there the visual renders the Free experience and prompts no one to purchase.

### Licensing UX (changed in 1.4.0.0)
- The visual displays **no licensing UI of its own**. A caption reading
  `Free: 20% bins — upgrade to Pro...` was drawn inside the chart in earlier versions and has been
  removed, per the guidance that a visual "shouldn't display its own licensing UX, instead use one of
  Power BI supported predefined notifications".
- Pro slices are now visible to every user, each already carrying `(Pro)` in its display name. They
  were previously hidden from Free users via `slice.visible = isPro`, which meant the paid features
  could not be discovered at all.
- When a Free user explicitly sets a Pro property, the visual calls `notifyFeatureBlocked()` so Power
  BI shows its own predefined banner. Intent is read from `dataView.metadata.objects`, which carries
  only properties the user set explicitly, so the notification never fires on defaults; it is raised
  again whenever the value changes, and not on resize, selection or data refresh.
- When Pro properties are present in the report but no licence resolves — the case of a lapsed trial —
  the visual raises `notifyLicenseRequired(LicenseNotificationType.General)` once, so the state itself is
  explained rather than only the action. Power BI applies that icon in Edit mode only. Both notifications
  are cleared with `clearLicenseNotification()` as soon as a licence resolves or the Pro settings are
  removed, so a paying customer is never told to buy what they own.

## Free vs Pro
Free tier:
- Full Pareto chart: ranked bars, cumulative percentage line
- Fixed 20% bins, 5 bars (default for new visuals), or Top 15 by name + rank ranges
- Range bar: drag and keyboard, filters the page to the selected ranks
- Report theme (default) and the six 1.6 templates (Clean, Minimal, Contrast, Soft, Compact, IBCS style)
- Up to 2 reference lines, default at 80%
- Conditional formatting on bar color (`fx`) and the Threshold Colors card
- Bar border color and width, and bar gap
- Tooltips field well, up to 10 additional measures
- IBCS-style monochrome switch (labelled "IBCS Mode (Standardized)" before 1.8)
- Drilldown, cross-filtering, multi-select, partial highlighting
- Keyboard navigation, screen-reader labels, high contrast mode
- Accessibility card: high contrast `auto` / `on`, focus colour and width, minimum text size
- Summary sentence, named bars (30 entities or fewer), 12 languages, model number formats
- Copy and paste format between Paretos

Pro tier (plan `pareto-pro-2026`):
- Custom bin size 1–20% (up to 100 bars)
- Outlier exclusion (top/bottom % trimming)
- Value labels on bars
- Annotations: notes from a text measure (`Annotations` field)
- Third reference line
- Period comparison (`Comparison value`), with rank marks and "no longer among them" on named bars
- Small multiples (`Small multiples`) and its panel options, ABC zones and their opacity / label options
- Vital few by name (`namedBars = vitalFew`, `namedMax`), range bar shortcuts and summary
- Six collection styles: Boardroom, Ledger, Editorial, Signal, Aurora, Terrace

> **Known limit, conditional formatting on very large models.** The `pareto.barColor` rule is
> resolved by Power BI per entity and returned on `categories[0].objects`. Above roughly a hundred
> thousand entities the host delivers those objects for only part of the data, so bars whose
> entities were not returned fall back to the constant Bar color. Reproduced at 500,000 entities:
> 4 bars of 20 carried the rule color. The visual cannot recompute a rule it is never handed, and a
> warning cannot be raised reliably because a rule may legitimately leave entities uncolored — and
> on a ranked chart a `>=` rule colors exactly a prefix of the bars, which is the same signature.
> Threshold Colors is computed by the visual from the aggregated bins and is unaffected; it is
> documented as the option to use at that size.

> Note for reviewers: conditional formatting, Threshold Colors, the Tooltips field well, the IBCS-style monochrome switch and the
> Accessibility card are **not** licence-gated. Earlier revisions of this document listed some of them as Pro; the code
> is the authority and they are available in both tiers.

## Accessibility
`supportsKeyboardFocus` is declared and implemented as of this version.
- Roving tabindex: the chart is a single Tab stop; arrows move between bins, `Home`/`End` jump to the
  ends, `Enter`/`Space` select (`Ctrl`/`Cmd` adds), `Escape` clears, `Shift+F10` and `ContextMenu`
  open the context menu.
- `role="listbox"` on the chart, `role="option"` and `aria-selected` on each bar, plus a descriptive
  `aria-label` naming the bin position, entity range, share of value, cumulative percentage and
  entity count.
- Tooltips open on focus as well as hover.
- A visible focus ring, injected from TypeScript with a `forced-colors` variant; colour and width from the
  Accessibility card (1.8). (`style/visual.less`
  is not emitted into the package, so runtime injection is the only way to ship CSS.)
- High contrast: all colors switch to the system palette via `host.colorPalette.isHighContrast`, or to black on
  white with Accessibility → High contrast → On (1.8).
- Minimum text size (1.8): no text the visual draws goes below the Accessibility card's value.

## Data volume and cross-filtering
- `capabilities.json` declares `"window": { "count": 30000 }`. In Power BI Service the visual
  streams further segments with `fetchMoreData(true)`; **verified at 500,000 entities** with slicers
  re-ranking correctly. Power BI's own ceilings apply (1,048,576 rows; 100 MB in segments
  aggregation mode).
- In Power BI Desktop segment streaming is unavailable, so the visual stops at 30,000 rows. Three
  independent brakes prevent it from requesting data indefinitely in that environment.
- Whenever Power BI stops short of the full set, the visual displays an amber notice stating the
  exact number of rows received. A Pareto always spans 0–100%, so partial data would otherwise look
  entirely normal.
- Clicking a bar applies a `BasicFilter` over every entity in the bin via `applyJsonFilter`. Measured
  ceiling is 10,000 entities per bar over a live connection; past that the visual **declines to
  filter** and tells the user to reduce the bin size, rather than filtering a subset and presenting
  an incorrect result as correct.

## Rendering events
`renderingStarted` is called at the top of `update()`, and every exit path calls either
`renderingFinished` or `renderingFailed` — including the early returns for the empty data view and
for segment continuation.

## Testing instructions

### Free tier
1. Import the `.pbiviz` into Power BI Desktop.
2. Bind a dimension (e.g. `Customer`) to `Entity` and a numeric measure (e.g. `Sales`) to `Value`.
3. With more than 30 entities, a new visual renders 5 bars of 20% of the entities, with a cumulative
   percentage line and a reference line at 80% crossing at the share the summary sentence gives
   (Pareto → Bars with names → Top 15 by name + rest gives 15 named bars and up to 4 rank-range bars).
4. Click a bar: other visuals filter to that bin's entities. Click it again to clear.
5. Tab into the chart, move with the arrow keys, press `Enter` to select. Cross-filtering behaves as
   it does with the mouse, and a tooltip appears on focus.
6. `Format Pane → Pareto → Bar color → fx` opens the conditional formatting dialog.
7. `Format Pane → Threshold Colors → Color bars by threshold` colors bars by their position relative
   to the 80% cumulative threshold.

### Pro tier
1. Assign a test account an active `pareto-pro-2026` plan.
2. `Format Pane → Pareto → Bars with names → Bins of entities`, then `Bin size %` — set 5% and confirm 20 bars.
   `Vital few by name + rest` names every entity up to 80% (`Max named bars`, 10–50).
3. `Exclude top %` / `Exclude bottom %` — confirm entities are trimmed before binning.
4. `Format Pane → Value Labels` — confirm labels appear above bars.
5. `Format Pane → Reference Lines → Show line 3` — confirm the third threshold.
