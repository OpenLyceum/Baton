import type { Property } from "scenerystack/axon";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Indicator } from "../../src/common/model/Indicators.js";
import { IndicatorsModel } from "../../src/indicators/model/IndicatorsModel.js";
import { ChooseIndicatorNode } from "../../src/indicators/view/ChooseIndicatorNode.js";
import { quiet, switchLocale, textOf } from "./harness.js";

const build = (model: IndicatorsModel) =>
  new ChooseIndicatorNode(model, model.indicatorProperty as Property<Indicator>, 400, 170);

beforeEach(quiet);
afterEach(() => switchLocale("en"));

describe("ChooseIndicatorNode", () => {
  it("[basic] rates every indicator and follows the selection", () => {
    const model = new IndicatorsModel();
    const node = build(model);
    const text = textOf(node).join(" | ");
    expect(text).toMatch(/good/i);
    expect(text).toMatch(/poor/i);
    const other = model.ratingsProperty.value.find((r) => r.indicator !== model.indicatorProperty.value);
    model.indicatorProperty.value = other!.indicator;
    expect(textOf(node).sort()).toEqual(textOf(build(model)).sort());
  });
  it("[target] leaves no text in the old language after a language switch", () => {
    const model = new IndicatorsModel();
    const node = build(model);
    for (const locale of ["fr", "es", "en"] as const) {
      switchLocale(locale);
      expect(textOf(node).sort(), locale).toEqual(textOf(build(model)).sort());
    }
  });
});
