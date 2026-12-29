CarnotHeatEngine's three screens all import `createTimeControlNode` from `src/common/view/createScreenChrome.ts`, which I haven't written yet:

```ts
export const createTimeControlNode = (model: ChromeModel): TimeControlNode
```

It should have play/pause, a step-back and a step-forward button that move the model by `STEP_FORWARD_DT_SECONDS`, and the speed radio buttons from `model.timer`, in the sim's flat style (the options are already imported in that file). Don't commit.
