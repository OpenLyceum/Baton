# Fleet accessibility status

Living inventory of structural a11y gaps across OpenLyceum SceneryStack sims.
Convention: [`ACCESSIBILITY.md`](../ACCESSIBILITY.md). Auditor: [`scripts/add-a11y.mjs`](../scripts/add-a11y.mjs).

Refresh the live sections anytime:

```bash
cd Baton && npm run a11y:status
# or: node scripts/add-a11y.mjs --write-status
```

Also writes `doc/a11y-fleet-status.json` (machine-readable; same snapshot).

## Gap taxonomy (what new sims must not ship)

| Id | Meaning | Fix pattern |
|---|---|---|
| `missing-a11y-strings` | No a11y strings | Add top-level `"a11y"` in every `strings_*.json` (template shape) |
| `a11y-strings-nested-or-flat` | a11y text not under top-level `a11y` | Move keys; keep en/es/fr parity; update StringManager |
| `a11y-missing-screenSummary-keys` | `a11y` lacks screenSummary/playArea | Add `a11y.screenSummary.{playArea,controlArea,interactionHint}` |
| `no-a11y-StringManager-getter` | No `getA11yStrings` / `*A11yStrings` | Expose `stringProperties.a11y` via a getter |
| `no-screen-summary` | Summary unwired | Add `*ScreenSummaryContent.ts` + `screenSummaryContent` option |
| `no-KeyboardHelpContent` | No `?` dialog content | Add `*KeyboardHelpContent.ts` + `createKeyboardHelpNode` |
| `stub-keyboard-help` | Template BasicActions-only dialog | Add Slider/Time/Combo/Move sections or `fromHotkeyData` / `create*KeyboardHelpSection` |
| `pointer-drag-no-keyboard` | Pointer drag, no keyboard path documented | Prefer `RichDragListener` / `KeyboardDragListener`, or `AccessibleSlider`, or a **pointer-only** comment naming the slider/hotkey path |

New sims forked from `SceneryStackTemplate` start with the right files — replace the keyboard-help **stub** and fill real `a11y` copy before release. Run `npm run a11y:audit -- <Sim>` from Baton before the a11y PR.

<!-- BEGIN GENERATED: add-a11y.mjs --write-status -->

_Last refreshed 2026-12-15 by `node scripts/add-a11y.mjs --write-status`._

Audited **99** local sims · **0** with gaps · **3** notes-only.

### Gap counts

_None._

### Open gaps (by sim)

_None — fleet clear on structural probes._

### Soft notes (not gaps)

These pass compliance but diverge from the preferred template shape — watch when touching the sim or forking a new one from it.

- **ElectronConfiguration** — screen summary wired inline (ok for compliance; template prefers *ScreenSummaryContent.ts)
- **LinearTransformations** — screen summary wired inline (ok for compliance; template prefers *ScreenSummaryContent.ts)
- **OscillationsAndChaos** — screenSummary strings live outside the "a11y" group (wired; prefer a11y.screenSummary)

<!-- END GENERATED: add-a11y.mjs --write-status -->

## Remediation log

Hand-maintained. Newest first. Do not put this inside the generated markers above.

### 2026-12-14 — structural sweep (Cursor + Codex + Claude)

| Sim | Change |
|---|---|
| CirculationLab | `pointer-only` comment on Stokes view-orbit `DragListener` (slider owns keys) |
| ContourExplorer | `pointer-only` on Explore direction grip + Surface orbit drag |
| LinearTransformations | `pointer-only` on Eigen direction grip |
| ElectronConfiguration | Restructured `a11y` → `screenSummary` + `currentDetails`; added `getA11yStrings()` |
| ParticleZoo | Hadron Builder keyboard help: palette Enter/Space section (was BasicActions stub) |
| Resonance | _(Codex)_ normalize nested `resonance.a11y` → top-level `a11y` |
| RootFinding | _(Codex)_ promote flat `a11yControls`/`a11yHint` → top-level `a11y` + `getA11yStrings()` |
| SpectroscopyLab / TransitHunter / VernierScales | _(Codex)_ replace remaining keyboard-help stubs |
| DoubleIntegralBuilder / Lasers / LimitExplorer / MeanValueTheorem / QuantumPotential | _(Claude)_ extract dedicated `*ScreenSummaryContent.ts` where summaries were inline |

Tooling added: `scripts/add-a11y.mjs`, `npm run a11y:audit` / `a11y:apply` / `a11y:status`.

### 2026-12-14 — slow 10h fleet loop (rate-limit paced)

Dispatcher: `scripts/a11y-fleet-loop.mjs` (`npm run a11y:loop:init` / `a11y:loop` / `a11y:loop:status`).

Pace (deliberately slow to avoid Claude/Codex rate limits):

- **One agent at a time** (Codex ↔ Claude alternate)
- **Batch size 2** sims per invocation
- **~20 minute cooldown** after each batch finishes before the next starts
- **10 hour** wall-clock deadline; queue is resume-safe in `doc/a11y-fleet-loop-state.json`

Priority order: soft-note / gap sims first, then remaining catalog sims alphabetically. At this pace expect on the order of ~40–60 sims in 10h; leftover stays queued for a later `--run`.

### 2026-12-15 — resume faster after 10h window

First window: **58/99** (Codex 30, Claude 28). Review: structural audit **0 gaps**; spot `npm run check` on CirculationLab / RelatedRates / OscillationsAndChaos green; ~20/58 trees have real diffs (ScreenSummary extractions, keyboard-help, pointer-only / graph gestures), ~38 already clean. Soft notes largely cleared.

Resumed with **batch 3**, **6 min cooldown**, still one agent at a time, new 8h deadline. State: `doc/a11y-fleet-loop-state.json`.

### 2026-12-15 — fleet loop complete

All **99** catalog sims processed. Agents: Codex 50, Claude 49.
Dispatcher exited on empty queue. Refresh: `npm run a11y:status`.
