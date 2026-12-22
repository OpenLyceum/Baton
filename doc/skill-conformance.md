# Checking strings, keyboard help and Voicing

Run from Baton with Node 26.

```sh
node scripts/check-skill-conformance.mjs --unused-strings SpectroscopyLab
node scripts/check-skill-conformance.mjs --unused-strings --all --json
node scripts/check-skill-conformance.mjs --dir ../LightPropagation
```

Both checks produce warnings. Use `--strict` to fail on warnings from any probe.

## Unused strings

With `--unused-strings`, the checker walks the leaves of `src/i18n/strings_en.json`.
It looks for a matching `nameStringProperty` identifier or a quoted leaf or dotted
path in TypeScript source. Comments do not count. Group getters obscure the
full path, so a reference to one leaf can hide unused keys with the same name
in other groups. A getter definition can also count as a reference.

Review candidates for runtime lookups before removing keys from all locales.
Record dynamic keys in [dynamic-string-keys.json](../config/dynamic-string-keys.json)
under the simulation's repository name. Use exact dotted paths or `*` to match
within one path component. For example, `lesson.*Answer` covers
`lesson.finiteAnswer` while leaving `lesson.hint` and `other.finiteAnswer`
subject to the check. For a differently named checkout, supply `--dir PATH --name Repo`.

## Keyboard help

The default `keyboard-help-sections` probe follows each screen's relative imports
and checks combo boxes, number spinners, time controls and sliders. It reports
missing sections and stock sections placed directly in help columns without a
matching control. Check the named screens individually when a dialog is shared.

This is a static check. Conditional spreads and visibility-controlled sections
are skipped for the reverse check. In a view reached from more than one screen,
a control built only under an `if`/`else` or in a bracketed or `new X(…)` ternary
arm is optional per screen: at least one of those screens' dialogs must list it,
not every one. A `NumberControl` whose `sliderOptions` set `visible: false` (inline
or through a spread options constant) does not count as a slider. Verify the
rendered dialog before changing it. Document unavoidable exceptions under `## Compliance carve-outs`
in the simulation's AGENTS.md with a `skill:keyboard-help-sections` bullet
explaining the affected screen and condition.

## Voicing

The `voicing-*` probes follow the [Voicing rules](../ACCESSIBILITY.md#voicing-opt-in).
A sim opts in when `src/init.ts` sets `supportsVoicing: true`; otherwise only
`voicing-dead-code` applies.

| Probe | Applies to | Gap |
|---|---|---|
| `voicing-raw-queue` | every sim | `voicingUtteranceQueue` anywhere in `src/` |
| `voicing-dead-code` | sims without Voicing | any Voicing API (`Voicing(`, `VoicingNode`, `voicingSpeak*`, `voicing*Response`, …) |
| `voicing-audio-preferences` | Voicing sims | `customPreferences` inside `main.ts` `audioOptions` |
| `voicing-silent-alerts` | Voicing sims | a file with `addAccessible*Response` or `pdomCreateContextResponseAlert` and no `voicingSpeak*` or `voicingObjectResponse` / `voicingContextResponse` |
| `voicing-unvoiced-focusable` | Voicing sims | a file that sets `focusable: true` without composing `Voicing` (or setting a voicing name/hint or `Voicing.BASIC_ACCESSIBLE_NAME_BEHAVIOR`) |

The first three are exact and `fail`. The last two work per file, so a helper that
speaks for another file's alerts can trip them; they stay `warn`. Record a reviewed exception as a
`skill:voicing-silent-alerts` or `skill:voicing-unvoiced-focusable` carve-out.
