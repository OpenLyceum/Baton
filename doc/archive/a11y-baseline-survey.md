# Fleet accessibility baseline survey — 2026-12-16

Survey of all 99 cataloged SceneryStack sims (plus `SceneryStackTemplate` as reference) to find
what stands between the fleet and one shared accessibility baseline.

**Headline:** the structural baseline in [`ACCESSIBILITY.md`](../../ACCESSIBILITY.md) is met
(`npm run a11y:audit` → 0 gaps; a corrected static re-check agrees). The gaps are in what the
structural audit cannot see. A runtime axe scan of every sim finds **27 sims with a
critical/serious violation** beyond the two fleet-wide ones (`meta-viewport`, `listitem`).
Of those 27, **16 are sim-fixable** (section A1); the rest are library-generated markup
(see "Upstream"). **0 of 99 sims run axe in CI.**

Raw per-sim axe results: [`a11y-baseline-axe.json`](a11y-baseline-axe.json).

## Method and limits

| Layer | What was done | Trust |
|---|---|---|
| Structural | `add-a11y.mjs` (existing) + a second static pass (extends-chain resolution, live/static `currentDetailsContent`, per-file DragListener rule) | High for presence; **cannot judge name coverage** (names are applied through `ControlFactory`-style helpers) |
| Runtime | `scripts/test-axe.sh` on **every** sim: Chromium, default state of each screen, tags `wcag2a/2aa/21a/21aa`. ~11 s per sim, ~20 min serial | High for what axe tests |

Not covered: dialogs, popups, preferences, non-default states, other browsers, real screen
readers. Axe reaches roughly a third of WCAG; passing it is a floor, not conformance. Name
*quality* (is it a good name?) is not assessed.

A first static pass reported dozens of gaps that were probe noise (abstract base views whose
subclasses wire the summary in `*Screen.ts`; wrapper-node `pdomOrder` helpers; stock
`NumberControl`/`HSlider` that are already keyboard-operable). Those were discarded after
spot-checking and are **not** findings.

## A. Verified gaps against the current checklist

### A1. Controls with no accessible name (axe `label`, `aria-input-field-name`, `button-name`)

The static audit passes all of these. These need a sim-level `accessibleName`.

| Problem | Sims (violating nodes) |
|---|---|
| Unnamed `<input type="range">` / `role="slider"` | CapacitorLab (6), CartCollisions (2), Lasers (2), OpticsLab (4), OscillationsAndChaos (21), QuantumPotential (12), Resonance (18), RotatingSky (4), SeismologyLab (2), TheRamp (8), WaveComposer (4) |
| Unnamed focusable `<button>` | BackwardAcceleration (6), MovingMan (1), OpticsLab (8, `aria-disabled`), QubitSketch (3), SeismologyLab (2), VernierScales (1) |
| `<img>` without `alt` | LadyBug (2) |
| `role="img"` without a label | Resonance (5, "Spring 1") |

16 distinct sims. OscillationsAndChaos (21), Resonance (18) and QuantumPotential (12) have the most
affected nodes; whether each traces to a single shared slider helper has not been checked.

### A2. Static `currentDetailsContent`

Only **WaveComposer** (`WaveComposerScreenSummaryContent.ts`) has a non-live current-details
expression. Every other sim derives it from model state.

### A3. Pointer-only drags declared by comment (review, do not assume)

The per-file auditor rule passes every `DragListener` file. 35 files in 28 sims pass by carrying
a `pointer-only` comment. Most name a real alternate path. These have **no keyboard code in the
file at all** and should be reviewed as play-area object vs chrome (only play-area objects are
gaps per the convention):

BackwardAcceleration `sketchDrawing`, CirculationLab `OneRimTwoSurfacesScreenView`,
ContourExplorer `ExploreScreenView` + `SurfaceScreenView`, CrystalLattice `PlacementNode`,
DataLab `GraphGestures`, ElectronConfiguration `ResponsiveScreenView`, FluidDynamics
`FluidFieldNode`, HRDiagram `ExploreScreenView`, LewisStructures `ElementPaletteNode` +
`LewisCanvasNode`, LinearTransformations `EigenvectorsScreenView`, Oscilloscope
`PatchCableLayer`, ParticleZoo `QuarkPaletteNode`, QuantumAtom3D `ResponsiveScreenView`,
QubitSketch `GatePalettePanel`, StellarWobble `ObservatoryChartNode`.

Palettes (LewisStructures `ElementPaletteNode`, ParticleZoo `QuarkPaletteNode`, QubitSketch
`GatePalettePanel`) are chrome; each comment names a real keyboard path (Enter/Space on the tile). `LewisCanvasNode`, `FluidFieldNode`, `PlacementNode` and `sketchDrawing` are the
ones worth a human look.

## B. Floor raises (policy decisions — the template itself scores 0 on most of these)

These are **not** violations of the written convention. Whether any becomes required is a
decision for you. Counts are across the 99 sims.

| Feature | Sims with it | Recommendation |
|---|---|---|
| `accessibleHelpText` used at least once | 74 / 99 | Require. Cheap, already the majority. Missing in 25: ACPhasor, CalorimetryLab, CapacitorLab, ColliderLab, CrystalLattice, DoubleIntegralBuilder, Electrochemistry, EquilibriumLab, ExtrasolarPlanets, HabitableZones, Lasers, LimitExplorer, MeanValueTheorem, OscillationsAndChaos, Precession, QubitSketch, RadioactivityAndStatistics, RelatedRates, Resonance, RiemannSumBuilder, SlopeFields, SolarSystemModels, TitrationLab, VariableStarPhotometry, WaveComposer |
| Live accessible responses (state-change announcements) | 42 / 99 | Require at least for the primary control of each screen. Largest quality gap for screen-reader users once names are fixed |
| Headings / `accessibleParagraph` | 22 / 99 | Optional |
| Reduced-motion handling | 2 / 99 | Require if any sim has continuous animation. Not in the template, so add it there first |
| Forced-colors / high-contrast handling | 0 / 99 | Decide whether to support. All sims have a projector profile |
| Voicing | 8 / 99 | Remains deferred (the doc already says so) |
| Sound | 9 / 99 | Remains deferred |
| Any a11y test (axe or PDOM) | 1 / 99 (SpectroscopyLab) | Replaced by section D |

## C. Concrete bugs found

- **Viewport blocks zoom — 99/99, inherited from the template.** `index.html` has
  `user-scalable=no,maximum-scale=1` (axe `meta-viewport`, WCAG 1.4.4). One-line fix in
  `SceneryStackTemplate/index.html`, then fleet sync. If the sim canvas manages its own scaling
  and pinch-zoom would fight it, record that as a deliberate carve-out instead.
- **ParticleZoo** hard-codes English accessible names: `"pi plus"`, `"K plus"`, `"J psi"`
  (`src/confinement/view/ConfinementScreenView.ts:57–67`). Not localized.
- **QuantumPotential** snapshots a translatable string with `.value` into accessible names
  (`src/common/view/SuperpositionDialog.ts:226,232`), so the names do not follow a locale
  switch.
- **Raw hex colors in view code** bypass color profiles (projector mode): HRDiagram
  `GaiaCensusScreenView.ts`, RadioWaves `BackgroundSceneNode.ts`. Contrast not measured.

## Upstream / library-generated (report, do not fork)

Consistent with the standing "prefer upstream fixes" guidance:

| Axe rule | Sims | Cause |
|---|---|---|
| `nested-interactive` + `button-name` with `tabindex="-1"` | 12: CentripetalMotion, ElectronConfiguration, EnergyTransformations, ExoplanetsDatabase, HarmonicMotion, LinearTransformations, NewtonsSecondLaw, ParticleZoo, QuantumAtom3D, QuantumPotential, Resonance, RotationalDynamics | SceneryStack number-spinner/picker PDOM: a `range` input with `aria-roledescription="number spinner"` that contains the step buttons |
| `aria-allowed-attr` | QuantumScattering (4), Resonance (6) | `role="switch"` emitted with `aria-pressed` |
| `listitem` | 78 of 99 | Traced in a live sim (ACPhasor): the library's radio-button groups emit `<ul role="radiogroup"><li>…`. No sim defines list tags; the library has 5 `tagName: 'li'` sites. The template is clean only because it has no radio group |

## D. Tooling gaps

1. **Axe is not in CI.** 0 of 99 sims run it. This is the main reason the structural audit's
   "0 gaps" and the runtime reality (27 sims with critical/serious violations) disagree.
2. **`test-axe.sh` silently scans the wrong sim.** The sim Playwright config uses
   `reuseExistingServer: !CI` on a fixed port (5173). While any dev server is already on 5173,
   every run reuses it: during this survey a stray QuantumScattering server made 8 different
   sims return identical results, each in about 6 s. The final fleet run was verified clean: all
   306 screen scans used 99 distinct assigned ports and none used 5173. Fix: have `test-axe.sh` pick a free port
   (`FUZZ_PORT`) and fail if the port is already taken. The script is also not executable
   (`bash Baton/scripts/test-axe.sh …` works).
3. **The auditor cannot see name coverage.** `add-a11y.mjs` checks that files and keys exist.
   Axe found the unnamed controls in section A1 that it passes.
4. **`ACCESSIBILITY.md` scope paragraph is garbled** (lines 14–17: a sim list is duplicated
   mid-sentence and a stale count). Cosmetic.

## Recommended path to one baseline

1. Fix the template viewport and the template-level items first, so new sims start clean.
2. Fix section A1 in the 16 sims and the section C bugs.
3. Add axe as a fleet ratchet: per-sim allowlist of known library violations
   (`listitem` from radio groups, spinner `nested-interactive`/`button-name`, `aria-allowed-attr`), failing on any new
   critical/serious finding. Serial full-fleet cost is about 20 minutes.
4. Report the three library issues upstream.
5. Then decide the section B floor raises.

## Remediation status — section A1 (2026-12-16)

All 16 sims were fixed in their working trees (uncommitted) and re-scanned with axe: every
`label`, `aria-input-field-name`, sim-level `button-name`, `image-alt` and `role-img-alt` hit
is gone. `tsc`, `biome` and the unit tests (OpticsLab, VernierScales, QuantumPotential,
CapacitorLab, Resonance) pass.

| Pattern | Fix |
|---|---|
| `NumberControl` with no name (13 sims) | `accessibleName: <visible title>` (no new strings) |
| `RectangularPushButton` with only text `content` (BackwardAcceleration, QubitSketch, SeismologyLab) | `accessibleName: <same label>` |
| Icon-only buttons (MovingMan `RestartButton`, VernierScales `TimerToggleButton`, OpticsLab Close/Trash/info Close) | `accessibleName` from a11y strings; new keys added in en/es/fr where none existed |
| `div role="slider"` named only by inner text (CapacitorLab drag handles) | `ariaLabel` mirrored from `accessibleName` in the shared `setDragHandleAccessibleValue` |
| `role="img"` / `<img>` (Resonance ×7, LadyBug ×3) | `ariaLabel` added; LadyBug arrows changed from `tagName: "img"` to `div` + `role="img"` |
| Disabled checkboxes (QuantumPotential ×4) | `labelContent` → `accessibleName` (a disabled checkbox rendered the label as `<p>`) |

Two things are not fully resolved:

- **OpticsLab carousel buttons** share one name ("Browse components"). `Carousel` builds both
  page buttons from one `buttonOptions` and exposes no per-button handle, so distinct
  previous/next names need an upstream change.
- **Library-generated violations remain** (spinner `nested-interactive`/`button-name`,
  `aria-allowed-attr`, `listitem`). QuantumPotential and Resonance still show these.

## Reproduce

```bash
# each sim on its own port; never run while another dev server holds 5173
port=5400
for s in $(Baton/scripts/parse-repos.sh names --simulation); do
  port=$((port+1))
  FUZZ_PORT=$port bash Baton/scripts/test-axe.sh "$s" "/tmp/axe/$s" </dev/null
done
```
