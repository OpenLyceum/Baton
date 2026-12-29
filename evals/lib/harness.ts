/**
 * Shared helpers for the hidden graders. Copied into `tests/_eval/` of the sim under test, after the
 * agent has finished. Everything goes through public behaviour (real touch input, real PDOM clicks,
 * a real locale switch), so a grader accepts any implementation that behaves correctly.
 */
import { stepTimer } from "scenerystack/axon";
import { Vector2 } from "scenerystack/dot";
import { localeProperty } from "scenerystack/joist";
import { Display, DragListener, EventContext, Node, RichText, Text } from "scenerystack/scenery";
import { Utterance } from "scenerystack/utterance-queue";
import { vi } from "vitest";

const plain = (value: unknown): string =>
  value !== null && typeof value === "object" && "value" in value ? String(value.value) : String(value ?? "");

export const stripMarkup = (text: string): string => text.replace(/<[^>]+>/g, "").replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f]/g, "");

/** Every text a student can see or hear in a subtree. */
export function textOf(root: Node): string[] {
  return root
    .getSubtreeNodes()
    .flatMap((node) => [
      ...(node instanceof Text || node instanceof RichText ? [node.string] : []),
      plain(node.accessibleName),
      plain(node.accessibleParagraph),
      plain(node.accessibleHelpText),
      plain(node.innerContent),
    ])
    .filter((text) => text !== "")
    .map(stripMarkup);
}

/** What the student sees, ignoring invisible subtrees. */
export function visibleText(root: Node): string[] {
  if (!root.visible) {
    return [];
  }
  const own = root instanceof Text || root instanceof RichText ? [stripMarkup(root.string)] : [];
  return root instanceof RichText ? own : [...own, ...root.children.flatMap(visibleText)];
}

export function switchLocale(locale: "en" | "fr" | "es"): void {
  (localeProperty as unknown as { value: string }).value = locale;
}

/** Records every accessible response, whichever node and method sends it, as text at send time. */
export function recordResponses(): string[] {
  const spoken: string[] = [];
  let depth = 0;
  const prototype = Node.prototype as unknown as Record<string, (...args: unknown[]) => void>;
  for (const method of [
    "addAccessibleResponse",
    "addAccessibleObjectResponse",
    "addAccessibleContextResponse",
    "addAccessibleHelpResponse",
  ]) {
    const original = prototype[method]!;
    vi.spyOn(prototype, method).mockImplementation(function (this: unknown, ...args: unknown[]) {
      if (depth === 0 && args[0] !== null && args[0] !== undefined) {
        const text = Utterance.alertableToText(args[0] as never);
        if (text) {
          spoken.push(stripMarkup(String(text)));
        }
      }
      depth++;
      try {
        original.apply(this, args);
      } finally {
        depth--;
      }
    });
  }
  return spoken;
}

const nameOf = (node: Node): string => stripMarkup(plain(node.accessibleName) || plain(node.innerContent));

/** The focusable control whose accessible name (or, failing that, visible label) matches. */
export function control(root: Node, name: RegExp): Node {
  const candidates = root.getSubtreeNodes().filter((node) => node.focusable || node.tagName === "button");
  const found =
    candidates.find((node) => name.test(nameOf(node))) ??
    candidates.find((node) => node.getSubtreeNodes().some((n) => (n instanceof Text || n instanceof RichText) && name.test(n.string)));
  if (!found) {
    throw new Error(`no control named ${name}; found: ${candidates.map(nameOf).join(" | ")}`);
  }
  return found;
}

/** Lets one animation frame pass: a view may well batch an announcement to the next frame. */
export function nextFrame(): void {
  stepTimer.emit(1 / 60);
}

/** Activates a control as a screen reader or the Enter key would. */
export function activate(node: Node): void {
  const button = node as Node & { pdomClick?: () => void };
  if (typeof button.pdomClick === "function") {
    button.pdomClick();
    nextFrame();
    return;
  }
  const event = { domEvent: new Event("click"), target: node, currentTarget: node, isFromPDOM: () => true, handle: () => undefined, abort: () => undefined };
  for (const listener of [...node.inputListeners]) {
    (listener as { click?: (e: unknown) => void }).click?.(event);
  }
  nextFrame();
}

type RawInput = Record<"touchStart" | "touchMove" | "touchEnd" | "touchCancel", (id: number, p: Vector2, c: EventContext) => void>;

/** Real touch input on a scene, through scenery's own hit testing and pointer handling. */
export class Touch {
  private readonly input: RawInput;
  private readonly display: Display;

  public constructor(root: Node) {
    this.display = new Display(root, { width: 1024, height: 768, accessibility: false } as never);
    this.display.initializeEvents();
    this.input = (this.display as unknown as { _input: RawInput })._input;
  }

  private send(type: keyof RawInput, point: Vector2): void {
    const event = new Event(type.toLowerCase(), { cancelable: true });
    this.input[type](1, point, new EventContext(event) as never);
  }

  /** Drags in small moves. `end` says how the gesture finishes; an interrupt is what a resize or a dialog does. */
  public drag(from: Vector2, to: Vector2, end: "release" | "cancel" | "interrupt"): void {
    this.send("touchStart", from);
    for (let i = 1; i <= 10; i++) {
      this.send("touchMove", from.blend(to, i / 10));
    }
    if (end === "interrupt") {
      this.display.rootNode.interruptSubtreeInput();
      this.send("touchEnd", to);
    } else {
      this.send(end === "release" ? "touchEnd" : "touchCancel", to);
    }
  }

  public tap(at: Vector2): void {
    this.send("touchStart", at);
    this.send("touchEnd", at);
  }

  public dispose(): void {
    this.display.detachEvents();
  }
}

export const hasDragListener = (node: Node): boolean => node.inputListeners.some((l) => l instanceof DragListener);

/** SceneryStack warns about text bounds in a headless DOM; that is not what a grader is testing. */
export function quiet(): void {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
}
