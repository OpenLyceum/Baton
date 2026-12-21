import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG = ".dependency-cruiser.cjs";
const FIXTURES = "tests/architecture.node-test.ts";
const SCRIPTS = {
  "check:architecture": "depcruise --config .dependency-cruiser.cjs src",
  "test:architecture": "node --test tests/*.node-test.ts",
  release: "npm run check && npm run check:architecture && npm run build",
};
const PRE_PUSH = ".githooks/pre-push";
const CI = ".github/workflows/ci.yml";
const WIRING = {
  [PRE_PUSH]: "#!/bin/sh\nif ! npm run check:architecture; then\n  exit 1\nfi\n",
  [CI]: "jobs:\n  ci:\n    with:\n      run-architecture: true\n",
};

describe("architecture template drift", () => {
  let directory;
  let template;
  let sim;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "architecture-drift-"));
    template = path.join(directory, "SceneryStackTemplate");
    sim = path.join(directory, "Example");
    for (const [checkout, name] of [
      [template, "scenerystack-template"],
      [sim, "example"],
    ]) {
      fs.mkdirSync(path.join(checkout, "tests"), { recursive: true });
      fs.writeFileSync(path.join(checkout, CONFIG), "module.exports = { forbidden: [] };\n");
      fs.writeFileSync(path.join(checkout, FIXTURES), 'import "node:test";\n');
      fs.writeFileSync(path.join(checkout, "package.json"), JSON.stringify({ name, scripts: SCRIPTS }));
      for (const [rel, content] of Object.entries(WIRING)) {
        fs.mkdirSync(path.dirname(path.join(checkout, rel)), { recursive: true });
        fs.writeFileSync(path.join(checkout, rel), content);
      }
    }
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const check = (...flags) =>
    spawnSync(
      process.execPath,
      [
        path.join(BATON, "scripts/check-template-drift.mjs"),
        "--architecture",
        "--template",
        template,
        "--dir",
        sim,
        "--json",
        ...flags,
      ],
      { encoding: "utf8" },
    );

  test("scoped check and fix preserve sim owned changes", () => {
    const overlay = path.join(sim, ".dependency-cruiser.local.cjs");
    fs.writeFileSync(overlay, "module.exports = {};\n");
    fs.writeFileSync(path.join(sim, "package-lock.json"), "unrelated lockfile\n");
    assert.equal(check().status, 0);

    fs.writeFileSync(path.join(sim, CONFIG), "module.exports = {};\n");
    fs.unlinkSync(path.join(sim, FIXTURES));
    fs.writeFileSync(
      path.join(sim, "AGENTS.md"),
      `## Compliance carve-outs\n- \`${CONFIG}\`: forked policy\n` + "- `check:architecture`: local command\n",
    );
    const packageFile = path.join(sim, "package.json");
    const pkg = JSON.parse(fs.readFileSync(packageFile, "utf8"));
    Object.assign(pkg.scripts, { "check:architecture": "true", local: "node local.js" });
    fs.writeFileSync(packageFile, JSON.stringify(pkg));

    let result = check();
    assert.equal(result.status, 1, result.stderr);
    const issues = JSON.parse(result.stdout)[0].issues;
    assert.deepEqual(
      issues.map((issue) => issue.path),
      [CONFIG, FIXTURES, "check:architecture"],
    );
    result = check("--fix");
    assert.equal(result.status, 0, result.stderr);
    assert.equal(check().status, 0);
    assert.deepEqual(JSON.parse(fs.readFileSync(packageFile, "utf8")).scripts, { ...SCRIPTS, local: "node local.js" });
    assert.equal(fs.readFileSync(overlay, "utf8"), "module.exports = {};\n");
    assert.equal(fs.readFileSync(path.join(sim, "package-lock.json"), "utf8"), "unrelated lockfile\n");
  });

  test("disabling where the check runs fails even with carve-outs", () => {
    fs.writeFileSync(path.join(sim, PRE_PUSH), "#!/bin/sh\n# npm run check:architecture\nnpm run lint\n");
    fs.writeFileSync(path.join(sim, CI), WIRING[CI].replace("true", "false # run-architecture: true"));
    const packageFile = path.join(sim, "package.json");
    const pkg = JSON.parse(fs.readFileSync(packageFile, "utf8"));
    pkg.scripts.release = "npm run check && npm run build";
    fs.writeFileSync(packageFile, JSON.stringify(pkg));
    fs.writeFileSync(
      path.join(sim, "AGENTS.md"),
      `## Compliance carve-outs\n- \`${PRE_PUSH}\`: local hook\n- \`${CI}\`: local CI\n- \`release\`: local release\n`,
    );

    let result = check();
    assert.equal(result.status, 1, result.stderr);
    const issues = JSON.parse(result.stdout)[0].issues;
    assert.deepEqual(
      issues.map((issue) => [issue.kind, issue.path]),
      [
        ["invocation", PRE_PUSH],
        ["invocation", CI],
        ["invocation", "release"],
      ],
    );
    result = check("--fix");
    assert.equal(result.status, 1, "--architecture --fix must not rewrite hook, CI or release wiring");
  });

  test("template without the invocation fails closed", () => {
    fs.writeFileSync(path.join(template, CI), "jobs: {}\n");
    const result = check();
    assert.equal(result.status, 2);
    assert.ok(result.stderr.includes(CI));
  });

  test("missing canonical config fails closed", () => {
    fs.unlinkSync(path.join(template, CONFIG));
    const result = check();
    assert.equal(result.status, 2);
    assert.ok(result.stderr.includes(CONFIG));
  });
});
