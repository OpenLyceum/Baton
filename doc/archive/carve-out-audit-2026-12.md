# Carve-out consumer audit (2026-12-16)

Which Baton check reads each `## Compliance carve-outs` bullet, measured rather than inferred: each bullet was removed in turn and every reader re-run (`check-repo-compliance.sh --local`, `check-template-drift.mjs`, `check-skill-conformance.mjs`, `check-memory-leak-inventory.mjs`, `sync-dependabot.sh --dry-run`). A bullet is *read* when removing it changes any reader's output.

Starting point: **74** bullets in 44 sims. **23** are read and stay. **51** are read by nothing; they moved, word for word, to a new `## Design decisions` section in the same AGENTS.md. After the move every reader's output was re-checked per sim and matched the baseline.

The bullet text is shortened here; the full text is in each sim's AGENTS.md.

## Read: kept under Compliance carve-outs

| Sim | Read by | What it approves | Bullet |
|---|---|---|---|
| ACPhasor | compliance, leak inventory | leak-inventory gap | `memory-leak:GraphInteractionHandler`: ChartTransform/ChartRectangle/tick/header wiring is only assembled insi… |
| CartCollisions | compliance, leak inventory | leak-inventory gap | `memory-leak:TableCellNode` — file-private class inside LabTablesDialog; not importable from the leak suite. |
| DiffractionLab | compliance | hardcoded-colour scan hits | **Hardcoded colors (computed colours of light).** `lightColor.ts`, `spectralColor.ts` and `IntensityImageNode.… |
| ExoplanetsDatabase | compliance, leak inventory | leak-inventory gap | `memory-leak:BoundField`: file-private keypad field inside `FilterDialog`; not exported for `describeDisposalL… |
| FluidDynamics | compliance, leak inventory | leak-inventory gap | `memory-leak:ToolboxPanel`: SceneryStack 3.0 `MeasuringTapeNode.dispose()` leaves its drag listeners (on `hotk… |
| FourierOptics | compliance | root entry outside the template layout | `playwright.browser.config.ts`: Separate Playwright projects exercise forced WebGPU and WebGPU-disabled fallba… |
| FourierOptics | compliance | hardcoded-colour scan hits | **Hardcoded colors (computed colours of light).** `spectralColor.ts` and `FieldImageNode.ts` compute wavelengt… |
| HRDiagram | compliance | hardcoded-colour scan hits | **Hardcoded colors:** - `DISTANCE_COLORS` in `src/gaia-census/view/GaiaCensusScreenView.ts` is a fixed sequent… |
| InterferometryLab | compliance | hardcoded-colour scan hits | **Hardcoded colors:** `src/common/view/spectralColor.ts` and `sourceColor.ts` construct colours in code. The c… |
| LightAndAtoms | compliance | hardcoded-colour scan hits | **Hardcoded colors** in `common/view/SpectrumStripNode.ts` (`rgb(…)` built per pixel column from spectral data… |
| MeanValueTheorem | template drift | template-owned file or script differs | `.github/workflows/ci.yml` enables Baton's browser regression job for the Chromium pilot. |
| OpticsLab | template drift | template-owned file or script differs | **Template drift:** See `scripts/opticsToSVG.ts` for the SVG generation step in `icons`. |
| QuantumAtom3D | compliance | hardcoded-colour scan hits | **Hardcoded colors** in `src/common/view/Colormaps.ts` and `ColormapLegendNode.ts`: these are data colours com… |
| QuantumPotential | compliance, template drift | template-owned file or script differs | **Template drift (Baton `check-template-drift.sh`):** `check` adds a fourth pass over `tsconfig.accuracy.json`… |
| RadioWaves | compliance | hardcoded-colour scan hits | **Hardcoded colors:** canvas gradient stops in `BackgroundSceneNode.ts` (sun/sky art) — procedural scene paint… |
| RootFinding | compliance, leak inventory | leak-inventory gap | `memory-leak:StartHandle` — plot start-point handle; list via carve-out (inventory gap under happy-dom). |
| RotatingSky | compliance | root entry outside the template layout | `data/`: Natural Earth land GeoJSON (public domain) read by `npm run earth-shore` (`scripts/generate-earth-sho… |
| TrackLab | compliance, leak inventory | leak-inventory gap | `memory-leak:OpenCVTracker` — OpenCV worker tracker; needs a WASM worker and video frames to exercise dispose. |
| TrackLab | compliance, leak inventory | leak-inventory gap | `memory-leak:CalibrationToolNode` — overlay tool needs a laid-out video boundsProperty; constructor fails unde… |
| TrackLab | compliance, leak inventory | leak-inventory gap | `memory-leak:KinematicsGraphNode` — graph chrome retains via StringManager / preferences Properties after disp… |
| TrackLab | drift (with the Template drift bullet) | template-owned file or script differs | `vite.config.ts`: carved-out fork of the template (still reads `sim.config.json` for title / theme / Permissio… |
| TrackLab | compliance, template drift | template-owned file or script differs | **Template drift (Baton `check-template-drift.sh`):** `vite.config.ts` is carved out; `build:single` is omitte… |
| Zenith | compliance | root entry outside the template layout | `vitest.coverage.config.ts`: merges the template `vitest.config.ts` with a v8 coverage block for `npm run test… |

## Read by nothing: moved to Design decisions

| Sim | Bullet |
|---|---|
| ACPhasor | **Math-notation axis labels are not localized.** `PhasorDiagramNode`'s `"Re"` / `"Im"`, `WaveformNode`'s `"t (… |
| AcceleratedMotion | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| BackwardAcceleration | `TimeModel` removed: the Lab model keeps its own run clock (sampling on a 20 ms grid inside 1 ms physics subst… |
| BackwardAcceleration | `pasco-ble` is appended after the shared dependency block (same pin as CartCollisions). |
| CartCollisions | `TimeModel` removed: the model keeps its own substep clock (the physics needs 0.2 ms substeps and samples on t… |
| CentripetalMotion | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| CollisionVideos | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| CrystalLattice | `src/common/model/` holds pure geometry modules rather than `*Model.ts` screen models. This is a deliberate sp… |
| DataLab | **HTML form controls:** `DataTableNode.ts`, `RangeControls.ts`, `RunControls.ts`, `DataLabScreenView.ts` and t… |
| DataLab | **Mathematical notation is not translated:** the model equations and parameter symbols in `formatFit.ts` (`y =… |
| DataLab | `assets/screenshot.png`: captured with a real browser screenshot (Playwright `page.screenshot()` at 1154×753),… |
| DataLab | `scripts/generate-sample.ts`: sim-specific script that writes the bundled sample dataset. |
| DataLab | `tests/memory-leak.test.ts`: the disposal list is empty — the model and view are built once and live for the p… |
| DopplerEffect | **Domain clock:** `timeSpeedProperty` plus the simulation-state history (for the step-backward button) drive t… |
| ElectronConfiguration | **No TimeModel:** static occupancy simulation; no play/pause clock. |
| ElectronConfiguration | **Preferences:** custom preferences model holds only the table extent; standard Visual and Localization prefer… |
| ElectronConfiguration | **Screen summaries:** shared `ConfigurationSummary` (extends `ScreenSummaryContent`) constructed in `Configura… |
| EnergyTransformations | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| FluidPressureAndFlow | **Constants are partly nested.** `FluidPressureAndFlowConstants.ts` holds the cross-cutting SI values, but eac… |
| FluidPressureAndFlow | **The default colour profile is light.** All three screens are an outdoor scene; see `FluidPressureAndFlowColo… |
| FourierOptics | **WebGPU solver.** `src/common/fourier/gpu/` owns the WGSL, device, buffers, and compute engine. The screen mo… |
| GravitationalWaves | `biome.json` — `scripts/data/dsp.ts` disables `style/noNonNullAssertion` for bounded `Float64Array` FFT/DSP in… |
| HarmonicMotion | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| HeatTransfer | **No `src/common/TimeModel.ts`.** The template's composable timer does not fit: the engine's simulated time is… |
| ImpulseTheorem | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| LadyBug | **Domain clock:** recording/playback uses the model's own `recordingProperty` / `isPlayingProperty` / `timePro… |
| Lasers | **`assets/`:** contains reference imagery beyond the usual `public/icons/` set; documented in `assets/README.m… |
| LinearTransformations | `src/common/LabView.ts` is a local fork of ContourExplorer's `LabView`. Changes stay in this repository. The s… |
| MolScope | **CSP `connect-src`:** `sim.config.json` → `connectSrc` adds `https://pubchem.ncbi.nlm.nih.gov` and `https://f… |
| MolScope | **Data colours outside `MolScopeColors.ts`.** Atom and residue colours are scientific data, not theme: Jmol's … |
| MolScope | **Script-console output is a RichText with inline `<span style="color:…">`**, built from profile colours at ru… |
| MolScope | **`src/common/model/library/data/`** holds third-party structure files (see `CREDITS.md`); they are not linted… |
| MovingMan | **Domain clock:** recording/playback uses the model's own `recordingProperty` / `isPlayingProperty` / `timePro… |
| MovingMan | **PWA splash:** `background_color` is `#ffffff` (and `index.html` body matches) because this PhET port uses a … |
| NewtonsSecondLaw | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| PlateTectonics | **Generated data is excluded from Biome** (`biome.json` → `files.includes`). Those files are machine-formatted… |
| PlateTectonics | **Canvas painting instead of Scenery nodes** for the map and the cross-sections, for the performance reason ab… |
| QuantumAtom3D | `src/common/gpu/`: GPU-only state, as in FluidDynamics. |
| QuantumPotential | **Chart-range constants on models:** the ±4 nm chart range is `BaseModel.CHART_HALF_RANGE_NM` (used by the mod… |
| QuantumPotential | **Accuracy scripts (`tests/accuracy/`):** hand-run, exhaustive solver-vs-exact diagnostics, not run by CI; typ… |
| QuantumScattering | **Units:** the model uses nm, eV and fs, not the template's SI convention (see the header of `QuantumScatterin… |
| RotationalDynamics | `public/videos/`: third-party Direct Measurement Videos, released as OER and attributed in `CREDITS.md`; not c… |
| SpectroscopyLab | **Data colours outside `SpectroscopyLabColors.ts`.** Atom colours are CPK data (`common/model/AtomStyle.ts`, J… |
| SpectroscopyLab | **`src/common/model/library/data/` and `scripts/qm/structures/`** are generated data, excluded from Biome in `… |
| SpectroscopyLab | **`scripts/qm/`** is a dev-only Python pipeline with its own gitignored `.venv`; CI never runs it. |
| TheRamp | **`src/assets/`** holds bundled images/audio plus the `images.ts` manifest (extra root folder). |
| TheRamp | **Domain clock:** `TimeSeriesModel` owns record/playback scrubbing instead of composing fleet-standard `TimeMo… |
| TrackLab | **Domain clock:** `VideoPlaybackModel` drives video timing/scrubbing instead of composing fleet-standard `Time… |
| TrackLab | **Vite plugins / PWA:** TrackLab uses the shared `scripts/pwa-config.ts` with two extra plugins for ranged vid… |
| TrackLab | **Permissions-Policy / CSP:** `sim.config.json` allows camera and microphone (`self`) for video capture. CSP d… |
| WaveComposer | **AnalysisConstants separate module:** `src/preferences/AnalysisConstants.ts` stays beside the preferences mod… |

## What is left

- **Leak-inventory gap (1):** FluidDynamics ToolboxPanel, held by the upstream `MeasuringTapeNode.dispose()` leak (sun #147). The other seven gaps were closed on 2026-12-16 with tests, and three of them needed real fixes: ACPhasor and TrackLab `ConfigurableGraph` now dispose their content subtrees, TrackLab's gesture handlers dispose their `RichDragListener`s, `CalibrationToolNode` builds its `KeypadDialog` lazily and disposes it, and `OpenCVTracker` gained a real `dispose()` (the old one, a reset, is now `reset()`).
- **Hardcoded colour (1):** QuantumAtom3D's black point-cloud background, which the additive rendering needs. On 2026-12-16 the scan stopped matching names that end in `rgb` (`encodeSrgb(`, `oklabToSrgb(`), which retired the DiffractionLab, FourierOptics and InterferometryLab bullets; HRDiagram and RadioWaves moved their colours into `<Prefix>Colors.ts`; LightAndAtoms' near-transparent hit area became `rgba(0,0,0,0)`.
- **Template drift and root layout (3):** TrackLab's `vite.config.ts` fork, missing `build:single` and root `videos/` (two bullets), and MeanValueTheorem's browser-test flag in `ci.yml`. On 2026-12-16 the root-layout check began accepting `vitest.<name>.config.ts` and `playwright.<name>.config.ts` files that extend the template's config, which retired Zenith's and FourierOptics' bullets; QuantumPotential folded its accuracy type-check into `tsconfig.test.json` and its stricter Biome rule into an override; OpticsLab and TrackLab moved the SVG step into `preicons`; RotatingSky moved its GeoJSON to `scripts/data/`.

Re-run the measurement with the harness pattern above whenever a reader changes; `list-carve-outs.mjs` gives the per-sim count.
