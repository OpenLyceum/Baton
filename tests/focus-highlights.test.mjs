import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../scripts/check-focus-highlights.mjs");

/** Lines the check reports for one source file. */
function reported(source) {
  const sim = fs.mkdtempSync(path.join(os.tmpdir(), "focus-highlights-"));
  try {
    fs.mkdirSync(path.join(sim, "src"));
    fs.writeFileSync(path.join(sim, "src/a.ts"), source);
    const result = spawnSync(process.execPath, [SCRIPT], { cwd: sim, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim().split("\n").filter(Boolean);
  } finally {
    fs.rmSync(sim, { recursive: true });
  }
}

const cases = [
  ["a focusable shape", "new Circle(5, { focusable: true });", ["src/a.ts:1 (Circle)"]],
  ["a button shape", 'new Path(shape, { tagName: "button" });', ["src/a.ts:1 (Path)"]],
  [
    "a shape wrapped in InteractiveHighlighting",
    "new (InteractiveHighlighting(Line))({ focusable: true });",
    ["src/a.ts:1 (Line)"],
  ],
  ["a button opted out of focus", 'new Path(shape, { tagName: "button", focusable: false });', []],
  ["an explicit highlight", "new Circle(5, { focusable: true, focusHighlight: ring });", []],
  ["a shorthand highlight", "new Circle(5, { focusable: true, focusHighlight });", []],
  ["another class", "new Rectangle(0, 0, 1, 1, { focusable: true });", []],
  [
    "code in comments and strings",
    "// new Circle(5, { focusable: true })\nf('new Circle(5, { focusable: true })');",
    [],
  ],
  ["a nested child's options", "new Circle(5, { children: [new Text(label, { focusable: true })] });", []],
  [
    "a highlight assigned later in the same block",
    "function f() { const c = new Circle(5, { focusable: true }); c.focusHighlight = ring; }",
    [],
  ],
  [
    "a same-named local in another function",
    "function f() { const c = new Circle(5, { focusable: true }); }\nfunction g(c) { c.focusHighlight = ring; }",
    ["src/a.ts:1 (Circle)"],
  ],
  [
    "a field highlighted by another method",
    "class A { constructor() { this.dot = new Circle(5, { focusable: true }); }\nupdate() { this.dot.focusHighlight = ring; } }",
    [],
  ],
];

for (const [name, source, expected] of cases) {
  test(`focus highlights: ${name}`, () => assert.deepEqual(reported(source), expected));
}
