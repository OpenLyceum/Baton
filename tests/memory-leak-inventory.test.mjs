import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const NODE_IMPORT = 'import { Node } from "scenerystack/scenery";\n';

/** A scenery Node subclass that overrides dispose(). */
function nodeWithDispose(name, withImport = true) {
  const body = `export class ${name} extends Node {\n  public override dispose(): void {\n    super.dispose();\n  }\n}\n`;
  return (withImport ? NODE_IMPORT : "") + body;
}

const SUITE_HEADER = 'import { describeDisposalLeaks } from "./helpers/memoryLeak.js";\n';

describe("memory-leak inventory", () => {
  let directory;
  let sim;

  const write = (files) => {
    for (const [rel, text] of Object.entries(files)) {
      const file = path.join(sim, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    }
  };

  const suite = (body) => {
    write({ "tests/memory-leak.test.ts": SUITE_HEADER + body });
  };

  const runCheck = () => {
    const result = spawnSync(
      process.execPath,
      [path.join(BATON, "scripts/check-memory-leak-inventory.mjs"), "--json", sim],
      { encoding: "utf8" },
    );
    const report = JSON.parse(result.stdout)[0];
    return [result.status, report.missing.map((m) => m.name).sort(), report];
  };

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "memory-leak-inventory-"));
    sim = path.join(directory, "Demo");
    write({ "tests/memory-leak.test.ts": `${SUITE_HEADER}describeDisposalLeaks([]);\n` });
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  test("import path only mention is not coverage", () => {
    write({
      "src/view/PhaseControlPanel.ts":
        nodeWithDispose("PhaseControlPanel") + nodeWithDispose("EquationReadoutNode", false),
    });
    suite(
      'import { EquationReadoutNode } from "../src/view/PhaseControlPanel.js";\n' +
        'describeDisposalLeaks([{ name: "readout", create: () => new EquationReadoutNode() }]);\n',
    );
    const [code, missing] = runCheck();
    assert.equal(code, 1);
    assert.deepEqual(missing, ["PhaseControlPanel"]);
  });

  test("comment and string mentions are not coverage", () => {
    write({ "src/view/FooNode.ts": nodeWithDispose("FooNode") });
    suite('// FooNode is not covered here.\nit("FooNode later", () => {});\n');
    const [, missing] = runCheck();
    assert.deepEqual(missing, ["FooNode"]);
  });

  test("identifier substring is not coverage", () => {
    write({ "src/model/Channel.ts": "export class Channel {\n  public dispose(): void {}\n}\n" });
    suite("const model = { disconnectChannel: (n: number) => n };\nmodel.disconnectChannel(1);\n");
    const [, missing] = runCheck();
    assert.deepEqual(missing, ["Channel"]);
  });

  test("type only import is not coverage", () => {
    write({ "src/view/FooNode.ts": nodeWithDispose("FooNode") });
    suite('import type { FooNode } from "../src/view/FooNode.js";\nlet n: FooNode | null = null;\n');
    const [, missing] = runCheck();
    assert.deepEqual(missing, ["FooNode"]);
  });

  test("value import construction and case name cover", () => {
    write({
      "src/view/FooNode.ts": nodeWithDispose("FooNode"),
      "src/view/BarNode.ts": nodeWithDispose("BarNode"),
      "src/view/BazNode.ts": nodeWithDispose("BazNode"),
    });
    suite(
      'import { FooNode } from "../src/view/FooNode.js";\n' +
        'import * as views from "../src/view/BarNode.js";\n' +
        "describeDisposalLeaks([\n" +
        '  { name: "FooNode", create: () => new FooNode() },\n' +
        '  { name: "bar", create: () => new views.BarNode() },\n' +
        '  { name: "BazNode (via factory)", create: () => makeNode("baz") },\n' +
        "]);\n",
    );
    const [code, missing] = runCheck();
    assert.deepEqual([code, missing], [0, []]);
  });

  test("explicit covers declaration for factory probes", () => {
    write({
      "src/view/BaseView.ts": "export abstract class BaseView {\n  public dispose(): void {}\n}\n",
      "src/view/GlassView.ts": "export class GlassView extends BaseView {}\n",
      "src/view/MirrorView.ts": "export class MirrorView extends BaseView {}\n",
      "src/view/DetectorChartPanel.ts": nodeWithDispose("DetectorChartPanel"),
      "src/view/Stray.ts": nodeWithDispose("Stray"),
    });
    suite(
      "// memory-leak-covers-subclasses: BaseView (every view via createView(ALL_KEYS))\n" +
        "/* memory-leak-covers: DetectorChartPanel (owned by DetectorView),\n" +
        " *   SomethingElse */\n" +
        "for (const key of ALL_KEYS) createView(key).dispose();\n",
    );
    const [, missing] = runCheck();
    assert.deepEqual(missing, ["Stray"]);
  });

  test("two classes in one file do not borrow dispose", () => {
    write({
      "src/model/Recording.ts":
        "export class CartTrace {\n  public readonly times: number[] = [];\n}\n\n" +
        "export class Recording {\n  private readonly traces = [new CartTrace()];\n" +
        "  public dispose(): void {\n    this.traces.length = 0;\n  }\n}\n",
    });
    const [, missing] = runCheck();
    assert.deepEqual(missing, ["Recording"]);
  });

  test("late dispose in long class is found", () => {
    const method = (i) =>
      `  private method${i}(): string {\n    const s = \`{\${${i}}} }\`; // } {\n    return s + '}';\n  }\n`;
    const filler = Array.from({ length: 400 }, (_, i) => method(i)).join("");
    write({
      "src/gpu/Engine.ts": `export class Engine {\n${filler}  public dispose(): void {}\n}\n`,
    });
    assert.ok(fs.readFileSync(path.join(sim, "src/gpu/Engine.ts"), "utf8").length > 20000);
    const [, missing, report] = runCheck();
    assert.deepEqual(missing, ["Engine"]);
    assert.ok(report.missing[0].why.includes("Engine.ts:"));
  });

  test("braces in strings regex and non null division stay balanced", () => {
    write({
      "src/model/Tricky.ts":
        "export class Tricky {\n" +
        "  private a = '{';\n" +
        '  private b = "}}";\n' +
        "  private c = /[{}]+/g;\n" +
        "  private d(x: number[]): number { return x[0]! / 2; }\n" +
        // biome-ignore lint/suspicious/noTemplateCurlyInString: fixture source for a template literal
        "  private e = `${'}'}${`{`}`;\n" +
        "}\n" +
        "export class After {\n  public dispose(): void {}\n}\n",
    });
    const [, missing] = runCheck();
    assert.deepEqual(missing, ["After"]);
  });

  test("inherited dispose from same sim parent", () => {
    write({
      "src/model/BaseModel.ts": "export class BaseModel {\n  public dispose(): void {}\n}\n",
      "src/model/IntroModel.ts":
        "export class IntroModel extends BaseModel {\n  public constructor() { super(); }\n}\n",
      "src/view/PlainNode.ts": 'import { Node } from "scenerystack/scenery";\nexport class PlainNode extends Node {}\n',
    });
    suite('import { BaseModel } from "../src/model/BaseModel.js";\nnew BaseModel().dispose();\n');
    const [, missing, report] = runCheck();
    assert.deepEqual(missing, ["IntroModel"]);
    assert.ok(report.missing[0].why.includes("inherits dispose() from BaseModel"));
  });

  test("abstract base is covered by a covered subclass", () => {
    write({
      "src/model/BaseModel.ts": "export abstract class BaseModel {\n  public dispose(): void {}\n}\n",
      "src/model/IntroModel.ts": "export class IntroModel extends BaseModel {}\n",
    });
    suite('import { IntroModel } from "../src/model/IntroModel.js";\nnew IntroModel().dispose();\n');
    const [code, missing] = runCheck();
    assert.deepEqual([code, missing], [0, []]);
  });

  test("dispose emitter cleanup is reported not flagged", () => {
    write({
      "src/view/LabelNode.ts":
        'import { Node } from "scenerystack/scenery";\n' +
        "export class LabelNode extends Node {\n" +
        "  private readonly disposeLabelNode: () => void;\n" +
        "  public constructor() {\n    super();\n" +
        "    this.disposeLabelNode = () => undefined;\n" +
        "    this.disposeEmitter.addListener(() => this.disposeLabelNode());\n  }\n}\n",
      "src/view/Typed.ts":
        "export abstract class Typed {\n  public abstract dispose(): void;\n  public dispose2(): void {}\n}\n",
    });
    const [code, missing, report] = runCheck();
    assert.deepEqual([code, missing], [0, []]);
    assert.deepEqual(report.disposeEmitterOnly, ["LabelNode"]);
  });

  test("screen view and sim classes are skipped", () => {
    write({
      "src/intro/IntroScreenView.ts": nodeWithDispose("IntroScreenView"),
      "src/DemoSim.ts": nodeWithDispose("DemoSim"),
    });
    const [code, missing] = runCheck();
    assert.deepEqual([code, missing], [0, []]);
  });

  test("screen view descendants are skipped whatever their name", () => {
    const base =
      'import { ScreenView } from "scenerystack/sim";\n' +
      "export class SharedView extends ScreenView {\n" +
      "  public override dispose(): void {\n    super.dispose();\n  }\n}\n";
    const child = 'import { SharedView } from "./SharedView.js";\nexport class LessonView extends SharedView {}\n';
    write({
      "src/common/SharedView.ts": base,
      "src/common/LessonView.ts": child,
      "src/common/Panel.ts": nodeWithDispose("PlainPanel"),
    });
    const [code, missing] = runCheck();
    assert.deepEqual([code, missing], [1, ["PlainPanel"]]);
  });

  test("capability tag on class doc is not flagged", () => {
    const gpu = nodeWithDispose("GpuEngine").replace(
      "export class GpuEngine",
      "/**\n * Engine.\n * @memoryLeakRequires webgpu needs a GPUDevice\n */\nexport class GpuEngine",
    );
    const unknown = nodeWithDispose("OddEngine").replace(
      "export class OddEngine",
      "/** @memoryLeakRequires quantum */\nexport class OddEngine",
    );
    const detached = nodeWithDispose("FarEngine").replace(
      "export class FarEngine",
      "/** @memoryLeakRequires webgl */\nconst x = 1;\nexport class FarEngine",
    );
    write({ "src/gpu/GpuEngine.ts": gpu, "src/gpu/OddEngine.ts": unknown, "src/gpu/FarEngine.ts": detached });
    const [code, missing, report] = runCheck();
    assert.deepEqual([code, missing], [1, ["FarEngine", "OddEngine"]]);
    assert.deepEqual(report.requiresCapability, { GpuEngine: "webgpu" });
  });

  test("carve out hides gap and orphans are reported", () => {
    write({
      "src/view/FooNode.ts": nodeWithDispose("FooNode"),
      "src/model/Recording.ts": "export class CartTrace {}\nexport class Recording {\n  public dispose(): void {}\n}\n",
      "AGENTS.md":
        "# Demo\n\n## Compliance carve-outs\n\n" +
        "- `memory-leak:FooNode` — needs a laid-out screen.\n" +
        "- `memory-leak:CartTrace` — no dispose() of its own.\n" +
        "- `memory-leak:Recording` — covered elsewhere.\n\n## Testing\n",
    });
    suite('import { Recording } from "../src/model/Recording.js";\nnew Recording().dispose();\n');
    const [code, missing, report] = runCheck();
    assert.deepEqual([code, missing], [0, []]);
    assert.deepEqual(report.orphaned, ["CartTrace", "Recording"]);
  });

  test("text output keeps the coverage script format", () => {
    write({ "src/view/FooNode.ts": nodeWithDispose("FooNode") });
    const result = spawnSync("bash", [path.join(BATON, "scripts/check-memory-leak-coverage.sh"), sim], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout.trim(), "Demo: FooNode");
  });
});
