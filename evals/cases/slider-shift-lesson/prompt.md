LimitExplorer: the views import a `slider` helper from `src/common/LessonView.ts` that still needs writing. Please add it before the tick-label section:

```ts
/** @public */
export function slider(
  label: ReadOnlyProperty<string>,
  value: NumberProperty,
  min: number,
  max: number,
  digits = 2,
  display = (x: number) => x,          // maps the Property's value to the number shown
  step?: number,                       // snap to multiples of this, and move by it with the arrow keys
  enabledRangeProperty?: TReadOnlyProperty<Range>,
  accessibleHelpText?: TReadOnlyProperty<string>,
): VBox
```

A bold caption (label and `format(display(value), digits)`, 15 px, max width 285) above an `HSlider`: track 245 × 4, thumb 14 × 21 in the accent colour, 7 px touch dilation. Snapped values must stay inside the enabled range, whose exact ends are reachable. Screen readers hear the formatted value. Use `column` for the layout and dispose the parts with it. Don't commit.
