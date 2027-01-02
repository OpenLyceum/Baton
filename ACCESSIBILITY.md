# OpenLyceum Accessibility Convention

This document defines the **single, shared accessibility pattern** every OpenLyceum
SceneryStack simulation must follow, so that all sims behave the same way internally and
present the same experience to assistive-technology users. It is built on SceneryStack's
accessibility toolkit — see https://scenerystack.org/accessibility/a11y_guides.

The canonical reference implementation lives in **`SceneryStackTemplate`**. When in doubt,
copy from the template. New sims are forked from it and therefore start accessible by
default.

> **Scope:** every active SceneryStack TypeScript simulation in
> [`structure/repos.json`](structure/repos.json) (`isSimulation` + `framework: SceneryStack`)
> plus `SceneryStackTemplate`. As of 2027-01-01 that is **102** active sims including ACPhasor, CirculationLab, ContourExplorer, DoubleIntegralBuilder,
> HabitableZones, LimitExplorer, OpticalIllusions, OpticsLab, QubitSketch, TrackLab, Zenith.
> Draft/private catalog sims are out of scope for hosted fleet jobs until promoted to `active`.
>
> **Fleet status:** structural Layer 1–2 coverage and Layer-3 keyboard drag for play-area
> objects are expected on every active sim. Automation covers only part of this: the weekly
> compliance audit checks that screen-summary and keyboard-help content exist and that every
> `Screen` wires its keyboard help itself, and the fuzz
> smoke's keyboard run (`?fuzzBoard`) drives the parallel DOM; everything else is a manual
> PDOM/keyboard review. Layer-3 keyboard drag is
> required for **play-area objects and
> primary secondary controls** (`RichDragListener` / `KeyboardDragListener` /
> `KeyboardListener`). Pointer-only **chrome** (palette drag previews, axis-resize handles,
> video scrubbers, decorative hit-targets) may stay mouse/touch-only when an equivalent
> keyboard path already exists elsewhere (sliders, toolbar pan, hotkeys).

## Feature flags (the same in every sim)

The accessibility features a sim offers are switched on in two files that must agree:
`src/init.ts` (the SceneryStack `init()` call, which sets `phet.chipper.simFeatures`) and the
`PreferencesModel` in `src/main.ts` (which builds the Preferences dialog). The compliance check
enforces this table.

| Feature | `src/init.ts` | `src/main.ts` `PreferencesModel` | Standard |
|---|---|---|---|
| Interactive description (PDOM, screen readers) | leave unset (defaults to `true`) | — | **required on** |
| Interactive highlights (mouse/touch hover outlines, toggle in Preferences → Visual) | leave unset (defaults to `true`) | `visualOptions.supportsInteractiveHighlights: true` | **required on** |
| Projector mode (high-contrast light profile) | `colorProfiles: ["default", "projector"]` | `visualOptions.supportsProjectorMode: true` | **required on** |
| Pan and zoom | leave unset (defaults to `true`) | — | **required on** |
| Sound | `supportsSound: true` | `audioOptions.supportsSound: true` | opt-in; both or neither |
| Voicing (text-to-speech) | `supportsVoicing: true` | `audioOptions.supportsVoicing: true` | opt-in; both or neither |
| Core Voicing | — | — | **never** (PhET-internal; asserts against `supportsVoicing`) |
| Gesture control | — | `inputOptions.supportsGestureControl: true` | opt-in |

Rules:

- **Never set a required feature to `false`**, in either file or through a computed value. The
  framework defaults are the standard, so `init.ts` does not repeat them.
- Keyboard **focus** highlights are always on and are not a flag. `supportsInteractiveHighlights`
  only controls the extra highlights that follow the mouse or a finger.
- Sound and Voicing are each enabled in **both** files or in neither. `init.ts` turns the feature
  on for the runtime; `main.ts` adds its Preferences → Audio controls. One without the other
  leaves a dead toggle or an unreachable feature.
- Voicing is optional while the fleet completes the three required layers below. A sim that opts
  in (MazeGame, OscillationsAndChaos, Resonance and WaveComposer as of 2026-12-20) still needs
  those layers in full, plus the [Voicing rules](#voicing-opt-in).
- Sim-specific controls go in a single `<Prefix>PreferencesNode` under `customPreferences` on the
  tab they belong to (usually `simulationOptions`), not in new feature flags.

Reference: `SceneryStackTemplate/src/init.ts` and `SceneryStackTemplate/src/main.ts`.

### Embedded projector mode

After the iframe loads, its direct parent can send
`{ type: "openlyceum:setColorProfile", profile: "projector" }` to the
simulation origin with `postMessage`. Send `"default"` for dark mode.
The template's `src/embeddedTheme.ts` accepts `https://quadriviumpress.com`, the
QuadriviumPress and OpenLyceum GitHub Pages origins, and local loopback previews. It changes the same property
as Preferences → Visual without navigating or resetting the simulation.
Standalone windows ignore messages.

From Baton, run `node scripts/check-embedded-theme.mjs RelativisticDynamics`
after building the simulation. The check accepts multiple repository names.

## The three required layers (this phase)

Voicing / sonification is optional for now (see [Feature flags](#feature-flags-the-same-in-every-sim)). Every sim must implement these three:

### 1. PDOM names & help text

Every **interactive** node (button, slider, combo box, checkbox, draggable object) has an
`accessibleName`, and every **non-obvious control** carries an `accessibleHelpText`
explaining what it controls or how to use it. Strings come from `StringManager` (never
hard-coded English). Reuse a control's existing visible label string for its `accessibleName`
where one exists.

```ts
new SomeButton( {
  accessibleName: a11y.controls.startNameStringProperty,
  accessibleHelpText: a11y.controls.startHelpTextStringProperty,
} );
```

### 2. Screen summary & context responses

Each `ScreenView` registers a `*ScreenSummaryContent` (extends `ScreenSummaryContent`,
`scenerystack/sim`) via the `screenSummaryContent` option in its `super(...)` call. It
supplies four regions:

- `playAreaContent` — what the play area contains
- `controlAreaContent` — what the controls do
- `currentDetailsContent` — a **live** `DerivedProperty` over model state
- `interactionHintContent` — how to get started

Reference: `SceneryStackTemplate/src/sim-screen/view/SimScreenSummaryContent.ts` (static
details) and `LunarLander/src/lunar-lander/view/LunarLanderScreenSummaryContent.ts` (live
details derived from model Properties).

In addition to `currentDetailsContent`, every sim must announce **at least one accessible
context response** describing the outcome of its main interaction — via
`addAccessibleContextResponse` / `addAccessibleResponse`, declarative
`accessibleContextResponse*` component options, or `pdomCreateContextResponseAlert` on
sliders. Good fleet references: `FourierOptics`, `MazeGame`, and `BasicCoordinatesAndSeasons`.

### 3. Keyboard navigation & help

- Each `ScreenView` establishes an explicit traversal order, interactive nodes in order
  with Reset All last. **`ScreenView` throws if you set `pdomOrder` on itself.** Use either:
  (a) a lightweight wrapper `Node` child whose `pdomOrder` "borrows" the interactive nodes
  (`this.addChild( new Node( { pdomOrder: [ … ] } ) )`, as in the template, TheRamp, TrackLab); or
  (b) the protected `pdomPlayAreaNode` / `pdomControlAreaNode` — add interactive nodes to them
  directly (the PhET-idiomatic structure, as in OscillationsAndChaos). Pick one per sim.
- Every draggable object is operable from the keyboard via `KeyboardDragListener`
  (or `KeyboardListener` for discrete controls).
- Tab to each custom control and move it with the keyboard. For a small or nonrectangular
  target, set `focusHighlight` in local coordinates, for example `Shape.circle(0, 0, radius + 5)`
  for a centered disk. Translation and rotation carry the outline with the node. Update the
  shape when its local geometry changes. Check that the ring stays visible in both color
  profiles. A mouse or touch area alone does not set the keyboard outline.
- The compliance check warns about directly constructed focusable circles, lines and paths
  without an explicit highlight. Review these manually. It cannot check visual contrast,
  infer geometry inside composite nodes or verify that a custom outline tracks a moving target.
- Each screen provides a `*KeyboardHelpContent` (extends `TwoColumnKeyboardHelpContent`)
  wired through `createKeyboardHelpNode` in the `Screen`, starting from a
  `BasicActionsKeyboardHelpSection` plus sim-specific sections. Every `Screen` subclass
  writes `createKeyboardHelpNode: () => new <Name>KeyboardHelpContent(…)` itself, never in a
  shared screen factory, `main.ts` or `init.ts`; compliance fails otherwise. A class may extend
  a shared base (a sim's `common/view` class or Keystone's `VideoAnalysisKeyboardHelpContent`).

## Voicing (opt-in)

Voicing speaks through its own queue, separate from the PDOM. SceneryStack's sun controls
already speak their `accessibleName` and `accessibleContextResponse*` on user input, and Joist
supplies the Voicing toolbar and the **Sim Voicing Options** (Object Details, Surrounding Context
Changes, Helpful Hints). Everything else is the sim's job. A sim that opts in:

1. Never uses `voicingUtteranceQueue`. It speaks through a node that composes `Voicing`
   (`voicingSpeakObjectResponse` / `ContextResponse` / `HintResponse`), so the Sim Voicing Options
   and node visibility apply.
2. Sends each sim-level event (collision, preset, reset, mode change) to both channels from one
   helper: `addAccessible*Response` for the PDOM, `voicingSpeak*Response` for Voicing.
   `addAccessible*Response` and slider `pdomCreateContextResponseAlert` alone are silent in Voicing.
3. Adds no speech `lazyLink` beside a sun control's `accessibleContextResponse*` (it doubles the
   speech and fires on programmatic changes) and no `voicingNameResponse` that repeats
   `accessibleName`.
4. Composes `Voicing` on every custom focusable node, with
   `accessibleNameBehavior: Voicing.BASIC_ACCESSIBLE_NAME_BEHAVIOR` and a `voicingHintResponse`.
5. Adds no Voicing toggles under `audioOptions.customPreferences` and no `a11y.<screen>.voicing`
   string group.

A sim that does not opt in uses no Voicing API. Patterns and examples:
[`scenerystack-voicing`](skills/scenerystack-voicing/SKILL.md). The `voicing-*` skill probes
check these rules (see [Verification](#verification)).

## Required file & string structure (mirror the template)

```
src/
  i18n/
    StringManager.ts          → getA11yStrings() (whole tree) + get<Screen>A11yStrings()
    strings_en.json           → add an "a11y" group (see below)
    strings_fr.json           → same keys, translated  (build fails otherwise)
    strings_es.json           → same keys, translated
  <screen>/view/
    <Sim>ScreenView.ts        → screenSummaryContent + pdomOrder + accessibleName on controls
    <Sim>ScreenSummaryContent.ts
    <Sim>KeyboardHelpContent.ts
```

The `a11y` string group, at minimum — one group per screen, keyed like `"screens"`
(here a single screen `intro`), with shared text in `"common"` if needed:

```json
"a11y": {
  "intro": {
    "screenSummary": {
      "playArea": "...",
      "controlArea": "...",
      "interactionHint": "..."
    },
    "currentDetails": "...",
    "controls": { "<name>Name": "...", "<name>HelpText": "..." }
  }
}
```

A screen reads its own group: `StringManager.getInstance().getIntroA11yStrings()`
(`= stringProperties.a11y.intro`). Full JSON and getter layout: [CONVENTIONS.md §4](CONVENTIONS.md#4-internationalization).

The compile-time `satisfies` parity checks in `StringManager.ts` guarantee no locale is
missing an `a11y` key — a missing translation is a **build error**, not a silent gap.

## Per-sim checklist (PR sign-off gate)

Copy this into each sim's accessibility PR and tick every box:

- [ ] Feature flags match the [table](#feature-flags-the-same-in-every-sim); the compliance check passes.
- [ ] `a11y` string group added to `StringManager` and **all** locale JSON files; build is green.
- [ ] Every interactive node has an `accessibleName`, and every non-obvious control has an `accessibleHelpText`.
- [ ] A `*ScreenSummaryContent` exists for each screen and is registered via `screenSummaryContent`.
- [ ] `currentDetailsContent` is a live `DerivedProperty` over model state (not static) where the sim has state.
- [ ] At least one accessible context response announces the outcome of the sim's main interaction (`addAccessibleContextResponse`, `addAccessibleResponse`, `accessibleContextResponse*`, or `pdomCreateContextResponseAlert`).
- [ ] Each `ScreenView` sets an explicit `pdomOrder`.
- [ ] Every draggable object has a `KeyboardDragListener`/`KeyboardListener`.
- [ ] `*KeyboardHelpContent` reflects the sim's actual interactions.
- [ ] Manual check: screen summary reads, all controls are named, Tab order matches `pdomOrder`, `?` dialog is correct.
- [ ] Voicing sims only: the [Voicing rules](#voicing-opt-in) hold; with Voicing on in English, each sim-level event is spoken once and each Sim Voicing Option silences its category.

## New-sim traps (from fleet remediation)

These are the structural misses the fleet audit keeps catching. Before releasing a new
sim (or after `create-sim` / template fork), clear them:

| Trap | Why it happens | What “done” looks like |
|---|---|---|
| Keyboard-help **stub** | Template ships `BasicActions` only | Slider / time / combo / move sections, or `fromHotkeyData` / `create*KeyboardHelpSection` for real interactions |
| Flat or nested a11y keys | Strings stuffed under `solver.a11y*` or `resonance.a11y` | Top-level `"a11y"` nested per screen (`a11y.<screenKey>.screenSummary`), `getA11yStrings()` + `get<Screen>A11yStrings()` |
| Pointer `DragListener` only | Grip/orbit chrome without documenting the keyboard path | `RichDragListener` / `KeyboardDragListener` / `AccessibleSlider`, **or** a `pointer-only` comment naming the slider/hotkey that owns arrows |
| Inline-only screen summary | `new ScreenSummaryContent({…})` inside LabView | Prefer a dedicated `*ScreenSummaryContent.ts` (compliance allows inline; template pattern does not) |

Live open/closed inventory: [`doc/a11y-fleet-status.md`](doc/a11y-fleet-status.md)
(refresh with `npm run a11y:status` from Baton). Auditor: `scripts/add-a11y.mjs`.

## Verification

- **Fleet audit:** From Baton, `npm run a11y:audit -- <Sim>` (or `npm run a11y:status` to
  refresh the fleet status doc). Exit non-zero while structural gaps remain.
- **Skill conformance:** From Baton, `node scripts/check-skill-conformance.mjs <Sim>` checks
  the minimum description bar (`accessible-context-response` and `accessible-help-text`,
  currently `warn` probes while the fleet catches up, to ratchet to `fail` once the fleet
  passes) alongside `keyboard-help-dialog`, `keyboard-help-sections`, and `drag-listener`.
  The `voicing-*` probes cover the [Voicing rules](#voicing-opt-in): `voicing-raw-queue`,
  `voicing-dead-code` and `voicing-audio-preferences` are exact and `fail`; `voicing-silent-alerts` and
  `voicing-unvoiced-focusable` are per-file heuristics and stay `warn`.
- **Build / parity:** `npm run check` (or `tsc --noEmit`) — fails if any locale lacks an `a11y` key.
- **Manual PDOM** — From Baton, run `npm run a11y -- StandingWaves` with the target repo name
  and open the printed URL. Check the summary and control names in Formatted view, then use
  Development view to follow keyboard focus. See the [viewer guide](tools/a11y-view/README.md).
- **Keyboard:** Tab through all controls, arrow-drag draggable objects, open the `?` help dialog.
- **Consistency:** a sim's `*ScreenSummaryContent` / `*KeyboardHelpContent` should be
  structurally identical to the template's — that structural sameness *is* the synchronicity goal.
