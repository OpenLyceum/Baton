# Fleet conformance

The conformance scorecard measures how far each simulation is from the shared shape. It
implements Phase 2 of [standardization/PLAN.md](standardization/PLAN.md) (§5). It reports
only. Nothing here blocks a merge until Phase 4 turns selected probes into required checks.

Run from Baton with Node 26 after `npm ci`. The shaped probes need the pinned
`typescript` parser.

```sh
node scripts/conformance-score.mjs ACPhasor Zenith        # markdown table for two sims
node scripts/conformance-score.mjs --all                  # every local active sim
node scripts/conformance-score.mjs --all --status draft   # drafts, scored locally only
node scripts/conformance-score.mjs --dir ../Lasers --name Lasers --json
```

## Levels

| Level | Meaning |
|---|---|
| L0 | `check-repo-compliance.sh` fails |
| L1 | compliance passes |
| L2 | L1, drift-clean against the approved template revision, and no `fail`-level probe gaps |
| L3 | L2, no warn findings or unknown probes, no expired or unread carve-outs, no memory-leak inventory gaps, and `package.json` `openlyceum.template` equals the current stamp |
| unknown | a source needed to decide the level did not run, or its data is missing or stale |

Missing data is never green. If drift or skill conformance cannot run and nothing else
settles L1, the level is `unknown`. Planned GitHub metadata or settings changes are warn
findings, so they block L3.

A carve-out is *expired* once its `(review: YYYY-MM)` month has passed. It is *unread*
when the bullet names no backticked token, because then no checker can match it. Phase 4's
carve-out grammar (§7.4) will tighten this.

## Finding IDs

Every checker's `--json` output carries findings shaped like this:

```json
{ "id": "skill/docs-readme:ACPhasor:license-section-disagrees-…", "source": "skill",
  "probe": "skill/docs-readme", "level": "warn", "path": "README.md", "detail": "…" }
```

An ID is `<source>/<probe>:<sim>:<token>`. The token names the offending file, key, or
message. It is lower-cased, with each digit run folded to `n` and every other
non-alphanumeric run turned into `-`. Tokens longer than 96 characters are cut and given an
8-character SHA-1 suffix. A ratchet can therefore compare sets of IDs instead of counts.
[`scripts/lib/findings.mjs`](../scripts/lib/findings.mjs) and the Python inside
`check-repo-compliance.sh` implement the same rule, and `tests/conformance.test.mjs` keeps
them in step.

| Source | Checker | Probe names |
|---|---|---|
| `compliance` | `check-repo-compliance.sh --json` | `org-defaults`, `readme-outline`, `ci-workflow`, … (the `PROBE=` markers in the script) |
| `drift` | `check-template-drift.mjs --json` | the drift issue kind (`differs`, `missing`, `lockfile`, …) |
| `skill` | `check-skill-conformance.mjs --json` | the probe id, including the shaped probes below |
| `carve-out` | `list-carve-outs.mjs --json` | `bullet`, one ID per backticked token |
| `github` | `sync-github-{metadata,settings}.sh --check`, parsed by the report | `metadata`, `settings` |

## Shaped probes

These probes live in [`scripts/lib/shaped-probes.mjs`](../scripts/lib/shaped-probes.mjs)
and run inside `check-skill-conformance.mjs`. Every one starts at `warn`. A probe is
promoted to `fail` only once every active sim passes it. Wiring probes resolve screen
options through superclasses, factories, helper functions, and spreads using
[`scripts/lib/ts-shell.mjs`](../scripts/lib/ts-shell.mjs) and the pinned TypeScript 7.1
parser. Each run shares one `typescript/sync` client and uses `typescript/ast` to
inspect syntax without building a type-checked program. Run `npm ci` in Baton to
install the parser and its platform binary. A missing TypeScript package yields
`unknown`, which blocks L3. A broken native installation fails the check.

| Probe | Checks |
|---|---|
| `shell-main` | `./brand.js` first; `onReadyToLaunch`; projector mode, interactive highlights, and dynamic locale in `PreferencesModel`; every screen gets a `getScreenNames()` name, a tandem, and a background colour; audio flags agree with `init.ts` |
| `shell-init` | template `init({…})` values; extra flags only from `supportsSound`, `supportsVoicing`, `supportsInteractiveDescription` |
| `shell-i18n` | locale sets agree across `strings_*.json`, `StringManager` imports and map, and `availableLocales`; complete `a11y.<screen>.screenSummary` (a common fallback is allowed); no non-standard `a11y` siblings; no `a11y.<screen>.voicing` group |
| `shell-preferences` | no empty or title-only preferences panel; the model exports, registers, and has `reset()` |
| `shell-screens` | every screen wires `createKeyboardHelpNode` and a screen summary, and its definition uses `optionize` or `combineOptions` |
| `catalog-screens` | `main.ts` screens match catalog `screens[].id`; skipped when screens are built dynamically |
| `sim-config` | `title` equals catalog `displayName`; `shortName` is at most 12 characters; a non-empty `connectSrc` or `allowPermissions` needs a carve-out token |
| `docs-readme` | H1 equals `displayName`; the Scripts table matches `package.json` both ways; License agrees with `package.json`; live-demo link for active public sims; Quick Start names Node 26 |
| `docs-agents` | core sections Project → Key files → Accessibility → Compliance carve-outs → Testing, in order; flags the boilerplate Testing and Accessibility stubs |
| `docs-credits` | no `SceneryStackTemplate` H1 or "Reusable … template"; an upstream credit for non-original lineage |
| `test-floor` | an executable non-template unit test importing a local `model/` module; browser specs only with `test:browser`; soak screens equal `main.ts` screens |

Each probe has a passing fixture and a negative fixture per rule in
`tests/conformance.test.mjs`.

## Data path

```mermaid
flowchart LR
  A[Shared compliance check<br/>weekly audit matrix] -- conformance-json-* --> R
  G[github-config job<br/>metadata + settings --check] -- conformance-github-config --> R
  H[Fleet Health matrix] -- health-json-* --> R
  R[Conformance Report<br/>trusted, Baton code only] --> I[conformance: Sim issues<br/>+ weekly summary issue]
  R -- conformance-report artifact --> P[pages.yml<br/>docs/conformance.html]
```

- The audit and health jobs run sim code with read-only tokens. They only upload JSON,
  and each record carries the audited commit SHA and a `generatedAt` time.
- [`conformance-report.yml`](../.github/workflows/conformance-report.yml) runs on
  `workflow_run` after either workflow finishes on `main` from a schedule or dispatch. It
  takes the latest such run of each, merges them with
  [`scripts/conformance-report.mjs`](../scripts/conformance-report.mjs), and treats records
  older than 8 days as `unknown`. It then reconciles issues with
  [`scripts/sync-conformance-issues.sh`](../scripts/sync-conformance-issues.sh) and
  dispatches `pages.yml`. Its token has `issues: write` and `actions: write` (to read the
  artifacts and dispatch Pages). It needs no `contents: write`, because the scorecard
  travels as an artifact rather than a commit.
- `pages.yml` copies `conformance.html` from the newest successful report artifact. When
  there is none, it renders a placeholder that shows every sim as unknown.

## Issues

- **`conformance: <Sim>`** (label `fleet-conformance`) opens when the sim is L0 or L1 or
  fleet health fails. Each report updates its body. It closes automatically only when the
  sim is L2 or better **and** fleet health passes. Unknown data leaves the issue alone.
- **Fleet conformance summary** (label `fleet-conformance-summary`) is one rolling issue
  whose body is rewritten with the level and health table every run.

Preview the issue changes locally without writing anything:

```sh
node scripts/conformance-report.mjs --scores /tmp/scores --health /tmp/health --github /tmp/gh --out /tmp/report
scripts/sync-conformance-issues.sh /tmp/report            # dry run; --apply writes
```

## Scope

The public report covers `active`, non-private sims only. Drafts and private repos are
scored locally (`--all --status draft`) and are never posted from public Baton.
