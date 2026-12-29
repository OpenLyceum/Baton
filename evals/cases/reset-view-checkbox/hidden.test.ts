import { ResetAllButton } from "scenerystack/scenery-phet";
import { Checkbox } from "scenerystack/sun";
import { beforeEach, describe, expect, it } from "vitest";
import { CaliperModel } from "../../src/caliper/model/CaliperModel.js";
import { CaliperScreenView } from "../../src/caliper/view/CaliperScreenView.js";
import { VernierScalesPreferencesModel } from "../../src/preferences/VernierScalesPreferencesModel.js";
import { activate, control, quiet, visibleText } from "./harness.js";

function setup() {
  const view = new CaliperScreenView(new CaliperModel(), new VernierScalesPreferencesModel());
  const checkbox = control(view, /true/i) as Checkbox;
  const reset = view.getSubtreeNodes().find((n) => n instanceof ResetAllButton)!;
  const shown = () => visibleText(view).join(" | ");
  return { view, checkbox, reset, shown };
}
beforeEach(quiet);
describe("Show true value", () => {
  it("[basic] is a checkbox that changes the reading", () => {
    const { checkbox, shown } = setup();
    expect(checkbox).toBeInstanceOf(Checkbox);
    const before = shown();
    activate(checkbox);
    expect(shown()).not.toBe(before);
    activate(checkbox);
    expect(shown()).toBe(before);
  });
  it("[target] goes back to its starting state on Reset All", () => {
    const { checkbox, reset, shown } = setup();
    const before = shown();
    activate(checkbox);
    activate(reset);
    expect(shown()).toBe(before);
  });
});
