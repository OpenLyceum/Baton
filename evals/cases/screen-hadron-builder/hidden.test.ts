import { Vector2 } from "scenerystack/dot";
import { Node } from "scenerystack/scenery";
import { describe, expect, it } from "vitest";
import { parseContent } from "../../src/common/model/quarks.js";
import { HadronBuilderModel } from "../../src/hadron-builder/model/HadronBuilderModel.js";
import { HadronBuilderScreenView } from "../../src/hadron-builder/view/HadronBuilderScreenView.js";
import { ParticleZooPreferencesModel } from "../../src/preferences/ParticleZooPreferencesModel.js";
import { activate, control, recordResponses, Touch } from "./harness.js";
import { screenChecks } from "./screen.js";

const make = () => {
  const model = new HadronBuilderModel();
  return { model, build: () => new HadronBuilderScreenView(model, new ParticleZooPreferencesModel()) };
};
const holds = (content: string) => (model: HadronBuilderModel) => model.setContents(parseContent(content));
describe("Hadron Builder screen", () => {
  screenChecks(make, { states: { proton: holds("uud"), kaon: holds("uS"), "net colour": holds("uu"), ambiguous: holds("uds") } });

  it("[basic] a tapped tile goes into the bag", () => {
    const { model, build } = make();
    const view = build();
    activate(control(view, /^add (s|strange) quark/i));
    expect(model.bagProperty.value.length).toBe(1);
  });
  it.each(["cancel", "interrupt"] as const)("[target] a drag that ends by %s adds nothing", (end) => {
    const { model, build } = make();
    const view = build();
    const touch = new Touch(new Node({ children: [view] }));
    const from = control(view, /^add (s|strange) quark/i).globalBounds.center;
    touch.drag(from, from.plus(new Vector2(150, 300)), "release");
    const before = model.bagProperty.value.length;
    touch.drag(from, from.plus(new Vector2(150, 300)), end);
    expect(model.bagProperty.value.length).toBe(before);
  });
  it("[target] says what the bag now makes, for the bag as it is now", () => {
    const { model, build } = make();
    const view = build();
    const spoken = recordResponses();
    for (const [name, expected] of [
      [/^add (u|up) quark/i, /\bup?\b/],
      [/^add (u|up) quark/i, /\bup?\b.*\bup?\b/],
      [/^add (d|down) quark/i, /proton/i],
    ] as const) {
      spoken.length = 0;
      activate(control(view, name));
      expect(spoken.at(-1) ?? "", String(name)).toMatch(expected);
    }
    expect(model.bagProperty.value.length).toBe(3);
  });
});
