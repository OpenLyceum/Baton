---
name: scenerystack-voicing
description: Use when a sim opts into Voicing (supportsVoicing) or speaks anything aloud — voicingSpeak*Response, Voicing/VoicingNode on custom focusable nodes, pairing PDOM alerts with speech, the built-in Sim Voicing Options. Never voicingUtteranceQueue.
---

# SceneryStack Voicing

Voicing is the sim speaking for itself through `SpeechSynthesis` (`scenerystack/scenery`). It sits beside the PDOM and does not replace it: a screen-reader user hears PDOM alerts, a Voicing user hears what Voicing nodes speak, and the two queues are separate. In SceneryStack 3 Joist supplies the Preferences > Audio > Voicing panel (English only), the Voicing toolbar, and the **Sim Voicing Options** checkboxes (Object Details, Surrounding Context Changes, Helpful Hints), which gate what `voicingSpeak*Response` says through `responseCollector`.

Voicing is opt-in in OpenLyceum ([ACCESSIBILITY.md](../../ACCESSIBILITY.md#voicing-opt-in)): `supportsVoicing: true` in both `src/init.ts` and `audioOptions` in `src/main.ts`, or in neither (see scenerystack-preferences).

## What already speaks

| Source | PDOM | Voicing |
|---|---|---|
| sun `Checkbox` `accessibleContextResponseChecked/Unchecked` | yes | yes, on user input |
| `ToggleSwitch` `accessibleContextResponseLeftValue/RightValue` | yes | yes, on user input |
| push buttons, `AccordionBox`, radio groups `accessibleContextResponse*` | yes | yes |
| `accessibleName` on sun controls | yes | becomes `voicingNameResponse` (`Voicing.BASIC_ACCESSIBLE_NAME_BEHAVIOR`) |
| `ScreenSummaryContent` play/control/details/hint | screen summary | toolbar Overview / Details / Hint |
| `addAccessibleResponse` / `addAccessibleContextResponse` / `addAccessibleHelpResponse` | yes | **no** |
| slider `pdomCreateContextResponseAlert` | yes | **no** (Voicing speaks `voicingObjectResponse` at drag end) |
| a plain `Node` with `tagName`, `focusable: true` | yes | **no** |

## Sim-level events: one place, both channels

Deliver a collision, preset, reset or mode change from one helper that reaches both queues. The speaking node must compose `Voicing` so the user's Sim Voicing Options apply:

```typescript
import { VoicingNode } from "scenerystack/scenery";
import { Utterance } from "scenerystack/utterance-queue";

const alertNode = new VoicingNode(); // child of the ScreenView
const presetResponse = a11y.presetAppliedStringProperty;
const pdomUtterance = new Utterance({ alert: presetResponse });
const voicingUtterance = new Utterance();

alertNode.addAccessibleContextResponse(pdomUtterance);
alertNode.voicingSpeakContextResponse({ contextResponse: presetResponse, utterance: voicingUtterance });
```

Use `voicingSpeakObjectResponse` for a value ("mass 2 kilograms"), `voicingSpeakContextResponse` for what changed around it, and `voicingSpeakHintResponse` (paired with `addAccessibleHelpResponse`) for how-to guidance. Reuse one `Utterance` per category and channel so rapid repeats replace each other; keep its `alertStableDelay` for slider-driven updates. Don't hand the same `Utterance` to both queues.

## Custom focusable nodes

```typescript
import { Node, Voicing } from "scenerystack/scenery";

export class BobNode extends Voicing(Node) {
  public constructor(options: BobNodeOptions) {
    super({
      tagName: "div",
      focusable: true,
      accessibleName: a11y.bobStringProperty,
      accessibleHelpText: a11y.bobHelpTextStringProperty,
      accessibleNameBehavior: Voicing.BASIC_ACCESSIBLE_NAME_BEHAVIOR, // name -> voicingNameResponse
      voicingHintResponse: a11y.bobHelpTextStringProperty,
      ...options,
    });
  }
}

// drag end (pointer and keyboard)
bobNode.voicingSpeakObjectResponse({ objectResponse: positionStringProperty });
```

For sliders, keep `voicingObjectResponse` in step with the `aria-valuetext` string so `voicingOnEndResponse` says the value when the drag ends.

## Rules

- Never import `voicingUtteranceQueue`. It skips `responseCollector` and node visibility, so speech ignores the user's Sim Voicing Options.
- Never add a `property.lazyLink` that speaks what a sun control's `accessibleContextResponse*` already speaks: it doubles the speech and also fires on programmatic changes.
- Pair every sim-level `addAccessible*Response` with a `voicingSpeak*Response` from the same helper.
- Compose `Voicing` on every custom focusable node, with `Voicing.BASIC_ACCESSIBLE_NAME_BEHAVIOR` instead of copying `accessibleName` into `voicingNameResponse`.
- No Voicing preference controls under `audioOptions.customPreferences`; Joist already provides them.
- Spoken screen-summary text lives under `a11y.<screen>.screenSummary`, never an `a11y.<screen>.voicing` group.
- A sim without `supportsVoicing: true` uses no Voicing API at all.

## Common mistakes

- `voicingUtteranceQueue.addToBack(alert)` in a describer → speaks even with Context Changes unchecked, and while the node is hidden.
- Checkbox with `accessibleContextResponseChecked` plus a `visibleProperty.lazyLink` that speaks "shown" → heard twice; heard again when Reset All changes it.
- `addAccessibleContextResponse` alone in a Voicing sim → screen readers hear the preset name, Voicing users hear nothing.
- `new Node({ tagName: "div", focusable: true })` for a draggable mass → silent on focus with Voicing on.
- A sim-specific "Announce parameter changes" checkbox → duplicates Object Details and drifts from it.

Verify in a browser with `?voicingAddObjectResponses&voicingAddContextResponses&voicingAddHintResponses` in English, then uncheck each Sim Voicing Option and confirm that category goes quiet. `node scripts/check-skill-conformance.mjs <Sim>` runs the `voicing-*` probes.

Related skills: scenerystack-accessibility, scenerystack-preferences, scenerystack-drag-listener, scenerystack-strings.
