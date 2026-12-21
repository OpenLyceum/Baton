import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STARTER = "src/common/SimPanel.ts!";

function dumps(value) {
  if (Array.isArray(value)) {
    return `[${value.map(dumps).join(", ")}]`;
  }
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value)
      .map(([key, item]) => `${JSON.stringify(key)}: ${dumps(item)}`)
      .join(", ")}}`;
  }
  return JSON.stringify(value);
}

describe("knip template drift", () => {
  let root;
  let template;
  let sim;
  let config;
  let manifest;

  const writeConfig = (directory, value) => {
    fs.writeFileSync(path.join(directory, "knip.json"), dumps(value));
  };

  const readManifest = () => JSON.parse(fs.readFileSync(manifest, "utf8"));

  const check = (directory = sim, name = "Example", flags = []) => {
    const result = spawnSync(
      process.execPath,
      [
        path.join(BATON, "scripts/check-template-drift.mjs"),
        "--dir",
        directory,
        "--name",
        name,
        "--template",
        template,
        "--json",
        ...flags,
      ],
      { env: { ...process.env, TEMPLATE_MANIFEST: manifest }, encoding: "utf8" },
    );
    return [result.status, JSON.parse(result.stdout)[0].issues];
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "knip-template-drift-"));
    template = path.join(root, "SceneryStackTemplate");
    sim = path.join(root, "Example");
    for (const directory of [template, sim]) {
      fs.mkdirSync(directory);
      fs.writeFileSync(path.join(directory, "package.json"), '{"name":"example","scripts":{}}');
    }
    config = { project: ["src/**/*.ts!"], entry: [STARTER] };
    writeConfig(template, config);
    manifest = path.join(root, "manifest.json");
    fs.writeFileSync(
      manifest,
      dumps({
        template: "SceneryStackTemplate",
        tokens: { packageName: "example", repoName: "SceneryStackTemplate" },
        exact: [],
        linesSuperset: [],
        forbidden: [],
        jsonExtend: { "knip.json": ["entry", "project"] },
        templateOnly: {
          files: [],
          scripts: [],
          jsonArrayValues: { "knip.json": { entry: [STARTER] } },
        },
        packageJson: { matchKeys: [] },
        noTemplateCopies: { files: [], threshold: 0.6 },
      }),
    );
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test("fork can omit starter and add a real custom entry", () => {
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: ["scripts/generate.ts"] });
    fs.writeFileSync(path.join(sim, "AGENTS.md"), "## Compliance carve-outs\n\n- `knip.json`: generator entry\n");
    assert.deepEqual(check(), [0, []]);
  });

  test("unrecorded custom entry is reported", () => {
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: ["scripts/generate.ts"] });
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.deepEqual([issues[0].kind, issues[0].path], ["extension", "knip.json"]);
    assert.ok(issues[0].detail.includes('entry adds "scripts/generate.ts"'));
  });

  const useFleetExtensions = (simPackage) => {
    const data = readManifest();
    data.fleetExtensions = {
      scripts: { "test:browser": { command: "playwright test", reason: "browser specs" } },
      dependencies: { "@webgpu/types": { reason: "WebGPU" } },
      packageKeys: { homepage: { value: "https://example.org/{repoName}", publicOnly: true, reason: "Pages" } },
      jsonValues: { "knip.json": { entry: { "gpu.ts": { requires: { dependency: "@webgpu/types" } } } } },
    };
    fs.writeFileSync(manifest, dumps(data));
    fs.writeFileSync(path.join(template, "package.json"), '{"name":"example","scripts":{},"devDependencies":{}}');
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: ["gpu.ts"] });
    fs.writeFileSync(path.join(sim, "package.json"), dumps({ name: "example", scripts: {}, ...simPackage }));
  };

  test("fleet extensions need no carve-out", () => {
    useFleetExtensions({
      homepage: "https://example.org/Example",
      scripts: { "test:browser": "playwright test" },
      devDependencies: { "@webgpu/types": "1" },
    });
    assert.deepEqual(check(), [0, []]);
  });

  test("fleet extensions check command pairing and homepage", () => {
    useFleetExtensions({ scripts: { "test:browser": "playwright test --headed" } });
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.deepEqual(issues.map((issue) => issue.path).sort(), ["homepage", "knip.json", "test:browser"]);
    const knip = issues.find((issue) => issue.path === "knip.json");
    assert.ok(knip.detail.includes("needs dependency @webgpu/types"));
  });

  test("template keeps its documented starter entry", () => {
    assert.deepEqual(check(template, "SceneryStackTemplate"), [0, []]);
  });

  test("script order is left to biome", () => {
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: [] });
    const shared = { build: "build", install: "i", test: "test" };
    fs.writeFileSync(path.join(template, "package.json"), dumps({ scripts: shared }));
    const pkg = path.join(sim, "package.json");
    const scripts = { test: "test", postinstall: "p", build: "build", install: "i", "build-data": "gen" };
    fs.writeFileSync(pkg, dumps({ scripts }));
    fs.writeFileSync(
      path.join(sim, "AGENTS.md"),
      "## Compliance carve-outs\n\n- `postinstall`: setup step\n- `build-data`: regenerates data\n",
    );
    assert.deepEqual(check(), [0, []]);
    assert.deepEqual(check(sim, "Example", ["--fix"]), [0, []]);
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(pkg, "utf8")).scripts), Object.keys(scripts));
  });

  test("production project coverage is still required", () => {
    writeConfig(sim, { project: ["src/**/*.ts"], entry: [] });
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.ok(issues[0].detail.includes('project drops "src/**/*.ts!"'));
  });

  test("fork must not inherit template starter exemptions", () => {
    writeConfig(sim, config);
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.ok(issues[0].detail.includes("entry retains template-only values"));
  });

  const prepareExactFile = (templateText, simText) => {
    const data = readManifest();
    data.exact = ["vite.config.ts"];
    fs.writeFileSync(manifest, dumps(data));
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: [] });
    fs.writeFileSync(path.join(template, "vite.config.ts"), templateText);
    fs.writeFileSync(path.join(sim, "vite.config.ts"), simText);
  };

  test("exact file can mention the sim in a shared comment", () => {
    const text = "// Lazy imports are used by Example and OtherSim.\nexport default {};\n";
    prepareExactFile(text, text);
    assert.deepEqual(check(), [0, []]);
  });

  test("exact file can retain the template name in a shared comment", () => {
    const text = "// Bump SceneryStackTemplate and repos together.\nexport default {};\n";
    prepareExactFile(text, text);
    assert.deepEqual(check(), [0, []]);
  });

  test("exact file renders template name tokens", () => {
    prepareExactFile(
      '// Used by Example.\nexport const repo = "SceneryStackTemplate";\n',
      '// Used by Example.\nexport const repo = "Example";\n',
    );
    assert.deepEqual(check(), [0, []]);
  });

  test("exact file still rejects changed content", () => {
    prepareExactFile("export default { value: 1 };\n", "export default { value: 2 };\n");
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.equal(issues[0].path, "vite.config.ts");
  });

  const prepareIndexHtml = (simText) => {
    const data = readManifest();
    data.exact = ["index.html"];
    fs.writeFileSync(manifest, dumps(data));
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: [] });
    const templateText = '<meta name="theme-color" content="%SIM_THEME_COLOR%"><title>%SIM_TITLE%</title>\n';
    fs.writeFileSync(path.join(template, "index.html"), templateText);
    fs.writeFileSync(path.join(sim, "index.html"), simText);
    return templateText;
  };

  test("index.html is template-owned", () => {
    const templateText = prepareIndexHtml('<meta name="theme-color" content="#123456"><title>Custom sim</title>\n');
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.equal(issues[0].path, "index.html");
    assert.deepEqual(check(sim, "Example", ["--fix"]), [0, []]);
    assert.equal(fs.readFileSync(path.join(sim, "index.html"), "utf8"), templateText);
  });

  test("index.html carve-out keeps a custom page", () => {
    const custom = '<meta name="theme-color" content="#123456"><title>Custom sim</title>\n';
    prepareIndexHtml(custom);
    fs.writeFileSync(path.join(sim, "AGENTS.md"), "## Compliance carve-outs\n\n- `index.html`: custom page shell\n");
    assert.deepEqual(check(sim, "Example", ["--fix"]), [0, []]);
    assert.equal(fs.readFileSync(path.join(sim, "index.html"), "utf8"), custom);
  });

  const prepareOwnedFile = (templateText, simText = null) => {
    const data = readManifest();
    data.ownedIfPresent = ["src/common/TimeModel.ts"];
    fs.writeFileSync(manifest, dumps(data));
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: [] });
    for (const [directory, text] of [
      [template, templateText],
      [sim, simText],
    ]) {
      if (text !== null) {
        fs.mkdirSync(path.join(directory, "src/common"), { recursive: true });
        fs.writeFileSync(path.join(directory, "src/common/TimeModel.ts"), text);
      }
    }
  };

  test("owned-if-present file may be deleted", () => {
    prepareOwnedFile("export class TimeModel {}\n");
    assert.deepEqual(check(), [0, []]);
  });

  test("owned-if-present file must match when kept", () => {
    prepareOwnedFile("export class TimeModel {}\n", "export class TimeModel { fork = 1; }\n");
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.equal(issues[0].path, "src/common/TimeModel.ts");
  });

  test("owned-if-present fork can be carved out", () => {
    prepareOwnedFile("export class TimeModel {}\n", "export class TimeModel { fork = 1; }\n");
    fs.writeFileSync(
      path.join(sim, "AGENTS.md"),
      "## Compliance carve-outs\n\n- `src/common/TimeModel.ts`: adds a custom clock\n",
    );
    assert.deepEqual(check(), [0, []]);
  });

  test("owned-if-present fix syncs a fork but not a deletion", () => {
    prepareOwnedFile("export class TimeModel {}\n", "export class TimeModel { fork = 1; }\n");
    const owned = path.join(sim, "src/common/TimeModel.ts");
    check(sim, "Example", ["--fix"]);
    assert.equal(fs.readFileSync(owned, "utf8"), "export class TimeModel {}\n");
    fs.unlinkSync(owned);
    check(sim, "Example", ["--fix"]);
    assert.equal(fs.existsSync(owned), false);
  });

  const prepareLockfiles = (simVersion) => {
    const data = readManifest();
    data.packageJson.matchDirectDependencyLockVersions = true;
    fs.writeFileSync(manifest, dumps(data));
    writeConfig(sim, { project: ["src/**/*.ts!"], entry: [] });
    for (const [directory, name, version] of [
      [template, "scenerystack-template", "8.3.8"],
      [sim, "example", simVersion],
    ]) {
      const pkg = { name, scripts: {}, devDependencies: { vite: "^8.3.8" } };
      fs.writeFileSync(path.join(directory, "package.json"), dumps(pkg));
      const packages = { "": pkg, "node_modules/vite": { version } };
      if (directory === sim) {
        packages["node_modules/extra"] = { version: "1.0.0" };
      }
      fs.writeFileSync(path.join(directory, "package-lock.json"), dumps({ packages }));
    }
  };

  test("matching shared versions allow extra lock entries", () => {
    prepareLockfiles("8.3.8");
    assert.deepEqual(check(), [0, []]);
  });

  test("matching ranges do not hide version drift even with fix", () => {
    prepareLockfiles("8.3.9");
    const lockfile = path.join(sim, "package-lock.json");
    const original = fs.readFileSync(lockfile, "utf8");
    const [code, issues] = check(sim, "Example", ["--fix"]);
    assert.equal(code, 1);
    assert.deepEqual(
      issues.map((issue) => [issue.kind, issue.path]),
      [["lockfile", "vite"]],
    );
    assert.ok(issues[0].detail.includes("8.3.9 (template: 8.3.8)"));
    assert.equal(fs.readFileSync(lockfile, "utf8"), original);
  });

  test("explicit dependency carve-out allows locked version", () => {
    prepareLockfiles("8.3.9");
    fs.writeFileSync(path.join(sim, "AGENTS.md"), "## Compliance carve-outs\n\n- `vite`: requires 8.3.9.\n");
    assert.deepEqual(check(), [0, []]);
  });

  test("missing sim lockfile is reported", () => {
    prepareLockfiles("8.3.8");
    fs.unlinkSync(path.join(sim, "package-lock.json"));
    const [code, issues] = check();
    assert.equal(code, 1);
    assert.equal(issues[0].path, "package-lock.json");
  });
});
