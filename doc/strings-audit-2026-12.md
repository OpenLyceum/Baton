# Strings audit — 2026-12 (baseline + alignment plan)

Scope: all 99 `isSimulation` repos in `structure/repos.json`, each on a clean `main` level with
`origin/main` (2026-12-18). Reference: `SceneryStackTemplate/src/i18n/`, `CONVENTIONS.md` §4,
`ACCESSIBILITY.md`, skills `scenerystack-strings` and `scenerystack-i18n`.

## 1. Baseline

### Already uniform (99/99) — lock in, no work

| Area | State |
|---|---|
| File location | `src/i18n/StringManager.ts` + exactly `strings_en.json`, `strings_es.json`, `strings_fr.json`; no locale JSON anywhere else |
| Locale parity | two-way `satisfies` pair for `es` and `fr`; actual key sets match in every sim |
| Loading | `LocalizedString.getNestedStringProperties`, called once |
| Access | singleton via `StringManager.getInstance()`; `getTitleStringProperty()` everywhere, and `main.ts` reads the title from it |
| Wiring | `init.ts` `availableLocales` matches the files; dynamic locale switching is on |
| Lint | `no-hardcoded-text` Grit plugin enabled (template-owned) |
| Placeholders | `{{name}}` only; no `{x}`, `%s` or `${}` in any locale file |
| Views | no runtime JSON imports outside `StringManager` (5 sims use `import type` from `strings_en.json` to derive key types; acceptable) |

### Divergent — the actual alignment work

| # | Dimension | Fleet split |
|---|---|---|
| D1 | **a11y JSON shape** | 80 nest per screen (`a11y.<screenKey>.screenSummary.{playArea,controlArea,interactionHint}`, keys match `screens.*`). 17 use the template's flat `a11y.screenSummary`. OscillationsAndChaos keeps `screenSummary`/`voicing` at the JSON top level; Resonance nests under `a11y.chladni` with no `screens` group. |
| D2 | **a11y getter** | 20 sims expose only `getA11yStrings()`, 4 expose it plus per-screen getters, 75 expose only per-screen `get<Screen>A11yStrings()` (plus ad-hoc `getCommonA11yStrings`, `getA11yResponses`, …). `ACCESSIBILITY.md` allows either, which is how the split arose. |
| D3 | **Domain getter naming** | 40 sims use `get<Group>Strings()` throughout, 21 use bare `get<Group>()`, 35 mix the two (348 suffixed vs 190 bare getters fleet-wide). Collisions: `getUnits`/`getUnitStrings`, `getControls`/`getControlStrings`, `getKeyboardHelp`/`getKeyboardHelpStrings`/`getKeyboardShortcutsStrings`, `getPreferences`/`getPreferencesStrings`/`getPreferencesLabels`. |
| D4 | **JSON skeleton** | 98 have `title`, 97 `screens`, 95 `preferences`, 99 `a11y`. Missing: Resonance (no title/screens/preferences), QuantumPotential (~170 flat top-level leaves, no `screens`), GravitationalWaves and LinearTransformations (no `preferences`), MazeGame, OscillationsAndChaos and WaveComposer (preferences getter misnamed). |
| D5 | **Top-level key order** | 97 start `title, screens`; only 50 end `a11y, preferences`. Among the four reserved keys, 83 use template order `title > screens > a11y > preferences`, 12 put `preferences` before `a11y`. |
| D6 | **Manual placeholder fill** | 20 sims (~200 sites) call `.replace("{{x}}", …)` / `.replace(/\{\{x\}\}/, …)` instead of `StringUtils.fillIn` or `PatternStringProperty`. Heaviest: OscillationsAndChaos 42, PlateTectonics 30, ExoplanetsDatabase 30, StandingWaves 21, ParticleZoo 19, BackwardAcceleration 12. |
| D7 | **`StringManager` boilerplate** | 81 match the template exactly. QuantumPotential: `stringProperties` instance field, default export, one getter per string (735 lines). MercuryElongations and VariableStarPhotometry: `??=` singleton. ElectronConfiguration: no private constructor. 17 lack the template's how-to header. |
| D8 | **Whole-tree escape hatch** | `getAllStringProperties()` in DopplerEffect, OscillationsAndChaos, QuantumPotential, Resonance; plus a getter returning the whole `stringProperties` tree in ElectronConfiguration and LockInAmplifier. |
| D9 | **Key identifiers** | Stereochemistry (`2,3-dibromobutane-RR`, `cis-1,2-…`) and SpectroscopyLab (`13Butadiene`) use keys that are not JS identifiers, so their `*StringProperty` names need bracket access. Element, species and gate symbols (`Fe`, `CO2`, `Rx`) are fine. |
| D10 | **Side modules** | 9 sims have enum-to-label helpers (`stageStrings.ts`, `regionStrings.ts`, `MaterialStrings.ts`, …) in `view/`; these are legitimate. `OpticsLab/src/OpticsLabStrings.ts` holds serialization identifiers, not UI text, so the name is misleading. |

**Doc drift:** the `scenerystack-strings` skill shows a `??=` singleton, locale order `en, es, fr`,
and no `satisfies` parity lines; the template (and 98 sims) use the `=== null` singleton, `en, fr, es`,
and two-way parity. The template's flat `a11y` shape disagrees with 80 % of the fleet.

## 2. Target standard (proposed)

1. **Location / locales / parity / loading / singleton** — unchanged (already 99/99).
2. **JSON skeleton and order:** `title` (string) → `screens` (one key per screen) → domain groups →
   `a11y` → `preferences`. All four reserved keys are required, even in single-screen sims.
3. **a11y shape:** `a11y.<screenKey>` per screen, with `<screenKey>` equal to its `screens.<screenKey>`,
   containing `screenSummary.{playArea, controlArea, interactionHint}` (+ `currentDetails*`,
   `controls`, `responses`). Shared a11y text goes in `a11y.common`. No a11y text outside `a11y`.
   This matches the 80-sim majority, so the template and docs move to it.
4. **`StringManager` API:**
   - Fixed names: `getInstance`, `getTitleStringProperty`, `getScreenNames`, `getPreferences`,
     `getA11yStrings` (returns the whole `a11y` tree; required).
   - Per-screen `get<Screen>A11yStrings()` stays allowed as a convenience and must return
     `stringProperties.a11y.<screenKey>`.
   - Every other getter is `get<Group>Strings()`, returning one top-level JSON group. One getter per group
     (`getUnitStrings`, `getControlStrings`, `getKeyboardHelpStrings`).
   - No `getAllStringProperties()` / whole-tree getters; no per-string getters.
5. **Interpolation:** `PatternStringProperty` for displayed text, `StringUtils.fillIn` for on-demand
   strings. No `.replace` on `{{…}}`. Enforced by a new template Grit plugin.
6. **Keys:** camelCase for prose keys; data identifiers allowed when they are valid JS identifiers
   (`^[A-Za-z_$][\w$]*$`).
7. **Boilerplate:** `StringManager.ts` header, imports, parity block and singleton match the template
   byte-for-byte above the `seed:` marker.

## 3. Alignment plan

**Phase 0 — Decide and document (Baton + template first, per the template-first rule).**
- Confirm items 2–7 above (the a11y-shape and getter-naming choices are the decisions to make).
- `SceneryStackTemplate`: move `a11y` to `a11y.sim.*`, add `getSimA11yStrings()` beside
  `getA11yStrings()`, update `SimScreenSummaryContent`, add `biome-plugins/no-manual-placeholder-replace.grit`
  (and register it in `config/template-manifest.json` so `check-template-drift.sh` propagates it).
- Update `CONVENTIONS.md` §4, `ACCESSIBILITY.md` (drop the "either/or" a11y wording),
  `skills/scenerystack-strings` (singleton, locale order, parity block, getter naming) and
  `skills/scenerystack-i18n`.

**Phase 1 — Measure continuously.** Land this audit as `scripts/audit-strings` (+ `npm run strings:status`
writing `doc/strings-fleet-status.md`, mirroring `a11y:status`). Add checks to
`check-repo-compliance.sh` as `new_rule` (warn): reserved JSON keys and order, `a11y.<screenKey>` per
`screens` key, `getA11yStrings`/`getPreferences` present, no `getAllStringProperties`, identifier-safe keys.

**Phase 2 — Mechanical sweep via `scripts/fleet-exec.sh` (one PR per sim, no behaviour change).**
- Reorder top-level JSON keys in all three locales (49 sims; order is invisible to `satisfies`).
- Add `getA11yStrings()` where missing (74 sims; additive, one line).
- Restore template boilerplate: header, `=== null` singleton, private constructor (18 sims).
- Template-drift sync for the new Grit plugin (all 99; the plugin lands disabled or as a warning until Phase 3).

**Phase 3 — Per-sim refactors (agent-driven, one PR each, `npm run lint && npm run check && npm test && npm run build`).**
- Getter renames to `get<Group>Strings()` and group merges (56 sims, ~190 getters; TS rename, mechanical but touches views).
- Replace manual `{{…}}` substitution with `fillIn`/`PatternStringProperty` (20 sims, ~200 sites).
  Then switch the Grit plugin to error.
- Flat → per-screen a11y (17 sims): DopplerEffect, ElectricFieldOfDreams, ElectronConfiguration,
  LadyBug, LunarLander, MazeGame, MovingMan, OpticsLab, Oscilloscope, QubitSketch, RadioWaves,
  RootFinding, SternGerlach, TheRamp, TrackLab, Zenith (+ QuantumPotential below).
- Rename identifier-unsafe keys (Stereochemistry, SpectroscopyLab); rename `OpticsLabStrings.ts`
  → `OpticsLabIdentifiers.ts`.
- Add missing `preferences` groups (GravitationalWaves, LinearTransformations) and rename
  `getPreferencesStrings`/`getPreferencesLabels` (MazeGame, OscillationsAndChaos, QuantumPotential, WaveComposer).

**Phase 4 — Bespoke rewrites (largest; schedule individually).**
- **QuantumPotential:** regroup ~170 flat keys into `screens`/domain groups/`a11y`/`preferences`,
  module-level `stringProperties`, named export, group getters replacing ~80 per-string getters.
- **Resonance:** add `title`/`screens`/`preferences`, unwrap the `resonance` group, move
  `a11y.chladni` → `a11y.<screenKey>` for its 4 screens, drop `getAllStringProperties`.
- **OscillationsAndChaos:** move top-level `screenSummary`/`voicing` under `a11y.<screenKey>`,
  collapse its 35 getters to group getters, remove 42 manual fills.

**Phase 5 — Lock.** Promote the Phase 1 `new_rule` checks to `fail`, and add a strings column to
the fleet-health dashboard. Done when `audit-strings` reports 99/99 on-target.

**Effort split.** Phase 2 is roughly 100 small auto-mergeable PRs. Phase 3 touches about 70 sims, and
most need a single PR. Phase 4 is three dedicated PRs. Only QuantumScattering is fully on-target today.

## 4. Per-sim deviation matrix

Check codes: `A11Y-SHAPE` (D1), `A11Y-GETTER` (D2), `SKELETON` (D4), `KEY-ORDER` (D5),
`GETTER-NAMES` (D3), `MANUAL-FILL` (D6), `KEY-IDS` (D9), `SM-BOILERPLATE` (D7), `ESCAPE-HATCH` (D8).

| Check | Sims off-target |
|---|---|
| `A11Y-SHAPE` | 19 |
| `A11Y-GETTER` | 74 |
| `SKELETON` | 7 |
| `KEY-ORDER` | 49 |
| `GETTER-NAMES` | 56 |
| `MANUAL-FILL` | 20 |
| `KEY-IDS` | 2 |
| `SM-BOILERPLATE` | 18 |
| `ESCAPE-HATCH` | 5 |

Fully on-target: 1

| Sim | Deviations |
|---|---|
| OscillationsAndChaos | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `SM-BOILERPLATE`, `ESCAPE-HATCH` |
| QuantumPotential | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `SM-BOILERPLATE`, `ESCAPE-HATCH` |
| Resonance | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `ESCAPE-HATCH` |
| OpticsLab | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `SM-BOILERPLATE` |
| Stereochemistry | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `KEY-IDS` |
| BackwardAcceleration | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| DopplerEffect | `A11Y-SHAPE`, `GETTER-NAMES`, `SM-BOILERPLATE`, `ESCAPE-HATCH` |
| GravitationalWaves | `A11Y-GETTER`, `SKELETON`, `KEY-ORDER`, `MANUAL-FILL` |
| HabitabilityLab | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| LadyBug | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| MazeGame | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `SM-BOILERPLATE` |
| MotionSensor | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| MovingMan | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| ParticleZoo | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| QubitSketch | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| RadioWaves | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| SpectroscopyLab | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `KEY-IDS` |
| SternGerlach | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| TrackLab | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| Zenith | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| BasicCoordinatesAndSeasons | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| ColliderLab | `A11Y-GETTER`, `KEY-ORDER`, `MANUAL-FILL` |
| DataLab | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| ElectronConfiguration | `A11Y-SHAPE`, `KEY-ORDER`, `SM-BOILERPLATE` |
| ExtrasolarPlanets | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| FourierOptics | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| HeatTransfer | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| LewisStructures | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| LinearTransformations | `A11Y-GETTER`, `SKELETON`, `KEY-ORDER` |
| LockInAmplifier | `A11Y-GETTER`, `KEY-ORDER`, `ESCAPE-HATCH` |
| MercuryElongations | `A11Y-GETTER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| MotionMatch | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| PlateTectonics | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| RootFinding | `A11Y-SHAPE`, `KEY-ORDER`, `MANUAL-FILL` |
| RotatingSky | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| SolarSystemModels | `A11Y-GETTER`, `KEY-ORDER`, `SM-BOILERPLATE` |
| StandingWaves | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| StellarWobble | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| WaveComposer | `SKELETON`, `KEY-ORDER`, `MANUAL-FILL` |
| AcceleratedMotion | `A11Y-GETTER`, `GETTER-NAMES` |
| ACPhasor | `A11Y-GETTER`, `GETTER-NAMES` |
| BiomechanicsArm | `A11Y-GETTER`, `GETTER-NAMES` |
| CapacitorLab | `A11Y-GETTER`, `KEY-ORDER` |
| CarnotHeatEngine | `A11Y-GETTER`, `GETTER-NAMES` |
| CentripetalMotion | `A11Y-GETTER`, `GETTER-NAMES` |
| CollisionVideos | `A11Y-GETTER`, `GETTER-NAMES` |
| DiffractionLab | `A11Y-GETTER`, `GETTER-NAMES` |
| ElectricFieldMapper | `A11Y-GETTER`, `KEY-ORDER` |
| ElectricFieldOfDreams | `A11Y-SHAPE`, `SM-BOILERPLATE` |
| Electrochemistry | `A11Y-GETTER`, `GETTER-NAMES` |
| EnergyTransformations | `A11Y-GETTER`, `GETTER-NAMES` |
| ExoplanetsDatabase | `A11Y-GETTER`, `MANUAL-FILL` |
| FieldBoundary | `A11Y-GETTER`, `KEY-ORDER` |
| FluidDynamics | `A11Y-GETTER`, `KEY-ORDER` |
| FluidPressureAndFlow | `A11Y-GETTER`, `GETTER-NAMES` |
| GravitationalLensing | `A11Y-GETTER`, `KEY-ORDER` |
| HabitableZones | `A11Y-GETTER`, `KEY-ORDER` |
| HarmonicMotion | `A11Y-GETTER`, `GETTER-NAMES` |
| InterferometryLab | `A11Y-GETTER`, `GETTER-NAMES` |
| Lasers | `KEY-ORDER`, `GETTER-NAMES` |
| LightAndAtoms | `A11Y-GETTER`, `GETTER-NAMES` |
| LimitExplorer | `A11Y-GETTER`, `KEY-ORDER` |
| LunarLander | `A11Y-SHAPE`, `SM-BOILERPLATE` |
| MeanValueTheorem | `A11Y-GETTER`, `KEY-ORDER` |
| MolScope | `A11Y-GETTER`, `GETTER-NAMES` |
| MotionsOfTheSun | `A11Y-GETTER`, `GETTER-NAMES` |
| NewtonsSecondLaw | `A11Y-GETTER`, `GETTER-NAMES` |
| NuclideChart | `A11Y-GETTER`, `KEY-ORDER` |
| Oscilloscope | `A11Y-SHAPE`, `GETTER-NAMES` |
| PeriodicTrends | `A11Y-GETTER`, `GETTER-NAMES` |
| PlanetaryConfigurations | `A11Y-GETTER`, `GETTER-NAMES` |
| Precession | `A11Y-GETTER`, `SM-BOILERPLATE` |
| QuantumAtom3D | `A11Y-GETTER`, `KEY-ORDER` |
| RelatedRates | `A11Y-GETTER`, `KEY-ORDER` |
| RiemannSumBuilder | `A11Y-GETTER`, `KEY-ORDER` |
| RotationalDynamics | `A11Y-GETTER`, `GETTER-NAMES` |
| SeismologyLab | `A11Y-GETTER`, `MANUAL-FILL` |
| SlopeFields | `A11Y-GETTER`, `KEY-ORDER` |
| SpecialRelativity | `A11Y-GETTER`, `GETTER-NAMES` |
| TheRamp | `A11Y-SHAPE`, `KEY-ORDER` |
| TitrationLab | `A11Y-GETTER`, `GETTER-NAMES` |
| TransitHunter | `A11Y-GETTER`, `GETTER-NAMES` |
| VernierScales | `A11Y-GETTER`, `KEY-ORDER` |
| CalorimetryLab | `A11Y-GETTER` |
| CartCollisions | `GETTER-NAMES` |
| CirculationLab | `A11Y-GETTER` |
| ContourExplorer | `A11Y-GETTER` |
| CrystalLattice | `A11Y-GETTER` |
| DoubleIntegralBuilder | `A11Y-GETTER` |
| EquilibriumLab | `A11Y-GETTER` |
| HRDiagram | `A11Y-GETTER` |
| ImpulseTheorem | `GETTER-NAMES` |
| LightPropagation | `A11Y-GETTER` |
| PhotonInteractions | `A11Y-GETTER` |
| RadioactivityAndStatistics | `A11Y-GETTER` |
| RelativisticDynamics | `A11Y-GETTER` |
| SimplifiedMRI | `A11Y-GETTER` |
| VariableStarPhotometry | `SM-BOILERPLATE` |
| QuantumScattering | — |

Reproduce: `/tmp/string-audit/audit.py` (raw per-sim JSON) and `matrix.py` (this table); Phase 1 ports them into `scripts/`.
