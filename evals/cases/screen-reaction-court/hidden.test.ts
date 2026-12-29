import { describe, expect, it } from "vitest";
import { PRESETS, ReactionCourtModel } from "../../src/reaction-court/model/ReactionCourtModel.js";
import { ReactionCourtScreenView } from "../../src/reaction-court/view/ReactionCourtScreenView.js";
import { nextFrame, recordResponses, textOf } from "./harness.js";
import { screenChecks } from "./screen.js";

const make = () => {
  const model = new ReactionCourtModel();
  return { model, build: () => new ReactionCourtScreenView(model) };
};
const load = (id: string, diagram = false) => (model: ReactionCourtModel) => {
  model.loadPreset(PRESETS.find((p) => p.id === id)!);
  model.showDiagramProperty.value = diagram;
};
describe("Reaction Court screen", () => {
  screenChecks(make, { states: { "beta decay": load("betaDecay"), forbidden: load("wrongNeutrino"), diagram: load("betaDecay", true) } });
  it("[basic] shows the verdict", () => {
    const { model, build } = make();
    load("betaDecay")(model);
    expect(textOf(build()).join(" ")).toMatch(/Allowed via the weak/);
  });
  it("[target] never speaks one reaction with another's verdict", () => {
    const { model, build } = make();
    build();
    const spoken = recordResponses();
    const add = (id: string) => {
      model.add(id);
      nextFrame();
    };
    add("n");
    model.sideProperty.value = "after";
    add("p");
    add("e-");
    const forbidden = spoken.slice();
    spoken.length = 0;
    add("anti-nu_e");
    expect(forbidden.join(" ")).not.toMatch(/Allowed/);
    expect(spoken.join(" ")).toMatch(/Allowed/);
    for (const line of spoken) {
      if (/Allowed/.test(line)) {
        expect(line).toMatch(/Allowed(?! via the weak)|ν|nu|neutrino|^Allowed/i);
      }
    }
  });
});
