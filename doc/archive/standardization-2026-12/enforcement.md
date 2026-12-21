# Conformance enforcement: current lifecycle, gaps, and a forward design

Research-only report (2026-12-20). Nothing in any repo was modified. Measurements were taken
against the local clones (all on `main`, level with `origin/main` where checked) and the live
GitHub API.

## 0. Headline findings

1. **Nothing blocks a merge.** No sim requires a status check. On `main`, 63 sims have no
   ruleset at all, 27 have a ruleset containing only `deletion` and `non_fast_forward`, and the
   9 private drafts return 403 because rulesets need GitHub Pro on private repos. Classic branch
   protection is also off (`ACPhasor`: "Branch not protected", `required_status_checks.checks:
   []`). `Baton` and `SceneryStackTemplate` have the same two rules and no required checks. Every
   check described as "blocking" below only turns CI red. Fleet changes do land straight on
   `main`: today's "record template deviations" commit in HRDiagram (one of 26 such sims) has no
   associated PR.
2. **Scheduled red goes nowhere.** The weekly fleet compliance audit (`shared-compliance-check.yml`
   on its Baton cron) **failed four Mondays running** (11-23, 11-30, 12-07, 12-15). Its only output
   is `$GITHUB_STEP_SUMMARY`: no issue, no Pages entry, no notification beyond GitHub's default
   email to the person who last touched the cron. The 12-15 failures were private drafts that
   `github.token` cannot clone. Commit 0c3b99c (12-16) removed drafts from the matrix, so 12-21
   is **expected green but unverified**.
3. **The drift manifest lags the template (verified).** `biome-plugins/no-manual-placeholder-replace.grit`
   landed in the template on 12-19 (c717de2) and is wired into the template's `biome.json`. It
   reached all 99 sims through hand-made fleet PRs (AcceleratedMotion: "Align strings with the
   fleet layout (#16)"), not template-sync, and it is **absent from
   `config/template-manifest.json`**. Test: in a scratch copy of AcceleratedMotion, appending a
   line to the file, or deleting it, still gives `check-template-drift.mjs` ✅. A deletion would
   probably surface as a Biome error, because `biome.json` references the path (not tested). An
   edit that weakens the rule is invisible. Today's local sweep is 99/99 drift-clean, but that
   only means each sim matches the files the manifest lists. About 30 tracked non-asset template
   files appear in no manifest list. `noTemplateCopies` covers only the four `doc/*.md` files.
4. **Carve-outs regrew from 23 to 65 in four days.** `doc/archive/carve-out-audit-2026-12.md` (12-16)
   left 23 read-by-a-check bullets. `list-carve-outs.mjs --all` now reports **65 bullets in 39
   sims, 0 marked temporary**, mostly from a 2026-12-20 "record template deviations under
   Compliance carve-outs" commit in 26 sims. They cluster: **17 are `biome.json`
   generated-data excludes** and **8 are an identical `vitest.config.ts` keystone-inline
   bullet**. These are fleet patterns the template should absorb, not 25 separate approvals.
5. **Sim-owned shell files have no structural check.** Compliance checks that files *exist*
   (`main.ts` first import is `./brand.js`, `preferences/*`, `i18n/StringManager.ts`,
   `*KeyboardHelpContent.ts`), not that they keep the template's *shape*. In `main.ts`, what
   legitimately varies is the screen list and whether Screens also get `preferences` (28/99 do;
   the template does not). Template invariants hold today only by habit: `onReadyToLaunch`, the
   `PreferencesModel` visual/localization flags and `customPreferences` (99/99),
   `getScreenNames()` (97/99), `backgroundColorProperty` from `*Colors` (96/99), the `credits`
   block (90/99). Those are grep counts, not parsed. `init.ts` is near-identical fleet-wide (85
   of 99 share one normalized hash, 14 variants) yet is unguarded. AGENTS.md has **36 distinct
   `##` outlines** across 99 sims.
6. **No sim knows which template generation it is on.** There is no template SHA or stamp. The
   only trace is the first commit, "chore: copy template snapshot", which is not machine-read.
   `retrofit-template-hardening.mjs` hard-codes `SceneryStackTemplate@ab309a1` and duplicates
   what `template-sync` now does.

## 1. Lifecycle map

| Stage | Mechanism (file) | Blocks merge? | Where results go | Gap |
|---|---|---|---|---|
| Create | `scripts/create-sim.sh`: pristine template snapshot → `rename` → `scaffold-screens` → `fix` → `check-template-drift --fix` (against the same pristine copy) → `lint`/`check`/`check:architecture`/`check:unused`/`test` → `check-repo-compliance.sh --local` | Aborts on failure (good) | Terminal | Does not run `check-skill-conformance.mjs`. Records no template SHA. `--onboard`'s GitHub baseline (`sync-github-settings --apply`, metadata, dependabot, claude) only prints `warning:` on failure. No ruleset applied. `--local-only` sims skip all GitHub steps by design. |
| Every PR/push in a sim | Sim `ci.yml` → Baton `ci.yml` (audit, lint, architecture, tsc, Knip `required`, test, build, PWA) + `shared-compliance-check.yml` (`check-single`) + dependency-review + CodeQL (public only) | **No**: no required checks anywhere | PR checks UI | Inside `check-single`: compliance fails red; **template drift is `continue-on-error` (advisory)**; skill conformance fails only on `level: "fail"` probes (6 fail, 10 warn, plus optional unused-strings); the architecture subset of drift is red. None of it gates a merge, and direct pushes skip review entirely. |
| Local hooks | `.githooks/pre-commit` (`npm run fix` on staged files), `pre-push` (`lint` + `check` + `check:architecture`) | Local only, bypassable with `--no-verify` | Terminal | No compliance, drift, or skill probe locally. Agents in cloud sessions get hooks only if the session-start `npm install` ran. |
| Weekly schedule in a sim | Sim `ci.yml` cron `30 2 * * 1` (whole CI + compliance) | n/a | Actions tab of each sim | Skipped on private repos to save minutes, so drafts get **no** scheduled signal. |
| Template change | Template PR → Baton `template-sync.yml` (Mon 08:00, `fleet-exec.sh --simulation --status active` + `check-template-drift.mjs --fix`, opens `chore/template-sync` PRs with `FLEET_PAT`) | n/a | PRs in sims | Only files in the manifest propagate. Nothing fails when the template gains a file the manifest does not classify (finding 3). Drafts are excluded. The 12-15 run failed on git auth and was fixed by 9c2f8d5 (12-16); manual 12-17 runs succeeded and 0 sync PRs are open. One-off ports (`retrofit-template-hardening.mjs`) live alongside it. |
| Weekly fleet audit | Baton `shared-compliance-check.yml` cron Mon 06:00: compliance + drift + skills (`--strict` for ⚠️) + carve-out count per active sim | n/a | **Step summary only** | Red for four weeks without anyone acting on it (finding 2). No history, so no trend. The carve-out count is shown but has no threshold. |
| Weekly fleet health | Baton `fleet-health.yml` Mon 07:00: install, lint, tsc, architecture, Knip, build, test, fuzz quick, axe pilot (3 sims) | n/a | Step summary + fuzz artifacts | Same routing gap. Green since 11-30. |
| Baton self-check | `baton-selfcheck.yml` on push/PR touching scripts/skills/structure/config/workflows: actionlint, `check-skills.sh`, `check-repos-catalog.sh` (JSON Schema), `check-node-version.sh`, Python unit tests, `check-uncataloged.sh`, shellcheck, bats (one fixture per compliance rule) | No: Baton's ruleset is deletion + non-fast-forward only | PR checks | Does not check that the manifest classifies every template file. Does not exercise a draft→active promotion. |
| GitHub settings | `config/github-repo-baseline.json` + `sync-github-settings.sh --check/--apply` | n/a | Manual runs | **Branch protection is listed under `outOfScope`.** No scheduled `--check`. Compliance verifies only vulnerability alerts, security updates and secret scanning. |
| Exceptions | AGENTS.md `## Compliance carve-outs` bullets read by compliance (`carved_out`), drift, skill probes and the leak inventory; `list-carve-outs.mjs` inventory; one-off audit doc | n/a | Count column in the weekly table | No owner, date or expiry. "Temporary" is inferred from words like *pending* or *TODO* (0 today). Unread bullets are only found by a manual removal-and-rerun audit. Clustered patterns are never promoted into the template. |
| Agent guidance | `~/OpenLyceum/AGENTS.md` → `.github/AGENTS.md` → `<Sim>/AGENTS.md`; `Baton/skills/` shipped as the `scenerystack@baton` plugin, enabled by `.claude/settings.json` (template-owned, `exact`); `.claude/hooks/session-start.sh` (cloud only: Node + `npm install`) | n/a | n/a | `check-skills.sh` validates the skills' *form* and README index, not that sims follow them. `check-skill-conformance.mjs` is the sim-side probe set, but the skill list (27) is much larger than its probes (16). The hook gives no conformance context and is a no-op outside cloud sessions. No "bring to conformance" skill exists; `scenerystack-code-review` is the nearest. |
| Catalog | `structure/repos.json` + schema + `check-uncataloged.sh` | n/a | Baton PR | No check that catalog `screens` match the Screens constructed in `main.ts`, or that `displayName`/`description` match `package.json`/`sim.config.json`/README. `status` controls which sims hosted jobs cover, so a sim stuck at `draft` stays invisible indefinitely. |
| Local clones | `Baton/scripts/fleet status -s`, `clone-fleet.sh --update` | n/a | Terminal | Manual. Agents can run fleet tools against a stale clone (`fleet-exec.sh` local mode, `check-template-drift.sh` without fetching the template). |

## 2. Drift no check detects today (ranked by likely impact)

1. **Merges of red PRs and direct pushes** (branch rules). Everything else depends on this.
2. **New template files the manifest does not classify** (finding 3). Each template PR can
   silently open a hole.
3. **Structure of sim-owned shell files.** Things that can drift unnoticed:
   - `main.ts`: the PreferencesModel flags, `customPreferences`, `getScreenNames()`,
     `*Colors.backgroundColorProperty`, the `credits` block.
   - `init.ts`: near-exact; could be `exact` with token substitution.
   - `preferences/*PreferencesModel.ts`: extends the template shape.
   - `*QueryParameters.ts`: `public` flags and schema form.
   - `i18n/StringManager.ts`: shape and `getScreenNames()` contract.
   - `*Screen.ts` and `*ScreenView.ts`: summary content, keyboard help wiring.
   - `*Colors.ts`: inline declarations; compliance warns on helper factories only.
4. **`sim.config.json` values.** `vite.config.ts` validates key names, but no fleet check looks at
   values. Nothing ties `title` to the catalog `displayName`, `themeColor` to `*Colors.ts`, or
   reviews `connectSrc`/`allowPermissions` (a CSP/permission widening would be invisible).
5. **AGENTS.md outline** (36 variants). The mandatory sections and their order are not defined,
   so agents land on inconsistent docs. `doc/model.md` and `doc/implementation-notes.md` get a
   stub heuristic; AGENTS.md gets nothing beyond carve-out parsing.
6. **README content beyond the six headings**: Quick Start commands, a Scripts table that matches
   `package.json`, the Features list against catalog `screens`. Only Tech Stack majors are checked.
7. **Test depth.** The memory-leak suite has a hollow-suite gate and an inventory (WARN). Model
   unit tests have nothing beyond "a `test` script exists"; a sim with one trivial test passes.
   Coverage is neither measured nor ratcheted.
8. **Carve-out sprawl and staleness.** No expiry; no detection of unread bullets; no promotion of
   clustered bullets into the template.
9. **GitHub repo settings.** No scheduled `sync-github-settings.sh --check`. Compliance checks
   three security flags only (not wiki/projects/merge settings/Pages build type/topics), and only
   when `gh` is available.
10. **Catalog ↔ repo consistency** (screens, names, status, `private`). Only `private` mismatches
    WARN today.
11. **Warn-level probes never ratchet.** 8 of 99 sims are warn-only on skill probes, and nothing
    stops that number from growing.
12. **Drafts.** They are excluded from the weekly audit, fleet-health and template-sync; private CI
    skips the schedule; rulesets are unavailable. A draft can drift for months and arrive at
    `active` far from the template.
13. **Template generation.** A sim's template generation is unknown, so you cannot ask "which sims
    predate template change X" except by re-running drift.

## 3. Forward design

Every mechanism below extends an existing script or config file. No parallel tooling.

### 3.1 Tier model

| Tier | Runs | Effect | Contents |
|---|---|---|---|
| **T0 hard gate** | Sim PRs, as a *required* check | Blocks merge | `ci / build`, `compliance / check-single` (compliance + architecture drift + skill `fail` probes + **non-advisory drift**, see 3.3) |
| **T1 ratchet** | Same job, after T0 | Blocks only *regressions* against the sim's recorded score | warn-level skill probes, leak-inventory gaps, carve-out count, shell-structure probes (3.5) while they roll out |
| **T2 scheduled advisory** | Baton weekly crons | Files/updates one tracking issue per failing sim; publishes the scorecard | fleet-health, full audit including drafts (with `FLEET_PAT`), GitHub settings `--check`, catalog consistency, carve-out expiry |

Rule of thumb: a check starts in T2, moves to T1 once its baseline is recorded for every sim, and
to T0 once the whole fleet is at 100%. This is the same path `new_rule()` in
`check-repo-compliance.sh` already took (warnings until every sim passed, then fail). The design
makes that path explicit and per-sim.

### 3.2 Make T0 actually block (decision for the user)

- Add a `rulesets` block to `config/github-repo-baseline.json` (move branch protection out of
  `outOfScope`) and teach `scripts/sync-github-settings.sh` to check and apply it via `gh api
  repos/{o}/{r}/rulesets`. Proposed ruleset "Protect main": `deletion`, `non_fast_forward`,
  `required_status_checks` with contexts `ci / build` and `compliance / check-single`, `strict:
  false`. Use bypass actors (org admin, repository role *admin*, the `FLEET_PAT` owner) so
  maintainers can still push in an emergency, with each bypass logged.
- **Decision for the user:** whether to also require `pull_request` (no direct pushes). Without
  it, required checks still gate PR merges but direct pushes to `main` stay unchecked. Middle
  ground: required checks plus admin bypass. Agents use PRs (CLAUDE/AGENTS guidance already says
  branch → PR); the human keeps a bypass.
- Private drafts cannot have rulesets on the Free plan. Their gate is promotion (3.8).
- `create-sim.sh --onboard` already calls `sync-github-settings.sh --apply`, so new sims inherit
  the ruleset. Change its `|| echo warning` to a hard failure for the settings step, or at least
  have it end with a red summary line.

### 3.3 Close the manifest-coverage hole

- Add `"simOwned": [...]` to `config/template-manifest.json`, listing every template file that
  is deliberately sim-specific: `README.md`, `AGENTS.md`, `CREDITS.md`, `index.html`,
  `sim.config.json`, `package-lock.json`, `src/main.ts`, `src/init.ts` (or promote it,
  see 3.5), `src/Sim*.ts`, `src/common/Sim*.ts`, `src/i18n/*`, `src/preferences/*`,
  `src/sim-screen/**`, `tests/TimeModel.test.ts`, `tests/memory-leak.test.ts`,
  `tests/soak/headless.soak.ts`. Glob support goes in `check-template-drift.mjs`.
- New mode `check-template-drift.mjs --coverage --template <dir>`: fail if any `git ls-files`
  entry of the template (minus `public/` assets) is in none of `exact`, `architecture.files`,
  `ownedIfPresent`, `linesSuperset`, `jsonExtend`, `templateOnly.files`, `noTemplateCopies.files`,
  `simOwned`, `forbidden`.
  Run it in two places:
  - `baton-selfcheck.yml`, after checking out the template;
  - SceneryStackTemplate's own CI, as a step calling Baton's script. This catches the template
    PR that adds a file, which is where the fix belongs.
- Immediate fix found during this audit: add `biome-plugins/no-manual-placeholder-replace.grit` to
  `exact`. Also add a `biome-plugins/*.grit` glob rule, so a new plugin is owned by default.
- Make drift T0. Drop `continue-on-error` from "Template drift (advisory)" in
  `shared-compliance-check.yml` once `template-sync` has run green fleet-wide for two weeks
  (99/99 locally today). A deliberate difference then needs a carve-out (3.6), which is the
  documented contract anyway.

### 3.4 Template generation stamp and single propagation path

- Where to put it: **not** `sim.config.json` (`vite.config.ts` rejects unknown keys) and **not**
  a new root file (it would trip the root-layout allowlist in `check-repo-compliance.sh` and need
  template, allowlist and manifest changes together). Use a `package.json` key,
  `"openlyceum": { "template": "<sha>" }`, declared under `packageJson.packageKeys` in the
  manifest with a new `"stamp": true` flag so drift does not demand equality with the template.
- Writers:
  - `check-template-drift.mjs --fix` writes, when it leaves no drift, the SHA of the **last
    template commit that touched a manifest-covered path**
    (`git -C <template> log -1 --format=%H -- <exact + architecture + jsonExtend + …>`).
    It writes only when that SHA advances. Stamping template `HEAD` would open about 90 sync PRs
    for every template README typo.
  - `create-sim.sh` gets the stamp for free because it already runs `--fix` against the
    pristine checkout.
- Readers:
  - the weekly audit adds a "Template gen" column;
  - Pages scorecard (3.7);
  - `fleet-exec.sh --where-template-before <sha>` (a filter in `lib/repos.sh` that reads each
    local `package.json`).
- One propagation path: `template-sync.yml` → `check-template-drift.mjs --fix` →
  `chore/template-sync` PR (now gated by T0, so a sync that breaks a sim shows red rather than
  merging). Retire `retrofit-template-hardening.mjs`, or reduce it to a documented one-shot that
  prints "superseded by template-sync". Its hard-coded `@ab309a1` is exactly the kind of
  untracked generation the stamp replaces. One-off code migrations that `--fix` cannot express
  should go through `fleet-exec.sh --apply` with a script under `scripts/migrations/<date>-<slug>.mjs`
  that also bumps the stamp, so migrations are recorded the same way as syncs.

### 3.5 Structural checks for sim-owned shell files

Put these in **`check-skill-conformance.mjs`**, which already parses TypeScript imports and
call sites and has `fail`/`warn` levels and carve-out tokens (`skill:<id>`). Do not write a new
tool. New probes, all starting at `warn` (T1 ratchet):

| Probe id | Asserts |
|---|---|
| `shell-main` | `main.ts`: first import `./brand.js` (moved from compliance); `onReadyToLaunch` wrapper; `PreferencesModel` with `supportsProjectorMode`, `supportsInteractiveHighlights`, `supportsDynamicLocale`; `customPreferences` building `*PreferencesNode`; each `new XScreen(` gets `name` from `getScreenNames()`, a `tandem` and `<Prefix>Colors.backgroundColorProperty`; a `credits` block. It does **not** assert the screen list, or whether screens take `preferences` (28/99 do, legitimately). |
| `shell-init` | `init.ts` matches the template after `{repoName}`/prefix token substitution. If 85/99 already match, promote it to manifest `exact` with tokens (the manifest already has `tokens`) and drop the probe. |
| `shell-preferences` | `*PreferencesModel.ts` exports the template shape; `*QueryParameters.ts` uses `QueryStringMachine.getAll` with `public: true` on user-facing keys. |
| `shell-i18n` | `StringManager.ts` exposes `getScreenNames()` and the a11y group nesting introduced in template #72; locale files pair with English (already compliance). |
| `catalog-screens` | Screens constructed in `main.ts` match catalog `screens[].id` (reads `structure/repos.json`). |
| `sim-config` | `sim.config.json` `title` == catalog `displayName`; `themeColor` == the `*Colors.ts` background; `connectSrc`/`allowPermissions` non-empty requires a carve-out bullet (security review trail). |

### 3.6 Carve-outs with ownership, expiry and promotion

- **Grammar** (parsed by the existing `carved_out` Python helper and `list-carve-outs.mjs`):
  ``- `token`: reason. (review: 2027-06, ref: #123)``. `review:` is required for new bullets;
  `ref:` is optional.
- **Checks:**
  - `list-carve-outs.mjs` gains `--check`: fail on a missing reason or `review:` date; warn
    (T2) when `review:` is in the past.
  - New mode `--unread` automates the removal-and-rerun audit in
    `doc/archive/carve-out-audit-2026-12.md`: for each bullet, re-run the readers on a temp copy without
    it and report bullets no reader consumes. Weekly in T2; the output proposes moving them to
    `## Design decisions`.
- **Ratchet:** the carve-out count is part of the T1 score (3.7). A PR that adds a bullet must
  touch the scorecard baseline, which makes it visible in review.
- **Promotion rule:** when `list-carve-outs.mjs --all` shows the same leading token with the same
  rationale in ≥ 5 sims, it is a template gap. Today's cases:
  - 17 `biome.json` excludes: add a template convention, e.g. ignore `src/**/data/generated/**`
    and `**/*.generated.ts` in the template's `biome.json`, then move data files to match.
  - 8 `vitest.config.ts` keystone inlines: make `server.deps.inline` read a
    `sim.config.json` (template-validated) list, or add a `fleetExtensions` entry for
    `@openlyceum/keystone`.

  Report the clusters in the weekly table as a "Promote?" section.

### 3.7 Scorecard and ratchet

- **Score source:** each of `check-repo-compliance.sh`, `check-template-drift.mjs`,
  `check-skill-conformance.mjs` and `list-carve-outs.mjs` gains (or already has) `--json`. A thin
  aggregator, `scripts/conformance-score.mjs`, merges them into `{sim, templateSha, fails,
  warnsByProbe, carveOuts, leakGaps, driftFiles}`. It reuses the existing scripts and only
  normalizes their output.
- **Ratchet file:** `Baton/structure/conformance-baseline.json`, holding per-sim
  `{warnsByProbe, carveOuts, leakGaps}` maxima. `check-single` compares the PR's score with the
  baseline read from the Baton checkout it already makes (`.org-compliance`); any increase fails
  T1. Lowering a number is free. A weekly Baton job (`conformance-baseline.yml`, or a step in
  the existing weekly audit) opens a PR that tightens the baseline to the new minima. Raising a
  sim's allowance means a Baton PR that edits that line, so the exception is reviewed in one place.
- **Publish:** extend `scripts/generate-pages-index.sh` (Baton Pages already builds
  `docs/index.html`) with `docs/conformance.html`. Columns:
  - sim, status, template generation (age in template commits);
  - compliance, drift, skills (fail/warn), shell probes;
  - carve-outs (with expired count), leak gaps;
  - last fleet-health result, GitHub settings drift.

  Weekly audit artifacts feed it. Drafts never appear there; see 3.8 for where their results go.
- **Level** (one glanceable badge per sim): L0 = compliance fails; L1 = compliance passes; L2 =
  + drift-clean + skill `fail` probes pass; L3 = + zero warn probes + zero unread/expired
  carve-outs + template generation ≤ 4 weeks old. The ratchet can also be expressed as "a sim's
  level may not go down".

### 3.8 Route scheduled results to people

- In `shared-compliance-check.yml` `report-all` and `fleet-health.yml` `report`, after writing
  the step summary, upsert **one issue per failing sim in Baton**, titled `conformance: <Sim>`
  with label `fleet-conformance`. Close it automatically when the sim goes green. Add one
  rolling "Fleet conformance week of <date>" issue. With `gh issue` and the existing token this is
  a few lines. The four-week red streak would have been one visible issue.
- **Drafts:** Baton is public, so its logs, step summaries and issues are public. A hosted draft
  audit run from Baton would leak file paths, failure text and carve-out prose from repos the user
  keeps private (QuantumScattering, the DMV sims). Options:
  - keep the draft audit **local-only**: a `scripts/conformance-score.mjs --status draft` run
    via `fleet-exec.sh`, with results printed to the terminal;
  - or a Baton job with silent logs that only upserts an issue **inside each private sim repo**
    through `FLEET_PAT`.

  The first option is simpler and costs no private Actions minutes.
- **Promotion gate:** a `status: draft → active` edit in `structure/repos.json` is a Baton PR.
  Add a `baton-selfcheck` step that diffs the catalog, and for each newly active sim clones it
  with `FLEET_PAT` and runs the full T0+T1 set at L2. This is the one hosted gate drafts can have.
  It is acceptable on public Baton because promotion to `active` normally coincides with the repo
  going public. For a sim that stays private, gate with `--quiet` output, pass/fail only.
- Add `sync-github-settings.sh --check --all` (now including rulesets) and a catalog-consistency
  step to the Monday audit. Its findings go into the same per-sim issues.

### 3.9 Creation starts at the target level

In `create-sim.sh`, after `check-repo-compliance.sh --local`:

- run `check-skill-conformance.mjs --strict` (a fresh sim should be at L3);
- run `list-carve-outs.mjs --check`;
- write the template stamp (via `--fix`);
- write the sim's initial row into `conformance-baseline.json` as part of the existing `--pr`
  Baton PR (next to the catalog entry).

Its bats/unit tests (`tests/`) get a case asserting the stamp and baseline row exist.

### 3.10 Agent guidance

- **New skill `Baton/skills/scenerystack-conformance/SKILL.md`:** "bring this sim to
  conformance". It is a fixed procedure:
  1. `fleet pull --ff-only`;
  2. run `conformance-score.mjs <Sim>`;
  3. fix in order: compliance → drift (`check-template-drift.sh --fix`) → `fail` probes → warn
     probes → carve-outs (`--unread`, expired);
  4. never add a carve-out without `review:`;
  5. re-score;
  6. open a PR.

  It also covers when a carve-out is legitimate and when to propose a template change instead.
  `check-skills.sh` picks it up automatically; add it to `skills/README.md`.
- **AGENTS.md outline:** derive the required core from what the template and most sims already
  share: `Project` → `Key files` → `Accessibility` → `Compliance carve-outs` → `Testing`, in
  that order. The template has this order, and so does the most common sim outline (17 sims).
  Other sections (Model, Design decisions, Development notes, Commands, …) are free and may sit
  anywhere. Measured today: **94/99** have all five, and **59/99** have them in this order. So
  the rule starts as `warn` for order and `fail` for presence once the last 5 are fixed. Add it
  as an `agents-outline` rule in `check-repo-compliance.sh`, reusing the README heading loop
  (subsequence match rather than exact list). Recommend `## Design decisions` right after
  carve-outs, matching the 12-16 audit's move.
- **Session-start hook** (template-owned, so it propagates by sync): outside cloud sessions,
  also print one line. Something like "Template gen <stamp> (template HEAD <sha>);
  conformance L<n>; run /scenerystack-conformance". Read it from the stamp and a cached score,
  with no network call. Keep the cloud-only Node install as is.
- **PR template** (`.github/.github/PULL_REQUEST_TEMPLATE.md`, org default): add a *Conformance*
  section with these items:
  - `check-repo-compliance.sh` / drift / skill probes run, or CI green;
  - carve-outs added (each with a `review:` date) or none;
  - template-owned files touched (should be none outside a template-sync PR);
  - scorecard level before → after.
- **Guidance self-check:** extend `check-skills.sh` with a cross-reference pass. Every file path
  and npm script a skill cites must exist in SceneryStackTemplate, and every probe id in
  `check-skill-conformance.mjs` must name an existing skill. This catches skills describing a
  template that has moved on.

### 3.11 Stale clones

`fleet-exec.sh` (local mode) and `check-template-drift.sh` should refuse to run when the target
or template clone is behind `origin/main` (`git rev-list --count HEAD..@{u}` > 0), unless
`--allow-stale` is passed. Agents get the same protection through the conformance skill's first
step.

## 4. Rollout order

1. **Week 0, no behavior change:**
   - add `no-manual-placeholder-replace.grit` to manifest `exact`;
   - add `simOwned` and the `--coverage` selfcheck;
   - add `--json` to the four checkers and `conformance-score.mjs`;
   - upsert issues from the weekly reports;
   - confirm the 12-21 audit is green.
2. **Week 1:**
   - add the template stamp (`--fix` writes it) and let template-sync stamp the fleet;
   - generate `conformance-baseline.json` from current scores;
   - publish the Pages scorecard;
   - add the carve-out grammar with `review:` and backfill the 65 bullets;
   - open the two promotion PRs (biome data excludes, keystone inline) in the template, which
     should drop about 25 bullets.
3. **Week 2:**
   - add the rulesets block to the baseline and apply required checks fleet-wide (after the
     user decides on requiring PRs);
   - make drift non-advisory (T0);
   - turn on the T1 ratchet in `check-single`.
4. **Weeks 3–6:**
   - shell-structure probes at `warn`, then ratchet;
   - AGENTS.md outline rule at `warn`;
   - the conformance skill and PR template section;
   - draft promotion gate and the `--include-drafts` audit.
5. **Ongoing:** a probe moves to `fail` (T0) only once the scorecard shows 100% of active sims
   passing it, the same `new_rule` path compliance already uses.

## 5. Open questions for the user

- Should direct pushes to `main` stay allowed? This decides whether T0 covers all changes or only
  PRs.
- Should drafts be audited weekly with a local-only `fleet-exec` run, by a hosted job that posts
  only inside each private repo, or only at promotion?
- Should `init.ts` become template-owned (`exact` with tokens) now, given 85/99 already match?
- Is a scorecard on public Baton Pages acceptable for active sims (it exposes per-sim warning
  counts)?
