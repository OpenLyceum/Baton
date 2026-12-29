import { BooleanProperty, EnumerationProperty } from "scenerystack/axon";
import type { Node } from "scenerystack/scenery";
import { StepBackwardButton, StepForwardButton, TimeSpeed } from "scenerystack/scenery-phet";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTimeControlNode } from "../../src/common/view/createScreenChrome.js";
import { activate, quiet, switchLocale } from "./harness.js";

const text = (v: unknown) => (v && typeof v === "object" && "value" in v ? String(v.value) : String(v ?? ""));
const spokenName = (n: Node) => text(n.accessibleName) || text(n.innerContent);
function build() {
  const calls: number[] = [];
  const node = createTimeControlNode({
    timer: {
      isPlayingProperty: new BooleanProperty(false),
      timeSpeedProperty: new EnumerationProperty(TimeSpeed.NORMAL),
      timeSpeeds: [TimeSpeed.NORMAL, TimeSpeed.SLOW],
    },
    stepForward: (dt: number) => calls.push(dt),
    stepBackward: (dt: number) => calls.push(-dt),
  } as never);
  const all = node.getSubtreeNodes();
  return { calls, forward: all.find((n) => n instanceof StepForwardButton)!, backward: all.find((n) => n instanceof StepBackwardButton)! };
}
beforeEach(quiet);
afterEach(() => switchLocale("en"));
describe("createTimeControlNode", () => {
  it("[basic] steps both ways", () => {
    const { calls, forward, backward } = build();
    activate(forward);
    activate(backward);
    expect(calls.map(Math.sign)).toEqual([1, -1]);
  });
  it("[target] gives the two step buttons different names, in every language", () => {
    const { forward, backward } = build();
    for (const locale of ["en", "fr", "es"] as const) {
      switchLocale(locale);
      expect(spokenName(backward), locale).not.toBe("");
      expect(spokenName(backward), locale).not.toBe(spokenName(forward));
      expect(spokenName(backward), locale).not.toMatch(/forward/i);
    }
  });
});
