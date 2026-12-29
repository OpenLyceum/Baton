Build the view for LimitExplorer's At Infinity screen. The model, strings (all three languages), colours and constants are done; the whole `src/infinity/view/` folder is missing. `InfinityScreen.ts` shows how it's wired: it needs `InfinityScreenView(model, preferences)` (extending `LessonView`, like the other two screens) and `InfinityKeyboardHelpContent`.

`src/common/LessonView.ts` is also missing the helper that all three screens use:

```ts
/** @public */
export function slider(label: ReadOnlyProperty<string>, value: NumberProperty, min: number, max: number, digits = 2,
  display = (x: number) => x, step?: number, enabledRangeProperty?: TReadOnlyProperty<Range>,
  accessibleHelpText?: TReadOnlyProperty<string>): VBox   // bold caption with the value, above an HSlider that snaps to `step`
```

What I want on screen:
- the graph out to |x| = 10^extent toward the chosen infinity, with a draggable probe and its x and f(x), and the envelope where there is one
- controls: function, direction (x → +∞ or −∞), how far the window reaches, and a table of values far out that stays hidden behind the prediction (`GatedNode`, with the predict-first preference)
- "The limit is": one button per kind of answer, then feedback saying whether it's right and why
- an optional ε–N band: sliders for L and ε, a draggable N, the band on the graph, and whether it holds or a counterexample
- the screen summary and keyboard help

Make it look good and work properly. When it's finished, `npm run lint` and `npm run check` should pass for `src`. Don't commit.
