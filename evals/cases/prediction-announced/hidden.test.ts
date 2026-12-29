import { beforeEach, describe, expect, it } from "vitest";
import { BuildModel } from "../../src/build/model/BuildModel.js";
import { BuildScreenView } from "../../src/build/view/BuildScreenView.js";
import { RiemannSumBuilderPreferencesModel } from "../../src/preferences/RiemannSumBuilderPreferencesModel.js";
import strings from "../../src/i18n/strings_en.json";
import { activate, control, quiet, recordResponses, visibleText } from "./harness.js";

const words = JSON.stringify(strings);
const label = (key: string) => new RegExp(`^${new RegExp(`"${key}":\\s*"([^"]+)"`).exec(words)![1]!}$`, "i");
function setup() {
  const view = new BuildScreenView(new BuildModel(), new RiemannSumBuilderPreferencesModel());
  const buttons = ["over", "exactly", "under"].map((key) => control(view, label(key)));
  return { view, buttons, spoken: recordResponses() };
}
const VERDICT = /^(Right\.|Not quite\.)|(Right\.|Not quite\.) /;
beforeEach(quiet);
describe("the prediction row", () => {
  it("[basic] shows the verdict on screen", () => {
    const { view, buttons } = setup();
    activate(buttons[0]!);
    expect(visibleText(view).join(" ")).toMatch(/Right\.|Not quite\./);
  });
  it("[target] tells a screen-reader user the verdict on every press", () => {
    const { buttons, spoken } = setup();
    for (const button of [...buttons, buttons[0]!, buttons[0]!]) {
      spoken.length = 0;
      activate(button);
      expect(spoken.join(" ")).toMatch(VERDICT);
    }
  });
});
