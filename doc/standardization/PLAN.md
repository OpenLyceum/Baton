# Simulation standardization and conformance plan (2026-12-20)

> **Status.** This is a working plan, not the rulebook. Rules that have shipped are stated in
> [`CONVENTIONS.md` §9](../../CONVENTIONS.md#9-template-ownership-and-conformance) and
> [`doc/conformance.md`](../conformance.md); when a section below ships, move its rule there and
> mark the section done here.
>
> | Section | State |
> |---|---|
> | §4.1 approved template revision, §4.4 catalog decides which repos are sims, §4.5 template stamp, §4.6 settings and metadata scripts | shipped (CONVENTIONS §9) |
> | §5.1 JSON output and finding IDs, §5.2 routing (`conformance-report.yml`), §5.3 shaped probes (all `warn`), §5.4 scorecard | shipped (doc/conformance.md) |
> | §4.2 sync pipeline | partly: `template-sync.yml` syncs to the approved revision and fails on errors; `--fix` JSON/lockfile migration is open |
> | §3 Phase 0, §4.3 manifest globs and `--coverage`, §6 Phase 3, §7 Phase 4 | open |

How to bring the 99 SceneryStack simulations to one setup, and how to keep them there. Four read-only surveys ran in parallel (two by Codex, two by Claude). A Codex reviewer then checked a first draft against the scripts, workflows and live GitHub state. The five reports are archived as dated snapshots in [`doc/archive/standardization-2026-12/`](../archive/standardization-2026-12/):

| Report | Helper | Covers |
|---|---|---|
| [src-shell.md](../archive/standardization-2026-12/src-shell.md) | Codex | `main.ts`, `init.ts`, i18n, preferences, Namespace/Colors/Constants, `src/common` helpers, screens |
| [tests-tooling.md](../archive/standardization-2026-12/tests-tooling.md) | Codex | tests, leak and soak suites, extendable JSON configs, package.json, carve-outs, branch and CI state |
| [docs-metadata.md](../archive/standardization-2026-12/docs-metadata.md) | Claude | AGENTS.md, README contents, CREDITS, `sim.config.json`, `index.html`, assets, catalog, locales |
| [enforcement.md](../archive/standardization-2026-12/enforcement.md) | Claude | the enforcement lifecycle end to end, its gaps, and a forward design |
| [plan-review.md](../archive/standardization-2026-12/plan-review.md) | Codex | review of the first draft: 6 blockers, 12 major, 3 minor, all folded in below |

One survey claim was wrong. docs-metadata.md says 60 GitHub descriptions are stale, but a live check on 2026-12-20 found all 90 active descriptions equal the catalog `shortDescription`. The real mismatch is local: package.json `description` differs from `shortDescription` in all 90 active sims.

## 1. Where we stand

The template-owned layer is in good shape. `check-template-drift.mjs --all` and `check-repo-compliance.sh --local` both pass for 99/99 sims. All 99 local `main` branches equal `origin/main`, and all 90 active sims have green CI on their current commit.

The drift is in the layers those checks don't look at, and the enforcement around them is weak:

- **Nothing blocks a merge.** No sim requires a status check. 63 sims have no branch rules, 27 only block deletion and force-push, and the 9 private drafts can't have rules on the free plan. Template drift runs with `continue-on-error: true` in `shared-compliance-check.yml`. Fleet edits, `create-sim.sh` and the template's release script all push straight to `main`.
- **Scheduled failures reach nobody.** The weekly compliance audit failed four scheduled runs in a row and only wrote to its run summary.
- **The manifest is incomplete.** About 30 template files are in no manifest category. For example, `biome-plugins/no-manual-placeholder-replace.grit` ships in the template and all 99 sims, yet deleting it from a sim still passes. "99/99 match the template" only means "match on the files the manifest names".
- **The sync pipeline is fragile.** `template-sync.yml` swallows every exit code. `--fix` doesn't repair extendable JSON or lockfiles, and `fleet-exec.sh` force-pushes the bot branch. The compliance job decides a repo is a sim by whether `src/main.ts` exists, so a broken checkout passes as "not a sim".
- **No template stamp.** Nothing records which template revision a sim last synced to. Fingerprints match 66 sims to at least nine template generations (May to Nov 2026); the other 33 match none.
- **Carve-outs went from 23 to 65 in four days**, none with an expiry. 25 of them repeat two patterns that belong in the template. Whole-file carve-outs also hide unrelated changes to the same file.
- **Sim-owned files only get existence checks.** Nothing checks the shape of `init.ts`, preferences, README contents, CREDITS, the AGENTS.md outline, or `sim.config.json` cross-references.

## 2. Principles

1. **The template is the standard.** Fix the template first, then propagate. Never hand-edit the same thing in 99 repos when the template, the manifest or a generator can own it.
2. **Every template file has exactly one ownership class**, enforced by a coverage check:

   | Class | Meaning | Checked by |
   |---|---|---|
   | **Owned** | byte-identical after name substitution | manifest `exact` / `ownedIfPresent` / `architecture` |
   | **Extendable** | template content plus listed additions | `jsonExtend`, `linesSuperset`, `fleetExtensions` |
   | **Shaped** | sim-specific content, fixed structure | new structural probes (§5.3) |
   | **Sim-owned** | free content, maybe presence or placeholder rules | new `simOwned` list |
   | **Template-only / forbidden** | must not exist in a sim | existing lists |

3. **Extend the existing scripts; don't build parallel tooling.** Everything lands in `check-template-drift.mjs`, `check-repo-compliance.sh`, `check-skill-conformance.mjs`, `list-carve-outs.mjs`, `sync-github-*.sh`, `create-sim.sh` and the existing workflows.
4. **Harden the pipeline before you gate on it.** A check that can crash quietly, skip a repo, or fail the template against itself must not become blocking.
5. **Checks climb a ladder.** They start as scheduled advisories (T2), then become a per-sim ratchet that blocks regressions (T1), and finally a hard PR gate (T0). A check reaches T0 only when 100% of active sims pass it. Each step is staged explicitly: `new_rule` in the compliance script fails immediately, so staging needs its own warn-level mode.
6. **Leave justified variation alone.** §8 lists what is deliberately *not* standardized.

## 3. Phase 0: fix what is wrong today (days 1–3)

These fixes are small, independent and safe, each one PR per affected repo or one Baton PR.

| # | Fix | Repos | How |
|---|---|---|---|
| 0.1 | Add `no-manual-placeholder-replace.grit` to manifest `exact` (literal path; glob support comes in §4.3) | Baton | manifest edit |
| 0.2 | FluidPressureAndFlow README says MIT, but package.json says AGPL-3.0-or-later | 1 | manual |
| 0.3 | Template README: change to "AGPL v3.0 **or later**" and add the missing script rows (`watch`, `test:watch`, `test:architecture`, `build:single`, `test:soak:*`). Decide whether lifecycle-only scripts (`prepare`) get rows. | template | manual; reaches the fleet in Phase 3 |
| 0.4 | CREDITS.md still says "Reusable … SceneryStack simulation template" (42 sims) and is titled `# Credits — SceneryStackTemplate` (40). Lasers lacks its upstream credit; carry over the attribution and licence links from its README. | 42 | script: H1 from the repo name, intro from the catalog `shortDescription` |
| 0.5 | Blank PWA screenshots | StandingWaves, CapacitorLab | `refresh-screenshots.sh` with a later capture point |
| 0.6 | Headless soak omits one screen each | ContourExplorer, DoubleIntegralBuilder, GravitationalWaves, LimitExplorer, SeismologyLab | `generate-headless-soak.mjs --force`, review the diff, run each soak |
| 0.7 | Leak-inventory gaps: `GatedNode` and `Prediction` (16 occurrences) | 9 math sims | two shared probe patterns |
| 0.8 | Resonance has `tests/browser/webgl-renderer.spec.ts` but no `test:browser` script | 1 | add the fleet script |
| 0.9 | Tech Stack written as prose: the compliance version check silently passes when it finds no version rows | CapacitorLab, FluidPressureAndFlow, GravitationalLensing | convert to tables, then make the check require parsable rows |
| 0.10 | Confirm the 12-21 weekly audit is green after the 12-16 private-draft fix | Baton | check the run |

## 4. Phase 1: harden the pipeline (week 1)

Fix these before any check becomes blocking. Each addresses a review blocker.

### 4.1 Template drift must not gate the template against itself
- In `shared-compliance-check.yml`, exempt the template repo from upstream drift. It already exempts the template from the architecture check. In the template's own CI, run `check-template-drift.mjs --coverage` on the candidate checkout instead.
- Gate sims against a **Baton-approved template revision** (`config/template-manifest.json` → `approvedRevision`), not template `main`. A template merge doesn't move the approved revision. A Baton PR advances it, which opens a sync window. During the window, old sim PRs are checked against the previous revision and the sync PRs against the new one.
- Before enforcement, test three cases end to end: a template PR that changes an owned file, an unrelated sim PR during a sync window, and the sync PR itself.

### 4.2 Make template sync trustworthy
- `template-sync.yml`: stop swallowing exit codes, and fail the job on any `--fix` error or residual drift. Trigger it on `approvedRevision` changes, not only on its weekly cron.
- `check-template-drift.mjs --fix`: migrate extendable JSON and lock versions, or fail loudly when it can't. Re-check without `--fix` afterwards, and stamp only on a clean re-check.
- Validate a candidate template with `--template <dir>` against disposable clones of three representative sims: a Keystone video sim, a WebGPU sim and a single-screen sim. There is no `template-sync --dry-run` mode.
- Keep manual migrations off the force-pushed bot branch. One-off code migrations go in `scripts/migrations/<date>-<slug>.mjs`, run through `fleet-exec.sh --apply` on their own branch. Retire `retrofit-template-hardening.mjs`, which hard-codes `ab309a1`.

### 4.3 Manifest code before manifest data
- `check-template-drift.mjs` uses literal paths, silently skips template sources that are missing, and overwrites mismatches. Add glob expansion over the template's tracked files. Reject unmatched required paths and paths claimed by two classes. Keep anti-copy overlays (`noTemplateCopies`) separate from ownership.
- Add `"simOwned": [...]` and `--coverage`: fail when a tracked template file (minus `public/` art) is in no class. Exclude promoted files (such as Namespace) from broad `Sim*` globs.
- Before a file becomes "owned", add the mappings it needs. `--fix` only substitutes repo and package names today. Prefix identifiers (`SimNamespace` → `<Prefix>Namespace`) and stale constant prefixes need explicit mappings.

### 4.4 No silent skips
- Decide which repos are sims from the catalog. Today `check-repo-compliance.sh`, `shared-compliance-check.yml` and `template-sync.yml` infer it from `src/main.ts`. A cataloged sim with a missing checkout, a missing bootstrap, a skipped required probe or a missing matrix row is a failure, not green.
- Set up Node 26 before compliance runs, since compliance already calls `node`.

### 4.5 Template stamp
- Add a `package.json` key `"openlyceum": { "template": "<sha>" }`. `check-template-drift.mjs` needs a dedicated object validator first: today `fleetExtensions.packageKeys` expects string values and strict equality, so a stamp entry would throw.
- Define the **sync-relevant paths** explicitly (owned, extendable and architecture files, not README or docs). The stamp is the last approved template commit touching those paths. A sim counts as current when no relevant change has landed since its stamp, however old the stamp is.
- `create-sim.sh` builds from a Git-free archive, and hosted checkouts are shallow. Resolve the trusted revision first and pass it explicitly to `--fix`.

### 4.6 Settings and metadata scripts
- `sync-github-settings.sh --apply`: exit non-zero on fetch, write or recheck failure, and tell permission errors apart from disabled settings. `create-sim.sh` treats that failure as fatal.
- `sync-github-metadata.sh`: implement a real GET-and-diff. Today it prints every target without fetching, replaces whole topic sets, and can't clear a stale null homepage. Write only changed fields and fall back to `description` for drafts, which have no `shortDescription`. Align `create-sim.sh` with it.
- Hosted runs only target **active, public** sims, and filter before anything is logged. Today `sync-github-settings.sh` defaults to all sims plus the template, and metadata sync has no active filter.

## 5. Phase 2: detect and measure (weeks 2–3)

### 5.1 Data path
- Give the four checkers (`check-repo-compliance.sh`, `check-template-drift.mjs`, `check-skill-conformance.mjs`, `list-carve-outs.mjs`) `--json` output with **stable finding IDs**: a probe id plus a sim plus the offending token or class. Counts alone can't ratchet, because one carve-out bullet can exempt several tokens.
- The weekly compliance and `fleet-health` jobs upload complete JSON artifacts keyed by SHA and run. A trusted reporting job, with scoped `issues: write` and `contents: write`, merges both sources, publishes Pages, and manages issues. Missing or stale data shows as "unknown", never green.

### 5.2 Routing
- One Baton issue per failing active sim (`conformance: <Sim>`, label `fleet-conformance`), auto-closed only when both sources are green, plus a rolling weekly summary issue.
- The weekly audit runs `sync-github-metadata.sh` and `sync-github-settings.sh` in check mode; any planned change is a finding.
- Drafts are audited locally (`conformance-score.mjs --status draft` via `fleet-exec.sh`). Nothing about a draft is posted from public Baton.

### 5.3 Structural ("shaped") probes
These go in `check-skill-conformance.mjs`, and all start at `warn`. Its text heuristics are not enough for wiring probes. Screens often get defaults through a superclass or factory (Resonance's `SingleOscillatorScreen`, FieldBoundary's factory, RootFinding's superclass), so resolve effective options with a pinned TypeScript parser in the compliance job. Each probe ships with positive and negative fixtures.

| Probe | Asserts |
|---|---|
| `shell-main` | `./brand.js` is the first import; `onReadyToLaunch`; `PreferencesModel` with projector mode, interactive highlights and dynamic locale; each constructed screen gets its name from `getScreenNames()`, a tandem and the background colour; audio flags agree with `init.ts` |
| `shell-init` | template fields after substitution; extra flags only from an allowed list (`supportsSound`, `supportsVoicing`, `supportsInteractiveDescription`). 89/99 already match exactly. |
| `shell-i18n` | locale sets agree across files, imports, the map and `init.ts`; each screen has `a11y.<screen>.screenSummary` with playArea, controlArea and interactionHint (common fallback allowed); warn on non-standard `a11y` siblings (10 sims) |
| `shell-preferences` | no empty or title-only custom panel (21 today); the model exports and registers; `reset()` present unless carved out |
| `shell-screens` | every constructed screen, including shared factories and superclasses, wires keyboard help and a screen summary and uses `optionize` (RootFinding is the one manual-spread exception) |
| `catalog-screens` | screens in `main.ts` match catalog `screens[].id` |
| `sim-config` | `title` = catalog `displayName`; `shortName` ≤ 12 chars (warn; 60 fail today); a non-empty `connectSrc` or permission list needs a carve-out. Vite already validates value types. |
| `docs-readme` | H1 = `displayName`; Scripts table matches package.json in both directions; License agrees with `package.json.license`; live-demo link for active public sims; Quick Start names Node 26 |
| `docs-agents` | core sections present, in the order `Project → Key files → Accessibility → Compliance carve-outs → Testing` (94/99 have them, 59/99 in order); warn on known boilerplate stubs |
| `docs-credits` | targeted checks only: fail on `SceneryStackTemplate` or "Reusable … template", and require an upstream credit for non-original lineage. **Not** `noTemplateCopies`: corrected files still share legal text, and 53/99 stayed above the 0.6 similarity threshold in a dry run. |
| `test-floor` | at least one *executable* non-template unit test importing a local `model/` module; soak screens equal `main.ts` screens; `tests/browser/*.spec.ts` exists only with `test:browser` and a non-empty Playwright listing |

### 5.4 Scorecard
- `scripts/conformance-score.mjs` normalizes the JSON into `{sim, templateSha, findings[], carveOuts[], leakGaps[]}`.
- Levels:
  - **L0**: compliance fails.
  - **L1**: compliance passes.
  - **L2**: L1, plus drift-clean against the approved revision and no `fail` probes.
  - **L3**: L2, plus no warn probes, no expired or unread carve-outs, and a current stamp.
- `pages.yml` publishes `docs/conformance.html` for active sims only, triggered explicitly by the reporting job.

## 6. Phase 3: promote patterns into the template, then normalize the fleet (weeks 3–6)

Each promotion is one template PR. A Baton PR then advances `approvedRevision`, which starts one `template-sync` wave. Expect about 25 carve-outs to disappear.

| # | Promotion | Prerequisites (from review) |
|---|---|---|
| 3.1 | `src/<Prefix>Namespace.ts` becomes owned with prefix substitution (99/99 token match) | identifier mapping (§4.3) |
| 3.2 | Keystone `server.deps.inline` as a dependency-gated option in the template's `vitest.config.ts` (8 byte-identical carve-outs) | migrate the file and remove its whole-file approval in the same PR |
| 3.3 | Generated-data convention in the template's `biome.json` (`src/**/data/generated/**`) | only for validated generated paths with provenance headers. The 17 bullets include handwritten DSP, worker and diagnostic exceptions, which become narrow per-path exceptions instead. |
| 3.4 | `build-data` as a fleet extension with required-file validation (3 identical scripts) | |
| 3.5 | `src/common/<Prefix>ButtonOptions.ts` becomes `ownedIfPresent` with named allowed subsets (48 exact, 29 known subset) | recognize subsets before writing; refuse unknown variants; symbol-aware renames for the stale `SIM_` and `RADIOACTIVITY_AND_MEASUREMENTS` prefixes |
| 3.6 | Scaffold generator stops emitting an empty preferences panel, and the template allows zero custom preference nodes | relax the compliance rule that requires a preferences Node file first; update registration, imports and Panel reachability together; run architecture, both Knip modes and keyboard-focus tests with and without real preferences |
| 3.7 | Template `main.ts` drops the all-empty `credits` block (57 sims carry four empty strings) | confirm the About dialog is unchanged with empty and populated fixtures |
| 3.8 | `scripts/generate-readme-scripts.mjs` writes the Scripts table from template rows, `fleetExtensions[*].reason` and carve-out text, with a `--check` mode (0/99 tables match today) | 0.3 |
| 3.9 | `index.html` becomes owned, with `%SIM_TITLE%` and `%SIM_BACKGROUND_COLOR%` filled from `sim.config.json` | extend `pwa-config.ts`'s pre-transform (it handles description and theme only) with escaped titles and a validated colour; switch `scaffold-screens.ts` from reading HTML titles to reading `sim.config`; cover both Vite paths and TrackLab's custom `vite.config.ts`; test the default scaffold, RadioWaves escaping, normal and single-file builds, and TrackLab. Last because it is the riskiest. |
| 3.10 | Update the `ACCESSIBILITY.md` example to the nested `a11y.<screen>.screenSummary` layout | |
| 3.11 | Compare `overrides` values, dependency buckets and `allowScripts`, which drift checks keys and order on today, keeping LightPropagation's documented exception | |

Fleet normalization waves run after their promotions, through `fleet-exec.sh` (dry run first) with one PR per repo. After each wave, `conformance-score.mjs` must show the score went up and nothing else moved. Lowest risk first:

1. `template-sync` waves for 3.1–3.5, then 3.9.
2. README: regenerate the Scripts table; unify Quick Start (Node 26, then `npm install` / `npm run icons` / `npm start`, with sim-specific lines after); add the live-demo link and `public/screenshots/wide.png` to active public sims.
3. Remove the 21 empty or title-only preference registrations, after 3.6. Keep MercuryElongations' query parameters and the explanatory text in RootFinding and Stereochemistry. Remove the 57 empty credit blocks.
4. AGENTS.md:
   - add missing core sections in 5 sims: GravitationalLensing, GravitationalWaves, LockInAmplifier, SeismologyLab, Stereochemistry;
   - replace the 27 stub Testing sections with a generated test table;
   - replace the 17 boilerplate Accessibility paragraphs with real content;
   - move unread carve-outs to `## Design decisions`.
5. Descriptions: make the catalog `shortDescription` canonical, and generate `package.json.description` from it (90 active mismatches). GitHub is already in sync.
6. Titles: make the catalog `displayName` canonical for the README H1 and `sim.config.title`. Twelve fields disagree across seven repos. LadyBug, QuantumPotential, RadioWaves and Precession need a human yes or no.
7. Tests:
   - add local model tests to CentripetalMotion and HarmonicMotion;
   - move the common `TimeModel` contract into a shared helper (only 5 of the 34 suites are identical; keep variant assertions);
   - review the 36 default-only `ProfileColorProperty` sites visually.

These need human input. They are scheduled but not automated: `shortName` ≤ 12 characters for 60 sims, 45 placeholder app icons, and `## References` in `doc/model.md` for 65 sims.

## 7. Phase 4: enforce (weeks 4–8)

### 7.1 Required checks
- Add a `rulesets` block to `config/github-repo-baseline.json`, removing branch protection from `outOfScope`. `sync-github-settings.sh` upserts it by ID where a ruleset already exists and skips private repos it can't protect.
- Required status checks use the verified names `ci / build` and `compliance / check-single`. Keep destructive-operation protection (deletion, force-push) in a separate rule from the status-check rule.
- Bypass goes to the repository *admin* role and a dedicated GitHub App used by fleet automation. A personal access token is a credential, not a ruleset actor, so exempting its owner would exempt all of that person's pushes.
- Verify on one public sim PR before rolling out fleet-wide.
- Drop `continue-on-error` from template drift only after §4.1–4.4 are in place and two `approvedRevision` sync windows have closed clean.

### 7.2 Everything that pushes to main goes through a PR
- `create-sim.sh` currently pushes a pristine template, applies settings, and then pushes the scaffold to HEAD even with `--pr`. Change it to push the validated scaffold as the initial commit (or open a bootstrap PR), and stage the new baseline row explicitly.
- Template release (`package.json` `release` script): replace the unchecked version-commit push with a version PR, and tag the merged commit.
- Verify both paths without using a bypass.

### 7.3 Ratchet
- `Baton/structure/conformance-baseline.json` holds each sim's approved set of finding IDs and carve-out tokens.
- `check-single` fails when the PR's findings are not a subset of both the baseline and the base branch's findings. Swapping one finding for another is a regression.
- A weekly Baton PR shrinks the baseline to the current sets. Growing a sim's allowance is a reviewed Baton PR.
- Baton policy and baseline edits go through an always-reported required check; `baton-selfcheck.yml` is path-filtered and can't be required as is.
- A probe moves from `warn` to `fail` when 100% of active sims pass it.

### 7.4 Carve-out discipline
- Grammar: ``- `token`: reason. (review: 2027-06, ref: #123)``. `list-carve-outs.mjs --check` fails on a missing reason or review date and warns when a date has passed. Seed review dates for the existing 65 bullets before enforcing. Fix the parser so an issue reference isn't read as "temporary", and so it doesn't truncate text.
- `list-carve-outs.mjs --unread` automates the remove-and-rerun audit from `doc/archive/carve-out-audit-2026-12.md`. It removes one bullet at a time in an isolated copy and compares substantive findings from all five readers, ignoring inventory counts.
- Whole-file approvals become narrow: a carve-out names the specific deviation (path, key or value), so unrelated edits to that file are still checked.
- Promotion rule: a token with the same rationale in 5 or more sims is a template gap. The weekly report lists these under "Promote?".

### 7.5 Lifecycle gates
- **Creation:** a new sim must reach **L2** before its first PR merges. L3 is for completed sims. The scaffolder deletes the clock test, writes AGENTS.md without Accessibility or Testing, and the template itself fails `--strict` on basic-only keyboard help. Raise the creation target to L3 only after the scaffolder writes compliant docs, credits and an executable model test, verified on fresh single-screen and multi-screen forks. `create-sim.sh` passes a provisional catalog row to the checks, since today it validates before the row exists.
- **Template change:** the template's CI runs `--coverage`. Its PR template asks which ownership class each file belongs to, which probes change, and whether sync needs a migration.
- **Draft to active:** validate locally against the candidate catalog row, flip the repo's visibility, then check the public SHA against the proposed row before the catalog PR merges. Keep private details and privileged tokens out of public PR jobs.
- **Stale clones:** local `fleet-exec.sh` runs and `check-template-drift.sh` refuse a target or template that is behind its live remote tip, unless given `--allow-stale` or a pinned candidate. Hosted `fleet-exec.sh` already clones fresh.

### 7.6 Agent guidance
- Add a skill, `Baton/skills/scenerystack-conformance/SKILL.md`. Its procedure:
  1. pull and score;
  2. fix compliance, then drift (`--fix`), then fail probes, then warn probes, then carve-outs;
  3. re-score and open a PR.
  It also explains when to propose a template change instead of adding a carve-out.
- Add a Conformance section to the org PR template (`.github/.github/PULL_REQUEST_TEMPLATE.md`): checks run, carve-outs added with review dates, template-owned files touched, level before and after.
- The template's session-start hook prints the template stamp, the approved revision and the cached level, all from local data.
- `check-skills.sh` resolves each path and npm script a skill cites in the repo that owns it. Some skills cite Baton scripts on purpose.

## 8. Deliberately not standardized

The surveys judged these variations justified, so no check should flatten them:

- domain colour palettes and extra Colors exports;
- Constants export style and nested `*Constants.ts` files;
- screen folder naming (`intro/` and `foo-screen/` are both allowed);
- ControlOptions and Panel geometry values;
- test directory layout, file naming and per-sim test counts (use the model-import floor, not quotas);
- extra dependencies and scripts already covered by `fleetExtensions` or carve-outs;
- `webgl`, audio and voicing flags;
- scientific-ID locale keys;
- the Keystone video sims' shared layout;
- release `version` values.

## 9. Ongoing cadence

| When | What | Output |
|---|---|---|
| Every sim PR | T0 checks (required) and the T1 ratchet, against the approved template revision | blocked or green |
| Every template PR | `--coverage`, template tests, the ownership question in its PR template | classified files, sync plan |
| Advancing `approvedRevision` (Baton PR) | `template-sync` wave, stamps advance on clean re-check | sync PRs, sync window closes |
| Weekly (Monday) | full audit and `fleet-health` as JSON; metadata and settings check modes; carve-out `--unread` and expiry; a PR shrinking the baseline | per-sim issues, scorecard, "Promote?" list |
| Monthly | review "Promote?" and expired carve-outs; pick the next probe to raise from `warn` to `fail` | template PRs, probe promotions |
| Draft to active | local validation, then a public-SHA check before the catalog merge | catalog PR passes or not |

## 10. How the helpers execute it

Execution keeps the Codex/Claude split, and every change gets a review from the other provider.

- **Baton tooling (Phases 1, 2, 4):** one implementation agent per script change, in its own Baton worktree. Each lands with tests covering the review's failure cases: template self-gating, swallowed exit codes, the stamp validator, silent skips, public/draft filtering. A reviewer from the other provider checks it before merge.
- **Template (Phase 3 promotions):** one agent per promotion, in a template worktree. Verify with a throwaway `create-sim.sh` fork plus `--template <candidate>` against disposable clones of the three representative sims.
- **Fleet waves (Phases 0, 3):** run `fleet-exec.sh` as a dry run first. For edits a codemod can't express, assign batches of about 10 sims per delegate in isolated worktrees, with one PR per sim and the scorecard change attached. Group batches by current content similarity; template generation is known for only 66 sims.
- **Verification:** first commit the survey collectors and baseline inputs to Baton under `scripts/surveys/`; today they live in temporary scratch folders. After every wave, re-run them and compare against this baseline.

## 11. Decisions assumed (review these)

1. **Direct pushes to `main`:** required status checks with admin-role and fleet-App bypass, rather than mandatory PRs. Agents always use PRs. Switching to "PR required" is a one-line ruleset change once §7.2 lands.
2. **Drafts:** audited locally, plus a check at promotion. No hosted weekly draft audit, because Baton is public.
3. **`init.ts`:** a structural probe with an allowed list of extra flags, not `exact`, because 10 sims legitimately add audio or voicing flags.
4. **Scorecard:** public on Baton Pages, active sims only.
5. **Canonical sources:** catalog `shortDescription` for descriptions, catalog `displayName` for titles.
6. **Creation target:** L2 now, L3 after the scaffolder is fixed.
