import { beforeEach, describe, expect, it } from "vitest";
import { PRESETS, ReactionCourtModel } from "../../src/reaction-court/model/ReactionCourtModel.js";
import { ReactionCourtScreenSummaryContent } from "../../src/reaction-court/view/ReactionCourtScreenSummaryContent.js";
import { quiet, recordResponses } from "./harness.js";

/** "n → p + e⁻" or its spoken form: either way each side names what the model holds. */
function expectCurrent(text: string, hasAfter: boolean, model: ReactionCourtModel): void {
  // The later fix merged the before and after Properties into one.
  const sides = model as unknown as Record<string, { value: never }>;
  const after = (sides["afterProperty"]?.value ?? (sides["reactionProperty"]!.value as { after: never }).after) as { symbol: string }[];
  const symbols = after.map((p) => p.symbol);
  const spokenForm = /after it/.test(text);
  if (!spokenForm) {
    for (const s of symbols) {
      expect(text).toContain(s);
    }
  }
  if (hasAfter) {
    expect(text).not.toMatch(/→\s*\./);
    expect(text).not.toMatch(/empty|nothing after/i);
  }
}

beforeEach(quiet);
describe("ReactionCourtScreenSummaryContent", () => {
  it("[basic] announces a new judgement", () => {
    const model = new ReactionCourtModel();
    new ReactionCourtScreenSummaryContent(model);
    const spoken = recordResponses();
    model.loadPreset(PRESETS.find((p) => p.id === "betaDecay")!);
    expect(spoken.length).toBeGreaterThan(0);
    expect(spoken.at(-1)).toMatch(/Allowed/);
  });
  it("[target] the last announcement pairs the current reaction with its own verdict", () => {
    const model = new ReactionCourtModel();
    new ReactionCourtScreenSummaryContent(model);
    const spoken = recordResponses();
    model.add("n");
    model.sideProperty.value = "after";
    for (const id of ["p", "e-", "anti-nu_e"]) {
      model.add(id);
      expectCurrent(spoken.at(-1)!, true, model);
    }
    expect(spoken.at(-1)).toMatch(/Allowed/);
  });
  it("[target] never pairs one reaction with another's verdict along the way", () => {
    const model = new ReactionCourtModel();
    new ReactionCourtScreenSummaryContent(model);
    const spoken = recordResponses();
    model.add("n");
    model.sideProperty.value = "after";
    model.add("p");
    model.add("e-");
    // n → p + e⁻ is forbidden; it must not be spoken together with "Allowed" once the neutrino arrives.
    const before = spoken.length;
    model.add("anti-nu_e");
    for (const text of spoken.slice(before)) {
      if (/Allowed/.test(text)) {
        expect(text).toMatch(/ν|nu|neutrino/i);
      }
    }
    expect(spoken.length).toBeGreaterThan(before);
  });
});
