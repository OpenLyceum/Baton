import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEPENDABOT = ".github/dependabot.yml";
const SCRIPTS = {
  "check:architecture": "depcruise --config .dependency-cruiser.cjs src",
  "test:architecture": "node --test tests/*.node-test.ts",
};
const SIM_VARIANT = fs.readFileSync(path.join(BATON, "config/dependabot-npm-sim.yml"), "utf8");
const PRIVATE_VARIANT = fs.readFileSync(path.join(BATON, "config/dependabot-npm-private.yml"), "utf8");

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

function checkout(directory, name) {
  fs.mkdirSync(path.join(directory, ".github"), { recursive: true });
  fs.mkdirSync(path.join(directory, "tests"));
  fs.writeFileSync(path.join(directory, ".dependency-cruiser.cjs"), "module.exports = { forbidden: [] };\n");
  fs.writeFileSync(path.join(directory, "tests/architecture.node-test.ts"), 'import "node:test";\n');
  fs.writeFileSync(path.join(directory, "package.json"), dumps({ name, scripts: SCRIPTS }));
  fs.writeFileSync(path.join(directory, "package-lock.json"), dumps({ lockfileVersion: 3, packages: { "": {} } }));
}

describe("private variant drift", () => {
  let root;
  let template;
  let catalog;

  const makeSim = (name, dependabot) => {
    const sim = path.join(root, name);
    checkout(sim, name.toLowerCase());
    fs.writeFileSync(path.join(sim, DEPENDABOT), dependabot);
    return sim;
  };

  const dependabotIssues = (sim, ...flags) => {
    const result = spawnSync(
      process.execPath,
      [
        path.join(BATON, "scripts/check-template-drift.mjs"),
        "--template",
        template,
        "--dir",
        sim,
        "--name",
        path.basename(sim),
        "--json",
        ...flags,
      ],
      { env: { ...process.env, FLEET_CATALOG: catalog }, encoding: "utf8" },
    );
    const report = JSON.parse(result.stdout)[0];
    return report.issues.filter((issue) => issue.path === DEPENDABOT).map((issue) => issue.detail);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "private-variant-drift-"));
    template = path.join(root, "SceneryStackTemplate");
    checkout(template, "scenerystack-template");
    fs.writeFileSync(path.join(template, DEPENDABOT), "interval: weekly\n");
    catalog = path.join(root, "repos.json");
    fs.writeFileSync(catalog, dumps({ repos: [{ name: "Hidden", private: true }, { name: "Open" }] }));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test("private repo must match the Baton variant", () => {
    assert.deepEqual(dependabotIssues(makeSim("Hidden", PRIVATE_VARIANT)), []);
    const sim = path.join(root, "Hidden");
    fs.writeFileSync(path.join(sim, DEPENDABOT), "interval: weekly\n");
    assert.deepEqual(dependabotIssues(sim), ["differs from Baton config/dependabot-npm-private.yml (private repo)"]);
  });

  test("fix writes the private variant", () => {
    const sim = makeSim("Hidden", "interval: weekly\n");
    dependabotIssues(sim, "--fix");
    assert.ok(fs.readFileSync(path.join(sim, DEPENDABOT), "utf8").includes('interval: "monthly"'));
    assert.deepEqual(dependabotIssues(sim), []);
  });

  test("public sim must match the sim variant, not the template copy", () => {
    assert.deepEqual(dependabotIssues(makeSim("Open", SIM_VARIANT)), []);
    const detail = ["differs from Baton config/dependabot-npm-sim.yml"];
    assert.deepEqual(dependabotIssues(makeSim("Open2", PRIVATE_VARIANT)), detail);
    assert.deepEqual(dependabotIssues(makeSim("Open3", "interval: weekly\n")), detail);
  });
});
