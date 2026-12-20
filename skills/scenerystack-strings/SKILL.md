---
name: scenerystack-strings
description: Use whenever a view needs display text or you add/rename user-visible strings — StringManager, strings_*.json, LocalizedString, *StringProperty. Trigger on hardcoded UI text.
---

# SceneryStack Strings (StringManager)

**No user-visible text is ever hardcoded in a view.** Every label, button, title, and readout comes from a localized `StringProperty` exposed by the sim's `StringManager`. Strings live in `src/i18n/strings_<locale>.json`; the view consumes the `*StringProperty` so text updates live when the locale changes. The template's `no-hardcoded-text` Biome plugin flags display words passed as literals to `new Text` / `new RichText` in `src/`; symbols, units and formulas (`"pH"`, `"Hz"`, `"mc²"`) pass.

## The three pieces

1. **`src/i18n/strings_en.json`** (and one file per locale) — the source text, nested by category.
   Top-level order is fixed: `title`, `screens`, domain groups, `a11y`, `preferences`
   (see [CONVENTIONS.md §4](../../CONVENTIONS.md#4-internationalization)):

```json
{
  "title": "Doppler Effect",
  "screens": { "sim": "Doppler Effect" },
  "selectedObject": "Selected: {{object}}",
  "controls": {
    "values": "Values",
    "soundSpeed": "Speed of Sound"
  },
  "a11y": {
    "sim": {
      "screenSummary": { "playArea": "…", "controlArea": "…", "interactionHint": "…" },
      "controlPanel": "Sound controls",
      "controlPanelHelp": "Adjust the speed of sound."
    }
  },
  "preferences": { "title": "Simulation" }
}
```

Accessibility text is nested per screen: `a11y.<screenKey>` matches `screens.<screenKey>`;
text shared by several screens goes in `a11y.common`.

2. **`src/i18n/StringManager.ts`** — a singleton that turns the JSON into nested `StringProperty`s and exposes typed getters. Copy the template's file; its header, parity block and singleton are the fleet standard:

```typescript
import { LocalizedString } from "scenerystack/chipper";
import stringsEn from "./strings_en.json";
import stringsEs from "./strings_es.json";
import stringsFr from "./strings_fr.json";

// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsFr satisfies typeof stringsEn);
// … the same two-way pair for every locale (see scenerystack-i18n)

// nesting mirrors the JSON; each leaf becomes a <leaf>StringProperty.
const stringProperties = LocalizedString.getNestedStringProperties({
  en: stringsEn,
  fr: stringsFr,
  es: stringsEs,
});

export class StringManager {
  private static instance: StringManager | null = null;

  private constructor() {
    // Private — obtain via getInstance()
  }

  public static getInstance(): StringManager {
    if (StringManager.instance === null) {
      StringManager.instance = new StringManager();
    }
    return StringManager.instance;
  }

  public getTitleStringProperty() {
    return stringProperties.titleStringProperty;
  }

  public getScreenNames() {
    return { simStringProperty: stringProperties.screens.simStringProperty };
  }

  // one get<Group>Strings() per top-level domain group
  public getControlStrings() {
    return stringProperties.controls;
  }

  // the whole a11y tree (required), plus one getter per screen (see ACCESSIBILITY.md)
  public getA11yStrings() {
    return stringProperties.a11y;
  }

  public getSimA11yStrings() {
    return stringProperties.a11y.sim;
  }

  public getPreferences() {
    return stringProperties.preferences;
  }
}
```

`getNestedStringProperties` appends `StringProperty` to every leaf key: `controls.soundSpeed` → `stringProperties.controls.soundSpeedStringProperty`.

3. **The view** — pull strings from the manager and pass the `Property` straight to the node:

```typescript
const strings = StringManager.getInstance().getControlStrings();
const label = new Text(strings.soundSpeedStringProperty, { font, fill: SimColors.textColorProperty });
```

`Text`, `RichText`, button labels, and `accessibleName` all accept a `TReadOnlyProperty<string>`; they re-render when the locale changes. **Pass the Property, never `.value`.**

## Rules

- Add a key once in **every** `strings_*.json` file (see scenerystack-i18n for the locale-parity contract).
- Expose strings through getters named by the standard: `getTitleStringProperty`, `getScreenNames`, `getA11yStrings` (whole tree), `get<Screen>A11yStrings`, `getPreferences`, and `get<Group>Strings` returning one top-level group. No `getAllStringProperties()` or per-string getters. Views never `import` a JSON file at runtime (`import type` for key types is fine).
- Use `{{placeholder}}` for interpolation; fill it with `PatternStringProperty` or `StringUtils.fillIn` (see scenerystack-i18n), never concatenation or `String.replace` — the `no-manual-placeholder-replace` lint flags the latter.
- Keep every JSON key a valid JS identifier. Audit a sim with `npm run strings:audit -- <Sim>` from Baton.
- The screen/title name property is read in `main.ts` from the manager (`stringManager.getTitleStringProperty()`).

## Common mistakes

- `new Text("Speed of Sound")` → hardcoded; move to JSON + StringManager.
- Passing `someStringProperty.value` to a `Text` → text freezes at the launch locale.
- Building sentences with `a + " " + b` → breaks translation word order; use a pattern string.

Related skills: scenerystack-i18n, scenerystack-accessibility, scenerystack-ui-controls.
