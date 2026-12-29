import { localeProperty } from "scenerystack/joist";
import { type Node, RichText, Text } from "scenerystack/scenery";
import { expect, it } from "vitest";
import { parseContent } from "../src/common/model/quarks.js";
import { HadronBuilderModel } from "../src/hadron-builder/model/HadronBuilderModel.js";
import { HadronBuilderScreenView } from "../src/hadron-builder/view/HadronBuilderScreenView.js";
import { ParticleZooPreferencesModel } from "../src/preferences/ParticleZooPreferencesModel.js";

function labels(node: Node): string[] {
  if (!node.visible) {
    return [];
  }
  if (node instanceof RichText || node instanceof Text) {
    return [node.string];
  }
  return node.children.flatMap(labels);
}

it("translates an existing proton result when switching languages without touching the bag", () => {
  const locale = localeProperty as unknown as { value: string };
  const original = locale.value;
  const build = () => {
    const model = new HadronBuilderModel();
    const view = new HadronBuilderScreenView(model, new ParticleZooPreferencesModel());
    model.setContents(parseContent("uud"));
    return view;
  };
  try {
    locale.value = "en";
    const view = build();
    const english = labels(view).sort((a, b) => a.localeCompare(b));
    expect(english.join(" ")).toMatch(/proton/i);
    for (const language of ["fr", "es", "en"]) {
      locale.value = language;
      const fresh = labels(build()).sort((a, b) => a.localeCompare(b));
      if (language !== "en") {
        expect(fresh, "Check that test setup enables translations").not.toEqual(english);
      }
      expect(
        labels(view).sort((a, b) => a.localeCompare(b)),
        `Stale text in ${language}. Check string dependencies inside formatting helpers.`,
      ).toEqual(fresh);
    }
  } finally {
    locale.value = original;
  }
});
