In TitrationLab, the Indicators screen needs its "choose an indicator" view. `IndicatorsScreenView.ts` already imports it, but `src/indicators/view/ChooseIndicatorNode.ts` doesn't exist yet. Please write it.

```ts
export class ChooseIndicatorNode extends VBox {
  constructor(model: IndicatorsModel, indicatorProperty: Property<Indicator>, chartWidth: number, chartHeight: number)
}
```

- Top: a `TitrationChartNode` with the titration curve for the current setup, the selected indicator's colour-change range(s) as translucent bands, a dashed line at each equivalence volume, and a dot at the selected indicator's endpoint.
- Below: a table with a header row and one row per rating in `model.ratingsProperty`: indicator name, endpoint volume, endpoint error, and good/poor verdict. If the endpoint isn't reached, say so. The selected row is highlighted and clicking a row selects that indicator.
- Screen readers should get the table as an accessible paragraph, one sentence per indicator.

The strings and colours it needs already exist, and so do its layout constants (`CHOOSE_INDICATOR_NODE_SETTINGS`). Don't commit.
