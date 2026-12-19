# Strings fleet status

_Last refreshed 2026-12-19 by `node scripts/audit-strings.mjs --write-status` (`npm run strings:status`)._

Standard: [`CONVENTIONS.md` §4](../CONVENTIONS.md#4-internationalization). Baseline and plan:
[`strings-audit-2026-12.md`](strings-audit-2026-12.md).

On-target: **1 / 99** sims.

| Check | Requirement | Sims off-target |
|---|---|---|
| `A11Y-SHAPE` | a11y text nested per screen: "a11y.<screenKey>.screenSummary" for every "screens" key, nothing flat | 19 |
| `A11Y-GETTER` | StringManager has getA11yStrings() returning the whole a11y tree | 75 |
| `SKELETON` | JSON has "title" (string), "screens", "a11y", "preferences"; getTitleStringProperty/getScreenNames/getPreferences exist | 7 |
| `KEY-ORDER` | top-level JSON keys start "title", "screens" and end "a11y", "preferences" | 49 |
| `GETTER-NAMES` | group getters are named get<Group>Strings (fixed names and get<Screen>A11yStrings excepted) | 58 |
| `MANUAL-FILL` | no String.replace on {{placeholders}}; use PatternStringProperty or StringUtils.fillIn | 19 |
| `KEY-IDS` | every JSON key is a valid JS identifier | 2 |
| `SM-BOILERPLATE` | StringManager.ts keeps the template header, module-level stringProperties and singleton | 18 |
| `ESCAPE-HATCH` | no getAllStringProperties() or other getter returning the whole string tree | 6 |

## Open deviations

| Sim | Deviations |
|---|---|
| AcceleratedMotion | `A11Y-GETTER`, `GETTER-NAMES` |
| ACPhasor | `A11Y-GETTER`, `GETTER-NAMES` |
| BackwardAcceleration | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| BasicCoordinatesAndSeasons | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| BiomechanicsArm | `A11Y-GETTER`, `GETTER-NAMES` |
| CalorimetryLab | `A11Y-GETTER` |
| CapacitorLab | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| CarnotHeatEngine | `A11Y-GETTER`, `GETTER-NAMES` |
| CartCollisions | `GETTER-NAMES` |
| CentripetalMotion | `A11Y-GETTER`, `GETTER-NAMES` |
| CirculationLab | `A11Y-GETTER` |
| ColliderLab | `A11Y-GETTER`, `KEY-ORDER`, `MANUAL-FILL` |
| CollisionVideos | `A11Y-GETTER`, `GETTER-NAMES` |
| ContourExplorer | `A11Y-GETTER` |
| CrystalLattice | `A11Y-GETTER` |
| DataLab | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| DiffractionLab | `A11Y-GETTER`, `GETTER-NAMES` |
| DopplerEffect | `A11Y-SHAPE`, `GETTER-NAMES`, `SM-BOILERPLATE`, `ESCAPE-HATCH` |
| DoubleIntegralBuilder | `A11Y-GETTER` |
| ElectricFieldMapper | `A11Y-GETTER`, `KEY-ORDER` |
| ElectricFieldOfDreams | `A11Y-SHAPE`, `SM-BOILERPLATE` |
| Electrochemistry | `A11Y-GETTER`, `GETTER-NAMES` |
| ElectronConfiguration | `A11Y-SHAPE`, `KEY-ORDER`, `SM-BOILERPLATE`, `ESCAPE-HATCH` |
| EnergyTransformations | `A11Y-GETTER`, `GETTER-NAMES` |
| EquilibriumLab | `A11Y-GETTER` |
| ExoplanetsDatabase | `A11Y-GETTER`, `MANUAL-FILL` |
| ExtrasolarPlanets | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| FieldBoundary | `A11Y-GETTER`, `KEY-ORDER` |
| FluidDynamics | `A11Y-GETTER`, `KEY-ORDER` |
| FluidPressureAndFlow | `A11Y-GETTER`, `GETTER-NAMES` |
| FourierOptics | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| GravitationalLensing | `A11Y-GETTER`, `KEY-ORDER` |
| GravitationalWaves | `A11Y-GETTER`, `SKELETON`, `KEY-ORDER`, `MANUAL-FILL` |
| HabitabilityLab | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| HabitableZones | `A11Y-GETTER`, `KEY-ORDER` |
| HarmonicMotion | `A11Y-GETTER`, `GETTER-NAMES` |
| HeatTransfer | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| HRDiagram | `A11Y-GETTER` |
| ImpulseTheorem | `GETTER-NAMES` |
| InterferometryLab | `A11Y-GETTER`, `GETTER-NAMES` |
| LadyBug | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| Lasers | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| LewisStructures | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| LightAndAtoms | `A11Y-GETTER`, `GETTER-NAMES` |
| LightPropagation | `A11Y-GETTER` |
| LimitExplorer | `A11Y-GETTER`, `KEY-ORDER` |
| LinearTransformations | `A11Y-GETTER`, `SKELETON`, `KEY-ORDER` |
| LockInAmplifier | `A11Y-GETTER`, `KEY-ORDER`, `ESCAPE-HATCH` |
| LunarLander | `A11Y-SHAPE`, `SM-BOILERPLATE` |
| MazeGame | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `SM-BOILERPLATE` |
| MeanValueTheorem | `A11Y-GETTER`, `KEY-ORDER` |
| MercuryElongations | `A11Y-GETTER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| MolScope | `A11Y-GETTER`, `GETTER-NAMES` |
| MotionMatch | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| MotionSensor | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| MotionsOfTheSun | `A11Y-GETTER`, `GETTER-NAMES` |
| MovingMan | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| NewtonsSecondLaw | `A11Y-GETTER`, `GETTER-NAMES` |
| NuclideChart | `A11Y-GETTER`, `KEY-ORDER` |
| OpticsLab | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `SM-BOILERPLATE` |
| OscillationsAndChaos | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `SM-BOILERPLATE`, `ESCAPE-HATCH` |
| Oscilloscope | `A11Y-SHAPE`, `GETTER-NAMES` |
| ParticleZoo | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| PeriodicTrends | `A11Y-GETTER`, `GETTER-NAMES` |
| PhotonInteractions | `A11Y-GETTER` |
| PlanetaryConfigurations | `A11Y-GETTER`, `GETTER-NAMES` |
| PlateTectonics | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| Precession | `A11Y-GETTER`, `SM-BOILERPLATE` |
| QuantumAtom3D | `A11Y-GETTER`, `KEY-ORDER` |
| QuantumPotential | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE`, `ESCAPE-HATCH` |
| QubitSketch | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| RadioactivityAndStatistics | `A11Y-GETTER`, `GETTER-NAMES` |
| RadioWaves | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| RelatedRates | `A11Y-GETTER`, `KEY-ORDER` |
| RelativisticDynamics | `A11Y-GETTER` |
| Resonance | `A11Y-SHAPE`, `SKELETON`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `ESCAPE-HATCH` |
| RiemannSumBuilder | `A11Y-GETTER`, `KEY-ORDER` |
| RootFinding | `A11Y-SHAPE`, `KEY-ORDER`, `MANUAL-FILL` |
| RotatingSky | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES` |
| RotationalDynamics | `A11Y-GETTER`, `GETTER-NAMES` |
| SeismologyLab | `A11Y-GETTER`, `MANUAL-FILL` |
| SimplifiedMRI | `A11Y-GETTER` |
| SlopeFields | `A11Y-GETTER`, `KEY-ORDER` |
| SolarSystemModels | `A11Y-GETTER`, `KEY-ORDER`, `SM-BOILERPLATE` |
| SpecialRelativity | `A11Y-GETTER`, `GETTER-NAMES` |
| SpectroscopyLab | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `KEY-IDS` |
| StandingWaves | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| StellarWobble | `A11Y-GETTER`, `GETTER-NAMES`, `MANUAL-FILL` |
| Stereochemistry | `A11Y-GETTER`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL`, `KEY-IDS` |
| SternGerlach | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `MANUAL-FILL` |
| TheRamp | `A11Y-SHAPE`, `KEY-ORDER` |
| TitrationLab | `A11Y-GETTER`, `GETTER-NAMES` |
| TrackLab | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
| TransitHunter | `A11Y-GETTER`, `GETTER-NAMES` |
| VariableStarPhotometry | `SM-BOILERPLATE` |
| VernierScales | `A11Y-GETTER`, `KEY-ORDER` |
| WaveComposer | `SKELETON`, `KEY-ORDER`, `MANUAL-FILL` |
| Zenith | `A11Y-SHAPE`, `KEY-ORDER`, `GETTER-NAMES`, `SM-BOILERPLATE` |
