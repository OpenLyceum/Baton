# Strings fleet status

_Last refreshed 2026-12-19 by `node scripts/audit-strings.mjs --write-status` (`npm run strings:status`)._

Standard: [`CONVENTIONS.md` §4](../CONVENTIONS.md#4-internationalization). Baseline and plan:
[`strings-audit-2026-12.md`](archive/strings-audit-2026-12.md).

On-target: **99 / 99** sims.

| Check | Requirement | Sims off-target |
|---|---|---|
| `A11Y-SHAPE` | a11y text nested per screen: "a11y.<screenKey>.screenSummary" for every "screens" key, nothing flat | 0 |
| `A11Y-GETTER` | StringManager has getA11yStrings() returning the whole a11y tree | 0 |
| `SKELETON` | JSON has "title" (string), "screens", "a11y", "preferences"; getTitleStringProperty/getScreenNames/getPreferences exist | 0 |
| `KEY-ORDER` | top-level JSON keys start "title", "screens" and end "a11y", "preferences" | 0 |
| `GETTER-NAMES` | group getters are named get<Group>Strings (fixed names and get<Screen>A11yStrings excepted) | 0 |
| `MANUAL-FILL` | no String.replace on {{placeholders}}; use PatternStringProperty or StringUtils.fillIn | 0 |
| `KEY-IDS` | every JSON key is a valid JS identifier | 0 |
| `SM-BOILERPLATE` | StringManager.ts keeps the template header, module-level stringProperties and singleton | 0 |
| `ESCAPE-HATCH` | no getAllStringProperties() or other getter returning the whole string tree | 0 |

## Open deviations

| Sim | Deviations |
|---|---|
