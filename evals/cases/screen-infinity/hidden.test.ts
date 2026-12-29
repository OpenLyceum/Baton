import { describe, expect, it } from "vitest";
import { InfinityModel } from "../../src/infinity/model/InfinityModel.js";
import { InfinityScreenView } from "../../src/infinity/view/InfinityScreenView.js";
import { LimitExplorerPreferencesModel } from "../../src/preferences/LimitExplorerPreferencesModel.js";
import { activate, control, recordResponses, visibleText } from "./harness.js";
import { screenChecks } from "./screen.js";

const make = () => {
  const model = new InfinityModel();
  return { model, build: () => new InfinityScreenView(model, new LimitExplorerPreferencesModel()) };
};
describe("At Infinity screen", () => {
  screenChecks(make, {
    sliders: true,
    states: {
      answered: (m) => m.prediction.commit("finite"),
      "band shown": (m) => {
        m.showBand.value = true;
      },
    },
  });
  it("[basic] shows the verdict", () => {
    const view = make().build();
    activate(control(view, /^a number$/i));
    expect(visibleText(view).join(" ")).toMatch(/Right\./);
  });
  it("[target] speaks the verdict on every press of a prediction button", () => {
    const view = make().build();
    const spoken = recordResponses();
    for (const [name, verdict] of [
      [/^oscillates$/i, /Not quite/],
      [/^a number$/i, /Right/],
      [/^a number$/i, /Right/],
      [/^oscillates$/i, /Not quite/],
    ] as const) {
      spoken.length = 0;
      activate(control(view, name));
      expect(spoken.join(" ")).toMatch(verdict);
    }
  });
});
