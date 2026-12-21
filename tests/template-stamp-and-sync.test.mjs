import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DRIFT = path.join(BATON, "scripts/check-template-drift.mjs");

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

function run(command, args, options) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} exited ${result.status}: ${result.stderr}`);
  }
  return result.stdout;
}

describe("template stamp and approved revision", () => {
  let root;
  let gitCfg;
  let template;
  let sim;
  let syncSha;
  let approvedSha;
  let catalog;
  let manifest;

  const git = (repo, ...args) =>
    run("git", ["-C", repo, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: gitCfg } });

  const env = () => ({
    ...process.env,
    GIT_CONFIG_GLOBAL: gitCfg,
    FLEET_WORKSPACE: root,
    FLEET_CATALOG: catalog,
    TEMPLATE_MANIFEST: manifest,
  });

  const runDrift = (...args) => spawnSync(process.execPath, [DRIFT, ...args], { env: env(), encoding: "utf8" });

  const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "template-stamp-and-sync-"));
    gitCfg = path.join(root, "gitconfig");
    run("git", ["config", "--file", gitCfg, "user.email", "test@example.org"]);
    run("git", ["config", "--file", gitCfg, "user.name", "Test"]);

    template = path.join(root, "SceneryStackTemplate");
    sim = path.join(root, "Example");
    fs.mkdirSync(template);
    fs.mkdirSync(sim);

    for (const [directory, pkgName] of [
      [template, "scenerystack-template"],
      [sim, "example"],
    ]) {
      fs.writeFileSync(
        path.join(directory, "package.json"),
        `${dumps({ name: pkgName, scripts: { lint: "biome check ." }, devDependencies: { vite: "^8.0.0" } })}\n`,
      );
      fs.writeFileSync(
        path.join(directory, "package-lock.json"),
        `${dumps({ packages: { "": { name: pkgName }, "node_modules/vite": { version: "8.0.0" } } })}\n`,
      );
      fs.writeFileSync(path.join(directory, "vite.config.ts"), 'export const v = "v1";\n');
      fs.mkdirSync(path.join(directory, "doc"));
      fs.writeFileSync(path.join(directory, "doc/model.md"), "Template model doc.\n");
    }

    fs.writeFileSync(path.join(sim, "doc/model.md"), "Completely custom Example model explanation.\n");

    git(template, "init", "-qb", "main");
    git(template, "add", "-A");
    git(template, "commit", "-qm", "initial sync-relevant commit");
    syncSha = git(template, "rev-parse", "HEAD").trim();

    fs.writeFileSync(path.join(template, "doc/model.md"), "Updated template model doc only.\n");
    git(template, "add", "doc/model.md");
    git(template, "commit", "-qm", "docs: update model doc");
    approvedSha = git(template, "rev-parse", "HEAD").trim();

    catalog = path.join(root, "repos.json");
    fs.writeFileSync(
      catalog,
      dumps({
        organization: "OpenLyceum",
        repos: [{ name: "Example", isSimulation: true, framework: "SceneryStack", status: "active" }],
      }),
    );

    manifest = path.join(root, "manifest.json");
    fs.writeFileSync(
      manifest,
      dumps({
        template: "SceneryStackTemplate",
        approvedRevision: approvedSha,
        tokens: { packageName: "scenerystack-template", repoName: "SceneryStackTemplate" },
        exact: ["vite.config.ts"],
        linesSuperset: [],
        jsonExtend: {},
        templateOnly: { files: [], scripts: [] },
        forbidden: [],
        noTemplateCopies: { threshold: 0.6, files: ["doc/model.md"] },
        packageJson: {
          requiredScriptsFromTemplate: true,
          requiredDependenciesFromTemplate: true,
          matchDirectDependencyLockVersions: true,
          matchKeys: [],
        },
      }),
    );
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test("print-stamp ignores doc-only commits", () => {
    const res = runDrift("--print-stamp");
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stdout.trim(), syncSha);
    assert.notEqual(syncSha, approvedSha);
  });

  test("default check uses approved revision ignoring unapproved HEAD and dirty worktree", () => {
    fs.writeFileSync(path.join(template, "vite.config.ts"), 'export const v = "unapproved-v2";\n');
    git(template, "add", "vite.config.ts");
    git(template, "commit", "-qm", "unapproved vite change");
    fs.writeFileSync(path.join(template, "vite.config.ts"), 'export const v = "dirty-v3";\n');

    const fixRes = runDrift("--fix", "--json", "Example");
    assert.equal(fixRes.status, 0, fixRes.stderr);
    const report = JSON.parse(fixRes.stdout)[0];
    assert.deepEqual(report.issues, []);
    assert.ok(report.fixed.includes("openlyceum.template"));
    assert.equal(fs.readFileSync(path.join(sim, "vite.config.ts"), "utf8"), 'export const v = "v1";\n');
    const pkg = readJson(path.join(sim, "package.json"));
    assert.deepEqual(pkg.openlyceum, { template: syncSha });

    const chkRes = runDrift("--json", "Example");
    assert.equal(chkRes.status, 0, chkRes.stderr);
    assert.deepEqual(JSON.parse(chkRes.stdout)[0].issues, []);
  });

  test("missing approved revision fails closed", () => {
    const data = readJson(manifest);
    data.approvedRevision = "deadbeef".repeat(5);
    fs.writeFileSync(manifest, dumps(data));
    const res = runDrift("Example");
    assert.equal(res.status, 2);
    assert.ok(res.stderr.includes("approved template revision"));
  });

  test("missing or stale or malformed stamp is flagged", () => {
    let res = runDrift("--json", "Example");
    assert.equal(res.status, 1);
    let issues = JSON.parse(res.stdout)[0].issues;
    assert.deepEqual(
      issues.map((i) => [i.kind, i.path]),
      [["stamp", "openlyceum.template"]],
    );

    const pkgPath = path.join(sim, "package.json");
    const pkg = readJson(pkgPath);
    pkg.openlyceum = "bad";
    fs.writeFileSync(pkgPath, dumps(pkg));
    res = runDrift("--json", "Example");
    assert.equal(res.status, 1);
    issues = JSON.parse(res.stdout)[0].issues;
    assert.deepEqual(
      issues.map((i) => [i.kind, i.path]),
      [["stamp", "openlyceum.template"]],
    );

    pkg.openlyceum = { template: "0".repeat(40), extra: true };
    fs.writeFileSync(pkgPath, dumps(pkg));
    res = runDrift("--json", "Example");
    assert.equal(res.status, 1);
    issues = JSON.parse(res.stdout)[0].issues;
    assert.deepEqual(
      issues.map((i) => [i.kind, i.path]).sort(),
      [
        ["extension", "openlyceum.extra"],
        ["stamp", "openlyceum.template"],
      ],
    );
  });

  test("fix does not stamp when unrepairable drift remains", () => {
    fs.writeFileSync(
      path.join(sim, "package-lock.json"),
      `${dumps({ packages: { "": { name: "example" }, "node_modules/vite": { version: "8.9.9" } } })}\n`,
    );
    fs.writeFileSync(path.join(sim, "vite.config.ts"), 'export const v = "stale";\n');

    const res = runDrift("--fix", "--json", "Example");
    assert.equal(res.status, 1);
    const report = JSON.parse(res.stdout)[0];
    assert.equal(fs.readFileSync(path.join(sim, "vite.config.ts"), "utf8"), 'export const v = "v1";\n');
    assert.deepEqual(
      report.issues.map((i) => [i.kind, i.path]),
      [["lockfile", "vite"]],
    );
    const pkg = readJson(path.join(sim, "package.json"));
    assert.equal(Object.hasOwn(pkg, "openlyceum"), false);
  });
});
