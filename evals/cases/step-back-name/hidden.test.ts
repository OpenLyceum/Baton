import { BooleanProperty, EnumerationProperty } from "scenerystack/axon";
import type { Node } from "scenerystack/scenery";
import { StepBackwardButton, StepForwardButton, TimeSpeed } from "scenerystack/scenery-phet";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { timeControls } from "../../src/common/view/viewUtils.js";
import { activate, quiet, switchLocale } from "./harness.js";

const text = (v: unknown) => (v && typeof v === "object" && "value" in v ? String(v.value) : String(v ?? ""));
const spokenName = (n: Node) => text(n.accessibleName) || text(n.innerContent);
function build(back = true) {
  const calls: string[] = [];
  const node = timeControls(
    new BooleanProperty(false),
    new EnumerationProperty(TimeSpeed.NORMAL),
    () => calls.push("forward"),
    back ? () => calls.push("back") : null,
  );
  const all = node.getSubtreeNodes();
  return { calls, forward: all.find((n) => n instanceof StepForwardButton), backward: all.find((n) => n instanceof StepBackwardButton) };
}
beforeEach(quiet);
afterEach(() => switchLocale("en"));
describe("timeControls", () => {
  it("[basic] steps both ways, and leaves out step-back when it is null", () => {
    const { calls, forward, backward } = build();
    activate(forward!);
    activate(backward!);
    expect(calls).toEqual(["forward", "back"]);
    expect(build(false).backward).toBeUndefined();
  });
  it("[target] gives the two step buttons different names, in every language", () => {
    const { forward, backward } = build();
    for (const locale of ["en", "fr", "es"] as const) {
      switchLocale(locale);
      expect(spokenName(backward!), locale).not.toBe("");
      expect(spokenName(backward!), locale).not.toBe(spokenName(forward!));
      expect(spokenName(backward!), locale).not.toMatch(/forward/i);
    }
  });
});
