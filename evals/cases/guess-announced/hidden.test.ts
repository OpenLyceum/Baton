import { beforeEach, describe, expect, it } from "vitest";
import { ContourModel } from "../../src/common/model/ContourModel.js";
import { ExploreScreenView } from "../../src/explore/view/ExploreScreenView.js";
import { ContourExplorerPreferencesModel } from "../../src/preferences/ContourExplorerPreferencesModel.js";
import { activate, control, quiet, recordResponses, visibleText } from "./harness.js";

function setup() {
  const model = new ContourModel();
  const view = new ExploreScreenView(model, new ContourExplorerPreferencesModel());
  const check = control(view, /check my direction/i);
  return { model, view, check, spoken: recordResponses() };
}
beforeEach(quiet);
describe("the uphill guess", () => {
  it("[basic] shows the verdict after Check", () => {
    const { model, view, check } = setup();
    activate(check);
    expect(visibleText(view).join(" ")).toMatch(/Not quite/);
    model.angleProperty.value = 45;
    activate(check);
    expect(visibleText(view).join(" ")).toMatch(/Right: u is/);
  });
  it("[target] tells a screen-reader user whether the first guess was right", () => {
    const { check, spoken } = setup();
    activate(check);
    expect(spoken.join(" ")).toMatch(/Not quite/);
  });
  it("[target] speaks the verdict on every press, also once ∇f is showing and when it is unchanged", () => {
    const { model, check, spoken } = setup();
    activate(check);
    model.angleProperty.value = 45;
    spoken.length = 0;
    activate(check);
    expect(spoken.join(" ")).toMatch(/Right: u is/);
    spoken.length = 0;
    activate(check);
    expect(spoken.join(" ")).toMatch(/Right: u is/);
  });
});
