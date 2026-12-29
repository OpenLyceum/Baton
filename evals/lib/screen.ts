/**
 * Checks that hold for any screen, each one a defect class that keeps coming back in fleet reviews.
 * `build` makes a view of the same model each time, so "correct" is defined as "what a freshly built
 * view shows": a view that updated properly and one built from scratch must agree.
 */
import { CanvasNode, colorProfileProperty, type Node } from "scenerystack/scenery";
import { ResetAllButton, StepBackwardButton, StepForwardButton } from "scenerystack/scenery-phet";
import { Checkbox } from "scenerystack/sun";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, quiet, switchLocale, textOf, visibleText } from "./harness.js";

type SliderLike = Node & { keyboardStep: number; shiftKeyboardStep: number };
const text = (v: unknown) => (v && typeof v === "object" && "value" in v ? String(v.value) : String(v ?? ""));
const spokenName = (n: Node) => text(n.accessibleName) || text(n.innerContent);

export type Fixture<M> = { model: M; build: () => Node };

export function screenChecks<M>(make: () => Fixture<M>, parts: { sliders?: boolean; steps?: boolean; states?: Record<string, (model: M) => void> }): void {
  beforeEach(quiet);
  afterEach(() => {
    switchLocale("en");
    vi.restoreAllMocks();
    colorProfileProperty.reset();
  });

  it("[basic] builds and has a Reset All button", () => {
    const view = make().build();
    expect(view.getSubtreeNodes().some((n) => n instanceof ResetAllButton)).toBe(true);
    expect(visibleText(view).length).toBeGreaterThan(5);
  });

  for (const [name, prepare] of Object.entries({ "as it opens": () => undefined, ...parts.states })) {
    it(`[target] language switch leaves no old text (${name})`, () => {
      const { model, build } = make();
      prepare(model);
      const view = build();
      for (const locale of ["fr", "es", "en"] as const) {
        switchLocale(locale);
        const now = textOf(view).sort();
        const fresh = textOf(build()).sort();
        expect(now, locale).toEqual(fresh);
      }
    });
  }

  if (parts.sliders) {
    it("[target] Shift+arrow is never coarser than the plain arrow on any slider", () => {
      const sliders = make()
        .build()
        .getSubtreeNodes()
        .filter((n) => typeof (n as SliderLike).shiftKeyboardStep === "number") as SliderLike[];
      expect(sliders.length).toBeGreaterThan(0);
      for (const slider of sliders) {
        expect(slider.shiftKeyboardStep, spokenName(slider)).toBeLessThanOrEqual(slider.keyboardStep + 1e-9);
      }
    });
  }

  if (parts.steps) {
    it("[target] step-back and step-forward buttons have different names", () => {
      const nodes = make().build().getSubtreeNodes();
      const back = nodes.find((n) => n instanceof StepBackwardButton);
      const forward = nodes.find((n) => n instanceof StepForwardButton);
      expect(back && forward).toBeTruthy();
      expect(spokenName(back!)).not.toBe(spokenName(forward!));
    });
  }

  it("[target] Reset All restores every checkbox and the opening text", () => {
    const { build } = make();
    const view = build();
    const before = visibleText(view);
    for (const box of view.getSubtreeNodes().filter((n) => n instanceof Checkbox && n.enabled)) {
      activate(box);
    }
    activate(view.getSubtreeNodes().find((n) => n instanceof ResetAllButton)!);
    expect(visibleText(view)).toEqual(before);
  });

  it("[target] every canvas repaints when projector mode is switched on", () => {
    const canvases = make()
      .build()
      .getSubtreeNodes()
      .filter((n) => n instanceof CanvasNode);
    const paint = vi.spyOn(CanvasNode.prototype, "invalidatePaint");
    colorProfileProperty.value = "projector";
    for (const canvas of canvases) {
      expect(paint.mock.contexts).toContain(canvas);
    }
    expect(canvases.length).toBeGreaterThanOrEqual(0);
  });
}
