import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHAPED = new Set([
  "shell-main",
  "shell-init",
  "shell-i18n",
  "shell-preferences",
  "shell-screens",
  "catalog-screens",
  "sim-config",
  "docs-readme",
  "docs-agents",
  "docs-credits",
  "test-floor",
]);

const PASSING = {
  "src/main.ts": 'import "./brand.js";\n',
  "src/demo/DemoScreen.ts": "export class DemoScreen {}\n",
  "src/demo/view/DemoScreenView.ts":
    'import { VBox } from "scenerystack/scenery";\n' +
    'import { Checkbox } from "scenerystack/sun";\n' +
    'import { optionize } from "scenerystack/phet-core";\n' +
    "export const box = new VBox({ accessibleHelpText: h });\n" +
    "box.addAccessibleContextResponse(r);\n",
  "src/demo/view/DemoKeyboardHelpContent.ts": "export const s = new SliderControlsKeyboardHelpSection();\n",
  "src/preferences/demoQueryParameters.ts": "export const q = QueryStringMachine.getAll({});\n",
};

describe("skill conformance", () => {
  let directory;
  let sim;

  const write = (files) => {
    for (const [rel, text] of Object.entries(files)) {
      const file = path.join(sim, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    }
  };

  const runCheck = (...flags) => {
    const result = spawnSync(
      process.execPath,
      [path.join(BATON, "scripts/check-skill-conformance.mjs"), "--dir", sim, "--json", ...flags],
      { encoding: "utf8" },
    );
    const probes = Object.fromEntries(JSON.parse(result.stdout)[0].probes.map((p) => [p.id, p]));
    return /** @type {[number, Record<string, any>]} */ ([result.status, probes]);
  };

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "skill-conformance-"));
    sim = path.join(directory, "Demo");
    write(PASSING);
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  test("step-back button needs its own name", () => {
    const control = (options) => ({
      "src/demo/view/TimeNode.ts": `const t = new TimeControlNode(p, { playPauseStepButtonOptions: { includeStepBackwardButton: true, stepBackwardButtonOptions: { ${options} } } });\n`,
    });
    write(control("listener: () => back()"));
    assert.equal(runCheck()[1]["step-back-name"].status, "gap");
    write(control("listener: () => back(), accessibleName: a11y.backStringProperty"));
    assert.equal(runCheck()[1]["step-back-name"].status, "follow");
  });

  test("a slider with keyboardStep needs shiftKeyboardStep", () => {
    write({ "src/demo/view/S.ts": "const s = new HSlider(p, r, { keyboardStep: 1 });\n" });
    assert.equal(runCheck()[1]["slider-shift-step"].status, "gap");
    write({ "src/demo/view/S.ts": "const s = new HSlider(p, r, { keyboardStep: 1, shiftKeyboardStep: 0.1 });\n" });
    assert.equal(runCheck()[1]["slider-shift-step"].status, "follow");
  });

  test("template shaped sim follows every probe", () => {
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    const statuses = new Set(
      Object.entries(probes)
        .filter(([id]) => !SHAPED.has(id))
        .map(([, p]) => p.status),
    );
    assert.deepEqual(statuses, new Set(["follow", "n/a"]));
  });

  test("enum is a failing gap", () => {
    write({ "src/demo/model/Mode.ts": "export enum Mode { A, B }\n" });
    const [code, probes] = runCheck();
    assert.equal(code, 1);
    assert.equal(probes["coding-conventions"].status, "gap");
    assert.equal(probes["coding-conventions"].path, "src/demo/model/Mode.ts");
  });

  test("pattern inside a comment is not a hit", () => {
    write({ "src/demo/model/Notes.ts": "/** Never write `new Audio()` or `enum X {}` here. */\n// location.search\n" });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes.sound.status, "n/a");
  });

  test("unused strings opt in and path scoped exceptions", () => {
    write({
      "src/i18n/strings_en.json": JSON.stringify({
        lesson: { finiteAnswer: "a", hint: "b" },
        other: { staleAnswer: "c", used: "d", label: "e" },
      }),
      "src/view.ts": 'strings.usedStringProperty; lookup("other.label"); // hintStringProperty',
    });
    assert.ok(!("unused-strings" in runCheck()[1]));
    const [code, probes] = runCheck("--unused-strings", "--name", "LimitExplorer");
    assert.equal(code, 0);
    const probe = probes["unused-strings"];
    assert.equal(probe.status, "gap");
    assert.equal(probe.detail, "2 possibly unused string keys — lesson.hint, other.staleAnswer");
    assert.equal(runCheck("--unused-strings", "--strict")[0], 1);
  });

  test("shared help only flags screen without control", () => {
    const screen = (name, body) =>
      'import { Help } from "./DemoKeyboardHelpContent.js";\n' +
      'import { build } from "./controls.js";\n' +
      `export class ${name} extends Screen<Model, View> { help = new Help(); ${body} }`;
    const helpPath = "src/demo/DemoKeyboardHelpContent.ts";
    const dialog =
      "export class Help extends TwoColumnKeyboardHelpContent { constructor() {" +
      "super([new ComboBoxKeyboardHelpSection()], [new BasicActionsKeyboardHelpSection()]); } }";
    write({
      "src/demo/DemoScreen.ts": screen("DemoScreen", "view = build();"),
      "src/demo/OtherScreen.ts": screen("OtherScreen", ""),
      "src/demo/controls.ts": 'export { build } from "./factory.js";',
      "src/demo/factory.ts":
        "export function make() { return new ComboBox<Item>(); }\n" + "export function build() { return make(); }",
      [helpPath]: dialog,
    });
    const probe = runCheck()[1]["keyboard-help-sections"];
    assert.equal(probe.path, "src/demo/OtherScreen.ts");
    assert.ok(probe.detail.includes("OtherScreen: ComboBox"));
    assert.ok(!probe.detail.includes("DemoScreen"));
    write({
      [helpPath]: dialog.replaceAll(
        "new ComboBoxKeyboardHelpSection()",
        "...(options?.includeComboBox ? [new ComboBoxKeyboardHelpSection()] : [])",
      ),
    });
    assert.equal(runCheck()[1]["keyboard-help-sections"].status, "follow");
    write({ [helpPath]: dialog.replaceAll("new ComboBoxKeyboardHelpSection()", "") });
    assert.ok(runCheck()[1]["keyboard-help-sections"].detail.includes("DemoScreen: ComboBox"));
  });

  test("conditional control in shared view needs one listing", () => {
    const screen = (helpClass, helpFile, name, helpNew, flag) =>
      `import { ${helpClass} } from "./${helpFile}.js";\n` +
      'import { SharedView } from "./SharedView.js";\n' +
      `export class ${name}Screen extends Screen<Model, View> { help = new ${helpNew}(); view = new SharedView(${flag}); }`;
    const dialog = (name, sections) =>
      `export class ${name} extends TwoColumnKeyboardHelpContent { constructor() {` +
      `super([${sections}], [new BasicActionsKeyboardHelpSection()]); } }`;
    write({
      "src/demo/DriveScreen.ts": screen("DriveHelp", "DriveKeyboardHelp", "Drive", "DriveHelp", "true"),
      "src/demo/AppliesScreen.ts": screen("AppliesHelp", "AppliesKeyboardHelp", "Applies", "AppliesHelp", "false"),
      "src/demo/DriveKeyboardHelp.ts": dialog("DriveHelp", "new TimeControlsKeyboardHelpSection()"),
      "src/demo/AppliesKeyboardHelp.ts": dialog("AppliesHelp", ""),
      "src/demo/SharedView.ts":
        "export class SharedView { constructor(drive: boolean) {\n" +
        "  if (drive) { this.time = new TimeControlNode(p, {}); } else { this.reveal = 1; }\n" +
        "  this.children = [...(drive ? [new ComboBox(items, p)] : [])];\n" +
        "} }",
    });
    const probe = runCheck()[1]["keyboard-help-sections"];
    assert.equal(probe.status, "gap");
    assert.ok(probe.detail.includes("ComboBox (built conditionally in a shared view"));
    assert.ok(!probe.detail.includes("TimeControlNode"));
    write({
      "src/demo/DriveKeyboardHelp.ts": dialog(
        "DriveHelp",
        "new TimeControlsKeyboardHelpSection(), new ComboBoxKeyboardHelpSection()",
      ),
    });
    assert.equal(runCheck()[1]["keyboard-help-sections"].status, "follow");
    write({ "src/demo/SharedView.ts": "export class SharedView { constructor() { this.s = new HSlider(p, r); } }" });
    assert.ok(runCheck()[1]["keyboard-help-sections"].detail.includes("AppliesScreen: slider"));
  });

  test("number control with hidden slider is not a slider", () => {
    write({
      "src/demo/DemoScreen.ts":
        'import { Help } from "./view/DemoKeyboardHelpContent.js";\n' +
        'import { OPTIONS } from "./options.js";\n' +
        "class DemoScreen extends Screen<Model, View> { help = new Help(); " +
        "c = new NumberControl(t, p, r, { ...OPTIONS, delta: 1 }); }",
      "src/demo/options.ts":
        "export const OPTIONS = { arrowButtonOptions: { scale: 1 }, sliderOptions: { visible: false } };",
      "src/demo/view/DemoKeyboardHelpContent.ts":
        "export class Help extends TwoColumnKeyboardHelpContent { constructor() {" +
        "super([], [new BasicActionsKeyboardHelpSection()]); } }",
    });
    assert.equal(runCheck()[1]["keyboard-help-sections"].status, "follow");
    write({ "src/demo/options.ts": "export const OPTIONS = { sliderOptions: { visible: true } };" });
    assert.ok(runCheck()[1]["keyboard-help-sections"].detail.includes("DemoScreen: slider"));
  });

  test("alternative controls justify stock help", () => {
    write({
      "src/demo/DemoScreen.ts":
        'import { Help } from "./view/DemoKeyboardHelpContent.js";\n' +
        "class DemoScreen extends Screen<Model, View> { help = new Help(); " +
        "picker = new NumberPicker(); marker = AccessibleSlider(Node, 0); }",
      "src/demo/view/DemoKeyboardHelpContent.ts":
        "export class Help extends TwoColumnKeyboardHelpContent { constructor() {" +
        "super([new SpinnerControlsKeyboardHelpSection(), new SliderControlsKeyboardHelpSection()]," +
        " [new BasicActionsKeyboardHelpSection()]); } }",
    });
    assert.equal(runCheck()[1]["keyboard-help-sections"].status, "follow");
  });

  test("keyboard help stub is a gap", () => {
    write({ "src/demo/view/DemoKeyboardHelpContent.ts": "export const s = new BasicActionsKeyboardHelpSection();\n" });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes["keyboard-help-dialog"].status, "gap");
  });

  test("help extending a shared package base reads the base", () => {
    write({
      "src/demo/DemoScreen.ts":
        'import { DemoKeyboardHelpContent } from "./view/DemoKeyboardHelpContent.js";\n' +
        'import { DemoScreenView } from "./view/DemoScreenView.js";\n' +
        "export class DemoScreen extends Screen<M, V> { c = () => new DemoScreenView(); " +
        "h = () => new DemoKeyboardHelpContent(); }\n",
      "src/demo/view/DemoScreenView.ts":
        'import { VideoScreenView } from "@openlyceum/keystone/video/view/VideoScreenView.js";\n' +
        "export class DemoScreenView extends VideoScreenView {}\n",
      "src/demo/view/DemoKeyboardHelpContent.ts":
        'import { VideoKeyboardHelpContent } from "@openlyceum/keystone/video/view/VideoKeyboardHelpContent.js";\n' +
        "export class DemoKeyboardHelpContent extends VideoKeyboardHelpContent {}\n",
    });
    let [, probes] = runCheck();
    assert.equal(probes["keyboard-help-dialog"].status, "gap");
    assert.ok(probes["keyboard-help-sections"].detail.includes("DemoScreen: BasicActions"));
    write({
      "node_modules/@openlyceum/keystone/src/video/view/VideoKeyboardHelpContent.ts":
        "export class VideoKeyboardHelpContent extends TwoColumnKeyboardHelpContent {\n" +
        "  constructor() { super([new SliderControlsKeyboardHelpSection()], " +
        "[new BasicActionsKeyboardHelpSection()]); }\n}\n",
      "node_modules/@openlyceum/keystone/src/video/view/VideoScreenView.ts":
        "export class VideoScreenView { s = new HSlider(p, r); }\n",
    });
    [, probes] = runCheck();
    assert.equal(probes["keyboard-help-dialog"].status, "follow");
    assert.equal(probes["keyboard-help-sections"].status, "follow");
  });

  test("model view transform in model is a gap", () => {
    write({ "src/demo/model/DemoModel.ts": "export const t = ModelViewTransform2.createIdentity();\n" });
    const [, probes] = runCheck();
    assert.equal(probes["model-view-transform"].status, "gap");
  });

  test("warn probe reports without failing unless strict", () => {
    write({ "src/demo/view/HandleNode.ts": "export const d = new DragListener({});\n" });
    const [code, probes] = runCheck();
    assert.equal(probes["drag-listener"].status, "gap");
    assert.equal(code, 0);
    assert.equal(runCheck("--strict")[0], 1);
  });

  test("missing common api patterns are advisory", () => {
    write({ "src/demo/view/DemoScreenView.ts": "export class DemoScreenView {}\n" });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    for (const name of ["optionize", "layout", "ui-controls"]) {
      assert.equal(probes[name].status, "gap", name);
      assert.equal(probes[name].level, "warn", name);
    }
    assert.equal(runCheck("--strict")[0], 1);
  });

  test("keyboard drag satisfies drag listener", () => {
    write({ "src/demo/view/HandleNode.ts": "new DragListener({});\nnew KeyboardDragListener({});\n" });
    const [, probes] = runCheck();
    assert.equal(probes["drag-listener"].status, "follow");
  });

  test("carve out bullet approves a gap", () => {
    write({
      "src/demo/model/Mode.ts": "export enum Mode { A, B }\n",
      "AGENTS.md": "# Demo\n\n## Compliance carve-outs\n\n- `skill:coding-conventions`: generated enum\n",
    });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes["coding-conventions"].status, "carved-out");
  });

  test("prose mention is not a carve out", () => {
    write({
      "src/demo/model/Mode.ts": "export enum Mode { A, B }\n",
      "AGENTS.md": "## Compliance carve-outs\n\nWe once discussed `skill:coding-conventions` here.\n",
    });
    assert.equal(runCheck()[0], 1);
  });

  test("sound manager requires supports sound", () => {
    write({ "src/demo/view/Sounds.ts": "soundManager.addSoundGenerator(x);\n", "src/init.ts": "export {};\n" });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes.sound.status, "gap");
    write({ "src/init.ts": "init({ supportsSound: true });\n" });
    assert.equal(runCheck()[1].sound.status, "follow");
  });

  test("pointer only note satisfies drag listener", () => {
    write({ "src/demo/view/HandleNode.ts": "// Pointer-only: the slider owns the arrows.\nnew DragListener({});\n" });
    const [, probes] = runCheck();
    assert.equal(probes["drag-listener"].status, "follow");
  });

  test("keyboard drag elsewhere does not cover a bare file", () => {
    write({
      "src/demo/view/HandleNode.ts": "new RichDragListener({});\n",
      "src/demo/view/FieldNode.ts": "new DragListener({});\n",
    });
    const [, probes] = runCheck();
    assert.equal(probes["drag-listener"].status, "gap");
    assert.equal(probes["drag-listener"].path, "src/demo/view/FieldNode.ts");
  });

  test("offscreen canvas painted through scenery is allowed", () => {
    write({
      "src/demo/view/HeatmapNode.ts":
        'const buffer = document.createElement("canvas");\n' +
        'const context = buffer.getContext("2d");\n' +
        "export const image = new Image(buffer);\n",
    });
    const [, probes] = runCheck();
    assert.equal(probes["custom-drawing"].status, "follow");
  });

  test("canvas shown through a dom node is a gap", () => {
    write({
      "src/demo/view/LensNode.ts":
        'const lensCanvas = document.createElement("canvas");\n' + "export const node = new DOM(lensCanvas);\n",
    });
    const [, probes] = runCheck();
    assert.equal(probes["custom-drawing"].status, "gap");
  });

  test("screen name required even for single screen", () => {
    write({
      "src/main.ts": 'import "./brand.js";\nnew DemoScreen({ tandem: t });\n',
      "src/demo/DemoScreen.ts": "export class DemoScreen extends Screen<M, V> {}\n",
    });
    let [code, probes] = runCheck();
    assert.equal(code, 1);
    assert.equal(probes["screen-name"].status, "gap");
    assert.equal(probes["screen-name"].level, "fail");

    write({ "src/main.ts": 'import "./brand.js";\nnew DemoScreen({ name: s, tandem: t });\n' });
    [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes["screen-name"].status, "follow");
  });

  test("screen name can be supplied by screen subclass or parent", () => {
    write({
      "src/main.ts": 'import "./brand.js";\nnew ChildScreen({ tandem: t });\n',
      "src/common/BaseScreen.ts":
        "export class BaseScreen extends Screen<M, V> { constructor() { super(m, v, { name: s }); } }\n",
      "src/demo/ChildScreen.ts": "export class ChildScreen extends BaseScreen {}\n",
    });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes["screen-name"].status, "follow");
  });

  test("accessible context response is advisory and accepts all context apis", () => {
    write({
      "src/demo/view/DemoScreenView.ts":
        'import { VBox } from "scenerystack/scenery";\n' +
        'import { Checkbox } from "scenerystack/sun";\n' +
        'import { optionize } from "scenerystack/phet-core";\n' +
        "// addAccessibleContextResponse in comment does not count\n" +
        "export const box = new VBox({ accessibleHelpText: h });\n" +
        "box.addAccessibleObjectResponse(v);\n",
    });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes["accessible-context-response"].status, "gap");
    assert.equal(probes["accessible-context-response"].level, "warn");
    assert.equal(runCheck("--strict")[0], 1);

    for (const snippet of [
      "box.addAccessibleContextResponse(r);\n",
      "box.addAccessibleResponse(r);\n",
      "new Checkbox(p, c, { accessibleContextResponseChecked: r });\n",
      "new Slider(p, range, { pdomCreateContextResponseAlert: () => r });\n",
    ]) {
      write({ "src/demo/view/Responds.ts": snippet });
      const [, snippetProbes] = runCheck();
      assert.equal(snippetProbes["accessible-context-response"].status, "follow", snippet.trim());
    }
  });

  test("accessible help text is advisory and ignores behavior option", () => {
    write({
      "src/demo/view/DemoScreenView.ts":
        'import { VBox } from "scenerystack/scenery";\n' +
        'import { Checkbox } from "scenerystack/sun";\n' +
        'import { optionize } from "scenerystack/phet-core";\n' +
        "// accessibleHelpText in comment does not count\n" +
        "export const box = new VBox({ accessibleHelpTextBehavior: fn });\n" +
        "box.addAccessibleContextResponse(r);\n",
    });
    const [code, probes] = runCheck();
    assert.equal(code, 0);
    assert.equal(probes["accessible-help-text"].status, "gap");
    assert.equal(probes["accessible-help-text"].level, "warn");
    assert.equal(runCheck("--strict")[0], 1);

    for (const snippet of [
      "export const n = new Node({ accessibleHelpText: h });\n",
      "n.setAccessibleHelpText(h);\n",
      "export const z = new ZoomButtonGroup(p, { accessibleHelpTextZoomIn: h });\n",
    ]) {
      write({ "src/demo/view/Help.ts": snippet });
      const [, snippetProbes] = runCheck();
      assert.equal(snippetProbes["accessible-help-text"].status, "follow", snippet.trim());
    }
  });

  describe("voicing", () => {
    const VOICING_PROBES = [
      "voicing-raw-queue",
      "voicing-audio-preferences",
      "voicing-silent-alerts",
      "voicing-unvoiced-focusable",
    ];
    const voicingOn = () => write({ "src/init.ts": "init({\n  supportsVoicing: true,\n});\n" });

    test("probes are n/a without Voicing and dead code is a gap", () => {
      let [code, probes] = runCheck();
      assert.equal(code, 0);
      for (const id of VOICING_PROBES) assert.equal(probes[id].status, "n/a", id);
      assert.equal(probes["voicing-dead-code"].status, "follow");

      write({ "src/demo/view/Speaks.ts": "node.voicingSpeakContextResponse({ contextResponse: r });\n" });
      [code, probes] = runCheck();
      assert.equal(code, 1);
      assert.equal(probes["voicing-dead-code"].status, "gap");
      assert.equal(probes["voicing-dead-code"].path, "src/demo/view/Speaks.ts");
    });

    test("voiced sim that speaks through nodes follows every probe", () => {
      voicingOn();
      write({
        "src/main.ts": 'import "./brand.js";\naudioOptions: { supportsVoicing: true },\n',
        "src/demo/view/DemoScreenView.ts":
          'import { VBox } from "scenerystack/scenery";\n' +
          'import { Checkbox } from "scenerystack/sun";\n' +
          'import { optionize } from "scenerystack/phet-core";\n' +
          "export const box = new VBox({ accessibleHelpText: h });\n" +
          "box.addAccessibleContextResponse(r);\n" +
          "alertNode.voicingSpeakContextResponse({ contextResponse: r });\n",
        "src/demo/view/Bob.ts":
          "export class Bob extends Voicing(Node) { constructor() { super({ focusable: true }); } }\n",
      });
      const [code, probes] = runCheck();
      assert.equal(code, 0);
      for (const id of VOICING_PROBES) assert.equal(probes[id].status, "follow", id);
      assert.equal(probes["voicing-dead-code"].status, "n/a");
    });

    test("each probe flags its gap", () => {
      voicingOn();
      write({
        "src/main.ts":
          'import "./brand.js";\naudioOptions: { supportsVoicing: true, customPreferences: [ { createContent } ] },\n',
        "src/demo/view/Queue.ts": "voicingUtteranceQueue.addToBack(u);\n",
        "src/demo/view/Bare.ts": 'export const n = new Node({ tagName: "div", focusable: true });\n',
      });
      const [code, probes] = runCheck();
      assert.equal(code, 1);
      assert.equal(probes["voicing-raw-queue"].path, "src/demo/view/Queue.ts");
      assert.equal(probes["voicing-audio-preferences"].status, "gap");
      assert.equal(probes["voicing-silent-alerts"].path, "src/demo/view/DemoScreenView.ts");
      assert.equal(probes["voicing-unvoiced-focusable"].path, "src/demo/view/Bare.ts");
      for (const id of ["voicing-raw-queue", "voicing-audio-preferences"]) assert.equal(probes[id].level, "fail", id);
      for (const id of ["voicing-silent-alerts", "voicing-unvoiced-focusable"])
        assert.equal(probes[id].level, "warn", id);
      assert.equal(probes["voicing-dead-code"].level, "fail");
    });

    test("a node voiced elsewhere and customPreferences outside audioOptions pass", () => {
      voicingOn();
      write({
        "src/main.ts":
          'import "./brand.js";\naudioOptions: { supportsVoicing: true },\nsimulationOptions: { customPreferences: [] },\n',
        "src/demo/view/DemoScreenView.ts":
          "slider.voicingObjectResponse = v;\nnew Slider(p, r, { pdomCreateContextResponseAlert: f });\n",
        "src/demo/view/Arena.ts":
          "root.focusable = true;\nroot.accessibleNameBehavior = Voicing.BASIC_ACCESSIBLE_NAME_BEHAVIOR;\n",
      });
      const [, probes] = runCheck();
      assert.equal(probes["voicing-audio-preferences"].status, "follow");
      assert.equal(probes["voicing-silent-alerts"].status, "follow");
      assert.equal(probes["voicing-unvoiced-focusable"].status, "follow");
    });
  });
});
