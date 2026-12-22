import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function node(script) {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: path.join(BATON, "scripts"),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "conformance-test-"));
}

const CATALOG = {
  organization: "OpenLyceum",
  repos: [
    {
      name: "Demo",
      displayName: "Demo Sim",
      isSimulation: true,
      framework: "SceneryStack",
      status: "active",
      lineage: "phet-port",
      upstream: { org: "PhET" },
      screens: [{ id: "demo" }],
    },
  ],
};

const SCREEN_OPTIONS = `      name: screenNames.demoStringProperty,
      tandem: Tandem.ROOT.createTandem("demoScreen"),
      backgroundColorProperty: DemoColors.backgroundColorProperty,
      createKeyboardHelpNode: () => new DemoKeyboardHelpContent(),
`;

const SIM = {
  "package.json": JSON.stringify({
    name: "demo",
    license: "AGPL-3.0-or-later",
    scripts: { dev: "vite", test: "vitest run" },
    openlyceum: { template: "abc" },
  }),
  "src/main.ts": `import "./brand.js";
import { onReadyToLaunch, PreferencesModel, Sim } from "scenerystack/sim";
import { Tandem } from "scenerystack/tandem";
import { DemoScreen } from "./demo/DemoScreen.js";
import { StringManager } from "./i18n/StringManager.js";

onReadyToLaunch(() => {
  const screenNames = StringManager.getInstance().getScreenNames();
  const screens = [
    new DemoScreen({
__OPTIONS__    }),
  ];
  const sim = new Sim(titleProperty, screens, {
    preferencesModel: new PreferencesModel({
      visualOptions: { supportsProjectorMode: true, supportsInteractiveHighlights: true },
      localizationOptions: { supportsDynamicLocale: true },
    }),
  });
  sim.start();
});
`.replace("__OPTIONS__", SCREEN_OPTIONS),
  "src/demo/DemoScreen.ts": `import { optionize } from "scenerystack/phet-core";
import { Screen } from "scenerystack/sim";
import { DemoModel } from "./model/DemoModel.js";
import { DemoScreenView } from "./view/DemoScreenView.js";

export class DemoScreen extends Screen<DemoModel, DemoScreenView> {
  public constructor(providedOptions: DemoScreenOptions) {
    const options = optionize<DemoScreenOptions, SelfOptions, ScreenOptions>()({}, providedOptions);
    super(() => new DemoModel(), (model) => new DemoScreenView(model), options);
  }
}
`,
  "src/demo/model/DemoModel.ts": "export class DemoModel {\n  public reset(): void {}\n}\n",
  "src/demo/view/DemoScreenView.ts": `import { ScreenView } from "scenerystack/sim";
import { VBox } from "scenerystack/scenery";
import { Checkbox } from "scenerystack/sun";

export class DemoScreenView extends ScreenView {
  public constructor(model: DemoModel) {
    super({ screenSummaryContent: new DemoScreenSummaryContent(model) });
    const box = new VBox({ accessibleHelpText: h });
    box.addAccessibleContextResponse(r);
  }
}
`,
  "src/demo/view/DemoKeyboardHelpContent.ts": "export const s = new SliderControlsKeyboardHelpSection();\n",
  "src/init.ts": `import { init, madeWithSceneryStackSplashDataURI } from "scenerystack/init";
import { version } from "../package.json";

init({
  name: "demo",
  availableLocales: ["en"],
  version,
  brand: "made-with-scenerystack",
  locale: "en",
  splashDataURI: madeWithSceneryStackSplashDataURI,
  allowLocaleSwitching: true,
  colorProfiles: ["default", "projector"],
});
`,
  "src/i18n/StringManager.ts": `import { LocalizedString } from "scenerystack/chipper";
import strings_en from "./strings_en.json";

const StringsProperties = LocalizedString.getNestedStringProperties({ en: strings_en });
`,
  "src/i18n/strings_en.json": JSON.stringify({
    a11y: {
      demo: { screenSummary: { playArea: "Play.", controlArea: "Controls.", interactionHint: "Hint." } },
      common: {},
    },
  }),
  "src/preferences/DemoPreferencesModel.ts": `export class DemoPreferencesModel {
  public constructor() {
    demo.register("DemoPreferencesModel", DemoPreferencesModel);
  }
  public reset(): void {}
}
`,
  "src/preferences/DemoPreferencesNode.ts": "export const node = new Checkbox(property, label);\n",
  "sim.config.json": JSON.stringify({ title: "Demo Sim", shortName: "Demo" }),
  "README.md": `# Demo Sim

## Features

- Demonstrates things. Live demo: https://openlyceum.github.io/Demo/

## Quick Start

Requires Node 26.

## Scripts

| Command | What it does |
|---|---|
| \`npm run dev\` | Dev server |
| \`npm test\` | Unit tests |

## Tech Stack

SceneryStack.

## License

GNU Affero General Public License v3.0 or later.

## Contributing

See the org guide.
`,
  "AGENTS.md": `# Demo Sim

## Project

A demo.

## Key files

- \`src/main.ts\`

## Accessibility

Every control has an accessible name and a context response.

## Compliance carve-outs

- \`connectSrc\`: talks to the demo telemetry endpoint. (review: 2099-01)

## Testing

\`tests/demo/DemoModel.test.ts\` covers the model.
`,
  "CREDITS.md": "# Credits — Demo Sim\n\nAdapted from a PhET Interactive Simulations original.\n",
  "tests/demo/DemoModel.test.ts": `import { describe, it } from "vitest";
import { DemoModel } from "../../src/demo/model/DemoModel.js";

describe("DemoModel", () => {
  it("resets", () => new DemoModel().reset());
});
`,
  "tests/soak/headless.soak.ts": "const screens = [new DemoScreen({ tandem })];\n",
};

describe("shaped probes", () => {
  let directory;
  let sim;
  let catalog;

  const write = (files) => {
    for (const [rel, text] of Object.entries(files)) {
      const file = path.join(sim, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    }
  };

  const edit = (rel, oldText, newText) => {
    const file = path.join(sim, rel);
    const text = fs.readFileSync(file, "utf8");
    assert.ok(text.includes(oldText), `${JSON.stringify(oldText)} not found in ${rel}`);
    fs.writeFileSync(file, text.replaceAll(oldText, newText));
  };

  const probes = () => {
    const result = spawnSync(
      process.execPath,
      [path.join(BATON, "scripts/check-skill-conformance.mjs"), "--json", "--dir", sim],
      { encoding: "utf8", env: { ...process.env, FLEET_CATALOG: catalog } },
    );
    return Object.fromEntries(JSON.parse(result.stdout)[0].probes.map((p) => [p.id, p]));
  };

  const assertGap = (probe, fragment) => {
    const p = probes()[probe];
    assert.equal(p.status, "gap", JSON.stringify(p));
    assert.ok(p.detail.includes(fragment), `${JSON.stringify(fragment)} not in ${JSON.stringify(p.detail)}`);
    assert.ok(p.findingId.startsWith(`skill/${probe}:Demo:`), p.findingId);
  };

  beforeEach(() => {
    directory = makeTempDir();
    sim = path.join(directory, "Demo");
    catalog = path.join(directory, "repos.json");
    fs.writeFileSync(catalog, JSON.stringify(CATALOG));
    write(SIM);
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it("wired sim follows every shaped probe", () => {
    const all = probes();
    const shaped = [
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
    ];
    assert.deepEqual(
      Object.fromEntries(shaped.map((k) => [k, all[k].status])),
      Object.fromEntries(shaped.map((k) => [k, "follow"])),
    );
    assert.ok(shaped.every((k) => all[k].level === "warn"));
  });

  it("shell-main needs the template preference flags", () => {
    edit("src/main.ts", "supportsDynamicLocale: true", "supportsDynamicLocale: false");
    assertGap("shell-main", "supportsDynamicLocale");
  });

  it("shell-main needs a tandem per screen", () => {
    edit("src/main.ts", '      tandem: Tandem.ROOT.createTandem("demoScreen"),\n', "");
    assertGap("shell-main", "has no tandem");
  });

  it("shell-init rejects flags outside the allowed list", () => {
    edit("src/init.ts", "  version,\n", "  version,\n  supportsPanAndZoom: true,\n");
    assertGap("shell-init", "supportsPanAndZoom");
  });

  it("shell-i18n flags locale disagreement", () => {
    write({ "src/i18n/strings_fr.json": "{}" });
    assertGap("shell-i18n", "locale sets disagree");
  });

  it("shell-i18n flags non-standard a11y siblings", () => {
    write({
      "src/i18n/strings_en.json": JSON.stringify({
        a11y: {
          demo: { screenSummary: { playArea: "p", controlArea: "c", interactionHint: "h" } },
          sliders: {},
        },
      }),
    });
    assertGap("shell-i18n", "non-standard a11y siblings: sliders");
  });

  it("shell-i18n flags a11y.<screen>.voicing groups", () => {
    write({
      "src/i18n/strings_en.json": JSON.stringify({
        a11y: {
          demo: {
            screenSummary: { playArea: "p", controlArea: "c", interactionHint: "h" },
            voicing: { details: "d" },
          },
        },
      }),
    });
    assertGap("shell-i18n", "a11y.<screen>.voicing groups (move under screenSummary): demo");
  });

  it("shell-preferences flags an empty panel", () => {
    write({ "src/preferences/DemoPreferencesNode.ts": "export const node = new Text(title);\n" });
    assertGap("shell-preferences", "has no preference control");
  });

  it("shell-screens needs keyboard help", () => {
    edit("src/main.ts", "      createKeyboardHelpNode: () => new DemoKeyboardHelpContent(),\n", "");
    assertGap("shell-screens", "no createKeyboardHelpNode");
  });

  it("catalog screens must match main", () => {
    const edited = structuredClone(CATALOG);
    edited.repos[0].screens = [{ id: "demo" }, { id: "lab" }];
    fs.writeFileSync(catalog, JSON.stringify(edited));
    assertGap("catalog-screens", "in the catalog, not main.ts: lab");
  });

  it("sim-config permissions need a carve-out", () => {
    write({
      "sim.config.json": JSON.stringify({ title: "Demo Sim", shortName: "Demo", allowPermissions: ["camera"] }),
    });
    assertGap("sim-config", "allowPermissions is non-empty without a carve-out");
  });

  it("sim-config accepts carved-out connectSrc", () => {
    write({ "sim.config.json": JSON.stringify({ title: "Demo Sim", shortName: "Demo", connectSrc: ["https://x"] }) });
    assert.equal(probes()["sim-config"].status, "follow");
  });

  it("docs-readme scripts table must match package.json", () => {
    edit("README.md", "| `npm test` | Unit tests |\n", "");
    assertGap("docs-readme", "Scripts table lacks: test");
  });

  it("docs-readme license must say or later", () => {
    edit("README.md", "v3.0 or later.", "v3.0.");
    assertGap("docs-readme", "License section disagrees");
  });

  it("docs-agents flags the testing stub", () => {
    edit(
      "AGENTS.md",
      "`tests/demo/DemoModel.test.ts` covers the model.",
      "Add sim-specific unit tests under `tests/` as physics and UI logic land.",
    );
    assertGap("docs-agents", "Testing is the boilerplate stub");
  });

  it("docs-credits flags template leftovers", () => {
    write({ "CREDITS.md": "# Credits — SceneryStackTemplate\n\nPhET.\n" });
    assertGap("docs-credits", "SceneryStackTemplate");
  });

  it("docs-credits needs upstream credit", () => {
    write({ "CREDITS.md": "# Credits — Demo Sim\n\nWritten from scratch.\n" });
    assertGap("docs-credits", "no upstream credit");
  });

  it("test-floor soak screens must match main", () => {
    write({ "tests/soak/headless.soak.ts": "const screens = [new OtherScreen({ tandem })];\n" });
    assertGap("test-floor", "headless soak screens");
  });

  it("test-floor needs a model test", () => {
    fs.unlinkSync(path.join(sim, "tests/demo/DemoModel.test.ts"));
    assertGap("test-floor", "no executable unit test");
  });
});

describe("finding IDs", () => {
  let tmp;

  afterEach(() => {
    if (tmp) {
      fs.rmSync(tmp, { recursive: true, force: true });
      tmp = undefined;
    }
  });

  it("js tokens", () => {
    const out = node(
      'import { findingToken, findingId } from "./lib/findings.mjs";' +
        'console.log(JSON.stringify([findingToken("Missing src/Foo2Bar.ts (12 files)"), findingToken(""),' +
        ' findingToken("x".repeat(200)).length, findingId("drift", "differs", "Demo", "src/a.ts")]));',
    );
    assert.equal(out[0], "missing-src-foonbar-ts-n-files");
    assert.equal(out[1], "none");
    assert.equal(out[2], 96);
    assert.equal(out[3], "drift/differs:Demo:src-a-ts");
  });

  it("compliance IDs match the js token", () => {
    tmp = makeTempDir();
    const sim = path.join(tmp, "Bare");
    fs.mkdirSync(path.join(sim, "src"), { recursive: true });
    fs.writeFileSync(path.join(sim, "src/main.ts"), 'import "./other.js";\n');
    fs.writeFileSync(path.join(sim, "LICENSE"), "x\n");
    const result = spawnSync("bash", [path.join(BATON, "scripts/check-repo-compliance.sh"), "--local", "--json", sim], {
      encoding: "utf8",
      // GitHub Actions sets this to Baton, and the script takes the repo name from it.
      env: { ...process.env, GITHUB_REPOSITORY: "" },
    });
    const report = JSON.parse(result.stdout);
    assert.equal(report.result, "fail");
    assert.equal(report.sim, "Bare");
    const findings = report.findings;
    assert.ok(findings.some((f) => f.probe === "compliance/org-defaults"));
    const details = JSON.stringify(findings.map((f) => f.detail));
    const tokens = node(
      'import { findingToken } from "./lib/findings.mjs";' +
        `console.log(JSON.stringify(${details}.map(findingToken)));`,
    );
    const pairs = Math.min(findings.length, tokens.length);
    for (let i = 0; i < pairs; i++) {
      assert.equal(findings[i].id, `${findings[i].probe}:Bare:${tokens[i]}`);
    }
    assert.equal(new Set(findings.map((f) => f.id)).size, findings.length);
  });
});

describe("carve-outs", () => {
  it("parsing and expiry", () => {
    const out = node(
      String.raw`import { parseCarveOuts, isExpired } from "./lib/carve-outs.mjs";const md = "## Compliance carve-outs\n\n- ${"`"}skill:drag-listener${"`"}, ${"`"}src/a.ts${"`"}: reason here. (review: 2026-01, ref: #12)\n- ${"`"}knip.json${"`"}: permanent configuration choice.\n\n## Testing\n\n- ${"`"}not-a-carve-out${"`"}: ignored.\n";const b = parseCarveOuts(md);const now = new Date("2026-06-15T00:00:00Z");console.log(JSON.stringify({ b, expired: b.map((x) => isExpired(x.review, now)), sameMonth: isExpired("2026-06", now) }));`,
    );
    assert.equal(out.b.length, 2);
    assert.deepEqual(out.b[0].tokens, ["skill:drag-listener", "src/a.ts"]);
    assert.equal(out.b[0].review, "2026-01");
    assert.equal(out.b[0].kind, "temporary");
    assert.equal(out.b[1].kind, "permanent");
    assert.deepEqual(out.expired, [true, false]);
    assert.equal(out.sameMonth, false);
  });
});

const LEVEL_CASES = String.raw`
import { levelOf } from "./conformance-score.mjs";
const ok = { status: "pass" };
const base = () => ({
  sources: { compliance: ok, drift: ok, skill: { status: "pass", unknownProbes: [] }, carveOuts: ok, leakInventory: ok },
  findings: [], carveOuts: [], leakGaps: [], templateStamp: "s", expectedStamp: "s",
});
const warn = { source: "skill", level: "warn", id: "skill/x:D:t" };
const fail = { source: "skill", level: "fail", id: "skill/y:D:t" };
const with_ = (f) => { const r = base(); f(r); return levelOf(r).level; };
console.log(JSON.stringify({
  clean: with_(() => {}),
  complianceFail: with_((r) => { r.sources.compliance = { status: "fail" }; }),
  complianceMissing: with_((r) => { delete r.sources.compliance; }),
  drift: with_((r) => { r.sources.drift = { status: "fail" }; }),
  driftError: with_((r) => { r.sources.drift = { status: "error" }; }),
  driftErrorButFailGap: with_((r) => { r.sources.drift = { status: "error" }; r.findings.push(fail); }),
  failGap: with_((r) => r.findings.push(fail)),
  warnGap: with_((r) => r.findings.push(warn)),
  complianceWarn: with_((r) => { r.sources.compliance = { status: "warn" }; r.findings.push({ ...warn, source: "compliance" }); }),
  unknownProbe: with_((r) => { r.sources.skill.unknownProbes = ["shell-main"]; }),
  expired: with_((r) => r.carveOuts.push({ expired: true })),
  unread: with_((r) => r.carveOuts.push({ expired: false, unread: true })),
  leak: with_((r) => r.leakGaps.push("Foo")),
  stale: with_((r) => { r.templateStamp = "old"; }),
  leakUnknown: with_((r) => { r.sources.leakInventory = { status: "error" }; }),
}));
`;

describe("levels", () => {
  it("levels", () => {
    assert.deepEqual(node(LEVEL_CASES), {
      clean: "L3",
      complianceFail: "L0",
      complianceMissing: "unknown",
      drift: "L1",
      driftError: "unknown",
      driftErrorButFailGap: "L1",
      failGap: "L1",
      warnGap: "L2",
      complianceWarn: "L2",
      unknownProbe: "L2",
      expired: "L2",
      unread: "L2",
      leak: "L2",
      stale: "L2",
      leakUnknown: "L2",
    });
  });
});

const REPORT_CASES = String.raw`
import { mergeReport, issuePlan, parseGithubCheck, renderHtml, summaryMarkdown } from "./conformance-report.mjs";
const catalog = { organization: "OpenLyceum", repos: [
  { name: "A", isSimulation: true, status: "active" },
  { name: "B", isSimulation: true, status: "active" },
  { name: "C", isSimulation: true, status: "active" },
  { name: "D", isSimulation: true, status: "draft", private: true },
  { name: "E", isSimulation: true, status: "active" },
] };
const now = new Date("2026-12-20T12:00:00Z");
const recent = "2026-12-18T00:00:00Z";
const ok = { status: "pass" };
const score = (sim, over = {}) => ({
  sim, sha: "abc", generatedAt: recent, templateStamp: "s", expectedStamp: "s",
  sources: { compliance: ok, drift: ok, skill: { status: "pass", unknownProbes: [] }, carveOuts: ok, leakInventory: ok },
  findings: [], carveOuts: [], leakGaps: [], ...over,
});
const scores = [
  score("A"),
  score("B", { sources: { ...score("B").sources, compliance: { status: "fail" } },
               findings: [{ id: "compliance/x:B:t", source: "compliance", level: "fail", detail: "broken" }] }),
  score("C", { generatedAt: "2026-11-01T00:00:00Z" }),
  score("D"),
];
const health = [
  { sim: "A", generatedAt: recent, status: "pass", steps: {} },
  { sim: "B", generatedAt: recent, status: "pass", steps: {} },
  { sim: "E", generatedAt: recent, status: "fail", steps: { build: "fail" } },
];
const settings = parseGithubCheck("A: DRIFT\n  - has_wiki: want false, got true\nB: ok\nE: DRIFT\n  - PERMISSION: admin read needed\n\nok=1 drift=2 errors=0 total=3 mode=check\n");
const metadata = parseGithubCheck("ok=4 diff=0 errors=0 total=4 mode=check\n");
const records = mergeReport({ catalog, scores, health, metadata, settings, now });
const plan = Object.fromEntries(issuePlan(records).map((p) => [p.sim, p.action]));
const by = Object.fromEntries(records.map((r) => [r.sim, r]));
const html = renderHtml(records, { generatedAt: now.toISOString() });
console.log(JSON.stringify({
  sims: records.map((r) => r.sim),
  levels: Object.fromEntries(records.map((r) => [r.sim, r.level])),
  health: Object.fromEntries(records.map((r) => [r.sim, r.health.status])),
  plan,
  aSettings: by.A.sources.githubSettings.status,
  aFindingIds: by.A.findings.map((f) => f.id),
  eSettings: by.E.sources.githubSettings.status,
  noGithub: mergeReport({ catalog, scores, health, metadata: null, settings: null, now })[0].sources.githubSettings.status,
  bodyHasFinding: issuePlan(records).find((p) => p.sim === "B").body.includes("compliance/x:B:t"),
  htmlEscapes: renderHtml([{ ...records[0], sim: "<x>" }], {}).includes("&lt;x&gt;"),
  htmlRows: (html.match(/<tr data-level=/g) || []).length,
  summary: summaryMarkdown(records, "now").includes("| B | L0 | pass | 1 | 0 | 0 |"),
}));
`;

describe("report", () => {
  let tmp;

  beforeEach(() => {
    tmp = makeTempDir();
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("merge, issue plan, and rendering", () => {
    const out = node(REPORT_CASES);
    assert.deepEqual(out.sims, ["A", "B", "C", "E"]);
    assert.deepEqual(out.levels, { A: "L2", B: "L0", C: "unknown", E: "unknown" });
    assert.deepEqual(out.health, { A: "pass", B: "pass", C: "unknown", E: "fail" });
    assert.deepEqual(out.plan, { A: "close", B: "open", C: "keep", E: "open" });
    assert.equal(out.aSettings, "warn");
    assert.deepEqual(out.aFindingIds, ["github/settings:A:has-wiki-want-false-got-true"]);
    assert.equal(out.eSettings, "error");
    assert.equal(out.noGithub, "unknown");
    assert.equal(out.bodyHasFinding, true);
    assert.equal(out.htmlEscapes, true);
    assert.equal(out.htmlRows, 4);
    assert.equal(out.summary, true);
  });

  it("cli writes all outputs and placeholder", () => {
    const out = path.join(tmp, "report");
    const run = spawnSync(process.execPath, [path.join(BATON, "scripts/conformance-report.mjs"), "--out", out], {
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(fs.readdirSync(out).sort(), ["conformance.html", "conformance.json", "issues.json", "summary.md"]);
    const records = JSON.parse(fs.readFileSync(path.join(out, "conformance.json"), "utf8")).records;
    assert.ok(records.length > 0 && records.every((r) => r.level === "unknown"));
    assert.ok(JSON.parse(fs.readFileSync(path.join(out, "issues.json"), "utf8")).every((i) => i.action === "keep"));
    const placeholder = path.join(tmp, "pages");
    const placeholderRun = spawnSync(
      process.execPath,
      [path.join(BATON, "scripts/conformance-report.mjs"), "--placeholder", "--out", placeholder],
      { encoding: "utf8" },
    );
    assert.equal(placeholderRun.status, 0, placeholderRun.stderr);
    assert.ok(fs.readFileSync(path.join(placeholder, "conformance.html"), "utf8").includes("No conformance data"));
  });

  it("issue sync dry run uses only read calls", () => {
    fs.mkdirSync(path.join(tmp, "report"));
    fs.writeFileSync(
      path.join(tmp, "report/issues.json"),
      JSON.stringify([
        { sim: "A", action: "open", title: "conformance: A", body: "broken" },
        { sim: "B", action: "close", title: "conformance: B", body: null },
        { sim: "C", action: "open", title: "conformance: C", body: "new" },
      ]),
    );
    fs.writeFileSync(path.join(tmp, "report/summary.md"), "summary\n");
    const binDir = path.join(tmp, "bin");
    fs.mkdirSync(binDir);
    const log = path.join(tmp, "gh.log");
    const gh = path.join(binDir, "gh");
    fs.writeFileSync(
      gh,
      `#!/usr/bin/env bash
echo "$*" >> ${log}
case "$*" in
  *fleet-conformance-summary*) echo '[]' ;;
  "issue list"*) echo '[{"number": 7, "title": "conformance: A"}, {"number": 8, "title": "conformance: B"}]' ;;
  *) exit 1 ;;
esac
`,
    );
    fs.chmodSync(gh, 0o755);
    const result = spawnSync(
      "bash",
      [path.join(BATON, "scripts/sync-conformance-issues.sh"), path.join(tmp, "report")],
      {
        encoding: "utf8",
        env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    const calls = fs.readFileSync(log, "utf8").split("\n");
    if (calls.at(-1) === "") {
      calls.pop();
    }
    assert.ok(
      calls.every((c) => c.startsWith("issue list")),
      JSON.stringify(calls),
    );
    assert.ok(result.stdout.includes("dry-run: gh issue edit 7"), result.stdout);
    assert.ok(result.stdout.includes("dry-run: gh issue close 8"), result.stdout);
    assert.ok(
      result.stdout.includes("dry-run: gh issue create --repo OpenLyceum/Baton --title conformance:\\ C"),
      result.stdout,
    );
    assert.ok(result.stdout.includes("opened=1 updated=1 closed=1 mode=dry-run"), result.stdout);
  });
});
