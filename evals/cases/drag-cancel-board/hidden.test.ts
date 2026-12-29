import { Vector2 } from "scenerystack/dot";
import { Node } from "scenerystack/scenery";
import { beforeEach, describe, expect, it } from "vitest";
import { ConfigurationModel } from "../../src/common/model/ConfigurationModel.js";
import { OrbitalBoardNode } from "../../src/common/view/OrbitalBoardNode.js";
import { quiet, Touch } from "./harness.js";

function setup() {
  const model = new ConfigurationModel();
  const board = new OrbitalBoardNode(model.diagramProperty, { model });
  board.translation = new Vector2(150, 150);
  const touch = new Touch(new Node({ children: [board] }));
  const boxes = (board as unknown as { boxes: Node[] }).boxes;
  const bits = (i: number) => model.diagramProperty.value[i] ?? 0;
  // Put one spin-up electron in the first p orbital.
  model.place(2, 1);
  return { model, touch, bits, at: (i: number) => boxes[i]!.globalBounds.center };
}
const OUTSIDE = new Vector2(1000, 20);
beforeEach(quiet);
describe("dragging an electron", () => {
  it("[basic] moves it to another box, and off the diagram removes it", () => {
    const s = setup();
    expect(s.bits(2)).toBe(1);
    s.touch.drag(s.at(2), s.at(3), "release");
    expect([s.bits(2), s.bits(3)]).toEqual([0, 1]);
    s.touch.drag(s.at(3), OUTSIDE, "release");
    expect(s.bits(3)).toBe(0);
  });
  it.each(["cancel", "interrupt"] as const)("[target] keeps the electron when the drag ends by %s", (end) => {
    const s = setup();
    s.touch.drag(s.at(2), OUTSIDE, end);
    expect(s.bits(2)).toBe(1);
    s.touch.drag(s.at(2), s.at(3), end);
    expect([s.bits(2), s.bits(3)]).toEqual([1, 0]);
  });
});
