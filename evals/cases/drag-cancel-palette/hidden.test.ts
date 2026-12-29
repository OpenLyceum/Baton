import { Vector2 } from "scenerystack/dot";
import { Node } from "scenerystack/scenery";
import { beforeEach, describe, expect, it } from "vitest";
import { HadronBuilderModel } from "../../src/hadron-builder/model/HadronBuilderModel.js";
import { QuarkPaletteNode } from "../../src/hadron-builder/view/QuarkPaletteNode.js";
import { activate, quiet, Touch } from "./harness.js";

function setup() {
  const model = new HadronBuilderModel();
  const dragLayer = new Node();
  const inBag = (p: Vector2) => p.x > 600;
  const palette = new QuarkPaletteNode(model, dragLayer, inBag);
  const root = new Node({ children: [palette, dragLayer] });
  const touch = new Touch(root);
  const start = palette.tiles[2]!.globalBounds.center;
  const count = () => model.bagProperty.value.length;
  return { model, palette, dragLayer, touch, start, count, before: count() };
}

beforeEach(quiet);
describe("QuarkPaletteNode", () => {
  it("[basic] adds on drop in the bag, on a tap and from the keyboard, but not outside", () => {
    const s = setup();
    s.touch.drag(s.start, new Vector2(700, 300), "release");
    expect(s.count()).toBe(s.before + 1);
    s.touch.drag(s.start, new Vector2(400, 500), "release");
    expect(s.count()).toBe(s.before + 1);
    s.touch.tap(s.start);
    expect(s.count()).toBe(s.before + 2);
    activate(s.palette.tiles[0]!);
    expect(s.count()).toBe(s.before + 3);
  });
  it.each(["cancel", "interrupt"] as const)("[target] adds nothing when the drag ends by %s", (end) => {
    for (const to of [new Vector2(400, 500), new Vector2(700, 300)]) {
      const s = setup();
      s.touch.drag(s.start, to, end);
      expect(s.count()).toBe(s.before);
      expect(s.dragLayer.children.length).toBe(0);
    }
  });
});
