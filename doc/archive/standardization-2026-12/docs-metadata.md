# Sim-owned docs, metadata and assets: drift survey

Scope: the 99 simulation repos from `Baton/scripts/parse-repos.sh names --simulation` (90 active/public, 9 draft/private).
All 99 checkouts were on `main` with clean working trees. Nothing was fetched, so the data reflects the local `main` as of 2026-12-20.
GitHub metadata comes from a single `gh repo list OpenLyceum --json …` call covering all 99 sims.
The collector script and raw JSON are in `/tmp/claude-1000/-home-veillette-OpenLyceum/c7fe7fdb-6584-427a-a9a7-b3d729c81dbd/scratchpad/` (`collect.py`, `data.json`, `gh.json`).

## 0. What is already enforced (so not re-surveyed as drift)

| Enforced by | Check |
|---|---|
| `check-repo-compliance.sh` | README exactly 6 `##` sections in order · no root LICENSE/CONTRIBUTING · README Tech Stack majors = package.json (only parsed when it is a table, see §2) · `doc/model.md` + `doc/implementation-notes.md` present (stub = warn) · `strings_{en,es,fr}.json` + two-way `satisfies` parity · `package.json` keywords shared set · PWA manifest fields · `public/icons/{icon.svg,icon-192,icon-512,apple-touch-icon}.png`, `public/screenshots/{wide,narrow}.png`, `favicon.ico` present · index.html theme-color/description/OG/Twitter/apple metas present · theme-color = sim.config `themeColor` · index/manifest description from package.json · root-layout allowlist |
| `check-template-drift.mjs` + `template-manifest.json` | exact-copy files · `noTemplateCopies` (≥60 % shared lines) on `doc/model.md`, `doc/implementation-notes.md`. **CREDITS.md, README.md and AGENTS.md are not in `noTemplateCopies`.** |
| `sync-github-metadata.sh` (manual, no workflow runs it) | GitHub description ← catalog `shortDescription`‖`description`; homepage ← derived `githubHomepage`; topics ← subject + `physicsTopics` slug + `githubTopics` |

Not enforced anywhere: AGENTS.md outline, README section *contents* (beyond Tech Stack versions), CREDITS.md content, title consistency, `shortName`, icon/screenshot *content*, GitHub ↔ catalog sync.

---

## 1. AGENTS.md

**Size:** median 93 lines; range 17 to 396. Shortest: GravitationalLensing 17, Stereochemistry 37, RiemannSumBuilder 39, RelatedRates 42. Longest: ACPhasor 396, PlateTectonics 323, Oscilloscope 303, Precession 280.
**H1:** `# AGENTS.md — <Display Name>` in 99/99. Preamble line "Sim-specific context for AI assistants…" in 98/99 (GravitationalLensing differs).

**`##` heading frequency** (37 distinct):

| Heading | Sims | | Heading | Sims |
|---|---|---|---|---|
| Compliance carve-outs | 99 | | Development notes | 46 |
| Project | 98 | | Design decisions | 35 |
| Key files | 97 | | Commands | 35 |
| Accessibility | 94 | | PWA | 11 |
| Testing | 94 | | Predict, then reveal | 10 |
| Model | 47 | | (26 others) | 1–4 each |

**Two clusters (both follow the template's relative order):**
- **A "ported / older" (≈47):** Project › Key files › Model › Accessibility › Compliance carve-outs › [Design decisions] › Testing › [Commands] › Development notes. `Model` and `Development notes` co-occur in 46 of the 47.
- **B "newer original" (≈52):** Project › Key files › Accessibility › Compliance carve-outs › [Design decisions] › [Commands] › Testing. No `Model` section. This includes the 2026-10/11 Gen Chem, DMV video and math sims.
- **De-facto canonical (= template order):** Project › Key files › Model › Accessibility › Compliance carve-outs › Design decisions › Testing › Commands › Development notes. Carve-outs sit mid-file in 78 sims and in the template, so moving the section last would churn ~80 files for no gain. 21 sims put it last.

**Outliers:**
- **GravitationalLensing** has only a bullet preamble plus `## Compliance carve-outs` ("None.").
- **Stereochemistry** has no Key files, Accessibility or Testing. It uses `Architecture`/`Model file map`, and its `Project` still reads "scaffolded from SceneryStackTemplate".
- **Missing Accessibility and Testing:** GravitationalLensing, GravitationalWaves, LockInAmplifier, SeismologyLab, Stereochemistry.

**Boilerplate sections (identical text across sims):**
- **Accessibility:** the identical one-paragraph "Follow Baton/ACCESSIBILITY.md…" in 17 sims. These are CentripetalMotion, CirculationLab, CollisionVideos, ContourExplorer, DoubleIntegralBuilder, ElectricFieldMapper, ElectronConfiguration, EnergyTransformations, HarmonicMotion, Lasers, LimitExplorer, MeanValueTheorem, NewtonsSecondLaw, RelatedRates, RiemannSumBuilder, RootFinding and RotationalDynamics.
- **Testing:** "See the shared Vitest setup… Add sim-specific unit tests… as physics and UI logic land." in 27 sims, and verbatim in 15+11 sims across two variants. This is stale wherever tests now exist.
- **Model:** ≥11 are only the pointer line "Physics and behavior: `doc/model.md`."
- **Commands:** 64 sims have none. Where present, 3 short variants recur, e.g. "`npm run test:X` is the sim-specific suite. The other scripts are the fleet set…".

**Required-topic coverage:**

| Topic | Coverage |
|---|---|
| Architecture / key files | 97/99 (`Key files`) |
| Physics/model | 47 have a `Model` section; the rest point to `doc/model.md` from `Project` |
| Quirks | 28/99 use explicit "bite/gotcha/quirk/pitfall" language, e.g. "Things that will bite you" in StandingWaves, SpecialRelativity and CarnotHeatEngine. 72 have some warning language ("do not/never") |
| `## Compliance carve-outs` | 99/99. 60 have no bullets: "None." / "None yet." / ACPhasor's long "None. This sim follows…". 23 have 1 bullet, 12 have 2, 4 have ≥3 |
| `## Design decisions` | 35/99 |

**Verdict:** the content diversity is justified, because AGENTS.md is sim-specific by design. The drift is in (a) missing core headings in 5 sims, (b) boilerplate stubs that look like content, and (c) "None yet." wording. All are cheap to fix. Merging A and B into one outline is a convention decision. `Model` and `Development notes` should be optional, not required.

---

## 2. README.md (contents of the six sections)

**Size:** median 82 lines; range 40 to 128. H1 ≠ catalog `displayName` in 7 sims:
- DopplerEffect: "Doppler Effect Simulation"
- LadyBug: "Lady Bug" vs catalog "Ladybug Motion 2D"
- OscillationsAndChaos: "And" vs "and"
- Precession: "Rigid Body Precession"
- QuantumPotential: "… Simulation"
- RadioWaves: "Radio Waves & Electromagnetic Fields"
- SternGerlach: "Stern Gerlach" vs "Stern–Gerlach"

**Badges:** the CI badge only, in 97/99. FluidPressureAndFlow and GravitationalLensing have none.

**Live demo link:** **4/99.** GravitationalLensing, InterferometryLab, Lasers and StandingWaves use `https://openlyceum.github.io/<S>`: 2 with a trailing `/`, 2 without. 3 of these are in the intro paragraph. TitrationLab mentions only the `-single.html` URL in prose. The other **86 public sims have no demo link** in the README. The GitHub homepage field is the only pointer.

**Screenshot in README:** 0/99. Every sim already ships `public/screenshots/wide.png`.

**Quick Start:**
- `npm install` + `npm run icons` + `npm start` (template form): 63
- `npm install` + `npm start`: 34
- `npm install` + `npm run dev`: 1 (CapacitorLab)
- No commands: GravitationalLensing
- The template's "Requires **Node 26+**…" paragraph appears in only **2/99**. That is fork-age drift; the template added it later.

**Scripts table (table form 99/99):**
- **Phantom rows** (README names a script that package.json lacks): **0**.
- Rows copied verbatim from the template table: median 94 %. 65 sims are ≥90 % verbatim.
- **Undocumented package.json scripts, net of the template's own gaps.** The template README itself omits `watch`, `test:watch`, `test:architecture`, `build:single`, `test:soak:browser` and `test:soak:headless`, which is why ~98 sims omit them too. Real sim-side drift:

| Script | Undocumented in | Cause |
|---|---|---|
| `test:soak` | 82 | row added to template after most forks |
| `test:browser` | 39 | fleet extension, never documented |
| `test:fuzz:long` | 10 | fork age |
| `knip` / `check:unused` | 9 / 8 | fork age |
| `test:fuzz:quick` / `release` / `check:architecture` | 8 each | fork age |
| sim-specific (`decompile`, `test:physics`, `test:coulomb`, `earth-shore`, …) | 1–2 each | per-sim scripts |

No sim's table currently matches its package.json exactly. The worst gaps are GravitationalLensing (18 undocumented) and the 7 DMV sims (12 each).

**Tech Stack:**
- Table in 96/99. CapacitorLab, FluidPressureAndFlow and GravitationalLensing use prose or a list.
- **Compliance gap:** the Tech Stack version check silently passes on those 3, because its regex finds nothing to compare.
- The core five rows (SceneryStack, Vite, TypeScript, Biome, vite-plugin-pwa) are in ~96. Vitest appears in 15 and Playwright in 3. Domain rows include pasco-ble, Web Bluetooth, OpenCV.js and Astronomy Engine; PlateTectonics lists datasets.

**Features:** median 7 bullets; range 3 to 41. NuclideChart 41, HRDiagram 32 and ParticleZoo 21 read as screen manuals. GravitationalLensing has 3 and CollisionVideos 4.

**License section:**
- Template wording "GNU Affero General Public License v3.0 — see [OpenLyceum org license]": 80.
- "Code: … v3.0" in the 8 DMV sims. These are justified, because the videos have a separate licence.
- "v3.0 or later": 3. Other wordings: 5. Lasers has a PhET-derived split, which is justified.
- **FluidPressureAndFlow says "MIT"** while its package.json says `AGPL-3.0-or-later`. This is factually wrong.
- **Root issue:** the template README says "v3.0" without "or later", but the template's `package.json` `license` is `AGPL-3.0-or-later`. 80 sims copied the imprecise wording.

**Contributing:** 90 use the template wording; 9 are paraphrases of the same link.

---

## 3. doc/model.md, doc/implementation-notes.md, CREDITS.md

All three files exist in 99/99.

**doc/model.md:**
- Words: median 1195; minimum 405 (GravitationalLensing), then MercuryElongations 437 and ElectricFieldOfDreams 580.
- Template outline (Overview / Quantities and units / Governing equations / Simplifications and assumptions / References): all 5 headings in 22 sims; 0 of them in 54.
- `## References` in only 34/99. Missing even in 2 ports, FluidPressureAndFlow and SimplifiedMRI, though the PhET/NAAP origin is named in their text.
- Staleness is measured as commits touching `src/**/model/` since model.md last changed, excluding fleet-sweep subjects (lint/biome/ES2025/Node/template/deps). Results:
  - 0 commits: 31 sims
  - 1–4: 57
  - 5–9: 10 (RadioWaves 8, TrackLab 7, NuclideChart 6, LightPropagation 6, ElectricFieldOfDreams 6, WaveComposer 5, QubitSketch 5, InterferometryLab 5, ColliderLab 5, CartCollisions 5)
  - 10+: 1 (**Resonance 14**; model.md last touched 2026-07-18)
- Raw `src/` commit counts (Resonance 70, TrackLab 54) mostly reflect fleet sweeps and overstate staleness.

**doc/implementation-notes.md:**
- Words: median 876; minimum 336 (GravitationalLensing), then Precession 346 and HarmonicMotion 421.
- It looks fresh everywhere (81 sims have 0 later src commits) only because of the fleet-wide 2026-12-16 commit "docs: update implementation notes to match current codebase". That is not per-sim upkeep.
- Headings vary: `Architecture`/`Architecture Overview` in 63, `Testing` 55, `Key design decisions`/`Decisions` 39, `Disposal…` 31.
- No template-only sections ("Forking checklist", "Known template stubs") remain.
- Extra files: OpticsLab keeps 2 dated review reports and 2 CSVs in `doc/`, and one sim has `doc/licenses/`.

**CREDITS.md:** CONVENTIONS calls it "optional", but every sim has one. **This is the worst template residue in the slice.**
- **42/99 still say "Reusable … SceneryStack simulation template …"** in their intro, and **40 of those are titled `# Credits — SceneryStackTemplate`**. Examples: Lasers, CapacitorLab, TitrationLab, StandingWaves, SpecialRelativity. 41 of the 42 are `lineage: original`; Lasers is the PhET port.
- 70/99 are boilerplate only (≤8 non-blank lines: License + Acknowledgments).
- **Ported sims** (lineage phet 10, naap 7): 14/15 credit the upstream in CREDITS.md, usually as an intro sentence plus a `## Upstream inspiration` section (15 sims use that heading). **Lasers' CREDITS.md does not credit upstream**; its README and model.md do.
- CREDITS.md is not in `noTemplateCopies`, which is why the residue survives the drift check.
- Staleness: 53 sims have 20+ src commits since CREDITS was touched. That is expected for a static file and not a signal.

---

## 4. sim.config.json and index.html

**sim.config.json:** keys identical in 99/99 (`$comment, title, shortName, themeColor, backgroundColor, allowPermissions, connectSrc, precacheExtensions`). No unknown keys. TrackLab's `$comment` differs from the template's.

| Key | Distribution |
|---|---|
| `themeColor` | template default `#1a1a2e` in 86; custom in 13 (`#2575ba`×2 and 11 singletons) |
| `backgroundColor` | `#000000` in 97; GravitationalLensing `#101722`, MovingMan `#ffffff` |
| `allowPermissions` | `geolocation`: BasicCoordinatesAndSeasons, Zenith · `microphone`: Oscilloscope, WaveComposer · `camera`+`microphone`: TrackLab. All justified |
| `connectSrc` (CSP) | MolScope only (pubchem, rcsb). Justified |
| `precacheExtensions` | `jpg` (Lasers); `wav/mp3/ogg` (WaveComposer) |
| `title` ≠ catalog `displayName` | LadyBug, Precession, QuantumPotential ("Quantum Physics: Potential Wells"), RadioWaves, SternGerlach |
| `shortName` | equals the CamelCase repo name in 84. **60 are longer than 12 characters**, the common home-screen label truncation limit (e.g. `RadioactivityAndStatistics`, `PlanetaryConfigurations`). 3 use spaced forms ("Extrasolar Planets"). No `SimTemplate` leftovers |

**index.html:** after removing `<title>`, `og:title`, `twitter:title` and `<body style>`, **all 99 are byte-identical to the template**.
- The 3 title strings equal sim.config `title` in 99/99. RadioWaves only differs by `&amp;` escaping.
- The 2 body backgrounds (GravitationalLensing `#101722`, MovingMan `#ffffff`) equal their sim.config `backgroundColor`.
- So index.html is fully derivable from sim.config.json. It is the strongest candidate to become template-owned: tokenize as `%SIM_TITLE%` and `%SIM_BACKGROUND_COLOR%`, the same way `%SIM_DESCRIPTION%`/`%SIM_THEME_COLOR%` already work.

---

## 5. public/ assets

- **Icon set:** `apple-touch-icon.png` 180², `icon-192.png`, `icon-512.png` and `icon.svg` in 99/99, with correct dimensions.
- **Template placeholder icon:** `icon.svg`, `icon-512.png` and `favicon.ico` are byte-identical to the template's in **45/99**. These 45 sims install with the same generic app icon. Examples: AcceleratedMotion, CalorimetryLab, HRDiagram, NuclideChart, TitrationLab, SpectroscopyLab; the full list is in `data.json`. Only 2 sims (OpticsLab, TrackLab) use the `preicons`/`generate-svg-icon` path to draw the icon from sim artwork.
- **Screenshots:** `wide.png` 1280×720 and `narrow.png` 720×1280 in 99/99. None is the template placeholder. A dominant-colour heuristic (share of the most common pixel colour in the top 88 % of the image) found **2 blank captures**: **StandingWaves** (0.98) and **CapacitorLab** (0.98). Both show only the screen-name text on an empty background. Next highest are SpecialRelativity narrow and Stereochemistry narrow at 0.88; on visual check they are legitimate letterboxed layouts.
- **Extra public content:** `videos/` in 8 sims (the DMV sims), `opencv-worker.js` in TrackLab. Both are justified.
- `npm run icons` does not overwrite screenshots unless given `--placeholder-screenshots`. The Quick Start instruction is therefore safe, just inconsistent.

---

## 6. Catalog entries (`Baton/structure/repos.json`)

- **Fields:** all 99 have `name, displayName, type, isSimulation, lineage, subject, upstream, language, framework, description, physicsTopics, screens, deployedUrl, status`.
  - `shortDescription`: 90 (missing in the 9 drafts).
  - `githubTopics`: 48.
  - `private`: 9.
- **status:** active 90, draft 9. The drafts are AcceleratedMotion, CentripetalMotion, CollisionVideos, EnergyTransformations, HarmonicMotion, ImpulseTheorem, NewtonsSecondLaw, QuantumScattering and RotationalDynamics. All 9 are private with `deployedUrl: null`, which is consistent.
- **subject:** physics 59, astronomy 17, chemistry 11, mathematics 10, earth-science 2.
- **deployedUrl:** `https://openlyceum.github.io/<Name>` (no trailing slash) in 90/90 public sims. `package.json.homepage` matches in 90/90.
- **physicsTopics:** 2 to 10 per sim, mostly 3 to 5.
- **githubTopics:** `pwa` appears as an ad-hoc extra in 14. `pwa` is in every sim's package.json keywords, so it is either all-or-none.
- **Three description sources disagree:**
  - `package.json.description` feeds index.html and the manifest. It is not equal to the catalog `description` or `shortDescription` in **47** sims.
  - Example, HRDiagram: package.json, catalog `description` and catalog `shortDescription` are three different sentences.

## 7. GitHub repo metadata vs `github-repo-baseline.json`

From `gh repo list` across all 99 sims:
- `hasIssuesEnabled` true 99. `hasWikiEnabled`, `hasProjectsEnabled`, `deleteBranchOnMerge` and `hasDiscussionsEnabled` false 99. Merge, squash and rebase are all allowed in 99. No archived repos. Visibility matches the catalog (9 private).
- **The baseline flags are 100 % compliant.**
- **Description: 60/99 differ from catalog `shortDescription`.** In 59 of them GitHub shows the long catalog `description`. `sync-github-metadata.sh` prefers `shortDescription`, so the script was last run before `shortDescription` was added. No workflow runs it. GravitationalWaves differs from both.
- **Homepage:** matches `deployedUrl` in 98/99. ImpulseTheorem is private with a null catalog URL, but GitHub has `…/ImpulseTheorem/` set.
- **Topics:** match the sync script's slug rule in 98/99 (apostrophes stripped: `coulombs-law`, `newtons-laws`). GravitationalWaves is missing `sky-localization`.
- Topic counts range from 5 to 17.
- Live security settings (alerts, secret scanning) are already checked by `check-repo-compliance.sh` and were not re-surveyed.

## 8. Localization

- **Locales:** `en, es, fr` in 99/99, with no other locales. **Key parity is 100 %**: 0 missing and 0 extra keys in any sim, as the `satisfies` checks enforce.
- English key count: median 148; range 31 to 411 (LockInAmplifier).
- **Translation completeness:**
  - Sentence-like strings (≥3 words of 3+ letters, after removing placeholders) identical to English: **8 in es and 7 in fr, across 12 sims**. 90 sims have none.
  - Almost all of these are notation, formulas or proper nouns, and are justified. Examples: SternGerlach `experimentNotation.*`, NuclideChart `bindingEnergy.formula.equation`, DiffractionLab `gratings.equation`, QuantumPotential `doublePoschlTeller`, BasicCoordinatesAndSeasons `cities.buenosAires`.
  - Possible real gaps: LockInAmplifier `controls.identity`, LinearTransformations `a11y.transform.controls.productDet`, CollisionVideos `calculations.gaussRatio`.
  - A naive "any value identical to English" count gives es 83–100 % and fr 78–100 % translated (worst: PeriodicTrends fr 47 identical, ParticleZoo fr 41). Those identical values are dominated by units, patterns (`{{value}} V`) and cognates ("Position", "Nernst"). Treat that figure only as a loose upper bound on untranslated text.
- **Verdict:** localization is not a standardization target. At most it needs a reviewed identical-string allowlist; see check 11 in §10.

---

## 9. Ranked standardization targets

Correctness first, then (sims affected × how scriptable).

| # | Target | Sims | Effort | Script? |
|---|---|---|---|---|
| 1 | **FluidPressureAndFlow README License says MIT** (package.json AGPL) | 1 | 1 line | manual |
| 2 | **CREDITS.md template residue** ("Reusable … template", `# Credits — SceneryStackTemplate`) | 42 (40 with wrong H1) | S | **yes**: H1 from repo name, intro sentence from catalog `shortDescription`; add `## Upstream inspiration` from catalog `upstream`/`lineage` (Lasers) |
| 3 | **GitHub descriptions stale** (long `description` instead of `shortDescription`) + GravitationalWaves topic | 60 | XS | **yes**: run `Baton/scripts/sync-github-metadata.sh --simulation`; no file edits |
| 4 | **Template README fixes first**: add the missing script rows (`watch`, `test:watch`, `test:architecture`, `build:single`, `test:soak:*`), say "v3.0 or later" in License | template | XS | manual, then flows to #5 |
| 5 | **README Scripts table generated from package.json** | 99 (0 match today) | M | **yes**: rows from the template table text + `fleetExtensions[*].reason` + the sim's carve-out bullet text; lifecycle hooks (`prepare`, `pre*`) skipped |
| 6 | **README live-demo link + screenshot** for public sims | 86 + 99 | S | **yes**: insert `**[Run it →](<deployedUrl>/)**` and `![<displayName>](public/screenshots/wide.png)` after the H1/intro. Gate on `status: active` and not `private` |
| 7 | **index.html → template-owned**: tokenize `%SIM_TITLE%` (title, og:title, twitter:title) and `%SIM_BACKGROUND_COLOR%` (body style) from sim.config.json; move `index.html` into manifest `exact` | 99 | S (template + `pwa-config.ts`/vite transform) + mechanical fleet PR | **yes**: no sim needs its own content |
| 8 | **Quick Start unification**: one form (template: Node 26 paragraph + `npm install` / `npm run icons` / `npm start`) | 97 missing Node line; 36 other forms | S | **yes**: replace the section from the template; keep sim-specific extra lines after the code block (DMV sims) |
| 9 | **Title consistency**: README H1, sim.config `title`, catalog `displayName` | 7 + 5 | S | partly: pick catalog `displayName` as source, then rewrite H1/`title`. Human sign-off for LadyBug, QuantumPotential, RadioWaves, Precession (they may want the longer title) |
| 10 | **Tech Stack as a table** (closes the compliance blind spot) | 3 (CapacitorLab, FluidPressureAndFlow, GravitationalLensing) | XS | yes, from the template table plus their extra rows |
| 11 | **Blank PWA screenshots** | 2 (StandingWaves, CapacitorLab) | XS | yes: `Baton/scripts/refresh-screenshots.sh` with a later capture point / `?screens=` |
| 12 | **AGENTS.md outline**: add the missing `Key files`/`Accessibility`/`Testing`; replace the 27 stale "as physics and UI logic land" Testing stubs and the 17 identical Accessibility paragraphs with real content or remove them; normalise "None yet." → "None." | 5 + 44 | M | scaffold yes (headings, test table from `tests/**/*.test.ts` like CapacitorLab's); prose manual. GravitationalLensing and Stereochemistry need a rewrite |
| 13 | **Single description source**: make catalog `shortDescription` (or package.json) canonical and generate the other | 47 | S | **yes**, but needs a decision on which way (catalog `description` up to 350+ chars is too long for `<meta description>`) |
| 14 | **`shortName` ≤ 12 characters** (home-screen label) | 60 | S | no: names need human choice. Could default to the display name's initials or first word, with review |
| 15 | **Placeholder app icon** | 45 | L (artwork) | partial: `preicons`/`generate-svg-icon` pattern exists in OpticsLab and TrackLab; fleet-wide needs per-sim art |
| 16 | **model.md**: add `## References` (65 missing); refresh Resonance and the 5–9 group | 65 / ~11 | M | no (content); heading presence is checkable |
| 17 | `pwa` in `githubTopics` all-or-none; `themeColor` default kept by 86 (decide whether that is the intended fleet brand, then stop flagging) | 14 / 86 | XS | yes |

Justified variation to leave alone:
- DMV "Code:" License wording and the Lasers PhET split.
- `allowPermissions` and `connectSrc` entries.
- `precacheExtensions`.
- `videos/` in public/.
- Long Features lists (subjective).
- AGENTS.md body content.
- Identical translation strings that are notation.

## 10. Mechanical checks to add

Each check reads files the compliance script already parses. "fail" means `new_rule` (fails like the existing rules); "warn" means `warn` with a carve-out token.

1. **README H1 = catalog `displayName`** (fail). The catalog is reachable via `repos.sh`.
2. **README Scripts ↔ package.json, both directions** (fail): every non-lifecycle script has a row; every `npm run X` row exists. Once #5 lands, simpler: `generate-readme-scripts --check` exits non-zero on diff.
3. **README demo link** (fail for `status: active` and not `private`): contains `deployedUrl` (normalised trailing slash). **README screenshot** references `public/screenshots/wide.png` (warn).
4. **README Tech Stack must be a table** (fail), so the version check cannot silently pass.
5. **README License agrees with `package.json.license`** (fail): no "MIT" when AGPL; "or later" when `-or-later`.
6. **Quick Start contains `Node 26`** (warn). Ties into `check-node-version.sh` so the next bump updates READMEs too.
7. **CREDITS.md:** add it to `noTemplateCopies` in `template-manifest.json`. Fail if it contains `SceneryStackTemplate` or `Reusable .* template`. For `lineage != original`, require an `## Upstream` heading or the catalog `upstream.url`.
8. **Title triple** (fail): sim.config `title` = catalog `displayName`. After #7, index.html is drift-checked as `exact`, so its titles follow automatically. Until then, `<title>` = og:title = twitter:title = sim.config `title`.
9. **sim.config `shortName` ≤ 12 characters** (warn, carve-out `shortName`).
10. **Assets:**
    - `public/icons/icon.svg` byte-equal to the template's → warn (carve-out `placeholder-icon`).
    - Screenshot dominant-colour fraction > 0.95 → warn "blank capture". This is a ~15-line Pillow/`sharp` check, and could live in `make-thumbnails.mjs` or `check-pwa.mjs`.
11. **Locales** (warn, optional): sentence-like values (≥3 words) identical to English, minus a per-sim allowlist (`i18n-identical:<key>` carve-out).
12. **AGENTS.md** (fail on missing, warn on order): requires `Project`, `Key files`, `Accessibility`, `Testing`, `Compliance carve-outs`, in template-relative order. Warn on known boilerplate hashes (the "as physics and UI logic land" Testing stub, the one-line Accessibility paragraph) and on "None yet.". Warn on carve-out bullets whose backticked token names no script, dependency, path or rule (orphans).
13. **doc/model.md** has a `## References` heading (warn).
14. **Catalog ↔ GitHub:** add a weekly `fleet-health` step running `sync-github-metadata.sh --simulation --dry-run`, and fail if it prints any planned change. Catches the 60 stale descriptions and future topic drift.
15. **Description source** (fail once #13 is decided): `package.json.description` equals catalog `shortDescription` (or the reverse).
