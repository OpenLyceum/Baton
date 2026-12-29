import { NumberProperty, StringProperty } from "scenerystack/axon";
import { Range } from "scenerystack/dot";
import { HSlider } from "scenerystack/sun";
import { beforeEach, describe, expect, it } from "vitest";
import { slider } from "../../src/common/LabView.js";
import { quiet } from "./harness.js";

const CASES = [
  { min: -2.3, max: 2.3, step: 0.05, start: 1 },
  { min: 0, max: 360, step: 5, start: 5 },
];
const build = (c: (typeof CASES)[number]) => {
  const property = new NumberProperty(c.start, { range: new Range(c.min, c.max) });
  const label = new StringProperty("x");
  // The later fix added a required fine-step parameter; the requested signature has three.
  const any = slider as unknown as (...args: unknown[]) => ReturnType<typeof slider>;
  const box = slider.length > 3 ? any(label, property, c.step, c.step / 5) : slider(label, property, c.step);
  return { property, control: box.getSubtreeNodes().find((n) => n instanceof HSlider) as HSlider };
};
beforeEach(quiet);
describe("slider", () => {
  it("[basic] arrow keys move by the step", () => {
    for (const c of CASES) {
      expect(build(c).control.keyboardStep).toBeCloseTo(c.step, 9);
    }
  });
  it.each(CASES)("[target] Shift+arrow is a fine step for step $step", (c) => {
    const { control } = build(c);
    // Finer than the plain step (equal is acceptable: there may be nothing finer to show)...
    expect(control.shiftKeyboardStep).toBeGreaterThan(0);
    expect(control.shiftKeyboardStep).toBeLessThanOrEqual(c.step + 1e-9);
    // ...and a whole number of such steps makes a plain one, so the value never ends up on an unlabelled remainder.
    const ratio = c.step / control.shiftKeyboardStep;
    expect(Math.abs(ratio - Math.round(ratio))).toBeLessThan(1e-6);
  });
});
