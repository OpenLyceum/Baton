import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseContent } from "../../src/common/model/quarks.js";
import { HadronBuilderModel } from "../../src/hadron-builder/model/HadronBuilderModel.js";
import { HadronResultPanel } from "../../src/hadron-builder/view/HadronResultPanel.js";
import { quiet, switchLocale, textOf } from "./harness.js";

const build = (content: string) => {
  const model = new HadronBuilderModel();
  model.setContents(parseContent(content));
  return { model, panel: new HadronResultPanel(model, 300) };
};
beforeEach(quiet);
afterEach(() => switchLocale("en"));
describe("HadronResultPanel", () => {
  it("[basic] names the match and follows the bag", () => {
    const { model, panel } = build("uud");
    expect(textOf(panel).join(" ")).toMatch(/proton/i);
    model.setContents(parseContent("uu"));
    expect(textOf(panel).join(" ")).not.toMatch(/proton/i);
  });
  it.each(["uud", "uS", "uu", "uds"])("[target] %s leaves no text in the old language after a switch", (content) => {
    const { model, panel } = build(content);
    for (const locale of ["fr", "es", "en"] as const) {
      switchLocale(locale);
      expect(textOf(panel).sort(), locale).toEqual(textOf(new HadronResultPanel(model, 300)).sort());
    }
  });
});
