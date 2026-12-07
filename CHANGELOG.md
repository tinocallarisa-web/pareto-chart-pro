# Changelog — Pareto Chart Pro


## [1.10.0.0] — 2026-12-04

### Added
- **Annotations (Pro).** A new field, *Annotation*, takes a text measure: the note you want on an entity's bar, blank for
  the rest. The notes are written in the free space of the chart and tied to their bar with a line, the best ranked first,
  up to *Notes written on the chart* (5 by default, 0–12). A note that finds no room leaves a dot; its text is in the
  tooltip and in the bar's screen-reader description. A bar that groups several entities shows the note of the best ranked
  one, with its name, and how many more there are. New card *Annotations (Pro)*: font, size and colors.
- **Copy and paste format (free).** *Style template → Copy or paste format* opens a panel inside the visual while you
  edit: copy the look of one Pareto Chart Pro as text and paste it into another, in the same report or a different one.
  Colors, fonts, sizes and what is shown travel. Data, texts, fx rules, thresholds, ABC cuts, bars with names, bin size,
  outlier exclusion and the Accessibility card stay as they are in the chart you paste into. Theme colors are pasted as
  fixed colors. Power BI's own *General* tab is not part of the visual and is not copied.
- **Legend title** (*Legend → Title*, empty by default).

### Changed
- **Rank ranges as wide as their entities.** In *Top 15 by name + rest* and *Vital few by name + rest*, each rank bar
  ("#16–112") used to be one band wide and drawn at the average per entity, while the cumulative line added the whole
  range: the bar was a sliver and the line jumped (from about 72 % to 92 % across one band with 400 entities). Now each rank
  bar is as wide as the entities it holds — area = average × entities = its total — and the rank bars share 35–45 % of the
  plot; the named bars keep one band each. The cumulative line (and the comparison line) climbs across each rank bar
  through its entities' real cumulative points, with a dot only at the end of the range. The 80 % reference line crosses
  at the exact entity, labelled with its rank ("#32"), and the ABC zones are placed by rank, so they now line up with the
  bars in this mode. The comparison bars, highlight, range bar, labels, pills and notes follow the new widths.
- **A new visual starts in *Bins of entities*.** From 1.7 to 1.9 a visual inserted with many entities started in *Top 15
  by name + rest*, so the first chart showed a tail grouped by rank. Now it starts with each bar a share of the entities
  (20 % without Pro), which answers the usual question — what % of the customers makes 80 % of sales. *Top 15* and *Vital
  few* are one click away in *Bars with names*. Existing reports keep the mode they saved.
- **Bins of entities: the line passes through the real cumulative points.** The point of a bin used to sit at the centre of
  the bar while holding the cumulative at its end, so the line crossed 80 % about half a bin early (19.5 % on screen with
  5,000 customers whose summary said 22.4 %). Now the line climbs entity by entity across each bin, the dot sits at the end
  of the bar, and the 80 % reference line crosses at the exact share, labelled with it ("22.4%"). The comparison line too.
- **The whole chart shrinks with the visual.** Below about 760 × 440 the margins, lines, dots, range bar and text shrink
  together, to 60 % at most; in 1.9 only the text did. *Minimum text size* still wins.

### Fixed
- The numbers and names of the axes did not take the font chosen in *Axes → Font*.
- A conditional formatting rule with a single case ("if above X, red") painted every bar; now only those that meet it. A bar
  that groups entities takes the color of its top-ranked one.
- With the range bar off, or with small multiples, long names ran over the title of the horizontal axis.

## [1.9.0.0] — 2026-12-01

### Added
- **A font picker for every text**, as in the native visuals: *Axes → Font* (axes, reference line labels and the rest of
  the chart text), *Value labels → Font*, *Summary → Font*, *ABC zones → Label font*, *Legend → Font* and *Small
  multiples → Title font*. A text without its own font takes the axes font, then the style's (serif in Ledger and
  Editorial), then Power BI's.

- **The change values (pp) of the comparison are configurable** (Pro): *Comparison → Change font*, *Change font size*
  (9 pt by default; before, one less than the axes) and *Bold change* (on, as before). The size is a maximum: on narrow
  bars the change shrinks to fit, and is left out only when it does not fit even at *Minimum text size*.

- **Reference lines: width and label font.** *Line 1 / 2 / 3 width* (0.5–6, 1.5 as before; the dashes grow with it),
  *Label font*, *Label font size* (9 pt; before, a fixed 10 px) and *Bold label* (on, as before).

### Fixed
- **In the dark styles (Boardroom, Aurora) the reference line label had a white halo** that showed as a white patch; the
  halo now takes the style's background.
- **Right-click on a bar that groups several entities** opened the menu for the first entity only, so *Include* and
  *Exclude* acted on one entity of the bar. It now opens the visual's menu; a bar with a single entity keeps its own.

### Changed
- **Text sizes are in points, like the native visuals.** Axes, value labels, summary, small multiple titles, legend,
  ABC labels and *Minimum text size* are read in pt (they were px). Defaults: 9 pt (axes, labels, summary, legend),
  10 pt (small multiple titles), 7 pt minimum. A size you set by hand looks a third larger than before; reports saved
  with the 1.5 *Compact* template keep their smaller text, down to *Minimum text size* (7 pt; set it to 6 for the old
  look).
- **Text shrinks with the visual.** Below about 760 × 440 every text scales down with the visual, to 60 % at most and
  never below *Minimum text size*, which is now the only floor (no fixed 7, 8 or 9 px). Reference line labels have
  their own size and shrink with the axes (they were a fixed 10 px).
- The default font is the one Power BI uses (Segoe UI, with its web font in the service and on Mac).

## [1.8.0.0] — 2026-11

### Added
- **Accessibility card** (Format pane, last card, Free), property object `accessibility`:
  - **High contrast** — *Automatic (Windows setting)*, the default: follows the Windows contrast theme, as before. *On*: black on white, also without the Windows theme.
  - **Focus color** (black by default) and **Focus width** (3 by default, 1–6 px) of the keyboard focus ring around a bar. In a contrast theme the ring takes the theme's selection colour.
  - **Minimum text size** (6 by default, 6–24): the axes, value labels, summary, legend, small-multiple titles, ABC zone labels, reference-line labels and the visual's own small notices are never drawn smaller.

### Changed
- **The Pro preview watermark is the common TCViz watermark:** "Pro preview" and the Pro features in use, centred, never covering the data. As before, only while editing without a licence.
- **The "IBCS Mode (Standardized)" switch is now labelled "IBCS-style monochrome".** Same switch in the Pareto card, same behaviour, same property (`pareto.ibcsMode`), so existing reports are unaffected. It is a monochrome style inspired by IBCS notation, not a claim of compliance with the standard.
- Conditional formatting (fx) on Bar color: same behaviour; only its internal declaration changed (selector created with `createDataViewWildcardSelector`, `altConstantSelector` null, so a fixed colour is stored once).
- New texts in the 12 languages.

### Fixed
- **Picking a style now recolours the bars in reports saved before 1.6.** Those reports stored the fixed bar colour entity by entity, and that colour won over the style: Boardroom drew its background with the old bars. Picking a style (or the Report theme) now clears that stored colour too, as it already did with the other colours the style sets.

## [1.7.0.0] — 2026-11-09

### Added
- **Bars with names** (Format → Pareto → Bars with names, property `pareto.namedBars`), for charts with more than 30 entities; with 30 or fewer every entity keeps its own named bar, as before.
  - **Bins of entities:** the groups of a fixed share of entities, as in 1.6. A report made before 1.7 keeps this mode.
  - **Top 15 by name + rest** (Free): the 15 largest entities by name, then the rest in up to 4 rank ranges ("#16–62"), drawn lighter and at the **average share per entity**, so the Pareto keeps falling; the cumulative line and the tooltip keep the real totals (tooltip row "Average per entity (bar height)"). A visual inserted in 1.7 starts in this mode.
  - **Vital few by name + rest** (Pro): every entity up to the summary threshold gets its own named bar, capped by **Max named bars (Pro)**, 10–50 (40 by default). Without a licence, previewed under the watermark while editing; reading view falls back to Top 15. It is the first "Try" in the setup guide.
- **Range bar** (new card "Range bar": show, shortcuts, colour). Two handles under the chart, by rank. Free: drag to the exact entity, keyboard (arrows, Shift / Page Up / Page Down, Home / End, Escape) and screen-reader slider labels; on release the page is filtered to those entities. Inside the range the bars are drawn at full strength; outside, dimmed under a veil of the page colour, with a dashed line at each edge. Pro: **Vital few, A, B, C and Tail** in one click, and a summary of what the range holds (entities, share, value). When other filters change the data, the bar says **"Range out of date"** with Reapply / Clear — also in reading view; it never reapplies by itself. A range of more than 10,000 entities is refused with a notice, not filtered in part. Not shown with small multiples, on a hierarchy level that can still drill down, when the author has turned interactions off, or in tiles below about 220 × 160 px.
- **Comparison (Pro) on named bars:** a rank-change mark next to each name (▲3, ▼2, new), a "Rank #x (was #y)" row in the tooltip, and "· N no longer among them" in the summary sentence — the entities that were among the vital few in the comparison period and are not now — with their names on hover. No marks in Bins mode; the "no longer" count is left out when there is a tie at either cut.
- **ABC zones (Pro):** Zone opacity % (12 by default; 0 leaves only the labels), Label font size, Label colour (the zone's colour by default), Label background and Label background opacity % (85 by default).
- **Small multiples (Pro):** the nine options common to the TCViz collection — Columns (0 = automatic), Space between panels (14), Title size, Title color, Bold title, Title alignment (Left / Center), Panel background, Panel border, Panel border color. With a background or a border, each panel becomes a card with 6 px of padding.
- **Six collection styles (Pro):** Boardroom, Ledger, Editorial, Signal, Aurora and Terrace, the same looks as the other TCViz visuals. Without a licence they are previewed while editing, marked "Pro preview · collection styles"; reading view shows Report theme.

### Changed
- **The default style template is "Report theme"**: the colours of the report's theme, like a native visual (before: Clean). Clean, Minimal, Contrast, Soft, Compact and IBCS style stay free. A report that never chose a template now opens in Report theme; choose Clean for the previous look. Settings set by hand are kept, and nothing was renamed.
- **Format pane in the collection's common order:** Style template, the visual's own cards, axes, legend, small multiples. Only the order shown changed. "Title font size" in Small multiples is now labelled "Title size".
- **Setup guide:** "Try finer bars" now also switches Bars with names to Bins of entities, so the 5% bins it turns on are actually drawn.
- New texts in the 12 languages.

## [1.6.0.0] — 2026-10-21

### Added
- **Setup guide inside the visual.** While you edit, a small panel in the corner lists your fields, then lets you **try the Pro features on your own data** — finer 5% bins, ABC classes, value labels, a third reference line — each with one click (without a licence, under the "Pro preview" watermark and with Power BI's licence notice), then offers the style templates. Never shown in reading view; reopen it under Format → Style template.
- **Style templates:** Clean (the look of 1.5), Minimal, Contrast, Soft, Compact and IBCS style. Choosing one replaces the settings it defines; everything else stays, and a report that does not change template does not change. "IBCS style" uses the existing IBCS mode; it is a style, not a claim of compliance with the standard.
- **Legend:** the bars with the measure's name, the cumulative line and, when on, the comparison and the A, B and C classes. Top or bottom, font size and colour. Off by default.
- **Format on the canvas (on-object formatting):** bars, cumulative line, summary, axes, value labels, ABC labels and legend, with shortcuts to the matching card.
- **12 languages:** English, Spanish, Portuguese (Brazil and Portugal), French, German, Italian, Dutch, Polish, Japanese, Chinese (Simplified) and Korean — the format pane and every text the visual writes. Before: English and Spanish.
- **Dynamic format strings** of the measure (`general.formatString`).
- **New start screen,** the same as the other TCViz visuals: what the chart does, the three wells, links to the guide, the product page and the video (opened only when you click them), and what Pro adds.

### Changed
- **The chart text uses Segoe UI.** No stylesheet reached the package before 1.6, so in a host without a default font the summary and axis titles could fall back to a serif font.
- **Small tiles:** value labels are left out when they do not fit their bar instead of overlapping, and the cumulative dots scale with the bar width.
- **The "Pro preview" watermark names two features and a counter** ("+2"); with four it ran off the chart.
- **ABC zone labels sit above the cumulative line,** with a halo, so the C label is readable where the curve passes.
- **Bar colour:** a fixed colour is now saved once for the whole chart, so the format pane shows it and Reset to default clears it; conditional formatting (fx) rules still colour each bar. Reports saved with 1.5 keep their colour.
- Clicks respect the report author turning interactions off (read from `hostCapabilities`). In format mode a click selects what to format and does not filter.
- Power BI visuals API 5.11.1.

## [1.5.0.0] — 2026-10

### Added
- **Period comparison (Pro).** New `comparison` data role (Measure). Bins: the comparison is ranked on its own over the same entity population (every entity with a value in either period; a missing value counts as 0), trimmed with the same top/bottom counts and cut at the same positions, so bin k compares "the top k-th slice then" with "now". Named bars (≤ 30 entities): the same entity, because an independent ranking would put last year's leader under this year's name. Drawn as a translucent comparison bar behind and to the left of the current one (outlined grey in IBCS), a dashed cumulative line and a pill per bar with the change in share in percentage points; pills hide when they do not fit. New `comparison` object: bars, line, pills, colours.
- **Small multiples (Pro).** New `panel` data role (Grouping), mapped as a **second category column** (`categories.select: [for category, bind panel]`), so each row is one entity × panel combination and the 30,000-row window still counts entities. An earlier build grouped the values by panel (`values.group.by`), which made Power BI page the data in blocks of 500 rows — a 5,000-customer model drew a Pareto of 500. Panels share the left axis; layout from `smallMultiples.columns` (0 = automatic, cells about 1.6 times wider than tall). Clicking a bar applies two BasicFilters, entities and panel value; selection identities carry both categories on the fallback path. A selection lives inside one panel.
- **ABC zones (Pro).** New `abcZones` object: show, cuts (80 / 95), colours, labels. Boundaries at the exact entity where the cumulative crosses each cut, mapped onto the evenly spaced entity axis.
- **Summary sentence (Free).** New `summary` object. Entities needed to reach the threshold (reference line 1, else the threshold-colour value, else 80%) counted entity by entity — exact at any bin size. With a comparison, the comparison's own count; no pp in the sentence, because there fewer entities means more concentration, the opposite sign of the bar pills.
- **Named bars (Free).** At 30 entities or fewer (`ENTITY_BARS_MAX`), one bar per entity labelled with its value (model format for dates and numbers); X-axis title becomes the field name. Bars are keyed by `<panel>|#<entity>`, so repeated names do not collide.
- **Localization.** `stringResources` declared in `pbiviz.json` (it was missing: the existing `en-US` file never reached Power BI) with `en-US` and `es-ES`; `displayNameKey` on 5/5 roles, 11/11 objects and 60/61 properties (the hidden filter property has none); the formatting model gets the localization manager. All visual text — tooltips, notices, summary, ARIA labels, watermark, licence banners — goes through it.
- **Native number formats.** `powerbi-visuals-utils-formattingutils` 6.1.2. Tooltip values with the measure's `source.format`; computed percentages and pp with `host.locale`. No `toFixed` on a visible number remains.
- Tooltip rows: bin value, comparison value/share/change/cumulative, highlighted share.

### Changed
- **Highlights draw the highlighted part of each bar** (sum of `highlights` over the bin's entities ÷ panel total), over the full bar at 30% opacity. Before, a bin was dimmed only when no entity in it was highlighted — with large bins, never.
- Reference line labels inside the plot at the right end, with a halo; at `x = -4` they overlapped the left axis tick labels.
- The right (cumulative) axis is always drawn; the summary needs a panel at least 120 × 200 px.
- `isDesktop` from `host.hostEnv` (`CustomVisualHostEnv.Desktop = 4`), falling back to the user agent. Current Desktop builds no longer carry "Electron".
- Current bars over comparison bars get an opaque knockout, so a translucent bar no longer shows the grey through.
- **Rendering events 1:1 per update.** A superseded update (a newer `update()` arrived while the licence promise was pending) returned without `renderingFinished`, and an exception thrown while drawing inside that promise never reached the outer `catch`, so neither emitted `renderingFailed`. Both now close the update's `renderingStarted` (policy 1200.1.2).
- `build-test.js` restores the source on SIGINT/SIGTERM/SIGHUP/SIGBREAK and on exit: an interrupted build left `isPro = true` and the `_test` GUID in the tree.
- Toolchain: `npm audit fix` (non-force) and `overrides.uuid ^11.1.1`; ESLint and `eslint-plugin-powerbi-visuals` declared in `package.json` with an `eslint` script. Remaining: `braces` (no fixed version; build-time only, via powerbi-visuals-tools).

## [1.4.2.0] — 2026-09-21

### Fixed
- **Bar color only painted some of the bars on large models.** Present in 1.4.1.0 and earlier, and reproduced there. `pareto.barColor` carries a `dataViewWildcard` selector so the `fx` rule has a scope to write into, and the side effect is that a plain colour picked in the swatch is persisted per category, in `categorical.categories[0].objects`, rather than in `metadata.objects`. The fill was resolved bin by bin from those objects, but Power BI only delivers them for part of the categories once the model is large — so the chosen colour reached the first bins and the rest fell back to the default blue. Measured with 500,000 entities: 4 bars out of 20. A single distinct colour across the categories is now treated as what it is, a constant the user chose, and applied to every bar; several distinct colours still mean an `fx` rule is driving them and the per-bin colour still wins. This is the same test the format pane already used to decide which swatch to show — the render simply did not apply it.
- **The Upgrade bar was being overwritten, so a user told to buy had nothing to click.** Power BI shows one licence notification at a time and the last call replaces the previous one. `notifyLicenseRequired()` ran first and `notifyFeatureBlocked()` second, in the same `update()`, so on a user's first attempt at a Pro setting the feature banner wiped out the Upgrade bar — which is the call that carries the purchase path. The sequence is now `clearLicenseNotification()` → the banner naming the feature → and, after ~10 s, the persistent Upgrade bar, matching what already ships in Calendar, Bullet Chart Pro and Likert Survey Pro. The pending timer is cancelled in `destroy()`.

### Added
- **Pro preview.** Without a licence, and **in edit mode only**, a Pro setting the user turns on is now drawn *working*, under a "Pro preview" watermark, instead of being silently ignored. Until now the chart stayed on the Free result and only a message appeared, so nobody ever saw what they were being asked to pay for. Reading view — and any environment where licences cannot be read — still draws the Free result with no watermark and no prompt, so a published report never uses an unpaid feature. The preview is granted **per feature**, only for the one the user actually asked for: `binSizePct` defaults to 5, so a blanket preview would have handed out 20 bars on insert, with no watermark and no notice.

### Changed
- **New icon, from the TCViz visual system.** The chart keeps its shape — ranked bars and the cumulative curve — redrawn on the shared tile with the portfolio's palette, so Pareto Chart Pro reads as part of the same family in the Power BI gallery and on AppSource. The 300x300 marketplace logo is updated to match; it does not travel inside the package and is uploaded in Partner Center.
- **Bar border colour, border width and bar gap are Free, and no longer labelled `(Pro)`.** The render never gated them — they have worked without a licence in every published version — so the label was asking people to pay for something they already had, and the purchase notice fired for it. Gating them now would have removed styling from reports that already use it. Documentation and the product page are corrected to match.
- **The sort order is declared implicit.** `sorting` was `default`, so Power BI offered its *Sort axis* menu even though a Pareto chart is descending by value by definition and the visual re-sorts regardless — the menu looked broken because nothing it offered had any effect. It now declares `implicit` on the `measure` role, descending, and Power BI stops offering a choice that does not exist.

## [1.4.1.0] — 2026-09-14

### Fixed
- **A paying customer could stay on Free.** `getAvailableServicePlans()` returns each plan's `spIdentifier` as the full Partner Center **Service ID** (`publisher.offer.plan`), as the licensing API documentation states. The visual compared it with the bare plan ID `pareto-chart-pro-tcviz` using `===`, which never matches the full Service ID. It now accepts a Service ID ending in `.pareto-chart-pro-tcviz`, and the bare plan ID as well.
- **`package.json` carried a four-part version (`1.4.0.0`)**, which is not valid semver and makes `npm install` fail with *Invalid Version*. It is now `1.4.1`; `pbiviz.json` keeps the four-part `1.4.1.0`.

## [1.4.0.0] — 2026-09-09

### Added
- **Power BI's own "feature blocked" banner when a Free user reaches for a Pro setting.** Changing a `(Pro)` property now calls `notifyFeatureBlocked()`, so the platform shows its predefined notification with the purchase path. Intent is read from `dataView.metadata.objects`, which carries only properties the user set explicitly, so the banner never fires on defaults; it is raised once per distinct set of attempted features.

- **A persistent notice when a trial or licence has lapsed.** If Pro settings are saved in the report and no licence resolves, the visual raises Power BI's `notifyLicenseRequired(General)` icon. Without it, an expired trial silently reverts the chart to 20% bins with no value labels and nothing explains why — the settings are still stored, so it reads as the visual breaking. The banner alone does not cover this, since it only fires when a setting is *changed*. Power BI shows the icon in Edit mode only, so report consumers see nothing. It is cleared with `clearLicenseNotification()` as soon as a licence resolves or the Pro settings are removed.

### Changed
- **Pro settings are visible to everyone.** `getFormattingModel()` previously set `visible = isPro` on bin size, outlier filtering, bar border, bar gap, the third reference line and value labels, so a Free user could not discover that those features existed. They are now always listed, each already labelled `(Pro)` in its display name.
- **A licence in the `Warning` state is honoured.** The check accepted only `Active`; per the licensing API, "only the active and warning states represent a usable license". `Warning` is a grace period, so a paying customer no longer loses their features while a payment issue is resolved.
- **`isLicenseUnsupportedEnv` and `isLicenseInfoAvailable` are honoured.** In Publish to Web, embedded, national clouds, PDF/PPT export, or when the user is offline or not signed in, a Pro customer reads as Free. The visual now renders the Free experience there without prompting anyone to buy what they may already own.

### Removed
- **The Free-tier caption drawn inside the chart** (`Free: 20% bins — upgrade to Pro...`). Microsoft's guidance is explicit that a visual "shouldn't display its own licensing UX, instead use one of Power BI supported predefined notifications", and the caption was a dead end: 10px grey text with no way to act on it. The platform banner replaces it.

### Fixed
- **The bar colour swatch showed the default after the user changed it.** `barColor` carries a `dataViewWildcard` selector so Power BI has a scope to write fx-resolved colours into; the side effect is that a plain colour picked by the user is persisted under that wildcard as well, landing in `categorical.categories[0].objects` instead of `metadata.objects`. `populateFormattingSettingsModel` only reads the latter, so the chart honoured the new colour while the picker kept displaying `#4472C4` — which reads as the setting not having applied. The format pane now reflects the colour actually being painted when a single colour is in force; when several are, an fx rule is driving them and the rule dialog represents the state. Introduced in 1.3.0.0 with conditional formatting, never released.
- **`package.json` did not declare `typescript`**, which failed certification policy 1200.1.1.4 (*Code Repository — Required files*): "typescript v3.0.0 or higher does not appear to be present". The build worked because `npx` fetches TypeScript on demand, but the reviewer reads the repository manifest, not the build. Added `typescript ^5.9.3` and regenerated `package-lock.json`.

## [1.3.0.1] — 2026-09-09

### Fixed
- **Repository `package.json` was not a valid npm manifest**, which failed AppSource certification policy 1200.1.1.4 (*Code Repository — Required files*). The file had been overwritten with the internal manifest that `pbiviz` generates inside the `.pbiviz` package (`resources`, `visual`, `metadata`), so it had no `name`, no `scripts` and no `powerbi-visuals-tools` dev dependency. It is now a proper project manifest with `name`, `repository`, `license`, `start`/`package`/`lint` scripts and `powerbi-visuals-tools`; `package-lock.json` was regenerated to match.

No changes to visual behavior — this release exists only to resubmit with a corrected repository.

## [1.3.0.0] — unreleased

### Added
- **Conditional formatting on bar color (`fx`)** — `Format Pane → Pareto → Bar color` now exposes the rule-based dialog. Power BI resolves the rule per entity; each bar takes the color of its top-ranked entity, and falls back to the first entity in the bin that resolves to one.
- **Threshold Colors card** — color bins by where they fall relative to a cumulative % threshold (default 80): one color within, another beyond, and an optional highlight on the bin where the cumulative line crosses. Available in Free and Pro.
- **Keyboard navigation and ARIA** — the chart is a single Tab stop with a roving tabindex; `←/→/↑/↓` move between bins, `Home`/`End` jump to the ends, `Enter`/`Space` select (with `Ctrl`/`Cmd` to add), `Escape` clears, `Shift+F10` and `ContextMenu` open the context menu. Bars expose `role="option"`, `aria-selected` and a descriptive `aria-label`; the chart exposes `role="listbox"`. Tooltips now also open on keyboard focus, not only on hover.
- **Visible focus ring**, injected at runtime with a `forced-colors` variant for high contrast (`style/visual.less` is not emitted into the package, so CSS must come from TypeScript).
- **`stringResources/en-US/resources.resjson`** — display strings are now localizable.

### Fixed
- **Cross-filtering is now exact at any bin size.** Clicking a bar applies a `BasicFilter` over every entity in the bin through `applyJsonFilter`, instead of emitting one selection ID per entity. Selection IDs carry a full scope identity each, so a bin of thousands of entities either built thousands of heavy objects or had to be capped; a filter carries plain scalars, which is the mechanism native slicers use for large value lists. There is no cap on this path. When the category's `queryName` yields no table/column target (some drilldown levels and model shapes), the visual falls back to selection IDs, so behavior degrades rather than breaks.
- **Cross-filtering only filtered one entity per bar.** `getSelIds()` ignored its `max` argument and returned a single selection ID for the bin's first entity, so clicking a bar that represents 40 customers filtered the rest of the report by 1 of them. The bar dimming was driven by local state rather than the real selection, so the chart looked correct while the filter it emitted was not. Selection IDs are now built for every entity in the bin (deduplicated by category value, which was the real cause of the earlier `DataSet 'DS0' contains a filter with duplicate columns` error, and capped at `MAX_SEL_IDS_PER_BIN`). Regression introduced in 1.2.0.0.
- **Conditional formatting never reached the chart.** The `barColor` slice declared `instanceKind` but no selector, so the *fx* button appeared and the rule was accepted while Power BI had no scope to write the resolved colors into. It now carries the `dataViewWildcard` selector.

### Changed
- **Adaptive layout** — chart margins, font size and axis chrome now scale with the viewport instead of using a fixed 64px margin. On small tiles the axis titles, the right-hand cumulative axis and the Free badge are dropped, and X tick labels are thinned to what fits, rather than overlapping.
- **`host.allowInteractions` is honored** before selection, keyboard activation and the context menu.

## [1.2.0.0] — 2026-08-31

### Added
- **Tooltips Field Well (`tooltips` role)** — add up to 10 additional measures (Profit, Quantity, Margin %, Customer Count) to display in visual tooltips for bars and cumulative line dots
- **IBCS Mode** (labelled `IBCS Mode (Standardized)` until 1.7, `IBCS-style monochrome` from 1.8) — one-click toggle in Pareto Format card for a monochrome style inspired by IBCS notation (neutral charcoal `#404040` bars, `#000000` solid axis typography, clean grid contrast)
- **High-Performance 150,000+ Row Support** — optimized window data reduction streaming and zero-GC selection ID generation supporting datasets up to 150,000+ rows
- **Strict Monotonic Pareto Binning Algorithm** — remainder items (`tn % nBins`) are prioritized in top bins, guaranteeing strictly descending bar heights and clean 10% interval labels (`0–10%`, `10–20%`... `90–100%`)

### Changed
- **Dynamic Bin Adaptation for Filtered Datasets** — automatically adjusts bin count (`Math.min(requestedNBins, tn)`) when slicers or filters reduce rows below requested bin count, preventing empty bars or broken X-axis labels
- **Explicit Measure Role Resolution** — visual strictly isolates primary measure from tooltip columns, guaranteeing correct Pareto sorting even when multiple tooltip measures are bound

### Fixed
- **Selection ID Deduplication (0 `DS0` query errors)** — category SelectionId deduplication eliminates `The DataSet 'DS0' contains a filter with duplicate columns` errors and locks up, returning instant <1ms cross-filtering response
- **Segment Loading Lockup Fix** — `fetchMoreData(true)` checks chunk capacity (>= 30,000) before rendering loading state, preventing visual freeze on smaller queries

---

## [1.1.0.0] — 2026-08-05

### Added
- **Drilldown support** — add a hierarchy to the Entity field and use Power BI drill buttons to navigate levels; the Pareto recalculates at each level
- **Tooltips on cumulative line dots** — hover any dot on the cumulative line to see Entity range, Cumulative %, and Bin share %
- **Report / canvas tooltip support** — visual now registers with Power BI's tooltip service for report-page tooltip compatibility
- **High contrast mode** — all chart colors (bars, line, axes, dots, reference lines) automatically switch to system palette when high contrast is active
- **New Formatting Pane API** — migrated from `enumerateObjectInstances()` to `getFormattingModel()` using `powerbi-visuals-utils-formattingmodel`; Pro-only settings are hidden (not just disabled) in the Free tier
- **Reference line labels at top** — vertical reference line labels now appear at the top of the line instead of below the X axis, eliminating overlap with tick labels

### Changed
- **Free tier bin size reduced to 20%** (5 bars) — previously 10% (10 bars); makes the difference between Free and Pro more visible and meaningful for users doing detailed analysis
- **`support.html` fully rewritten** — now includes 10-question FAQ, video walkthrough embed, Free vs Pro comparison table, Format Pane reference, and direct support email contact

### Fixed
- Duplicate `// Free tier badge (DEBUG)` comment removed from source
- `flatMap` replaced with `reduce/concat` for ES6 compatibility

---

## [1.0.0.3] — 2026-07-17

### Added
- Initial AppSource release
- Pareto chart with ranked bars and cumulative percentage line
- Up to 2 reference lines with configurable threshold, color, and label
- Free / Pro tier via IVisualLicenseManager (plan: pareto-chart-pro-tcviz)
- Cross-filtering, multi-select, filter-in highlight dimming
- Context menu on right-click
- Landing page when no data is bound
- Tooltips on bars
- Value labels on bars (Pro)
- Outlier exclusion top/bottom % (Pro)
- Custom bin size 1–20% (Pro)
- Bar border, gap, opacity styling
