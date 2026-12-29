import { NumberProperty, StringProperty } from "scenerystack/axon";
import { HSlider } from "scenerystack/sun";
import { beforeEach, describe, expect, it } from "vitest";
import { slider } from "../../src/common/LessonView.js";
import { quiet } from "./harness.js";

const CASES = [
  { min: 0.001, max: 1, step: 0.001, start: 0.4, digits: 3 },
  { min: -3, max: 3, step: 0.05, start: 0, digits: 2 },
];
const build = (c: (typeof CASES)[number]) => {
  const box = slider(new StringProperty("δ"), new NumberProperty(c.start), c.min, c.max, c.digits, (x) => x, c.step);
  return box.getSubtreeNodes().find((n) => n instanceof HSlider) as HSlider;
};
beforeEach(quiet);
describe("slider", () => {
  it("[basic] arrow keys move by the step", () => {
    for (const c of CASES) {
      expect(build(c).keyboardStep).toBeCloseTo(c.step, 9);
    }
  });
  it.each(CASES)("[target] Shift+arrow never goes farther than the arrow (step $step)", (c) => {
    const control = build(c);
    expect(control.shiftKeyboardStep).toBeGreaterThan(0);
    expect(control.shiftKeyboardStep).toBeLessThanOrEqual(c.step + 1e-9);
    const ratio = c.step / control.shiftKeyboardStep;
    expect(Math.abs(ratio - Math.round(ratio))).toBeLessThan(1e-6);
  });
});
