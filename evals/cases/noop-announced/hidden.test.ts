import { Vector2 } from "scenerystack/dot";
import { ModelViewTransform2 } from "scenerystack/phetcommon";
import { beforeEach, describe, expect, it } from "vitest";
import { ExploreModel } from "../../src/explore/model/ExploreModel.js";
import { VoltmeterNode } from "../../src/explore/view/VoltmeterNode.js";
import { activate, control, quiet, recordResponses } from "./harness.js";

function setup() {
  const model = new ExploreModel({}, { preset: "likePair" });
  model.voltmeterActiveProperty.value = true;
  const mvt = ModelViewTransform2.createSinglePointScaleInvertedYMapping(Vector2.ZERO, new Vector2(400, 300), 80);
  // The reference fix takes callbacks where the original took one function; a function with both serves either.
  const callbacks = Object.assign(() => undefined, { release: () => undefined, remove: () => undefined });
  const node = new VoltmeterNode(model, mvt, callbacks as never);
  return { model, button: control(node, /plot equipotential/i), spoken: recordResponses() };
}
beforeEach(quiet);
describe("the plot button", () => {
  it("[basic] plots a line and says so", () => {
    const { model, button, spoken } = setup();
    model.voltmeterPositionProperty.value = new Vector2(0.5, 1);
    activate(button);
    expect(model.equipotentialSeeds.length).toBe(1);
    expect(spoken.join(" ")).toMatch(/plotted/i);
  });
  it("[target] does not claim success when the crosshair is on a charge and nothing is plotted", () => {
    const { model, button, spoken } = setup();
    model.voltmeterPositionProperty.value = model.charges[0]!.positionProperty.value.copy();
    activate(button);
    expect(model.equipotentialSeeds.length).toBe(0);
    expect(spoken.join(" ")).not.toMatch(/line plotted/i);
  });
});
