ContourExplorer: both screens import a `slider` helper from `src/common/LabView.ts` that isn't there yet. Please add it next to `checkbox` and `comboBox`:

```ts
export function slider(label: TReadOnlyProperty<string>, value: NumberProperty, step: number, suffix = ""): VBox
```

A caption line ("x  1.25", with the suffix if there is one, bold, 15 px, max width 288) above a horizontal slider over `value.range`. Values snap to multiples of `step`, one arrow-key press moves by `step`, and screen readers hear the formatted value with its suffix. Track 243 × 4, thumb 16 × 21 in the accent colour. Remove any imports you don't need and add the ones you do. Don't commit.
