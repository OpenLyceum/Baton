# Simulation-owned application shell across OpenLyceum

**2026-12-20 · 99 simulations · 308 screen constructions · 297 locale files**

The strongest candidates for a shared contract are initialization, namespace identity, locale registration and the standard parts of the UI helpers. The most visible cleanup opportunity is the **21 registered custom preferences panels with no content beyond an empty container or a title**. Fix the generator and the rule requiring a node before removing those panels. Preserve domain screens, palettes, query schemas and optional audio and rendering capabilities.

## Scope and method

- Used the complete output of `Baton/scripts/parse-repos.sh names --simulation` in the local workspace. All 99 were present, including 90 active and 9 draft SceneryStack simulations. Hosted jobs should retain their active-only scope.
- Compared working files to SceneryStackTemplate at `e966ed5` and read Baton at `5372642`, especially its manifest, compliance script, conventions and accessibility guide, plus `.github/AGENTS.md`. The manifest owns assert, brand, splash and optional TimeModel. File presence, some import and registration checks and two-way locale assertions already have separate compliance coverage.
- Parsed TypeScript with the template's installed Babel parser. Compared source and token sequences after mapping the repo prefix to `Sim`, the quoted package ID to `scenerystack-template`, the observed query prefix to `sim`, and the rename script's uppercase snake prefix to `SIM`. Token comparisons omit comments, whitespace and commas, retaining literals, imports and declaration order. These fingerprints measure similarity only. For screen comparisons also normalized the individual screen class family and icon factory.
- Parsed all locale JSON, compared leaf paths in both directions, and checked key order, duplicate keys and screen groups. Counted screens by construction in main and matched class names to folders. Excluded two common helper modules and one common superclass from the 311 filenames ending in `Screen.ts`.
- Counts refer to simulations unless a row says otherwise. Examples are illustrative. This was static, read-only research. No builds, runtime accessibility tests, rendering checks or audits of translation quality were performed.

### Template history

Compared the first-parent root tree of each sim against the template's first-parent revisions touching 14 literal prototype paths. These were main, init, namespace, colors, constants, the three preferences files, StringManager, English JSON, the three UI helpers and SimScreen. A match needed identical path presence and Git blob IDs before any renaming. **66** roots matched a historical shell. The dates identify a matching content revision, not an exact fork date or proof of ancestry.

| Matching revision | Sims | Examples |
|---|---:|---|
| May 24 `252d366` | 1 | TheRamp |
| Jul 29 `f24a64f` | 2 | CarnotHeatEngine, SpecialRelativity |
| Aug 1 `67b22d6` | 4 | FieldBoundary, FluidDynamics |
| Aug 11 `ab309a1` | 1 | StandingWaves |
| Aug 17 `c034601` | 5 | CapacitorLab, MotionMatch |
| Sep 27 `5f1de95` | 11 | CalorimetryLab, Electrochemistry |
| Nov 2 `fd8e10f` | 19 | BiomechanicsArm, CartCollisions |
| Nov 15 `ee97586` | 7 | AcceleratedMotion, CentripetalMotion |
| Nov 20 `a752c6e` | 16 | CirculationLab, ContourExplorer |
| Different initial contents | 18 | ACPhasor, BackwardAcceleration |
| None of these paths in initial tree | 15 | CrystalLattice, HeatTransfer |

Later migrations substantially obscure generation boundaries. For example, all 99 local histories include “Align strings with the fleet layout” dated Dec 19, when template change `c717de2` nested accessibility strings by screen. A file missing one newer export may also carry later fixes.

## Entry point, init and Sim options

**main.ts** has 99 distinct normalized token sequences. Every sim imports `./brand.js` first, uses `onReadyToLaunch`, constructs one Sim with a localized title, passes a framework PreferencesModel and calls `sim.start()`. The first two arguments match the prototype in 97. QuantumPotential accesses the singleton inline and RootFinding copies the screen array. The normalized third argument matches the template in 46 (AcceleratedMotion, ACPhasor). The other 53 differ in credits, wiring or feature options.

| Sim option keys | Sims | Examples |
|---|---:|---|
| preferencesModel and credits | 89 | ACPhasor, Lasers |
| preferencesModel only | 4 | FluidDynamics, MovingMan, SternGerlach, Zenith |
| preferencesModel and webgl | 5 | OpticsLab, OscillationsAndChaos, QuantumPotential, Resonance, TrackLab |
| All three | 1 | DopplerEffect |

- All six explicit `webgl` values are true. Preserve these choices. No rendering need can be inferred from a missing flag.
- Credits are four empty strings in 57 (ACPhasor, CalorimetryLab), populated in at least one field in 33 (Lasers, SpectroscopyLab), absent in 9 (TrackLab, Zenith). Empty examples look like scaffold residue. Preserve attribution and never generate names.
- The framework preferences object matches the template tokens in 77. Another 11 retain the same visual, simulation and localization keys with different wiring (ElectricFieldMapper, QuantumPotential). The other 11 use audio and/or input options. All 99 enable projector mode, interactive highlights and dynamic locale.
- Custom content goes under Simulation only in 96, Visual only in MazeGame and WaveComposer, and Simulation plus Audio in OscillationsAndChaos. Input options occur in OpticsLab, Resonance and WaveComposer. These are domain choices.
- Only 23 pass exactly name, tandem and background color as literal options to every screen (ACPhasor, CapacitorLab). Others pass properties, preferences, icons, helpers or shared objects. Examples include calculation visibility in AcceleratedMotion and notebook state in BackwardAcceleration. OscillationsAndChaos also boots KaTeX. A whole-file replacement would lose behavior.

**init.ts** has 89 exact normalized source matches (ACPhasor, Lasers). All 99 agree on the template fields, including package-derived version, package name, brand, English default, en/es/fr, splash, switching and `["default", "projector"]`. The remaining ten add capabilities.

| Additional true flags | Sims | Members |
|---|---:|---|
| Sound | 5 | DopplerEffect, GravitationalWaves, MovingMan, StandingWaves, TheRamp |
| Sound and voicing | 3 | MazeGame, Resonance, WaveComposer |
| Sound and interactive description | 1 | LunarLander |
| Voicing | 1 | OscillationsAndChaos |

Sound and voicing agree with main's audio flags in every sim. WaveComposer additionally requests extra sound in preferences. These differences are intentional and suitable for an extension list.

## StringManager and locale structure

- All 99 have exactly en, es, fr, matching leaf paths, no detected duplicate JSON keys and the template order of title, screens, domain groups, a11y, preferences in all three files. 96 include additional domain objects. CirculationLab, ContourExplorer and DoubleIntegralBuilder use just the four standard keys. Common optional top-level keys include `common` (27), `keyboardHelp` (25), `controls` (24) and `units` (22).
- English maximum leaf depth is four segments in 96 (ACPhasor, Lasers), five in DopplerEffect, LewisStructures and Resonance. In 91 every segment matches `^[a-z][a-zA-Z0-9]*$`. Eight contain uppercase or symbolic IDs such as element symbols in PeriodicTrends, spectral classes in HRDiagram and gates in QubitSketch. Preserve scientific notation and lookup keys.
- Each manager has its own token sequence. All export a named singleton class with a private constructor, static getInstance, getTitleStringProperty, getScreenNames, getA11yStrings and getPreferences. All use LocalizedString.getNestedStringProperties and the four reciprocal satisfies expressions. **96** reproduce the template locale imports, assertions and map statements. CapacitorLab adds JSON import attributes, MercuryElongations reorders the map and TrackLab wraps values with applyStringTest. These variations preserve the locale set.
- Every screen key has `a11y.<key>.screenSummary` (308/308). In 98 sims every such summary contains playArea, controlArea and interactionHint. QuantumPotential shares the last two through `a11y.common.screenSummary`. The older minimum example in Baton/ACCESSIBILITY.md still shows `a11y.screenSummary` directly. Update the example to match the current template and fleet.
- Of 308 screen groups, 163 have a direct controls key, 133 responses, 109 currentDetails and 83 currentDetailsPattern. Only 14 sims use all four prototype keys (screenSummary, controls, responses, currentDetails) under every screen, including ACPhasor and DataLab. Live or shared descriptions can use other structures. Key counts alone cannot establish accessibility gaps.

| English a11y children | Sims | Examples or exceptions |
|---|---:|---|
| Screen keys only | 63 | AcceleratedMotion, BiomechanicsArm |
| Screen keys plus common | 26 | BackwardAcceleration, CapacitorLab |
| Other siblings alongside screen keys | 10 | ACPhasor, CartCollisions, FieldBoundary, FluidDynamics, ImpulseTheorem, Lasers, PlateTectonics, QuantumScattering, RelatedRates, Stereochemistry |

The last group includes `a11y.graph` in ACPhasor and `a11y.controls` and `a11y.responses` in Lasers. Shared text is appropriate. Its placement differs from the template's common convention. Review ownership before moving any paths, especially the 21 additional siblings in CartCollisions.

In 74 sims every screen key maps literally to `get<CapitalizedKey>A11yStrings`. Another 20 have specialized getters with naming differences, including EquilibriumLab's ICETable and CalorimetryLab's BombCalorimeter. DopplerEffect, ImpulseTheorem, OpticsLab, RootFinding and WaveComposer expose no specialized getters beyond the whole tree or common. Check return paths instead of deriving class names from JSON.

## Preferences and query parameters

All 99 have one prefixed model, one lowercase-first query file, and at least one node. None retain the prototype's live exampleToggle. There are 67 normalized model variants and 67 query variants. The model, UI and query schema vary with product needs.

| Model shape | Sims | Examples |
|---|---:|---|
| One declared field ending in Property | 47 | AcceleratedMotion, BiomechanicsArm |
| Two to nine such fields | 29 | BackwardAcceleration, CartCollisions, OscillationsAndChaos |
| No preference fields, empty transparent panel | 12 | CirculationLab, ContourExplorer, DoubleIntegralBuilder, GravitationalLensing, GravitationalWaves, LimitExplorer, LinearTransformations, MeanValueTheorem, RelatedRates, RiemannSumBuilder, SeismologyLab, SlopeFields |
| No fields, title only | 9 | ACPhasor, CapacitorLab, ExtrasolarPlanets, FieldBoundary, HabitableZones, Lasers, MercuryElongations, Precession, SolarSystemModels |
| No fields, explanatory text | 2 | RootFinding provides syntax help, Stereochemistry explains scope |

- All models register with the namespace. 98 export the named class, while Stereochemistry keeps it local. 95 define reset. FourierOptics, LockInAmplifier, RootFinding and Zenith omit it. A reset policy needs to distinguish persistent application preferences from screen state.
- 98 use a single matching node. OscillationsAndChaos splits Simulation and Audio as allowed by the conventions. All 100 nodes are named exports. Of these, 97 extend VBox, MotionMatch and MotionSensor use Node and MazeGame uses HBox. Five omit node registration (ElectronConfiguration, MazeGame, QuantumPotential, Resonance, WaveComposer). Resonance and WaveComposer also have supplementary preference files.
- All 99 call QueryStringMachine.getAll and register the camelCase query name. 22 empty schemas have no export, 40 contain one key (29 a single boolean) and 37 contain multiple keys. This includes QubitSketch's separately declared schema for two keys. 72 have a default export only, 4 add named exports and MercuryElongations exposes only named resolvers. 97 call logGlobal, except LockInAmplifier and RootFinding.
- The eight Keystone video sims, including AcceleratedMotion and CollisionVideos, share the same model and query tokens after name substitution. Replacing showCalculations with exampleToggle and its true default with false reproduces the prototype. Their nodes use Keystone colors. The similarity reflects shared functionality.
- All 21 empty or title-only registrations are in active sims. The 12 empty nodes all set finite local bounds. The generator's `writeEmptyPreferencesShell` in `scripts/scaffold-screens.ts` creates the empty VBox and transparent panel to keep Panel reachable, but lacks this guard. GravitationalWaves commit `dc9877e` explicitly added it. This is a generator regression risk. The 9 headers also supply no setting. Keep MercuryElongations' date and location parameters even if its header is removed.

## Namespace, colors and constants

| Root module | Measured shape | Assessment |
|---|---|---|
| Namespace | 99 default-exported Namespace instances match the template tokens and use the same ID as package and init. 95 exact source matches. MazeGame, QuantumPotential, TheRamp and VariableStarPhotometry differ only outside those tokens. | Strongest candidate for template ownership with prefix substitution. Preserve useful comments. |
| Colors | All default-export an object. 89 default only, 10 also export named helpers or data (OpticsLab, PlanetaryConfigurations). Only SimplifiedMRI registers the object. 7 exact template palettes (AcceleratedMotion, CentripetalMotion), 77 customized with all eight prototype property names, 15 lack one or more (LunarLander, QuantumPotential). | Keep domain palettes and aliases. Check profile shape and actual consumer requirements. |
| Constants | All 99 have a root file and register there. 90 named-only (ACPhasor, CalorimetryLab), 8 default-only (MazeGame, MovingMan), ElectricFieldOfDreams has both. 87 root-only by filename, 12 also have nested *Constants.ts (OpticsLab, TheRamp, WaveComposer). 97 normalized token variants, zero exact prototype matches. | Split constants and grouped objects are legitimate. No benefit in rewriting exports fleet-wide. |

Across root Colors files there are **3,078 ProfileColorProperty constructor sites** using the sim namespace. 3,042 declare default and projector. The remaining 36 declare default only in BasicCoordinatesAndSeasons (4), FluidDynamics (1), FluidPressureAndFlow (6), FourierOptics (3) and OpticsLab (22). Examples include icon shading, hit areas, phase colors and optics artwork. These warrant review for intent. Do not infer low contrast from key absence or sufficient contrast from presence. MotionMatch builds graph point IDs dynamically.

73 constants modules export both prototype names SCREEN_VIEW_MARGIN and PANEL_CORNER_RADIUS, four only the first, four only the second and 18 neither. This is an export-name comparison. Grouped values may serve the same role. The conventions' older examples of nested constants now also have root files.

## Shared UI helpers directly under src/common

37 keep all three, 39 ButtonOptions and Panel, 13 ButtonOptions alone, ElectronConfiguration ButtonOptions and ControlOptions, and 9 none. The last set comprises the eight Keystone video sims and OscillationsAndChaos. ControlOptions is opt-in for generated forks. Missing optional files are expected.

| Helper | Normalized clusters and examples | Interpretation |
|---|---|---|
| ButtonOptions, 90 present | 48 exact (BackwardAcceleration, BiomechanicsArm). Another 29 match after removing only FLAT_PANEL_PUSH_BUTTON_OPTIONS from the template (ACPhasor, BasicCoordinatesAndSeasons). Two more differ only in the combo-box prefix (QuantumAtom3D, RadioactivityAndStatistics). 11 other variants include additions in HabitableZones and reductions in FourierOptics. | Strong shared core. The 29 resemble the pre-Aug 17 API but include later spread copies. None match the full Jul 2 revision. |
| ControlOptions, 38 present | 2 exact (GravitationalLensing, QuantumScattering). 35 import their root constants, including two large settings-based groups of 15 (BackwardAcceleration) and 6 (ElectricFieldMapper), a CONTROLS group of 5 (ColliderLab) and individual imports in 3 (BasicCoordinatesAndSeasons). QuantumPotential has a custom local module. | Constant extraction and compact layouts are defensible. Check exported option shapes without freezing dimensions. |
| Panel, 76 present | All use optionize. 28 token matches including 16 exact source matches (CirculationLab, ContourExplorer). 27 use prefixed PANEL_SETTINGS margins (BackwardAcceleration), 9 PANEL margins (ColliderLab), 4 standalone margin constants (ElectricFieldOfDreams), 3 MARGINS from view constants (Oscilloscope), 5 other variants (HeatTransfer, Precession, QuantumAtom3D, QuantumPotential, SimplifiedMRI). | Most edits move values to constants. QuantumPotential changes fill, stroke and margins. SimplifiedMRI adds a width constraint. Preserve geometry. |

88 ButtonOptions and 37 ControlOptions files still say “Template-owned toolkit” despite lacking manifest coverage. Among 90 ButtonOptions files, 65 use the generated combo-box prefix, 18 still use SIM_, 5 omit that option and 2 use another spelling. QuantumAtom3D separates the digit differently. RadioactivityAndStatistics retains RADIOACTIVITY_AND_MEASUREMENTS after rename `7b99490`, a concrete stale name. Use symbol-aware renaming if standardized.

## Screens and accessibility wiring

- 14 single-screen and 85 multi-screen sims. Counts for one through seven screens are 14, 20, 23, 29, 10, 2 and 1 respectively. Each sim's construction count agrees with its screen keys and distinct kebab-case screen folders. All 308 screen class files are directly under those folders and have named exports. 93 sims use short folders such as ACPhasor's `intro/`, which the scaffold generator prefers. Oscilloscope, Precession, QubitSketch, SternGerlach, WaveComposer and Zenith consistently use `-screen`. Both fit the conventions.
- 95 sims have model and view directories for every screen (297 screens). ContourExplorer and MovingMan each have two view-only folders and QuantumAtom3D one (orbitals). RootFinding has six thin method wrappers sharing common model and view. Shared implementations explain the exceptions.
- 300 screens in 97 sims configure optionize and createKeyboardHelpNode locally. FieldBoundary's two screens delegate both to `common/createFieldBoundaryScreen.ts`. RootFinding's common superclass supplies help for six screens but spreads options manually at `src/common/RootFindingScreen.ts`. This is the one observed exception to the explicit Screen optionize rule in CONVENTIONS §8. Its icon and help defaults currently **override** incoming options. Preserve precedence or review the change.
- No concrete screen token-matches the bare prototype. Including the generator's two icon defaults and icon import yields 16 matches, all screens of ACPhasor, CapacitorLab and CirculationLab plus subsets of ColliderLab and CrystalLattice. 273 screen files across 81 sims contain both icon option names. Other sims may configure icons in main or helpers.
- **281 KeyboardHelpContent files**. 76 sims keep them only in local views (ACPhasor, AcceleratedMotion), 15 only under common (OpticsLab, RootFinding) and 8 mix both (Resonance, CartCollisions). No normalized copy of the prototype's basic-only stub was found. Shared and inherited help is widespread.
- **264 ScreenSummaryContent files by suffix**. 77 sims keep them only in local views (ACPhasor, CalorimetryLab), 17 only in common (ContourExplorer, QuantumPotential), 4 mix both (CartCollisions, Lasers, QuantumAtom3D, Resonance). ElectronConfiguration instead wires `ConfigurationSummary extends ScreenSummaryContent`. EquilibriumLab also shares a differently named QuotientSummaryContent between two views.
- AST search found summary attachment in every repo. 84 use the option in a *ScreenView.ts file, 10 in a shared view with another name (CirculationLab, OpticsLab), 4 in the screen's view factory (MotionMatch, MotionSensor, RadioactivityAndStatistics, VariableStarPhotometry) and MazeGame calls setScreenSummaryContent. This verifies the presence of wiring per repo, not the liveness of every description.

## Ranked standardization targets

Estimates are engineer-days for design, implementation and local verification, excluding coordinated release and review time. The scope is incremental. Preserve documented carve-outs.

| Rank | Target and benefit | Effort | Codemod potential |
|---|---|---|---|
| 1 | Stop emitting blank custom preferences and address the 21 empty or header-only registrations. Protect keyboard focus in the interim. | 2–4 days | High for exact empty shapes. Review explanatory nodes, URL parameters and reachability before removal. |
| 2 | Protect namespace, init and main capability agreement in all 99. | 1–2 days | High for identity and baseline fields. Preserve optional flags, boot code and credit contents. |
| 3 | Preserve the Dec 19 locale structure and align the accessibility guide. Review the 10 nonstandard sibling layouts. | 1–3 days | High for validation and ordering. Partial for moving paths and their consumers across locales. |
| 4 | Define optional ButtonOptions ownership and structural contracts for Panel and ControlOptions. | 2–4 days | High for 48 exact and 29 known subsets after checking prerequisites. Partial for symbol renames. Keep custom dimensions and exports. |
| 5 | Enforce help, summaries and option merging per constructed screen, including shared factories. | 2–4 days | One small reviewed RootFinding edit. Automate detection, leave accessible prose and behavior to authors. |
| 6 | Audit the 36 default-only color sites and protect profile registration. | 1–2 days plus visual review | Detection only. Matching colors may be intentional. |
| 7 | Remove unused blank credit scaffolds after confirming About-dialog behavior. | 0.5–1 day | High for exactly four empty strings. Skip any nonempty or computed credit. |

## Mechanical checks to maintain the changes

1. **Preferences** — update `writeEmptyPreferencesShell` and generated-fork tests together. In Baton, permit zero custom nodes when there is no corresponding custom registration. Check reachability with dependency-cruiser and Knip, prune unused scaffolds, preserve startup-only schemas, and test keyboard opening and traversal with assertions enabled. Until then, regression-test finite bounds in the generated empty panel. Flag empty children and header-only content for review.
2. **Identity and startup** — extend the manifest with a path and content substitution for `src/<Prefix>Namespace.ts`. Compare its AST before changing comments. Add a structural init rule for required fields, package ID and version bindings, locale and profile sets, plus allowed extra flags. Cross-check audio, voicing, projector and dynamic locale against PreferencesModel. Verify first import and launch/start wiring without serializing main.
3. **Locales** — extend Baton's existing parity and `add-a11y.mjs` checks with recursive JSON paths, matching file/import/map/init locale sets and per-screen summaries, allowing common fallbacks. Warn on extra a11y siblings. Follow getter return expressions. Keep reciprocal TypeScript checks. Test wrapped locale maps, scientific ID keys and computed access.
4. **UI helpers** — add prefix-aware optional ownership with named allowed export subsets, using rename-sim's spelling rules. Compare individual declarations and resolve imported colors before adding helpers. Use an AST rule for panel default fill, stroke and option forwarding. Allow symbolic settings and local extensions. Retain @public annotations where required by Knip.
5. **Screens** — extend `check-skill-conformance.mjs`'s existing help reachability analysis to trace main's concrete screens, superclass and factory calls, optionize, summary options and setter paths. Check the actual TypeScript symbols where feasible. Add positive fixtures for FieldBoundary, MazeGame and ElectronConfiguration and a negative fixture for a missing factory. Report unresolved dynamic wiring separately.
6. **Colors** — inspect ProfileColorProperty arguments, allow computed IDs and record intentional fixed colors. Warn on unregistered profiles or missing configured variants. Verify selected scenes in both profiles before changing any swatch.
7. **Credits** — add an advisory AST check limited to all-empty static objects and omit that block in new forks. Confirm About-dialog equivalence with one empty and one populated fixture before bulk cleanup.

Start structural checks in report-only mode against all local sims and fresh single- and multi-screen forks. Promote verified invariants to the existing compliance gate. Keep optional behavior and domain content out of whole-file synchronization.
