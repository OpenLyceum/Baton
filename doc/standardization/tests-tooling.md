# Testing and tooling across 99 OpenLyceum simulations

**2026-12-20 · local audit, 90 active/public and 9 draft/private.** The strongest fixes are five missing screens in manual soaks, 16 missing disposal inventory entries concentrated in two classes, and one browser suite without its standard script. All 99 have substantive unit tests. Two video simulations test shared Keystone behavior without directly importing their own model layer in ordinary unit tests.

## Scope and existing enforcement

- Roster from `Baton/scripts/parse-repos.sh names --simulation`. Read the shared AGENTS and CONVENTIONS, checked local files against Baton `5372642` and SceneryStackTemplate `e966ed5`. No changes to audited paths in the checkouts at inspection. Used Git-tracked tests and SWC parsing. No builds, test execution or coverage instrumentation. Branch/Actions data below are live snapshots.
- Re-ran `node Baton/scripts/check-template-drift.mjs --all --quiet` with 99/99 passing. The script compares 37 exact files after name substitution (private Dependabot variant), optional `src/common/TimeModel.ts`, required .gitignore lines, theme placeholder, four extendable JSON files, package rules, forbidden/template-only paths and a 60% line-overlap guard on four docs. Two architecture files and two architecture commands are unconditionally exact. General drift warns in individual shared compliance, architecture is required, and the aggregate compliance audit can fail on general drift.
- The manifest pins setup, both shared test helpers, fuzz and browser soak specs, both Node test fixtures (architecture separately), and runner configs. It leaves the disposal list and headless screen construction to each sim. Template-only generator and fuzz-runner unit tests are absent as intended. `TimeModel.test.ts` is neither pinned nor required.
- Additions require a matching `fleetExtensions` entry or a named AGENTS carve-out. Extendable arrays retain template members except the three template-only Knip entry points. A carve-out for a whole file suppresses all ordinary drift diagnostics for that file, including unrelated changes. I therefore compared actual contents independently.

## Unit tests and model evidence

- 1,770 tracked files under tests. Seven shared files plus two sim-owned leak/soak files per sim, 34 optional TimeModel tests, and 845 paths beyond the template set (760 unit files, 58 browser specs, 27 support/fixture/manual files). Every sim has at least one unit file beyond the leak and TimeModel tests.
- 794 ordinary `*.test.ts` files including TimeModel (1–28 per sim, median 6). 6,449 static `it`/`test` registrations (4–411, median 46), of which 6,236 are outside TimeModel. Count each table/loop site once, including 197 `.each` and 3 `.skipIf` sites. Runtime case counts will differ. The 99 memory suites add 321 explicit registrations plus harness-generated checks, separately accounted for below. `*.node-test.ts`, Playwright and manual soaks have separate runners.
- 592 ordinary files with 4,942 registrations directly import a local `src/**/model/` value or dynamically import such a module. 97 sims qualify. 94 also import a file ending in `Model.js` there. FieldBoundary, HRDiagram and OpticsLab illustrate why model-layer math and data functions count. This is evidence at file granularity, including mixed view/model tests. It cannot measure assertion quality, indirect dependencies or statement coverage.
- Model-importing registrations per sim have median 38. There are 2 sims at zero, 11 at 1–9, 48 at 10–49, 27 at 50–99 and 11 at 100+. GravitationalLensing has four registrations but exercises both screen models, lens invariants and reset. A high universal quota would reward splitting tests.
- CentripetalMotion (38 sites) and HarmonicMotion (40) each have only the five common video-analysis unit files. Keystone model imports appear in files with 34 and 36 sites respectively. Local subclasses exist (four and two), e.g. AirplaneOnAStringModel resets angle and tension. Add local reset and clip calibration/timing checks. Across eight Keystone sims these five paths recur 40 times with 309 sites. Two paths are identical in all eight, three have a 7+1 content split. Move pure library contracts upstream after comparing variants, keep integration checks locally.
- Ordinary tests are all flat in 45 repos, nested in 34 and mixed in 20. Only 31 use a `model/` directory in tests. ACPhasor is flat, ColliderLab nested, CalorimetryLab mixed. Stems split 403 uppercase-first alphanumeric, 295 lowercase-first alphanumeric and 96 kebab-case. Runner suffixes are consistent. Preserve module names and permit descriptive behavior names.
- 41 sims use the exact optional TimeModel source. 34 have `tests/TimeModel.test.ts`, only 5 identical to the template (12 sites), 25 have five sites, 4 have six to nine. ElectricFieldOfDreams, LunarLander, OscillationsAndChaos, PlateTectonics, RadioWaves, Resonance and SeismologyLab have no ordinary direct TimeModel import. The template explicitly permits removing its sample. A common contract is useful if maintained centrally, without clobbering extra assertions.

## Disposal, soaks and browser tests

- Ran `node Baton/scripts/check-memory-leak-inventory.mjs` on all 99 and tallied the same parser's eligible/covered branches in memory. Across 81 sims, 729 non-screen class occurrences with own or locally inherited dispose break down into 704 recognized, 8 capability exclusions, 1 explicit carve-out and 16 gaps. 18 have no eligible class. Zero orphaned exceptions. Recognition can be a value binding, identifier, case name, abstract descendant or explicit factory declaration. It does not prove collection. An additional 80 unrecognized emitter/addDisposable-only classes in 26 repos are informational.
- **Nine of ten math sims have warnings.** Both GatedNode and Prediction are absent from the leak inventory in CirculationLab, DoubleIntegralBuilder, LimitExplorer, LinearTransformations, RelatedRates, RiemannSumBuilder and SlopeFields. MeanValueTheorem lacks only GatedNode, RootFinding only Prediction. All eight Prediction sources and their eight ordinary `prediction.test.ts` files are byte-identical. Those tests already verify listener removal after disposal. Add WeakRef probes with live scene properties. GatedNode takes evidence, reveal and message inputs and unlinks reveal and bounds listeners. Use one factory pattern with the alternate `common/view/` import in LinearTransformations. These are inventory gaps, with no demonstrated runtime leak.
- Exclusions cover six WebGPU classes in FluidDynamics, FourierOptics, HeatTransfer and QuantumAtom3D, one WebGL renderer in Resonance and one audio generator in StandingWaves. FluidDynamics documents ToolboxPanel's upstream MeasuringTapeNode retention. Keep capability-specific probes separate.
- All 99 import the shared leak harness. 110 `describeDisposalLeaks` calls list 805 cases (0–33, median 5, including mapped cases in ElectronConfiguration, OscillationsAndChaos and Stereochemistry). Cases can cover multiple classes or variants of one. 59 suites also register custom tests. 45 import forceGC, 17 expectNoListenerGrowth, 3 listenerCount. 37 use keepAlive and 42 enable idempotentDispose in code. Four local listenerCount functions remain (ACPhasor, PlateTectonics, StandingWaves, TrackLab). Six sims reuse memoryLeak in ordinary tests.
- Five `emptyOk` lists (DataLab, DopplerEffect, MovingMan, VariableStarPhotometry, WaveComposer) have custom checks and zero in-scope classes. Six TimeModel-only lists (ExtrasolarPlanets, HabitableZones, LightPropagation, LunarLander, MercuryElongations, SolarSystemModels) also have custom checks. No blanket case minimum is appropriate.
- Seven additional files in `tests/helpers/` across seven sims, all imported. The two FakeSmartCart implementations differ. Other extras include sensor doubles and analytic/quantum helpers. QubitSketch, Stereochemistry and SternGerlach also keep helpers outside that folder. Shared harnesses are identical throughout.
- Headless configs all call `describeHeadlessSoak` with just `screens` and `tracked`. None supplies custom actions or excludes. 83 have generated buildSim construction, 16 use Tandem.OPT_OUT. Ordered `new *Screen` lists match main in 94, with 303 of 308 constructor sites represented. **Five OPT_OUT configs omit one screen each** — ContourExplorer SurfaceScreen, DoubleIntegralBuilder PolarScreen, GravitationalWaves NetworkScreen, LimitExplorer InfinityScreen and SeismologyLab WavesScreen. This check cannot guarantee option parity. Headless defaults to five measured rounds after warmup, browser reset/cycling to 15. Both are manual. SternGerlach adds a 60-round command.
- 42 active sims ship 58 browser specs (16 with keyboard in the name, 10 called review-regressions, maximum 7 in QuantumAtom3D). 40 standard `test:browser` commands, FourierOptics uses two projects for GPU enabled/disabled, **Resonance has webgl-renderer.spec.ts and no script**. MeanValueTheorem alone opts into Baton's browser CI job. The other 41 are outside that job by default. Weekly fuzz exercises a different suite.

## Extendable configuration and architecture

28 sims add values to at least one extendable config. No lost required members or semantic differences elsewhere in those four JSON objects.

| File | Sims | Actual additions and interpretation |
|---|---:|---|
| tsconfig.json | 8 | 11 type entries shared with the test config plus TrackLab's ESNext.Disposable lib. Keep the latter local. |
| tsconfig.test.json | 7 | Both configs add web-bluetooth and w3c-web-usb in BiomechanicsArm, MotionMatch, MotionSensor and RadioactivityAndStatistics. Both add @webgpu/types in FluidDynamics, HeatTransfer and QuantumAtom3D. Already dependency-gated. FourierOptics has a source-level type reference in WebGpuSupport.ts instead. |
| biome.json | 17 | 15 extra files.includes exclusions in 12, 8 overrides in 6, with GravitationalWaves in both groups. Generated datasets dominate. Avoid universal exclusions. |
| knip.json | 10 | Eight java ignores, three entry additions in two more repos. No added project, ignoreFiles, ignoreDependencies or ignoreUnresolved values. |

- Recurring Biome exclusions are `!src/common/model/data` in ExoplanetsDatabase, HRDiagram, NuclideChart and TransitHunter, and `!src/common/data/generated` in GravitationalWaves, PlateTectonics and SeismologyLab. The latter three also share a build-data command. Other exclusions are specific to ColliderLab, HabitabilityLab, HabitableZones, SpectroscopyLab (3), TrackLab and TransitHunter. The first directory name could hide handwritten logic.
- Four astronomy sims disable noApproximativeNumericConstant on generated coast/star data (BasicCoordinatesAndSeasons, MercuryElongations, RotatingSky, Zenith). BasicCoordinatesAndSeasons and Zenith also skip some formatting. GravitationalWaves relaxes noNonNullAssertion only for DSP data processing. QuantumPotential tightens it in src/scripts and permits console output in manual accuracy diagnostics. Use narrow, validated patterns.
- No `.dependency-cruiser.local.cjs` overlays, extra root Knip baselines or advisory callers. All 99 require architecture plus Knip default and production reports. All 90 public sims appear in Baton's reviewed roster, drafts intentionally omitted. The baseline is policy/configuration, not a fresh local run of Knip.
- Seven java ignores accompany the fleet decompile script. SeismologyLab uses Java for TauP via build-data under a carve-out. FluidDynamics adds tests/harness/advection.ts (HTML entry). RadioactivityAndStatistics adds scripts/probe/probe-server.mjs and usb-probe.js (manual probes). These are justified reachability roots.

## Package surface

- 26 shared scripts after excluding two template generators. TrackLab alone omits build:single for its video/OpenCV build. 59 sims add 74 scripts. 51 instances meet fleet rules (40 browser, 7 decompile, 2 preicons and 2 paired generate-svg-icon). The other 23 include FourierOptics' browser variant.
- Repeated additions outside those rules are `build-data` (3 identical `node scripts/build-data.ts`), `fetch-data` (ExoplanetsDatabase, HRDiagram, NuclideChart, different commands), and `test:coverage` (Resonance plain V8, Zenith with generated catalogs excluded). CapacitorLab test:physics and TheRamp physics-check both call `node scripts/physics-check.ts`. TheRamp also has verify.
- Other local scripts are QuantumPotential's four manual accuracy commands, MazeGame test:query-params, SternGerlach test:soak:long, DataLab generate:sample, HabitabilityLab extract-planets, BasicCoordinatesAndSeasons generate:bright-star-catalog, RotatingSky earth-shore and Zenith constellations. Domain-specific functionality warrants local ownership.
- 23 sims add 28 dependencies (13 runtime across 13, 15 dev across 11). Fleet rules accept 8 Keystone 0.1.1, 4 @webgpu/types ^0.1.74, 4 @types/web-bluetooth ^0.0.22 and 4 @types/w3c-web-usb ^1.0.14. These shared extra versions agree today but are outside shared direct lock-version checks.
- Carved additions are pasco-ble 0.3.70 (BackwardAcceleration, CartCollisions), astronomy-engine ^2.1.19 (MercuryElongations, Zenith), @vitest/coverage-v8 ^5.1.2 (Resonance, Zenith), katex ^0.19.1 (OscillationsAndChaos) and @techstark/opencv-js ^5.0.0-release.1 (TrackLab).
- No extra override keys. LightPropagation alone changes three from ~0.125.2 to ~0.185.1 with a documented Mobius compatibility adapter. The checker requires keys and ordering, leaving values unchecked. Shared dependency specifiers can appear in either dependency bucket. Script ordering is delegated to Biome despite CONVENTIONS describing shared-first ordering.
- No extra package keys beyond the fleet homepage rule. All 90 public URLs match `https://openlyceum.github.io/{repoName}`, nine private drafts omit homepage. All 99 have canonical HTTPS Git repository objects, no author, and npm private true regardless of GitHub visibility. All descriptions unique, nonempty, 60–347 characters (median 148), 52 exact catalog matches. Distinct product copy is reasonable.
- All 99 have six required keywords with exact casing, 34 only those six, 65 add topics, five change relative order. No case-insensitive duplicates. Versions agree with both lockfile locations (83 at 0.0.0, 14 at 0.9.0, QuantumPotential 1.0.0, VariableStarPhotometry 0.1.0). Release state should remain per sim. The manifest matches type/private/license/engines/devEngines and homepage separately. Most descriptive metadata and existing keys like allowScripts are outside exact value matching.

## Exceptions and design notes

`node Baton/scripts/list-carve-outs.mjs` without a selector prints usage. Ran it with `--all --json`. 65 bullets in 39 repos. 60 have zero, 23 one, 12 two, SeismologyLab three and QuantumPotential, TrackLab and Zenith five each. No temporary or reasonless bullets by its heuristic. Most common are biome.json (17), vitest.config.ts (8), knip.json, build-data and fetch-data (3 each). One bullet can approve several tokens. Eight Keystone Vitest files are byte-identical and differ from the template only by a comment and server.deps.inline for one SceneryStack instance. This is the strongest configuration promotion candidate.

35 AGENTS files have 54 top-level Design decisions bullets, 19 of those repos also have carve-outs. Examples include eight video licensing notes, local clocks, physical colors, DataLab's page-lifetime objects and QuantumPotential's manual diagnostics. These notes explain choices and do not grant exemptions. Keep that separation.


## Branches and Actions

Refreshed all 99 on 2026-12-20 at 07:15:54–07:16:11 UTC. For **every row** remote default and checked-out branch are main. Local main equals live origin/main, 0 ahead and 0 behind. Used `git ls-remote --symref origin HEAD refs/heads/main` and local rev-list to avoid writing Git refs.

- Latest workflow via `gh run list -R OpenLyceum/<sim> -L 1 --json conclusion,workflowName,headBranch,headSha,status,createdAt,url` gave 89 CI successes, HeatTransfer Deploy success, and nine older Dependabot Updates (ImpulseTheorem success, eight failures).
- Filtered separately with `--workflow ci.yml -b main` wherever needed. **90/90 active sims have successful CI on the current commit.** All nine private drafts' latest CI runs failed on older commits on December 16. All nine logs cite .nvmrc outside the root allowlist (now allowed by check-repo-compliance.sh). All nine build jobs succeeded. QuantumScattering also failed the unused inventory job. Current draft tips have no matching latest CI result. No workflows were dispatched.

## Per-simulation measurements

Units and Model each give **files / static registrations**. Leak gives **harness cases / additional explicit registrations**. Inventory gives **recognized / eligible** with capability exclusions and the ToolboxPanel carve-out included in the denominator. Browser counts additional Playwright specs. Exceptions counts AGENTS carve-out bullets. All rows have required Knip, architecture enabled, no local overlay and main at 0 behind. Latest names the newest workflow, with DB for Dependabot Updates. Links in the final column lead to the latest main CI runs. Stale marks private drafts.

| Simulation | Units | Model | Leak | Inventory | Browser | Exceptions | Latest | Main CI |
|---|---:|---:|---:|---:|---:|---:|---|---|
| AcceleratedMotion | 6/73 | 1/32 | 22/2 | 0/0 | 0 | 1 | DB failure | [failure (stale)](https://github.com/OpenLyceum/AcceleratedMotion/actions/runs/49699995499) |
| ACPhasor | 12/130 | 8/101 | 16/18 | 22/22 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/ACPhasor/actions/runs/50500994507) |
| BackwardAcceleration | 7/31 | 7/31 | 9/0 | 9/9 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/BackwardAcceleration/actions/runs/50594373074) |
| BasicCoordinatesAndSeasons | 8/65 | 3/15 | 2/0 | 2/2 | 0 | 2 | CI success | [success](https://github.com/OpenLyceum/BasicCoordinatesAndSeasons/actions/runs/50594384845) |
| BiomechanicsArm | 5/46 | 2/27 | 2/0 | 2/2 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/BiomechanicsArm/actions/runs/50500983659) |
| CalorimetryLab | 8/65 | 7/60 | 5/0 | 2/2 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/CalorimetryLab/actions/runs/50500982241) |
| CapacitorLab | 5/60 | 5/60 | 8/0 | 12/12 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/CapacitorLab/actions/runs/50594390191) |
| CarnotHeatEngine | 4/45 | 3/40 | 5/7 | 5/5 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/CarnotHeatEngine/actions/runs/50500981798) |
| CartCollisions | 6/30 | 6/30 | 10/0 | 10/10 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/CartCollisions/actions/runs/50594397830) |
| CentripetalMotion | 5/38 | 0/0 | 19/0 | 0/0 | 0 | 1 | DB failure | [failure (stale)](https://github.com/OpenLyceum/CentripetalMotion/actions/runs/49700097728) |
| CirculationLab | 4/17 | 4/17 | 5/0 | 5/7 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/CirculationLab/actions/runs/50501020005) |
| ColliderLab | 7/24 | 7/24 | 3/0 | 3/3 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/ColliderLab/actions/runs/50594403658) |
| CollisionVideos | 6/43 | 1/5 | 29/0 | 0/0 | 0 | 1 | DB failure | [failure (stale)](https://github.com/OpenLyceum/CollisionVideos/actions/runs/49700131945) |
| ContourExplorer | 1/7 | 1/7 | 1/0 | 1/1 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/ContourExplorer/actions/runs/50501009069) |
| CrystalLattice | 10/209 | 10/209 | 8/7 | 9/9 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/CrystalLattice/actions/runs/50501039352) |
| DataLab | 16/122 | 15/117 | 0/8 | 0/0 | 1 | 1 | CI success | [success](https://github.com/OpenLyceum/DataLab/actions/runs/50594413361) |
| DiffractionLab | 5/46 | 4/41 | 2/0 | 2/2 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/DiffractionLab/actions/runs/50501039178) |
| DopplerEffect | 4/40 | 4/40 | 0/7 | 0/0 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/DopplerEffect/actions/runs/50501053439) |
| DoubleIntegralBuilder | 4/17 | 4/17 | 3/0 | 3/5 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/DoubleIntegralBuilder/actions/runs/50501044088) |
| ElectricFieldMapper | 6/37 | 5/34 | 7/3 | 4/4 | 3 | 0 | CI success | [success](https://github.com/OpenLyceum/ElectricFieldMapper/actions/runs/50501043312) |
| ElectricFieldOfDreams | 2/6 | 2/6 | 4/5 | 2/2 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/ElectricFieldOfDreams/actions/runs/50501040934) |
| Electrochemistry | 6/49 | 5/44 | 4/0 | 1/1 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/Electrochemistry/actions/runs/50501048298) |
| ElectronConfiguration | 1/35 | 1/35 | 14/2 | 11/11 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/ElectronConfiguration/actions/runs/50501074761) |
| EnergyTransformations | 8/49 | 3/11 | 25/0 | 1/1 | 0 | 1 | DB failure | [failure (stale)](https://github.com/OpenLyceum/EnergyTransformations/actions/runs/49700281095) |
| EquilibriumLab | 8/63 | 7/58 | 18/0 | 17/17 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/EquilibriumLab/actions/runs/50501071746) |
| ExoplanetsDatabase | 5/33 | 5/33 | 6/3 | 6/6 | 0 | 2 | CI success | [success](https://github.com/OpenLyceum/ExoplanetsDatabase/actions/runs/50594422909) |
| ExtrasolarPlanets | 13/90 | 5/27 | 1/2 | 1/1 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/ExtrasolarPlanets/actions/runs/50594430103) |
| FieldBoundary | 4/38 | 2/26 | 4/3 | 5/5 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/FieldBoundary/actions/runs/50501081757) |
| FluidDynamics | 14/115 | 3/32 | 12/6 | 13/16 | 4 | 2 | CI success | [success](https://github.com/OpenLyceum/FluidDynamics/actions/runs/50594439603) |
| FluidPressureAndFlow | 10/103 | 10/103 | 22/5 | 23/23 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/FluidPressureAndFlow/actions/runs/50501082325) |
| FourierOptics | 12/62 | 10/58 | 8/2 | 10/11 | 2 | 1 | CI success | [success](https://github.com/OpenLyceum/FourierOptics/actions/runs/50594448703) |
| GravitationalLensing | 1/4 | 1/4 | 6/0 | 6/6 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/GravitationalLensing/actions/runs/50594455152) |
| GravitationalWaves | 13/84 | 10/68 | 23/1 | 23/23 | 0 | 2 | CI success | [success](https://github.com/OpenLyceum/GravitationalWaves/actions/runs/50594462046) |
| HabitabilityLab | 4/43 | 3/38 | 3/0 | 1/1 | 0 | 2 | CI success | [success](https://github.com/OpenLyceum/HabitabilityLab/actions/runs/50594475699) |
| HabitableZones | 6/33 | 5/28 | 1/2 | 1/1 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/HabitableZones/actions/runs/50594486622) |
| HarmonicMotion | 5/40 | 0/0 | 21/0 | 0/0 | 0 | 1 | DB failure | [failure (stale)](https://github.com/OpenLyceum/HarmonicMotion/actions/runs/49700444935) |
| HeatTransfer | 6/80 | 1/16 | 5/4 | 7/8 | 0 | 0 | Deploy success | [success](https://github.com/OpenLyceum/HeatTransfer/actions/runs/50501129314) |
| HRDiagram | 3/33 | 3/33 | 1/11 | 0/0 | 1 | 2 | CI success | [success](https://github.com/OpenLyceum/HRDiagram/actions/runs/50594468534) |
| ImpulseTheorem | 6/53 | 1/15 | 22/0 | 0/0 | 0 | 1 | DB success | [failure (stale)](https://github.com/OpenLyceum/ImpulseTheorem/actions/runs/49700476444) |
| InterferometryLab | 5/131 | 4/126 | 2/12 | 7/7 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/InterferometryLab/actions/runs/50501131008) |
| LadyBug | 3/13 | 3/13 | 1/2 | 0/0 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/LadyBug/actions/runs/50501141169) |
| Lasers | 1/8 | 1/8 | 7/1 | 6/6 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/Lasers/actions/runs/50501140396) |
| LewisStructures | 7/59 | 7/59 | 14/1 | 14/14 | 2 | 0 | CI success | [success](https://github.com/OpenLyceum/LewisStructures/actions/runs/50501157210) |
| LightAndAtoms | 9/44 | 8/39 | 5/0 | 5/5 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/LightAndAtoms/actions/runs/50501155962) |
| LightPropagation | 7/65 | 6/60 | 1/4 | 1/1 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/LightPropagation/actions/runs/50501171520) |
| LimitExplorer | 3/21 | 3/21 | 5/0 | 5/7 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/LimitExplorer/actions/runs/50501159581) |
| LinearTransformations | 10/37 | 10/37 | 18/0 | 11/13 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/LinearTransformations/actions/runs/50594499344) |
| LockInAmplifier | 16/72 | 15/60 | 30/1 | 27/27 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/LockInAmplifier/actions/runs/50594508826) |
| LunarLander | 1/8 | 1/8 | 1/2 | 1/1 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/LunarLander/actions/runs/50501172759) |
| MazeGame | 2/12 | 2/12 | 9/3 | 9/9 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/MazeGame/actions/runs/50594518941) |
| MeanValueTheorem | 2/23 | 1/11 | 5/1 | 5/6 | 2 | 1 | CI success | [success](https://github.com/OpenLyceum/MeanValueTheorem/actions/runs/50501183180) |
| MercuryElongations | 5/31 | 1/13 | 1/5 | 1/1 | 0 | 2 | CI success | [success](https://github.com/OpenLyceum/MercuryElongations/actions/runs/50594527727) |
| MolScope | 5/46 | 5/46 | 5/0 | 4/4 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/MolScope/actions/runs/50501195717) |
| MotionMatch | 7/73 | 7/73 | 11/3 | 14/14 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/MotionMatch/actions/runs/50501203213) |
| MotionSensor | 7/88 | 6/83 | 11/5 | 15/15 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/MotionSensor/actions/runs/50501205677) |
| MotionsOfTheSun | 14/127 | 5/67 | 2/0 | 2/2 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/MotionsOfTheSun/actions/runs/50501227370) |
| MovingMan | 7/56 | 7/56 | 0/8 | 0/0 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/MovingMan/actions/runs/50501220029) |
| NewtonsSecondLaw | 6/40 | 1/2 | 23/0 | 0/0 | 0 | 1 | DB failure | [failure (stale)](https://github.com/OpenLyceum/NewtonsSecondLaw/actions/runs/49700728434) |
| NuclideChart | 14/55 | 13/53 | 3/1 | 1/1 | 1 | 2 | CI success | [success](https://github.com/OpenLyceum/NuclideChart/actions/runs/50594534417) |
| OpticsLab | 8/70 | 8/70 | 2/21 | 74/74 | 2 | 0 | CI success | [success](https://github.com/OpenLyceum/OpticsLab/actions/runs/50501239816) |
| OscillationsAndChaos | 13/35 | 11/31 | 8/4 | 14/14 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/OscillationsAndChaos/actions/runs/50594317483) |
| Oscilloscope | 15/123 | 10/89 | 7/17 | 22/22 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/Oscilloscope/actions/runs/50501238396) |
| ParticleZoo | 6/26 | 6/26 | 4/2 | 3/3 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/ParticleZoo/actions/runs/50501237258) |
| PeriodicTrends | 7/40 | 7/40 | 1/9 | 0/0 | 2 | 0 | CI success | [success](https://github.com/OpenLyceum/PeriodicTrends/actions/runs/50501255347) |
| PhotonInteractions | 5/69 | 5/69 | 2/0 | 0/0 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/PhotonInteractions/actions/runs/50501250509) |
| PlanetaryConfigurations | 7/66 | 6/62 | 6/1 | 1/1 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/PlanetaryConfigurations/actions/runs/50501273374) |
| PlateTectonics | 28/312 | 16/190 | 5/14 | 8/8 | 0 | 2 | CI success | [success](https://github.com/OpenLyceum/PlateTectonics/actions/runs/50594544314) |
| Precession | 11/101 | 3/30 | 4/5 | 4/4 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/Precession/actions/runs/50501275191) |
| QuantumAtom3D | 21/81 | 17/71 | 33/0 | 34/36 | 7 | 1 | CI success | [success](https://github.com/OpenLyceum/QuantumAtom3D/actions/runs/50501286504) |
| QuantumPotential | 22/64 | 19/58 | 7/3 | 9/9 | 0 | 5 | CI success | [success](https://github.com/OpenLyceum/QuantumPotential/actions/runs/50594550174) |
| QuantumScattering | 25/151 | 23/140 | 17/0 | 17/17 | 0 | 0 | DB failure | [failure (stale)](https://github.com/OpenLyceum/QuantumScattering/actions/runs/49700878863) |
| QubitSketch | 6/80 | 5/73 | 4/7 | 2/2 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/QubitSketch/actions/runs/50501282918) |
| RadioactivityAndStatistics | 6/117 | 5/91 | 13/2 | 13/13 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/RadioactivityAndStatistics/actions/runs/50594555930) |
| RadioWaves | 2/8 | 2/8 | 3/2 | 2/2 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/RadioWaves/actions/runs/50501307123) |
| RelatedRates | 3/21 | 2/9 | 7/1 | 7/9 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/RelatedRates/actions/runs/50501305803) |
| RelativisticDynamics | 4/46 | 4/46 | 2/0 | 2/2 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/RelativisticDynamics/actions/runs/50501311022) |
| Resonance | 16/411 | 11/285 | 7/5 | 12/13 | 1 | 2 | CI success | [success](https://github.com/OpenLyceum/Resonance/actions/runs/50594308042) |
| RiemannSumBuilder | 2/17 | 2/17 | 4/0 | 4/6 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/RiemannSumBuilder/actions/runs/50501314653) |
| RootFinding | 5/32 | 4/20 | 3/0 | 3/4 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/RootFinding/actions/runs/50501316120) |
| RotatingSky | 7/48 | 3/19 | 3/0 | 3/3 | 1 | 2 | CI success | [success](https://github.com/OpenLyceum/RotatingSky/actions/runs/50594563598) |
| RotationalDynamics | 6/42 | 1/4 | 23/0 | 0/0 | 0 | 1 | DB failure | [failure (stale)](https://github.com/OpenLyceum/RotationalDynamics/actions/runs/49700996905) |
| SeismologyLab | 14/28 | 12/24 | 9/1 | 9/9 | 1 | 3 | CI success | [success](https://github.com/OpenLyceum/SeismologyLab/actions/runs/50594569057) |
| SimplifiedMRI | 3/41 | 2/36 | 3/0 | 3/3 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/SimplifiedMRI/actions/runs/50501339492) |
| SlopeFields | 8/45 | 8/45 | 4/0 | 4/6 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/SlopeFields/actions/runs/50594574590) |
| SolarSystemModels | 3/40 | 2/35 | 1/2 | 1/1 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/SolarSystemModels/actions/runs/50501353448) |
| SpecialRelativity | 7/141 | 6/136 | 8/3 | 8/8 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/SpecialRelativity/actions/runs/50501349372) |
| SpectroscopyLab | 16/71 | 14/69 | 13/0 | 13/13 | 1 | 1 | CI success | [success](https://github.com/OpenLyceum/SpectroscopyLab/actions/runs/50594585085) |
| StandingWaves | 11/157 | 10/151 | 17/14 | 22/23 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/StandingWaves/actions/runs/50501365480) |
| StellarWobble | 7/52 | 5/41 | 6/0 | 6/6 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/StellarWobble/actions/runs/50501369855) |
| Stereochemistry | 12/43 | 11/42 | 17/0 | 12/12 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/Stereochemistry/actions/runs/50594593681) |
| SternGerlach | 15/126 | 9/77 | 9/1 | 9/9 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/SternGerlach/actions/runs/50594599603) |
| TheRamp | 3/9 | 3/9 | 2/5 | 0/0 | 0 | 2 | CI success | [success](https://github.com/OpenLyceum/TheRamp/actions/runs/50594608031) |
| TitrationLab | 4/29 | 4/29 | 1/8 | 1/1 | 1 | 0 | CI success | [success](https://github.com/OpenLyceum/TitrationLab/actions/runs/50501383462) |
| TrackLab | 11/74 | 7/55 | 15/15 | 23/23 | 0 | 5 | CI success | [success](https://github.com/OpenLyceum/TrackLab/actions/runs/50594617506) |
| TransitHunter | 18/93 | 16/82 | 15/0 | 2/2 | 0 | 1 | CI success | [success](https://github.com/OpenLyceum/TransitHunter/actions/runs/50594622785) |
| VariableStarPhotometry | 5/20 | 4/16 | 0/6 | 0/0 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/VariableStarPhotometry/actions/runs/50501392024) |
| VernierScales | 6/119 | 6/119 | 3/4 | 0/0 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/VernierScales/actions/runs/50501394382) |
| WaveComposer | 15/71 | 15/71 | 0/7 | 0/0 | 0 | 0 | CI success | [success](https://github.com/OpenLyceum/WaveComposer/actions/runs/50501394802) |
| Zenith | 24/163 | 8/68 | 7/15 | 10/10 | 0 | 5 | CI success | [success](https://github.com/OpenLyceum/Zenith/actions/runs/50594634714) |

## Tracked paths per simulation beyond the template

Relative to `tests/`. Unit stems omit `.test.ts`, browser stems omit `browser/` and `.spec.ts`. A directory followed by braces applies to every enclosed stem. Support paths retain their extensions. The clock column flags the optional template path `TimeModel.test.ts`. Shared files plus memory-leak.test.ts and soak/headless.soak.ts are present in every row and omitted here.

| Simulation | Unit stems | Clock | Browser stems | Support and manual files |
|---|---|---|---|---|
| AcceleratedMotion | common/video-analysis/{VideoAnalysisModel, finiteDifference, fits, formatting, motionGraphTicks, profileViews} | – | – | – |
| ACPhasor | ACPhasorNumberControl, ACSourceModel, FrequencyResponseNode, Impedance, IntroModel, Phasor, PowerModel, ResonanceModel, RlcCircuitModel, SeriesRlcModel, WaveformNode | yes | – | – |
| BackwardAcceleration | common/{cartPhysics, kinematics, motionAnalysis}, lab/LabModel, smart-cart/{SmartCartChannel, SmartCartModel, smartCartStream} | – | – | helpers/FakeSmartCart.ts |
| BasicCoordinatesAndSeasons | CelestialModel, SeasonsModel, SkyCoordinates, SunPosition, TerrestrialModel, formatAngles, skyGraphics | yes | – | – |
| BiomechanicsArm | BluetoothPascoTransport, LabModel, PascoProtocol, SensorChannel, SensorDevice | – | – | helpers/FakeSensorDevice.ts |
| CalorimetryLab | bomb/Bomb, coffee-cup/CoffeeCup, common/{ThermalNetwork, extrapolation}, hess-law/{ReactionEquation, grossSum}, specific-heat/SpecificHeatModel | yes | review-regressions | – |
| CapacitorLab | common/model/{CLCalibration, Capacitor, screenModels}, common/model/circuit/circuits, common/view/DielectricNode | – | – | – |
| CarnotHeatEngine | CarnotCycleModel, EfficiencyLabModel, carnotCycleGeometry | yes | – | – |
| CartCollisions | CartCollisionsModel, SmartCartChannel, collisionPhysics, fitMath, labTables, smartCartStream | – | – | helpers/FakeSmartCart.ts |
| CentripetalMotion | common/video-analysis/{finiteDifference, fits, formatting, motionGraphTicks, profileViews} | – | – | – |
| CirculationLab | prediction, probe-prediction, vector-math, work-drawing | – | plot-keyboard | – |
| ColliderLab | bump-hunt/{realData, zFit}, common/FourVector, energy-frontier/EnergyFrontierModel, event-display/{EventDisplayModel, EventGenerator, circleFit} | – | – | – |
| CollisionVideos | clipCalibration, common/video-analysis/{finiteDifference, fits, formatting, motionGraphTicks, profileViews} | – | – | – |
| ContourExplorer | contour-math | – | plot-keyboard | – |
| CrystalLattice | AperiodicTiling, ClosePacking, CubicCell, DiffractionPattern, Lattice2D, Lattices2DModel, MillerDirectionModel, MillerIndices, PlacementModel, Projection3D | – | review-regressions | – |
| DataLab | common/model/{columnFormula, curveModels, exponentialFit, exportCsv, formatFit, importFormats, includedRows, leastSquares, parseTable, rangeAnalysis}, common/view/axisRange, data-lab/model/{DataLabModel, sessionFile, workspace}, data-lab/view/{GraphView, fitText} | – | workflow | fixtures/nist/{NoInt1.dat, NoInt2.dat, Norris.dat, Pontius.dat, README.md} |
| DiffractionLab | airy, fraunhofer, hologram, models | yes | – | – |
| DopplerEffect | DopplerCalculator, DopplerEffectModel, WaveGenerator, WaveformManager | – | – | – |
| DoubleIntegralBuilder | integral-math, polar-math, prediction, volume-prediction | – | plot-keyboard | – |
| ElectricFieldMapper | ChargePresets, ExploreModel, ExploreScreenSummaryContent, FieldPhysics, arrowDisplay, queryParameters | – | charge-keyboard, keyboard-help, preferences | – |
| ElectricFieldOfDreams | electric-field-of-dreams/model/ElectricFieldOfDreamsModel, electric-field-of-dreams/view/ParticleNode | – | – | – |
| Electrochemistry | common/{ElectrochemicalCell, Electrolysis, Nernst}, electrolysis/ElectrolysisCellNode, nernst/NernstModel | yes | review-regressions | – |
| ElectronConfiguration | Configurations | – | configuration | – |
| EnergyTransformations | clipCalibration, common/energyAtTime, common/video-analysis/{finiteDifference, fits, formatting, motionGraphTicks, profileViews}, pendulum/model/PendulumModel | – | – | – |
| EquilibriumLab | common/{ParticleSystem, ReactionMixture, Reactions, TimeChartNode}, ice-table/ICETable, le-chatelier/LeChatelierModel, vant-hoff/VantHoffModel | yes | review-regressions | – |
| ExoplanetsDatabase | catalog, counts-summary, ironRadius, physics, plotPoints | – | – | – |
| ExtrasolarPlanets | EclipseGeometry, OrbitViewsNode, OrbitalMechanics, Presets, Projection3D, RandomUtils, StarProperties, TransitVisualizationNode, chartUtils, createNumberControl, formatSignificant, manual-stepping | yes | – | – |
| FieldBoundary | common/model/interfaceFields, common/view/{angleArcs, transform, vectorLanes} | – | – | – |
| FluidDynamics | FlowRegime, FluidDynamicsConstants, FluidFieldKeyboard, FluidGridSpec, FluidModel, FluidUniforms, ObstacleGeometry, ObstacleHandleKeyboard, ShaderBindings, WebGPUFluidEngine, inflowRamp, solverSchedule, tracerSchedule | yes | engine, obstacle, toolbox, webgpu-fallback | harness/{advection.ts, engine.html} |
| FluidPressureAndFlow | common/{airPressure, sharedUnits, units}, flow/{Pipe, bernoulli, spline}, under-pressure/{ChamberPoolModel, pressure}, water-tower/{Hose, torricelli} | – | instruments | – |
| FourierOptics | common/fourier/cpu/{CpuFourierEngine, otfCache}, common/fourier/{createFourierEngine, shouldDemoteGpu}, common/model/{fft2d, rasterization}, common/view/{FrameRecomputeScheduler, spectrumZoom}, four-f-optical-system/FourFOpticalSystemModel, fourier-transform/FourierTransformModel, spatial-filtering/SpatialFilteringModel, spatial-frequencies/SpatialFrequenciesModel | – | cpu-fallback, webgpu | helpers/analytic.ts |
| GravitationalLensing | LensModels | – | microlensing | – |
| GravitationalWaves | antenna, chirp, chirpModel, eventData, interferometerModel, matchedFilter, network, networkModel, noise, screenViews, spectrogram, wavesModel | yes | – | – |
| HabitabilityLab | physics, screenModels, viewRegressions | yes | – | – |
| HabitableZones | StarEvolution, formatAge, galacticHabitability, planetEvolution, circumstellar/model/CircumstellarModel | yes | – | – |
| HarmonicMotion | common/video-analysis/{finiteDifference, fits, formatting, motionGraphTicks, profileViews} | – | – | – |
| HeatTransfer | common/field/{ColorMap, CpuFieldEngine, SimulationDomain, VelocityPresets, kernels}, common/model/FieldSimulationModel | – | – | – |
| HRDiagram | model/{StarCatalog, spectralTypes, stellarPhysics} | – | layout | – |
| ImpulseTheorem | common/ImpulseTheoremModels, common/video-analysis/{finiteDifference, fits, formatting, motionGraphTicks, profileViews} | – | – | – |
| InterferometryLab | fringeIntensity, interferometerModels, refractiveIndex, spectrum | yes | fringe-rendering | – |
| LadyBug | lady-bug/model/{LadyBugModel, SamplingMotionModel}, lady-bug/view/SeekBar | – | remote-control | – |
| Lasers | LaserModel | – | lasers | – |
| LewisStructures | build/BuildModel, challenge/ChallengeModel, common/{LewisStructure, analyzeStructure, generateStructures, resonance, vsepr} | – | keyboard, review-regressions | – |
| LightAndAtoms | common/{Bohr, PhotonUtils, SpectrumSynthesis, formatNumber}, hydrogen-atom/HydrogenAtomModel, line-spectra/{AtomicLines, MysteryTube}, spectrum/EMSpectrumModel | yes | review-regressions | – |
| LightPropagation | FieldSampler, LabPresets, WaveEquations, WavePlatesModel, WaveSceneModel, labQueryParameterMapping | yes | – | – |
| LimitExplorer | infinity, limits, prediction | – | keyboard-drag | – |
| LinearTransformations | change-of-basis-screen-view, eigenvectors-screen-view, linear-algebra, plot-drawing, prediction, projection-screen-view, span-screen-view, svd-screen-view, systems-screen-view, transform-screen-view | – | – | – |
| LockInAmplifier | common/{demodulator, filteringModel, harmonics, labModel, lockInMath, lowPassCascade, mixingModel, noise, outputNoise, performance, phaseModel, sampling, scenarios, signalAndNoiseModel, spectrum} | yes | keyboard | – |
| LunarLander | lunar-lander/model/LunarLanderModel | – | flight-controls | – |
| MazeGame | maze-game/model/{Level, MazeGameModel} | – | – | – |
| MeanValueTheorem | routes | yes | car-keyboard, when-it-applies | – |
| MercuryElongations | common/astronomy/{dateTime, mercuryEphemeris, mercuryEvents}, common/model/MercurySystemModel | yes | – | – |
| MolScope | common/{geometry, parsers, review-regressions, script-engine, selection} | – | review-regressions | – |
| MotionMatch | common/model/{MotionMatchModel, MotionSensorSource, motionMath, profiles, scoring}, sensor/model/{PascoMotionProtocol, UsbMotionSensor} | – | – | – |
| MotionSensor | common/model/{MotionSensorModel, SensorPositionSource, motionMath, sensorMeasurement}, common/view/dataTableCsv, sensor/model/{PascoMotionProtocol, UsbMotionSensor} | – | – | – |
| MotionsOfTheSun | HorizonHandedness, SiderealSolarTimeModel, SkyCoordinates, SunEphemeris, SunPathsModel, TimeMaster, ZodiacModel, analemmaClosestDay, attachDayTimeMirrors, geocentricZodiacMath, lambertProjection, skyGraphics, zodiacBandGraphics | yes | – | – |
| MovingMan | common/model/{DataSeries, MovingManModel, binarySearch, functionPresets, kinematics, motionMath}, common/view/ChartNode | – | – | – |
| NewtonsSecondLaw | clipCalibration, common/video-analysis/{finiteDifference, fits, formatting, motionGraphTicks, profileViews} | – | – | – |
| NuclideChart | model/{DecayCategory, DecayChainsModel, FissionYields, NuclideTable, decayChains, energyRelease, format, halfLifeTrends, isobars, isobarsModel, massFormula, pairingCensus, qValues, separationEnergies} | – | layout | – |
| OpticsLab | common/model/optics/curved-geometry, common/view/glass-edit-controls, detector-acquisition, drag-interactions, duplicate-element, physics-invariants, review-regressions, screen-summary | – | keyboard-drag, keyboard-shortcuts | – |
| OscillationsAndChaos | common/model/{ODESolvers, PEFRLDamping, ParameterRanges, Rewind}, common/util/constrainSpringDragPosition, common/view/{DoublePendulumTrail, GraphDataManager, ScreenDisposal, ScreenTiming, VectorVisibilityReset}, double-pendulum/model/DoublePendulumModel, double-spring/model/DoubleSpringModel, single-spring/model/SingleSpringModel | – | – | – |
| Oscilloscope | AudioInput, Channel, FunctionGenerator, KnobDragListener, OscilloscopeModel, OscilloscopeScreenView, SignalGeneratorPanel, Spectrum, Trigger, TriggerControlPanel, Waveform, formatUnits, labActivities, measurementUtils | yes | – | – |
| ParticleZoo | common/catalog, confinement/ConfinementModel, eightfold-way/EightfoldWayModel, hadron-builder/HadronBuilderModel, reaction-court/{reactionRules, vertexDiagrams} | – | confinement-keyboard | – |
| PeriodicTrends | common/{ElementData, SelectedElementModel, Slater, TrendAnomalies, TrendSelection}, trends/model/TrendsModel, trends/view/describeSelection | – | follow-up-regressions, review-regressions | – |
| PhotonInteractions | annihilation, compton, models, pairProduction, xraySpectrum | – | compton-keyboard | – |
| PlanetaryConfigurations | common/{ScreenLayout, orbitalMath, synodicEvents}, configurations/ConfigurationsModel, periods/PeriodsModel, ptolemaic/PtolemaicModel, synodic/SynodicMotionModel | – | layout | – |
| PlateTectonics | BoundaryRules, CrossSectionScale, CrustModel, EarthBlockNode, EarthCurvature, EarthMaterial, EarthModel, EarthStructure, GlobeProjection, Isostasy, IsostaticRelaxation, MapProjection, PlateEvolution, PlateGeometry, PlateMotionLabelsNode, PlateMotionModel, PlateMotionTimeControlPanel, PlateReconstruction, QuadRenderer, RangeLabelNode, SceneCamera, SectionPlacement, SectionRulerNode, SlabCurve, TerrainColors, geophysicalData, plateLabels, plate-motion/view/PlateMotionTimeControlPanel | – | – | – |
| Precession | BambooChartUtils, Camera3D, FlipTracker, HeavySymmetricTopPhysics, NutationModel, SteadyPrecessionModel, SteadyPrecessionPhysics, TorqueFreeModel, TorqueFreePhysics, UnitProxyProperty | yes | – | – |
| QuantumAtom3D | InvalidDuration, common/gpu/{CpuOrbitalRenderer, OrbitalRayMarcher, RenderQualityController}, common/model/angular/{VectorModel, ZeemanLevels}, common/model/hydrogen/HydrogenRadial, common/model/math/sphericalHarmonics, common/model/orbital/{IncrementalSampler, NodalSurfaces, ProbabilitySampler, ProbabilitySurfaceTask, RadialLookupTable, RaySurfaces, SliceNodalCurves, Superposition, Wavefunction}, common/model/oscillator/OscillatorStates, common/view/{Colormaps, formatters} | yes | angular, final-review, oscillator, polish, superposition, volume, zeeman | helpers/EnclosedProbability.ts |
| QuantumPotential | common/model/{analytical-solutions, analytical-vs-numerical, bound-state-cache, coherent-state, coulomb-1d-analytical, fft, localized-wave-packet, numerov-solver, time-evolved-superposition, uncertainty, wavefunction-derivatives, wavenumber-transform}, common/view/{coalesced-update, phase-colormap}, energy-level-control, energy-level-precision, initial-potential-parameters, potential-handles, screen-models, screen-timing, solver-robustness, superposition-configuration | – | – | accuracy/{README.md, browser-globals.js, test-double-well.ts, test-multi-square-well.ts, test-wavefunction-comprehensive.ts, verify-coulomb.ts} |
| QuantumScattering | common/model/{phase-curve, plane-wave-solution, scattering-potential, scattering-resonances, transmission-curve}, common/view/wheel-navigation, energy-levels, packet-comparison, packet-readouts, packet-resonance-navigation, probability-current, resonance-comparison, screen-models, solver-comparison, transmission-peaks, wave-renderer, wavelength-overlay, wave-packets/model/{bound-states, gaussian-overlap, grid-terms, packet-transmission, spectral-observables, spectral-packet-solver, stationary-bound-states} | yes | – | helpers/symmetricRegions.ts |
| QubitSketch | column-rules, display-utils, global-listener-leak, quantum-simulator, qubit-sketch-model, serializers | – | – | helpers.ts |
| RadioactivityAndStatistics | common/hardware/PascoProtocol, common/model/{GaussianFit, Histogram, RadioactivityModel, Statistics, csvExport} | – | – | helpers/sampleSummaries.ts |
| RadioWaves | radio-waves/model/{RadioWavesModel, SinusoidalMovementStrategy} | – | – | – |
| RelatedRates | prediction, rates | yes | keyboard-drag | – |
| RelativisticDynamics | acceleration, collisions, kinematics, reactions | – | – | – |
| Resonance | common/{ResonanceColors, ResonanceConstants}, common/model/{AnalyticalSolver, BaseModel, BaseOscillatorScreenModel, FrequencySweepController, ODESolvers, ResonanceModel, ResonatorConfigMode, SolverType, resonanceFormulas}, common/util/{CircularUpdateGuard, ListenerTracker}, i18n/StringManager, preferences/ResonancePreferencesModel, transport-regressions | – | webgl-renderer | – |
| RiemannSumBuilder | partition, prediction | – | build-border | – |
| RootFinding | common/model/{playback, solver}, outcome-prediction, prediction | yes | root-finding | – |
| RotatingSky | HorizonHandedness, SkyCoordinates, SkyModel, SkyTrailsNode, ViewDirection, skyGraphics | yes | coordinate-fields | – |
| RotationalDynamics | clipCalibration, common/video-analysis/{finiteDifference, fits, formatting, motionGraphTicks, profileViews} | – | – | – |
| SeismologyLab | DistanceModel, DistanceRule, LabView, SeismologyLabModel, StationRecord, TravelTimeCurve, WavesModel, decodeSamples, dsp, eventData, eventLibrary, geodesy, locateEpicenter, miniseed | – | check-panel | fixtures/IU.ANMO.00.BHZ.mseed |
| SimplifiedMRI | relaxation, resonance | yes | – | – |
| SlopeFields | equationLibrary, euler, growthModels, growthModelsScreen, odeSolvers, prediction, screenViews, slopeField | – | keyboard | – |
| SolarSystemModels | ConfigurationsModel, PtolemaicModel | yes | – | – |
| SpecialRelativity | TwinParadoxModel, dopplerGeometry, ladderBarnGeometry, lightClockGeometry, lorentz, twinJourney | yes | – | – |
| SpectroscopyLab | common/{load-error, normal-modes, symmetric-eigen}, infrared/{fine-structure, infrared-model}, nmr/{carbon-spectrum, carbon-window, nmr-model, proton-spectrum, signal-table, spin-system}, unknowns/{round-loading, unknowns}, uv-vis/{beer-lambert, orbital-a11y, pi-system} | – | review-regressions | – |
| StandingWaves | DriveFrequencyControl, PhaseModel, PipeModalModel, PipeTermination, ReflectionModel, SpeedMode, SpringChainModel, acoustics, instrumentPresets, modeShapes | yes | – | – |
| StellarWobble | ObservatoryModel, OrbitalSystem, orbitPhysics, periodogram, stellarSpectrum, timeWindow | yes | – | – |
| Stereochemistry | challenge/challengeModel, common/{cip, conformationEnergy, conformationsModel, cyclohexane, cyclohexaneModel, energyChartNode, moleculeBuilder, moleculeRenderer, phaseThreeModels, phaseTwoStartup, stereo} | – | keyboard | common/{geometryHelpers.ts, required.ts, reversePropertyListeners.ts} |
| SternGerlach | model/{Counter, ExperimentEngine, ExperimentGraph, Magnet, SternGerlachModel, UserStateModel, WireGeometry}, quantum/{Complex, ComplexMatrix, ComplexVector, OperatorTable, StateDisplay}, view/{ExperimentAreaNode, UserStateDialog} | yes | – | model/testUtilities.ts, view/simStub.ts |
| TheRamp | common/model/{RampPhysicsEngine, TimeSeriesModel}, common/view/TimePlotNode | – | – | – |
| TitrationLab | common/{ChargeBalanceSolver, Indicators, TitrationCurve}, lab/LabModel | – | review-regressions | – |
| TrackLab | track-lab/model/{KinematicsComputer, ModelViewTransformFactory, TrackExporter, TrackRetiming, TrackingModel, VideoPlaybackModel}, track-lab/view/{AutoTrackerNode, WebcamPanel}, track-lab/view/graph/GraphDataManager, tracking/OpenCVTracker, webcam | – | – | – |
| TransitHunter | DimmingModel, LightCurveModel, LiningUpChartNode, LiningUpModel, PlanetHuntModel, PlanetHuntScreenSummaryContent, RockOrGasModel, RockOrGasScreenView, boxSearch, composition, huntChartMath, ironRadius, lightCurveTools, orbitPhysics, realData, timeWindow, transitPhysics | yes | – | – |
| VariableStarPhotometry | AperturePhotometry, PDMCalculator, PhotometryModel, RegistrationModel, chartRescale | – | – | – |
| VernierScales | PracticeModel, VernierScaleModel, VernierScaleSpec, inchFraction, readingFormat, vernier | – | – | – |
| WaveComposer | analyzer-screen/model/AnalyzerModel, common/model/{BaseAnalysisModel, VoiceAnalyzer}, common/model/audio/{ComposableFrameSource, SyntheticWebAudioSource}, common/model/dsp/{Decimator, Fft, FormantAnalyzer, LinearPredictor, NoteUtils, PitchStabilizer, PolynomialRootFinder, VoiceQuality, WindowFunction, YinPitchDetector} | – | – | – |
| Zenith | BodyEvents, BrightStarProjection, EclipticCoordinates, NamedBrightStars, PlanetEphemeris, PlanetariumSkyNode, Precession, SelectedObjectReadout, SkyCoordinates, SkyProjection, SkyTwilight, ZenithModel, ZenithScreenView, bodyName, civilDateTime, format, keyboardShortcuts, moonPhaseShape, objectSearch, resolveObserverLocation, sky-horizon, sky-labels, zenithQueryParameters | yes | – | – |

## Ranked standardization targets

| Rank | Target | Effort and automation |
|---:|---|---|
| 1 | Restore the five missing soak screens | Small. Generate candidate construction from main in temporary copies with Baton's generate-headless-soak.mjs, review tracked inputs, then run affected manual soaks. Avoid overwriting local options. |
| 2 | Cover eight Prediction and eight GatedNode occurrences | Small–medium. Two reusable probe patterns, one alternate import. Check live sentinels and unlink assertions. Run affected leak suites. |
| 3 | Make browser specs runnable and visible | Small for Resonance script and README, medium for expanding CI. Codemod standard commands, validate the pilot before expanding to deterministic active suites. Retain GPU-specific projects. |
| 4 | Eliminate eight full-file Vitest exemptions | Small. Move Keystone inlining to the template via a dependency-aware option or an inert matcher when absent. Test one host with and without Keystone before syncing. |
| 5 | Close local model gaps, reduce repeated tests | Medium. Write real clip/reset tests in two drafts. Compare the three variant Keystone suites before moving shared library tests. Automate common TimeModel contract imports, preserve local assertions. |
| 6 | Promote narrow extensions and pin exceptional values | Small–medium. Start with identical build-data plus generated-folder pattern. Parameterize only verified coverage or sensor pairs. Keep scientific data pipelines and release metadata local. |
| 7 | Reduce remaining helper and naming friction | Small, low priority. Replace compatible listenerCount casts and align physical-check script aliases. Skip broad file moves and mass renames. |

## Mechanical checks to add

1. In Baton, compare the ordered multiset of `new *Screen` constructors in main and headless configs using the existing lexer or SWC. Ratchet five omissions to zero, block new omissions, support reviewed dynamic factories. Keep full soaks manual.
2. Snapshot the 16 current missing (repo, class) pairs. Fail new ones and stale exemptions, remove entries as fixed, then enforce the existing inventory exit code. Report capability and emitter-only counts separately. Verify factory creation or explicit ownership evidence before relying on imports alone.
3. Require browser specs and `test:browser` together, validate a nonempty Playwright listing and preserve project-specific carve-outs. Model `run-browser-tests: true` as an allowed boolean delta so unrelated workflow changes remain checked. Publish opt-in status in fleet health.
4. For ordinary Vitest tests require at least one non-template unit file and one executable registration, then require one local model-importing suite per sim after the two fixes. Report fewer than 10 model sites for review. Track actual passed/skipped totals from CI JSON separately and flag drops for review. Use tested model modules and meaningful invariants before imposing stronger floors.
5. Make extension checks path/value-specific even with a file carve-out. Validate required files for build-data and verify generated headers or provenance before accepting exclusions. Require matching app/test type declarations or a checked source reference. Validate coverage provider compatibility with Vitest.
6. Compare shared override values and allowScripts explicitly with a scoped LightPropagation exception, enforce dependency buckets and versions for recurring extras, check repository URL and lockfile version consistency, and align script-order docs with Biome. Check the public Knip roster against the catalog.
7. Report latest workflow and main CI independently with commit identity. Treat stale, pending and current failed runs separately. Continue excluding drafts from hosted fleet jobs. Keep a reviewed exception ledger by key and flag unexplained growth or stale bullets.
