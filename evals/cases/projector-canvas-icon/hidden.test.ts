import { CanvasNode, colorProfileProperty } from "scenerystack/scenery";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MarkerIconNode } from "../../src/common/view/MarkerIconNode.js";
import { SAMPLE_STYLES } from "../../src/star-samples/view/StarPlotNode.js";
import { quiet } from "./harness.js";

beforeEach(quiet);
afterEach(() => {
  vi.restoreAllMocks();
  colorProfileProperty.reset();
});
describe("MarkerIconNode", () => {
  it("[basic] has square bounds that hold the marker", () => {
    for (const style of SAMPLE_STYLES) {
      const icon = new MarkerIconNode(style);
      expect(icon.canvasBounds.width).toBeCloseTo(icon.canvasBounds.height, 6);
      expect(icon.canvasBounds.width).toBeGreaterThan(2 * style.radius);
    }
  });
  it.each([0, 1, 2])("[target] repaints sample style %i when projector mode is switched on", (i) => {
    const icon = new MarkerIconNode(SAMPLE_STYLES[i]!);
    const paint = vi.spyOn(CanvasNode.prototype, "invalidatePaint");
    colorProfileProperty.value = "projector";
    expect(paint.mock.contexts).toContain(icon);
  });
});
