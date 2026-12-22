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
  let npmPath;

  const git = (repo, ...args) =>
    run("git", ["-C", repo, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: gitCfg } });

  const env = () => ({
    ...process.env,
    PATH: npmPath ? `${npmPath}${path.delimiter}${process.env.PATH}` : process.env.PATH,
    GIT_CONFIG_GLOBAL: gitCfg,
    FLEET_WORKSPACE: root,
    FLEET_CATALOG: catalog,
    TEMPLATE_MANIFEST: manifest,
  });

  const runDrift = (...args) => spawnSync(process.execPath, [DRIFT, ...args], { env: env(), encoding: "utf8" });

  const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

  beforeEach(() => {
    npmPath = undefined;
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
        `${dumps({ packages: { "": { name: pkgName, devDependencies: { vite: "^8.0.0" } }, "node_modules/vite": { version: "8.0.0" } } })}\n`,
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
    assert.deepEqual(issues.map((i) => [i.kind, i.path]).sort(), [
      ["extension", "openlyceum.extra"],
      ["stamp", "openlyceum.template"],
    ]);
  });

  test("fix does not stamp when unrepairable drift remains", () => {
    stubNpm(false);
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

  /** Stamp the sim, then approve a new template commit that edits vite.config.ts and bumps vite. */
  const stampThenAdvanceTemplate = () => {
    assert.equal(runDrift("--fix", "Example").status, 0);
    fs.writeFileSync(path.join(template, "vite.config.ts"), 'export const v = "v2";\n');
    for (const file of ["package.json", "package-lock.json"]) {
      const target = path.join(template, file);
      fs.writeFileSync(target, fs.readFileSync(target, "utf8").replaceAll("8.0.0", "8.1.0"));
    }
    git(template, "commit", "-qam", "bump vite");
    const data = readJson(manifest);
    data.approvedRevision = git(template, "rev-parse", "HEAD").trim();
    fs.writeFileSync(manifest, dumps(data));
    return data.approvedRevision;
  };

  /** Put an npm on PATH that applies `name@version` specs to the lockfile, or always fails. */
  const stubNpm = (works) => {
    const bin = path.join(root, "bin");
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(
      path.join(bin, "npm"),
      `#!${process.execPath}
const fs = require("node:fs");
if (!${works}) { console.error("offline"); process.exit(1); }
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
for (const spec of process.argv.slice(3).filter((a) => !a.startsWith("-"))) {
  const at = spec.lastIndexOf("@");
  lock.packages["node_modules/" + spec.slice(0, at)] = { version: spec.slice(at + 1) };
  pkg.devDependencies[spec.slice(0, at)] = spec.slice(at + 1);
}
lock.packages[""].devDependencies = pkg.devDependencies;
fs.writeFileSync("package.json", JSON.stringify(pkg));
fs.writeFileSync("package-lock.json", JSON.stringify(lock));
`,
      { mode: 0o755 },
    );
    npmPath = bin;
  };

  test("pinned check passes a sim that only lags the approved revision", () => {
    stampThenAdvanceTemplate();
    assert.equal(runDrift("Example").status, 1);
    const res = runDrift("--pinned", "Example");
    assert.equal(res.status, 0, res.stdout + res.stderr);
  });

  test("pinned check fails hand edits and dependency bumps, and pinned fix undoes an edit without upgrading", () => {
    stampThenAdvanceTemplate();
    fs.writeFileSync(path.join(sim, "vite.config.ts"), "edited\n");
    let res = runDrift("--pinned", "--json", "Example");
    assert.equal(res.status, 1);
    assert.deepEqual(
      JSON.parse(res.stdout)[0].issues.map((i) => i.path),
      ["vite.config.ts"],
    );
    res = runDrift("--pinned", "--fix", "Example");
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(fs.readFileSync(path.join(sim, "vite.config.ts"), "utf8"), 'export const v = "v1";\n');
    assert.deepEqual(readJson(path.join(sim, "package.json")).openlyceum, { template: syncSha });

    const lock = path.join(sim, "package-lock.json");
    fs.writeFileSync(lock, fs.readFileSync(lock, "utf8").replace('"version": "8.0.0"', '"version": "8.0.1"'));
    res = runDrift("--pinned", "--json", "Example");
    assert.deepEqual(
      JSON.parse(res.stdout)[0].issues.map((i) => [i.kind, i.path]),
      [["lockfile", "vite"]],
    );
  });

  test("pinned check rejects a missing stamp and one outside the approved history", () => {
    let res = runDrift("--pinned", "Example");
    assert.equal(res.status, 1);
    assert.match(res.stdout, /missing or malformed template stamp/);

    fs.writeFileSync(path.join(template, "vite.config.ts"), "unapproved\n");
    git(template, "commit", "-qam", "unapproved");
    const pkgPath = path.join(sim, "package.json");
    const unapproved = git(template, "rev-parse", "HEAD").trim();
    fs.writeFileSync(pkgPath, dumps({ ...readJson(pkgPath), openlyceum: { template: unapproved } }));
    res = runDrift("--pinned", "--all", "--json");
    assert.equal(res.status, 1);
    assert.match(JSON.parse(res.stdout)[0].issues[0].detail, /not in the history of the approved revision/);
  });

  test("fix resolves a template dependency bump in the lockfile and stamps the sim", () => {
    const approved = stampThenAdvanceTemplate();
    stubNpm(true);
    const res = runDrift("--fix", "Example");
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const pkg = readJson(path.join(sim, "package.json"));
    assert.equal(pkg.devDependencies.vite, "^8.1.0");
    assert.deepEqual(pkg.openlyceum, { template: approved });
    const { packages } = readJson(path.join(sim, "package-lock.json"));
    assert.equal(packages["node_modules/vite"].version, "8.1.0");
    assert.equal(packages[""].devDependencies.vite, "^8.1.0");
  });

  test("fix merges an extendable JSON file, keeping the sim's additions but not dropped template values", () => {
    const data = readJson(manifest);
    data.jsonExtend = { "tool.json": ["include"] };
    data.fleetExtensions = { jsonValues: { "tool.json": { include: { own: {} } } } };
    fs.writeFileSync(path.join(template, "tool.json"), dumps({ include: ["a", "dropped"], strict: false }));
    git(template, "add", "-A");
    git(template, "commit", "-qm", "add tool.json");
    data.approvedRevision = git(template, "rev-parse", "HEAD").trim();
    fs.writeFileSync(manifest, dumps(data));
    fs.writeFileSync(path.join(sim, "tool.json"), dumps({ include: ["a", "dropped", "own"], strict: false }));
    assert.equal(runDrift("--fix", "Example").status, 0);

    fs.writeFileSync(path.join(template, "tool.json"), dumps({ include: ["a", "new"], strict: true }));
    git(template, "commit", "-qam", "change tool.json");
    data.approvedRevision = git(template, "rev-parse", "HEAD").trim();
    fs.writeFileSync(manifest, dumps(data));
    const res = runDrift("--fix", "Example");
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.deepEqual(readJson(path.join(sim, "tool.json")), { include: ["a", "new", "own"], strict: true });
  });

  test("fix restores shared package.json keys and missing overrides but keeps a different override value", () => {
    const data = readJson(manifest);
    data.packageJson.matchKeys = ["engines"];
    data.packageJson.overridesSuperset = true;
    const shared = { engines: { node: ">=26" }, overrides: { lodash: "~4.18.1", three: "~0.125.2" } };
    const templatePkg = path.join(template, "package.json");
    fs.writeFileSync(templatePkg, dumps({ ...readJson(templatePkg), ...shared }));
    git(template, "commit", "-qam", "engines and overrides");
    data.approvedRevision = git(template, "rev-parse", "HEAD").trim();
    fs.writeFileSync(manifest, dumps(data));
    const simPkg = path.join(sim, "package.json");
    fs.writeFileSync(
      simPkg,
      dumps({ ...readJson(simPkg), engines: { node: ">=24" }, overrides: { three: "~0.185.1" } }),
    );

    const res = runDrift("--fix", "Example");
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.deepEqual(readJson(simPkg).engines, { node: ">=26" });
    assert.deepEqual(readJson(simPkg).overrides, { lodash: "~4.18.1", three: "~0.185.1" });
  });

  test("template pin check requires the approved revision on origin/main and warns about unapproved commits", () => {
    const PIN = path.join(BATON, "scripts/check-template-pin.mjs");
    const runPin = () =>
      spawnSync(process.execPath, [PIN, "--template", template], {
        env: { ...env(), GITHUB_ACTIONS: "" },
        encoding: "utf8",
      });
    git(template, "update-ref", "refs/remotes/origin/main", syncSha);
    let res = runPin();
    assert.equal(res.status, 1);
    assert.match(res.stdout, /not on SceneryStackTemplate origin\/main/);

    fs.writeFileSync(path.join(template, "vite.config.ts"), "next\n");
    git(template, "commit", "-qam", "pending change");
    git(template, "update-ref", "refs/remotes/origin/main", "HEAD");
    res = runPin();
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /1 template commit\(s\) not approved.*pending change/);

    const data = readJson(manifest);
    data.simVariants = { ".github/dependabot.yml": "config/dependabot-npm.yml" };
    fs.writeFileSync(manifest, dumps(data));
    res = runPin();
    assert.equal(res.status, 1);
    assert.match(res.stdout, /must ignore version updates of template-owned vite/);
  });
});
