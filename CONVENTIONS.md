# OpenLyceum Codebase Convention

This document defines the **single, shared codebase structure** every OpenLyceum
SceneryStack simulation must follow, so that any contributor (or AI assistant) can move
between sims and find everything in the same place. It is the structural companion to
[ACCESSIBILITY.md](ACCESSIBILITY.md) (which governs the a11y pattern) and to the shared
coding guidance in [.github/AGENTS.md](https://github.com/OpenLyceum/.github/blob/main/AGENTS.md).

The canonical reference implementation lives in **`SceneryStackTemplate`**. When in doubt,
copy from the template. New sims are forked from it via `npm run rename`, so they start
conformant by default.

> **Scope:** every active SceneryStack TypeScript simulation in
> [`structure/repos.json`](structure/repos.json) (`isSimulation` + `framework: SceneryStack`)
> plus `SceneryStackTemplate`. As of 2027-01-01 that is **108** active sims including ACPhasor, CirculationLab, ContourExplorer, DoubleIntegralBuilder,
> HabitableZones, LimitExplorer, OpticalIllusions, OpticsLab, QubitSketch, TrackLab, Zenith.
> Draft/private catalog sims are out of scope for hosted fleet jobs until promoted to `active`.
> Orchestration (`Baton`) and community-health (`.github`) repos follow their own conventions.

## 1. Bootstrap chain

`src/main.ts` must have `import "./brand.js"` as its **very first import**. Never reorder.
See [.github/AGENTS.md §"Bootstrap import chain"](https://github.com/OpenLyceum/.github/blob/main/AGENTS.md)
for the full explanation. Every sim has all five bootstrap files:

```
src/init.ts  src/assert.ts  src/splash.ts  src/brand.ts  src/main.ts
```

## 2. Source layout & naming

```
src/
  init.ts assert.ts splash.ts brand.ts main.ts
  <Prefix>Colors.ts          ProfileColorProperty entries (never hardcode color in views)
  <Prefix>Constants.ts       named layout/physics constants
  <Prefix>Namespace.ts       new Namespace("<kebab-id>")  ← MUST be at src/ root
  i18n/                      see §4
  preferences/               see §3
  <screen-name>/             kebab-case; one folder per screen
    <Screen>Screen.ts
    model/                   state, step(dt), reset() — must NOT import from view/
    view/                    Scenery nodes, layout, input
  common/                    shared code for multi-screen sims only
```

- `<Prefix>` is the sim's class prefix (e.g. `DopplerEffect`, `LunarLander`). `<kebab-id>`
  is its kebab-case id (e.g. `doppler-effect`).
- `<Prefix>Namespace.ts` lives at **`src/` root** — not in `common/`.
- Screen folders are **kebab-case** (`single-oscillator/`, `more-features/`). Single-screen
  sims still use a screen folder (e.g. `doppler-effect/`).
- There is **no top-level `src/model/` or `src/view/`** — `model/`/`view/` live inside a
  screen folder (or `common/`).
- Sim-specific extra root files are allowed when justified (e.g. `<Prefix>Icons.ts`,
  `<Prefix>Strings.ts`); note them in the sim's `AGENTS.md`.
- **Constants placement:** the default is a single `<Prefix>Constants.ts` at `src/` root.
  A sim may instead keep constants nested (split into topical files under `common/`, or a
  per-screen `model/`) when the domain warrants it — this is a documented-as-allowed
  variation: note the layout in the sim's `AGENTS.md` (as TheRamp, MazeGame,
  OscillationsAndChaos, and RadioWaves do; VariableStarPhotometry's root file with grouped
  `as const` objects is the same kind of documented variation). Constants must exist
  somewhere under `src/` — no magic numbers inline in model or view code.

## 3. Preferences

```
src/preferences/
  <Prefix>PreferencesModel.ts
  <Prefix>PreferencesNode.ts        the preferences-dialog UI
  <prefix>QueryParameters.ts        camelCase, lowercase first letter
```

The query-parameters file is **lowercase-first camelCase** (`dopplerEffectQueryParameters.ts`),
matching its exported object. **Multi-tab pattern:** a sim with more than one preferences-dialog
tab may split the UI into `<Prefix><Tab>PreferencesNode.ts` files instead of a single
`<Prefix>PreferencesNode.ts` — e.g. OscillationsAndChaos uses
`OscillationsAndChaosSimulationPreferencesNode.ts` + `OscillationsAndChaosAudioPreferencesNode.ts`.
At least one `*PreferencesNode.ts` must exist.

## 4. Internationalization

```
src/i18n/
  StringManager.ts          singleton accessor + compile-time locale-parity checks
  strings_en.json  strings_es.json  strings_fr.json
```

All three locales ship in every sim; a missing key in any locale is a **build error**
(enforced by `satisfies` parity checks in `StringManager.ts`). Never hardcode display text in
views. Accessibility strings live under an `a11y` group — see [ACCESSIBILITY.md](ACCESSIBILITY.md).

**JSON layout.** Top-level keys, in this order: `"title"` (string), `"screens"` (one key per
screen), the sim's domain groups, `"a11y"`, `"preferences"`. All four reserved keys exist in
every sim, single-screen included. Accessibility text is nested per screen:
`"a11y.<screenKey>"` uses the same key as `"screens.<screenKey>"` and holds
`screenSummary.{playArea, controlArea, interactionHint}` plus that screen's `currentDetails*`,
`controls` and `responses`; text shared by several screens goes in `"a11y.common"`. Every key is a
valid JS identifier (camelCase for prose; data symbols such as `Fe` or `CO2` are fine).

**`StringManager` API.** The header, imports, parity block, module-level `stringProperties` and
`StringManager | null` singleton match the template. Getters:

| Getter | Returns |
|---|---|
| `getTitleStringProperty()` | `stringProperties.titleStringProperty` |
| `getScreenNames()` | the screen name properties |
| `getA11yStrings()` | the whole `a11y` tree (required) |
| `get<Screen>A11yStrings()` | `stringProperties.a11y.<screenKey>` (optional convenience) |
| `getPreferences()` | `stringProperties.preferences` |
| `get<Group>Strings()` | one top-level domain group, e.g. `getUnitStrings()`, `getControlStrings()` |

No `getAllStringProperties()`, no getter returning the whole tree, no per-string getters.

**Interpolation.** `{{name}}` placeholders, filled with `PatternStringProperty` (displayed text)
or `StringUtils.fillIn` (strings built on demand) — never `String.replace`. The template-owned
`no-manual-placeholder-replace` Biome plugin enforces it. The names passed must match the string's
placeholders, and every locale must have the same placeholders as English; the `string-placeholders`
compliance rule fails otherwise. A `valuePattern` may leave `{{value}}` for `NumberDisplay` to fill.

Audit: `npm run strings:audit` (Baton) and the live table in
[doc/strings-fleet-status.md](doc/strings-fleet-status.md); `check-repo-compliance.sh` reports
deviations as `WARN: strings …`.

## 5. Tests (fleet-standard)

Every SceneryStack sim ships Vitest unit tests under root `tests/` and a `test` script in
`package.json` (CI runs it). Prefer testing the **model** (pure logic, physics, math) — not
Scenery rendering. Algorithm-heavy sims carry denser suites; PhET/NAAP ports often start with
smoke + reset + a memory-leak harness and grow physics invariants over time.

Layout (match the template):

```
tests/
  setup.ts                  vitest setup (Canvas/Audio/Worker mocks + init) — template-owned
  memory-leak.test.ts       describeDisposalLeaks([...]) over the sim's disposables
  helpers/memoryLeak.ts     template-owned leak harness (forceGC, keepAlive,
                            expectNoListenerGrowth, describeDisposalLeaks)
  soak/headless.soak.ts     by-hand headless soak over the sim's screens
                            (`npm run test:soak:headless`, not CI)
  helpers/headlessSoak.ts   template-owned harness (describeHeadlessSoak)
  soak/browser.spec.ts      template-owned Playwright soak (`npm run test:soak:browser`):
                            Reset All, screen cycling, running each screen,
                            pointer and keyboard fuzz
  fuzz/fuzz.spec.ts         template-owned Playwright fuzz smoke (pointer + keyboard)
  **/*.test.ts              unit tests (mirror the source tree under tests/)
  **/*.spec.ts              Playwright specs, if any (e.g. tests/fuzz/, tests/browser/)
vitest.config.ts            root; include: ["tests/**/*.test.ts"];
                            execArgv: ["--expose-gc"] when a memory-leak suite is present
vitest.soak.config.ts       template-owned; runs only tests/soak/**/*.soak.ts
tsconfig.test.json          extends tsconfig.json; include: ["tests", "src/**/*.d.ts"];
                            types: ["node", "vite/client"] (no vitest/globals:
                            globals are off, so tests import from "vitest")
```

- `npm run check` typechecks app, scripts, and tests:
  `tsc --noEmit && tsc -p tsconfig.scripts.json --noEmit && tsc -p tsconfig.test.json --noEmit`.
- Tests live **only** under root `tests/`. Do **not** co-locate `*.test.ts` next to source and
  do **not** use `__tests__/` directories.
- The setup file is `tests/setup.ts` (not a root `vitest.setup.ts`). Happy-dom sims wire it via
  `setupFiles: ["./tests/setup.ts"]`.
- Every sim runs Vitest on `happy-dom` with the template's `tests/setup.ts` and
  `vitest.config.ts` (the 2026-09 sweep moved the former jsdom/node sims — DopplerEffect,
  VariableStarPhotometry, WaveComposer, Resonance — onto it with no test changes beyond one
  localStorage spy). A genuine need for another environment is a `## Compliance carve-outs`
  entry naming `vitest.config.ts`.
- **Memory-leak suite:** every sim ships `tests/memory-leak.test.ts` that passes its
  disposables to `describeDisposalLeaks()` from `tests/helpers/memoryLeak.ts` (collected after
  `dispose()`, repeated create/dispose cycles; `idempotentDispose: true` adds a double-dispose
  check; `keepAlive` holds long-lived Properties through the WeakRef check). Sim-specific
  scenarios follow in the same file using shared `forceGC()` / `expectNoListenerGrowth()` —
  never a private copy.   An empty case list requires `emptyOk` plus custom coverage (hollow suites **fail**).
  Every `src/` class that defines `dispose()` in its own body or inherits one from a parent
  class in the same sim (except `*ScreenView` / `*Screen` / `*Sim` / `YourModel`) should be
  used by the suite (value import, construction, case `name:`, or a
  `// memory-leak-covers: A, B` / `// memory-leak-covers-subclasses: Base` comment for factory
  probes) or carved out as `` `memory-leak:<Class>` `` under `## Compliance carve-outs` —
  compliance **WARNs** on gaps and on orphaned carve-outs
  (`Baton/scripts/check-memory-leak-coverage.sh`, parser in `check-memory-leak-inventory.mjs`). Dynamic sims that add/remove nodes at
  runtime should expand it like `OpticsLab`. Leak soaks: `npm run test:soak` runs the headless
  soak, then the browser soak (by hand; not CI, not Fleet Health fuzz).
- Test file names say which runner and when: `*.test.ts` Vitest in `npm test` / CI, `*.soak.ts`
  Vitest by hand (`vitest.soak.config.ts`), `*.spec.ts` Playwright. Folders say what for:
  `tests/` unit tests plus `memory-leak.test.ts`, `tests/soak/` leak soaks, `tests/fuzz/` fuzz
  smoke, `tests/browser/` sim-specific Playwright only.
- Sims with browser specs use `npm run test:browser` (`playwright test --project=chromium tests/browser`).
  Set `run-browser-tests: true` in the reusable CI caller to run that suite in CI. Record the
  workflow override in the sim's compliance carve-outs.

## 6. Documentation

```
doc/model.md                physics, math, behavior (filled, not a stub)
doc/implementation-notes.md  architecture, design decisions (filled)
README.md                   six-section outline (Baton enforces order)
AGENTS.md                   sim-specific AI/contributor context only
```

The two `doc/` files share a light outline (model: Overview → sim-specific sections →
Simplifications and assumptions → References; implementation notes: Architecture → Key design
decisions → sim-specific sections → Testing) and a review process; see
[`doc/sim-docs.md`](doc/sim-docs.md). `scripts/check-sim-docs.sh <SimDir>` flags drift (advisory).

`README.md` uses the fixed outline `## Features / Quick Start / Scripts / Tech Stack /
License / Contributing` (enforced by Baton's compliance check). Do **not** add a per-repo
`CONTRIBUTING.md` or `LICENSE` — org defaults apply. `CREDITS.md` is optional.

## 7. Configuration baseline

| File | Standard |
|---|---|
| `biome.json` | `$schema` is `./node_modules/@biomejs/biome/configuration_schema.json` (version-free, so Dependabot Biome bumps need no edit); 2-space indent, 120-char width, double quotes, semicolons |
| `tsconfig.json` / `tsconfig.scripts.json` / `tsconfig.test.json` | shared template versions (TS7, `erasableSyntaxOnly`, `verbatimModuleSyntax`); `check` runs `tsc` on all three |
| `package.json` | Same scripts, dependency instances, and key order as `SceneryStackTemplate` (exact version specifiers). Sim-specific scripts are appended after that shared block, and each one (like each extra dependency, override or top-level key) is either a fleet extension in `config/template-manifest.json` or a `## Compliance carve-outs` bullet naming it. Public sims set `homepage` to their Pages URL; private drafts omit it; `dependencies` and `devDependencies` are sorted alphabetically, as `npm install` writes them. Keywords include `simulation`, `SceneryStack`, `interactive`, `physics`, `education`, `pwa` (that casing); other keywords may be added |
| `.githooks/{pre-commit,pre-push}` | present; activated via `prepare` script on `npm install` |
| `.github/workflows/ci.yml` | calls `OpenLyceum/Baton` reusable CI + shared security workflows |
| `.github/workflows/deploy.yml` | calls `OpenLyceum/Baton` reusable Pages deploy; `on: push` to `main` **and** `workflow_dispatch` |
| `.github/dependabot.yml` | present (synced from `Baton/config/dependabot-npm-sim.yml`, or `dependabot-npm-private.yml` for a private sim); ignores version updates of template-owned packages, which arrive through `template-sync` |

**PWA** (`vite-plugin-pwa`) is fleet-standard. `scripts/pwa-config.ts` and `scripts/generate-icons.ts` are template-owned. Custom Vite builds call the same PWA helper and document their overrides.

```
scripts/generate-icons.ts  scripts/pwa-config.ts
public/favicon.ico
public/icons/icon.svg  icon-192.png  icon-512.png  apple-touch-icon.png
public/screenshots/wide.png  narrow.png   ← 1280×720 and 720×1280; placeholders from `npm run icons`
```

| Piece | Standard |
|---|---|
| `package.json` | `vite-plugin-pwa ^2`, `sharp` + `png-to-ico`, the shared keyword set above, `icons` script runs `node scripts/generate-icons.ts` (a `generate-svg-icon &&` prefix is allowed) |
| PWA configuration | `vite.config.ts` calls `scripts/pwa-config.ts` with `sim.config.json` and `package.json` metadata. The manifest uses `display: "standalone"`, allows device rotation, and includes regular icons, a maskable icon, and wide and narrow screenshots. |
| `index.html` (template-owned; title, theme color and body background come from `sim.config.json`) | `mobile-web-app-capable`, `apple-mobile-web-app-capable`, `theme-color` using `%SIM_THEME_COLOR%`, `description`, Open Graph + Twitter meta (`og:image` / `twitter:image` → `./icons/icon-512.png`), favicon + SVG icon + apple-touch-icon |
| Single-file mode | `vite build --mode single` skips `VitePWA` (inlines into one HTML file). Omit this only when the bundle cannot be self-contained (document in `AGENTS.md`) |

`sim.config.json` supplies the theme color for the built HTML, manifest, and screenshot background. Placeholders from `npm run icons` are replaced when Baton captures a sim during onboarding or refresh.

- Preserve the deployed manifest identity when renaming a package. Before changing `package.json` `name`, set `sim.config.json` `pwaId` to the previous manifest ID or its equivalent origin-relative path. Keep the worker and the start URL under the sim’s Pages directory. See the [manifest ID specification](https://www.w3.org/TR/appmanifest/#id-member).
- A new worker waits until all tabs and installed windows for the old release close. This keeps an open session and its lazy-loaded assets on the same release. The template update test exercises this with two Vite builds. See the [Workbox lifecycle](https://developer.chrome.com/docs/workbox/service-worker-lifecycle/).
- Precache the shell and assets needed for the first offline launch. Use `precacheExtensions` for required file types such as bundled audio. Install screenshots and LMS downloads stay outside the precache. Keep large optional assets on demand and document first-use network requirements. Shared CI reports the total precache size and checks the app under a Pages-style subpath. The deploy workflow also checks the published single-file route.

**Documented-as-allowed variations** (not violations — note each under the sim's `AGENTS.md`
`## Compliance carve-outs`, which the drift check reads, unless it is a fleet extension in the manifest):
sim-specific `vite.config.ts` plugins (e.g. TrackLab's OpenCV/video serving; a carve-out of the template-owned file), `biome.json` /
`.gitignore` additions for vendored binaries or local references, extra `package.json` scripts
(`release` / `serve` / `watch` / domain checks), PWA extras listed above, and the a11y traversal choice (`pdomOrder`
wrapper-Node *or* `pdomPlayAreaNode`/`pdomControlAreaNode`, per
[ACCESSIBILITY.md §3](ACCESSIBILITY.md)).

## 8. Constructor options

Two option styles coexist across the fleet and **both are acceptable** — pick by the shape of the
class rather than converting working code:

- **Explicit params + optional options object.** Leaf classes (and most ScreenViews/models) take a
  typed `options?: <Name>Options` and apply defaults inline (`options?.foo ?? default`), forwarding the
  object to `super`. Simple and the most common — e.g. `BaseScreenView` in OscillationsAndChaos.
- **`optionize`.** When subclassing a SceneryStack type whose `ParentOptions` must be merged with your
  own defaults and forwarded, use
  `optionize<<Name>Options, SelfOptions, ParentOptions>()( { …defaults }, providedOptions )` with the
  `SelfOptions` type declared above the class — e.g. MazeGame's panels and screens.

**`Screen` subclasses are standardized on `optionize`** — the template's `SimScreen`
and every sim follow it, so **don't** hand-spread `{ …defaults, ...options }` into `super(...)`. A
screen that adds no options of its own passes its screen-default block (`backgroundColorProperty`,
`createKeyboardHelpNode`, icons, …) as the defaults and the constructor `options` as the provided arg:
`optionize<<Name>ScreenOptions, EmptySelfOptions, ScreenOptions>()( { …screen defaults }, options )`.
The param stays named `options` here (not `providedOptions`) because the model/view factories read it
directly; extra dependencies carried on the options bag (`preferences`, `viewProperties`, …) flow
through unchanged.

Either way, declare the `SelfOptions` (or `EmptySelfOptions`) and `<Name>Options = SelfOptions &
ParentOptions` types above the class, and **never** use lodash `merge` / `_.extend`. With `optionize`
the incoming parameter is normally named `providedOptions` (the merged result is `options`); the
explicit style names it `options` directly.

## 9. Template ownership and conformance

**Approved template revision.** Sims are checked against the template commit pinned in
`config/template-manifest.json` → `approvedRevision`, not against template `main`. A template
merge does not move the pin; a Baton PR that advances it starts a `template-sync` wave.
Push the template first: `scripts/check-template-pin.mjs` fails while the pinned commit is not on
the template's `origin/main`, because every sim's compliance job checks that commit out.
`check-template-drift.mjs`, `create-sim.sh`, `template-sync.yml` and
`shared-compliance-check.yml` all read it.

**Template stamp.** `package.json` carries
`"openlyceum": { "template": "<40-char sha>" }`, the last sync-relevant template commit the
sim was synced to. `check-template-drift.mjs --fix` writes it only after a clean re-check;
`--stamp` / `--print-stamp` set or show it. A sim is current when no sync-relevant template
change has landed since its stamp.

**Lag and divergence.** A sim behind the approved revision only lags: its CI warns, and
`template-sync` catches it up. A sim whose template-owned content differs from the template *at
its own stamp* has been edited by hand, and its CI fails
(`check-template-drift.sh --pinned <Sim>`; add `--fix` to undo the edit without upgrading).
Dependency bumps count: the template's packages are bumped in the template only.
The architecture files are stricter and must match the approved revision itself.

**Ownership classes.** Every template file the manifest names is in exactly one class:

| Class | Manifest keys | Rule |
|---|---|---|
| Owned | `exact`, `architecture`, `ownedIfPresent` | byte-identical after name substitution |
| Extendable | `jsonExtend`, `linesSuperset`, `fleetExtensions` | template content plus listed additions |
| Template-only / forbidden | `templateOnly`, `forbidden` | must not exist in a sim |
| Anti-copy | `noTemplateCopies` | sim docs (`AGENTS.md`, `doc/model.md`, …) must not share ≥ 60% of their lines with the template's copy |

Anything else a sim adds to an owned or extendable file needs a `fleetExtensions` entry or a
carve-out bullet.

**Which repos are sims** comes from the catalog (`structure/repos.json`), not from whether
`src/main.ts` exists. A cataloged sim with a missing or broken checkout fails.

**Carve-out bullets** under `## Compliance carve-outs` name the approved tokens in backticks
at the start, then give a reason, optionally followed by a review month:
``- `token`, `other-token`: reason. (review: 2027-06, ref: #123)``. A bullet whose review
month has passed counts as expired; one with no backticked token can't be matched by any
checker (unread). Both keep a sim below L3.

**Conformance levels.** `scripts/conformance-score.mjs` combines compliance, template drift,
the shaped skill probes, carve-outs and the memory-leak inventory into one level per sim:
L0 (compliance fails), L1 (compliance passes), L2 (also drift-clean against the approved
revision with no `fail` probes), L3 (also no warnings, expired or unread carve-outs, leak gaps,
and a current stamp). Missing data scores `unknown`, never green. The scorecard reports only;
it blocks nothing yet. Details and finding IDs: [`doc/conformance.md`](doc/conformance.md).

Work still planned (ratchet, required checks, carve-out grammar enforcement, template
promotions) is tracked in [`doc/standardization/PLAN.md`](doc/standardization/PLAN.md); rules
move into this section as they ship.

## Per-sim checklist (PR sign-off gate)

Most of these are checked automatically by Baton's compliance gate (see Verification); the
rest are a quick manual scan.

- [ ] Bootstrap: `src/{init,assert,splash,brand,main}.ts` exist; `main.ts`'s first import is `./brand.js`. *(auto)*
- [ ] `<Prefix>Namespace.ts` is at `src/` root, not in `common/`. *(auto)*
- [ ] `<Prefix>Colors.ts` exists at `src/` root; constants exist (root file or documented nested layout); no hardcoded colors/magic pixels in views. *(partly manual)*
- [ ] Screen folders are kebab-case with `model/` + `view/`; no top-level `src/model/` or `src/view/`. *(top-level folders auto; the rest manual)*
- [ ] `src/preferences/` has `<Prefix>PreferencesModel.ts`, `<prefix>QueryParameters.ts`, and ≥1 `*PreferencesNode.ts`. *(auto)*
- [ ] `src/i18n/` has `StringManager.ts` + `strings_{en,es,fr}.json`, with a two-way `satisfies` key-parity pair for every non-English locale; `npm run check` is green. *(auto)*
- [ ] Locale JSON and `StringManager` follow the §4 layout (`npm run strings:audit -- <Sim>` reports on-target). *(auto, warn)*
- [ ] `src/init.ts` takes `version` from `package.json`; no template placeholders (`exampleToggle`, `Sim*.ts`) remain. *(auto)*
- [ ] TypeScript: named exports only (no `export default class`); relative imports end in `.js`; `<Prefix>Constants.ts` registers with the namespace. *(auto)*
- [ ] Any tests live only under root `tests/` with `tests/setup.ts`; no co-located / `__tests__/`; a `test` script exists. *(auto)*
- [ ] Fuzz smoke: `tests/fuzz/fuzz.spec.ts`, `playwright.config.ts`, `scripts/test-fuzz.ts`; `test:fuzz` runs `node scripts/test-fuzz.ts`. *(auto)*
- [ ] Leak soaks: `tests/soak/headless.soak.ts`, `tests/soak/browser.spec.ts`, and `test:soak:headless` / `test:soak:browser` in `package.json`. *(auto)*
- [ ] `tests/memory-leak.test.ts` exists, lists the sim's disposables via `describeDisposalLeaks()` from the template-owned `tests/helpers/memoryLeak.ts` (no private `forceGC`, no hollow TimeModel-only / empty-without-`emptyOk` suite), names every non-screen `dispose()` override (or carves it out), and `vitest.config.ts` enables `--expose-gc`. *(auto)*
- [ ] `*KeyboardHelpContent.ts` exists under `src/` (Keyboard Shortcuts dialog). *(auto)*
- [ ] `.githooks/{pre-commit,pre-push}` present; `prepare` sets `core.hooksPath`. *(auto)*
- [ ] `.github/workflows/deploy.yml` calls Baton's reusable Pages deploy and allows `workflow_dispatch`. *(auto)*
- [ ] PWA: `VitePWA` manifest has `id`, `categories`, `display_override`, screenshots, no `orientation`; `public/icons/` + `public/screenshots/{wide,narrow}.png` exist; `index.html` has theme-color + OG/Twitter. *(auto)*
- [ ] `package.json` keywords include `simulation`, `SceneryStack`, `interactive`, `physics`, `education`, `pwa`. *(auto)*
- [ ] `doc/model.md` + `doc/implementation-notes.md` exist and are filled. *(auto presence; manual content)*
- [ ] `README.md` follows the six-section outline and its Tech Stack versions match `package.json`; no local `CONTRIBUTING.md` / `LICENSE`. *(auto)*
- [ ] Template-owned files (configs, fuzz, setup, bootstrap `assert`/`brand`/`splash`, workflows) match the template: `Baton/scripts/check-template-drift.sh <Sim>`. *(auto)*
- [ ] Root layout matches the template, including the template-synced `.nvmrc` (extra top-level entries listed under `AGENTS.md` → `## Compliance carve-outs`). *(auto)*
- [ ] The built PWA has matching HTML and manifest theme colors, valid manifest assets, and a working offline launch. *(shared CI/deploy)*
- [ ] `biome.json` `$schema` is `./node_modules/@biomejs/biome/configuration_schema.json`; `npm run lint` is green. *(auto)*
- [ ] Any deliberate deviation is documented in the sim's `AGENTS.md`. *(manual)*

## Verification

- **Automated gate:** `bash ../Baton/scripts/check-repo-compliance.sh <SimDir>` — run from the
  superproject root, this enforces the structural and config rules above (it also runs in CI via
  `Baton/.github/workflows/shared-compliance-check.yml`). It must print `Compliance check passed`.
  The 2026-09 standardization rules fail, the same as the older structural checks.
- **Template drift:** `Baton/scripts/check-template-drift.sh <Sim>` compares template-owned files,
  `package.json` scripts and dependencies against `SceneryStackTemplate` using
  `Baton/config/template-manifest.json`; `--fix` propagates template changes, including lockfile
  versions and the extendable JSON files. Anything a sim
  adds to `package.json` or to the extendable keys of `tsconfig.json`, `tsconfig.test.json`,
  `biome.json` and `knip.json` must match a `fleetExtensions` entry in the manifest or be named
  by a `## Compliance carve-outs` bullet (`` `biome.json` ``, `` `build-data` ``, a dependency name, …).
- **Per sim:** `npm run lint && npm run check && npm run build`, plus `npm test` where tests exist.
- **New sims:** `Baton/scripts/create-sim.sh` (or Use this template + `npm run rename` +
  `npm run scaffold-screens`) produces a sim that passes the
  gate unchanged — that is the regression guarantee.
