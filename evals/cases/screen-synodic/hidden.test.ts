import { describe, expect, it } from "vitest";
import { SynodicMotionModel } from "../../src/synodic/model/SynodicMotionModel.js";
import { SynodicMotionScreenView } from "../../src/synodic/view/SynodicMotionScreenView.js";
import { activate, control, recordResponses, textOf } from "./harness.js";
import { screenChecks } from "./screen.js";

const make = () => {
  const model = new SynodicMotionModel();
  return { model, build: () => new SynodicMotionScreenView(model) };
};
const later = (model: SynodicMotionModel) => {
  for (let i = 0; i < 5; i++) {
    model.stepForward();
  }
};
describe("Synodic Motion screen", () => {
  screenChecks(make, { sliders: true, steps: true, states: { "after some steps": later } });
  it("[basic] follows the model", () => {
    const { model, build } = make();
    const view = build();
    later(model);
    expect(textOf(view).sort()).toEqual(textOf(build()).sort());
  });
  it("[target] Zero counter says something", () => {
    const { model, build } = make();
    const view = build();
    later(model);
    const spoken = recordResponses();
    activate(control(view, /zero/i));
    expect(spoken.length).toBeGreaterThan(0);
  });
});
