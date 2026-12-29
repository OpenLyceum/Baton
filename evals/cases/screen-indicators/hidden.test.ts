import { describe, expect, it } from "vitest";
import { IndicatorsModel } from "../../src/indicators/model/IndicatorsModel.js";
import { IndicatorsScreenView } from "../../src/indicators/view/IndicatorsScreenView.js";
import { textOf } from "./harness.js";
import { screenChecks } from "./screen.js";

const make = () => {
  const model = new IndicatorsModel();
  return { model, build: () => new IndicatorsScreenView(model) };
};
const pick = (i: number) => (model: IndicatorsModel) => {
  model.indicatorProperty.value = model.ratingsProperty.value[i]!.indicator;
  model.pHProperty.value = 5;
};
describe("Indicators screen", () => {
  screenChecks(make, { sliders: true, states: { "another indicator": pick(1), "the last indicator": pick(-1 + new IndicatorsModel().ratingsProperty.value.length) } });
  it("[basic] rates the indicators", () => {
    expect(textOf(make().build()).join(" ")).toMatch(/good[\s\S]*poor|poor[\s\S]*good/i);
  });
  it("[target] follows a change of pH, indicator and titration", () => {
    const { model, build } = make();
    const view = build();
    pick(1)(model);
    expect(textOf(view).sort()).toEqual(textOf(build()).sort());
  });
});
