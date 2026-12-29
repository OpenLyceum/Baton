PlanetaryConfigurations needs a shared time control. Three screens already import `timeControls` from `src/common/view/viewUtils.ts`, but it isn't written yet:

```ts
export function timeControls(
  isPlayingProperty: Property<boolean>,
  timeSpeedProperty: EnumerationProperty<TimeSpeed>,
  stepForward: () => void,
  stepBackward: (() => void) | null,   // null: no step-back button
): TimeControlNode
```

Play/pause, step back, step forward, and fast/normal/slow speeds, using the flat styling options that file already imports from the button options module. Don't commit.
