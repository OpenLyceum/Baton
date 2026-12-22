#!/usr/bin/env node
/**
 * check-template-drift.mjs
 *
 * Compares SceneryStack sims against SceneryStackTemplate using
 * config/template-manifest.json: template-owned files that must be identical
 * (after substituting the sim's package/repo name), optional starter files that
 * must be identical when a sim keeps them (`ownedIfPresent`), files a sim may only extend,
 * required package.json scripts/dependencies, resolved versions of shared direct dependencies,
 * additions beyond the template (package.json scripts, dependencies, overrides and keys, and
 * values at the extendable JSON paths), which must be a manifest.fleetExtensions pattern or a
 * carve-out, template-only and forbidden files, docs that must not be verbatim template copies,
 * and the `openlyceum.template` stamp recording the last sync-relevant template commit.
 * Sims take the manifest.simVariants files (e.g. a Dependabot config that leaves template-owned
 * packages to the template) from Baton instead of the template copy of those paths; repos marked
 * "private": true in structure/repos.json take manifest.privateVariants (monthly Dependabot).
 *
 * By default compares against `manifest.approvedRevision` from the local SceneryStackTemplate
 * git repository (materialized from git so uncommitted edits or unapproved HEAD commits in
 * SceneryStackTemplate do not affect sim drift checks).
 *
 * --pinned compares each sim against the revision in its own `openlyceum.template` stamp, which
 * must be an ancestor of the approved revision. A sim that merely lags the template passes; one
 * whose template-owned content was edited by hand (or bumped by Dependabot) fails. Compliance CI
 * requires it on every sim PR, while lag stays advisory until template-sync catches the sim up.
 * Baton-owned variant files carry no revision, so --pinned skips them.
 *
 * --fix also merges the extendable JSON files (template content plus the sim's own additions,
 * told apart with the template at the sim's stamp) and re-resolves the template's direct
 * dependencies in package-lock.json with npm (needs the registry).
 *
 * A sim approves a deviation with an explicit bullet under its AGENTS.md
 * "## Compliance carve-outs" section, e.g.
 *   - `tests/setup.ts`: adds a WebGPU mock
 *   - **Template drift:** `build:single` omitted (no single-file mode); `videos/` holds sample clips
 *
 * Usage:
 *   node scripts/check-template-drift.mjs <Sim> [<Sim> …]
 *   node scripts/check-template-drift.mjs --all          # every local simulation in the catalog
 *   node scripts/check-template-drift.mjs --fix <Sim>    # copy exact/owned files and scripts, remove forbidden files, stamp on clean recheck
 *   node scripts/check-template-drift.mjs --pinned [--fix] (--all | <Sim> …)  # hand edits only; --fix undoes them without upgrading
 *   node scripts/check-template-drift.mjs --architecture [--fix] <Sim>  # only architecture files and scripts
 *   node scripts/check-template-drift.mjs --dir <path> [--name <Repo>]   # a checkout outside the workspace (CI)
 *   node scripts/check-template-drift.mjs --print-stamp [--template <dir>] [--revision <ref>]
 *   options: --json, --quiet (only print sims with drift), --template <dir>, --revision <ref>, --stamp <sha>
 *
 * Exit status: 0 when no unapproved drift, 1 otherwise, 2 on usage errors.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { finding } from "./lib/findings.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const batonRoot = resolve(here, "..");
const workspace = resolve(process.env.FLEET_WORKSPACE || process.env.OPENPHYSICS_WORKSPACE || join(batonRoot, ".."));
const manifestPath = process.env.TEMPLATE_MANIFEST || join(batonRoot, "config", "template-manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

// ── args ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
let fix = false;
let json = false;
let quiet = false;
let all = false;
let architectureOnly = false;
let pinned = false;
let printStamp = false;
let explicitTemplate = false;
let templateDir = join(workspace, manifest.template);
let revisionOverride = null;
let stampOverride = null;
let simDirOverride = null;
let simNameOverride = null;
const sims = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--fix") fix = true;
  else if (a === "--json") json = true;
  else if (a === "--quiet") quiet = true;
  else if (a === "--all") all = true;
  else if (a === "--architecture") architectureOnly = true;
  else if (a === "--pinned") pinned = true;
  else if (a === "--print-stamp") printStamp = true;
  else if (a === "--template") {
    templateDir = resolve(args[++i] ?? "");
    explicitTemplate = true;
  } else if (a === "--revision") revisionOverride = args[++i] ?? null;
  else if (a === "--stamp") stampOverride = args[++i] ?? null;
  else if (a === "--dir") simDirOverride = resolve(args[++i] ?? "");
  else if (a === "--name") simNameOverride = args[++i] ?? null;
  else if (a === "-h" || a === "--help") {
    console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]);
    process.exit(0);
  } else if (a.startsWith("-")) {
    console.error(`unknown option ${a}`);
    process.exit(2);
  } else sims.push(a);
}

if (stampOverride !== null && !/^[0-9a-f]{40}$/.test(stampOverride)) {
  console.error(`invalid --stamp "${stampOverride}" (expected 40-char lowercase hex SHA)`);
  process.exit(2);
}

if (pinned && (printStamp || revisionOverride !== null || stampOverride !== null)) {
  console.error("--pinned reads the revision from each sim's stamp; drop --revision, --stamp and --print-stamp");
  process.exit(2);
}

function git(repoDir, ...a) {
  return execFileSync("git", ["-C", repoDir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

// Paths whose changes in SceneryStackTemplate advance the sync stamp. Doc-only or
// starter-only template commits do not advance this SHA and therefore cause no stamp churn.
const syncRelevantPaths = [
  ...(manifest.exact ?? []),
  ...(manifest.ownedIfPresent ?? []),
  ...(manifest.linesSuperset ?? []),
  ...Object.keys(manifest.jsonExtend ?? {}),
  ...(manifest.architecture?.files ?? []),
  "package.json",
  "package-lock.json",
];

if (!existsSync(templateDir)) {
  console.error(`template not found at ${templateDir}`);
  process.exit(2);
}

if (all) {
  const catalogPath = process.env.FLEET_CATALOG || join(batonRoot, "structure", "repos.json");
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  for (const r of catalog.repos) {
    if (r.isSimulation && r.framework === "SceneryStack" && existsSync(join(workspace, r.name))) {
      sims.push(r.name);
    }
  }
}
if (simDirOverride) {
  sims.push(simNameOverride ?? basename(simDirOverride));
}

const isGitTemplate = existsSync(join(templateDir, ".git"));

/** Why the sim's stamp can't serve as a baseline, or null after pointing the run at it. */
function pinToStamp(repoName) {
  const pkgPath = join(simDirOverride ?? join(workspace, repoName), "package.json");
  if (!existsSync(pkgPath)) return "no package.json";
  const stamp = JSON.parse(readFileSync(pkgPath, "utf8")).openlyceum?.template;
  if (typeof stamp !== "string" || !/^[0-9a-f]{40}$/.test(stamp)) {
    return "missing or malformed template stamp; run check-template-drift.sh --fix";
  }
  const ancestry = spawnSync(
    "git",
    ["-C", templateDir, "merge-base", "--is-ancestor", stamp, manifest.approvedRevision],
    { stdio: "ignore" },
  );
  if (ancestry.status !== 0) {
    return `template stamp ${stamp.slice(0, 12)} is not in the history of the approved revision ${manifest.approvedRevision.slice(0, 12)}`;
  }
  revisionOverride = stamp;
  stampOverride = stamp;
  expectedStamp = stamp;
  return null;
}

let expectedStamp = stampOverride;
let pinProblem = null;
if (pinned && sims.length > 1) {
  // The template is unpacked once per process, and each sim may be on its own revision.
  const passThrough = args.filter((a) => a !== "--all" && !a.startsWith("--dir") && !sims.includes(a));
  const reports = [];
  let failed = 0;
  for (const name of sims) {
    const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...passThrough, name], {
      encoding: "utf8",
    });
    if (run.stderr) process.stderr.write(run.stderr);
    if (run.status !== 0) failed++;
    if (json && run.stdout) reports.push(...JSON.parse(run.stdout));
    else process.stdout.write(run.stdout);
  }
  if (json) console.log(JSON.stringify(reports, null, 2));
  else console.log(`\n${sims.length - failed}/${sims.length} sims match their stamped template revision.`);
  process.exit(failed ? 1 : 0);
}
if (pinned && sims.length === 1 && sims[0] !== manifest.template) {
  const hasApproved = spawnSync("git", ["-C", templateDir, "cat-file", "-e", `${manifest.approvedRevision}^{commit}`], {
    stdio: "ignore",
  });
  if (hasApproved.status !== 0) {
    console.error(`approved template revision ${manifest.approvedRevision} not found in ${templateDir}`);
    process.exit(2);
  }
  pinProblem = pinToStamp(sims[0]);
}
const templateRepo = templateDir;
const targetRevision = revisionOverride ?? (!explicitTemplate ? (manifest.approvedRevision ?? null) : null);

if (targetRevision !== null) {
  if (!isGitTemplate) {
    console.error(`template at ${templateDir} is not a git repository; cannot resolve revision ${targetRevision}`);
    process.exit(2);
  }
  const hasCommit = spawnSync("git", ["-C", templateDir, "cat-file", "-e", `${targetRevision}^{commit}`], {
    stdio: "ignore",
  });
  if (hasCommit.status !== 0) {
    console.error(
      `approved template revision ${targetRevision} not found in ${templateDir}; run: git -C ${templateDir} fetch origin`,
    );
    process.exit(2);
  }
  const resolvedCommit = git(templateDir, "rev-parse", `${targetRevision}^{commit}`).trim();
  if (expectedStamp === null) {
    const logStamp = syncRelevantPaths.length
      ? git(templateDir, "log", "-1", "--format=%H", resolvedCommit, "--", ...syncRelevantPaths).trim()
      : "";
    expectedStamp = logStamp || resolvedCommit;
  }
  if (printStamp) {
    console.log(expectedStamp);
    process.exit(0);
  }
  const archiveDir = mkdtempSync(join(tmpdir(), "baton-template-"));
  process.on("exit", () => rmSync(archiveDir, { recursive: true, force: true }));
  const archive = spawnSync("git", ["-C", templateDir, "archive", resolvedCommit], { maxBuffer: 64 * 1024 * 1024 });
  if (archive.status !== 0) {
    console.error(`failed to archive template revision ${resolvedCommit} from ${templateDir}`);
    process.exit(2);
  }
  const untar = spawnSync("tar", ["-xf", "-", "-C", archiveDir], { input: archive.stdout });
  if (untar.status !== 0) {
    console.error(`failed to unpack template archive for ${resolvedCommit}`);
    process.exit(2);
  }
  templateDir = archiveDir;
} else {
  if (expectedStamp === null && isGitTemplate) {
    try {
      const headCommit = git(templateDir, "rev-parse", "HEAD^{commit}").trim();
      const logStamp = syncRelevantPaths.length
        ? git(templateDir, "log", "-1", "--format=%H", headCommit, "--", ...syncRelevantPaths).trim()
        : "";
      expectedStamp = logStamp || headCommit;
    } catch {
      expectedStamp = null;
    }
  }
  if (printStamp) {
    if (!expectedStamp) {
      console.error("cannot compute template stamp without git history or --stamp");
      process.exit(2);
    }
    console.log(expectedStamp);
    process.exit(0);
  }
}

if (sims.length === 0) {
  console.error(
    "usage: check-template-drift.mjs [--architecture] [--fix] [--json] [--quiet] (--all | --dir <path> | <Sim> …)",
  );
  process.exit(2);
}
if (!existsSync(join(templateDir, "package.json"))) {
  console.error(`template not found at ${templateDir}`);
  process.exit(2);
}

// Repos marked "private": true in the catalog take manifest.privateVariants files from Baton.
const privateRepos = new Set(
  JSON.parse(readFileSync(process.env.FLEET_CATALOG || join(batonRoot, "structure", "repos.json"), "utf8"))
    .repos.filter((r) => r.private === true)
    .map((r) => r.name),
);
const variants = (key) =>
  Object.fromEntries(Object.entries(manifest[key] ?? {}).filter(([path]) => !path.startsWith("$")));
const simVariants = variants("simVariants");
const privateVariants = { ...simVariants, ...variants("privateVariants") };

// ── helpers ───────────────────────────────────────────────────────────────────
const readText = (p) => (existsSync(p) && statSync(p).isFile() ? readFileSync(p, "utf8") : null);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const replaceAll = (text, from, to) => (from && from !== to ? text.replace(new RegExp(escapeRe(from), "g"), to) : text);

/** Map sim-specific names onto the template's so files compare literally. */
const toTemplate = (text, sim) =>
  replaceAll(replaceAll(text, sim.repoName, manifest.tokens.repoName), sim.packageName, manifest.tokens.packageName);
const fromTemplate = (text, sim) =>
  replaceAll(replaceAll(text, manifest.tokens.repoName, sim.repoName), manifest.tokens.packageName, sim.packageName);

const getPath = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
const setPath = (obj, path, value) => {
  const keys = path.split(".");
  const last = keys.pop();
  const parent = keys.reduce((o, k) => (o == null ? undefined : o[k]), obj);
  if (parent && typeof parent === "object") parent[last] = value;
};
const stable = (v) => JSON.stringify(v);

/**
 * Approved deviations from the sim's "## Compliance carve-outs" section(s). Only explicit
 * entries count — a path merely mentioned in prose does not:
 *   - `path/or-script`: reason              (bullet that starts with the token)
 *   - **Template drift …:** `a`, `b`, `c`   (every token in a "Template drift" bullet)
 */
function carveOuts(simDir) {
  const text = readText(join(simDir, "AGENTS.md")) ?? "";
  const approved = new Set();
  const norm = (t) => t.trim().replace(/^npm run /, "");
  const re = /^## Compliance carve-outs?\s*$([\s\S]*?)(?=^## |(?![\s\S]))/gm;
  for (const m of text.matchAll(re)) {
    const bullets = m[1].split(/\n(?=\s*[-*] )/);
    for (const bullet of bullets) {
      const lead = /^\s*[-*] +`([^`\n]+)`/.exec(bullet);
      if (lead) approved.add(norm(lead[1]));
      if (/^\s*[-*] +\*\*Template drift/i.test(bullet)) {
        for (const t of bullet.matchAll(/`([^`\n]+)`/g)) approved.add(norm(t[1]));
      }
    }
  }
  return approved;
}

/** Fraction of the sim doc's non-blank lines that also appear in the template doc. */
function copyRatio(simText, templateText) {
  const lines = (t) =>
    t
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 3);
  const simLines = lines(simText);
  if (simLines.length === 0) return 0;
  const tpl = new Set(lines(templateText));
  return simLines.filter((l) => tpl.has(l)).length / simLines.length;
}

// ── checks ────────────────────────────────────────────────────────────────────
const templatePkg = JSON.parse(readFileSync(join(templateDir, "package.json"), "utf8"));
const { files: requiredArchitectureFiles = [], scripts: architectureScripts = [] } = manifest.architecture ?? {};
if (architectureOnly && (!requiredArchitectureFiles.length || !architectureScripts.length)) {
  console.error("The template manifest must list the required architecture files and scripts.");
  process.exit(2);
}
const architectureFiles = new Map();
for (const rel of requiredArchitectureFiles) {
  const content = readText(join(templateDir, rel));
  if (content === null) {
    console.error(`Required architecture file is missing from the template: ${rel}`);
    process.exit(2);
  }
  architectureFiles.set(rel, content);
}
for (const name of architectureScripts) {
  if (!templatePkg.scripts?.[name]) {
    console.error(`Required architecture script is missing from the template: ${name}`);
    process.exit(2);
  }
}
const { files: invocationFiles = {}, scripts: invocationScripts = {} } = architectureOnly
  ? (manifest.architecture?.invocations ?? {})
  : {};
const fileInvokes = (text, needle) =>
  text?.split("\n").some((line) => !line.trim().startsWith("#") && line.split(" #")[0].includes(needle));
const scriptInvokes = (command, needle) =>
  typeof command === "string" && command.split("&&").some((step) => step.trim() === needle);
for (const [rel, needle] of Object.entries(invocationFiles)) {
  if (!fileInvokes(readText(join(templateDir, rel)), needle)) {
    console.error(`Template ${rel} no longer contains "${needle}"; update manifest.architecture.invocations.`);
    process.exit(2);
  }
}
for (const [name, needle] of Object.entries(invocationScripts)) {
  if (!scriptInvokes(templatePkg.scripts?.[name], needle)) {
    console.error(`Template script ${name} no longer runs "${needle}"; update manifest.architecture.invocations.`);
    process.exit(2);
  }
}
const lockfile = "package-lock.json";
const matchLockVersions = !architectureOnly && manifest.packageJson.matchDirectDependencyLockVersions;

function readLockedPackages(dir) {
  const raw = readText(join(dir, lockfile));
  if (raw === null) throw new Error(`${lockfile} is missing`);
  const { packages } = JSON.parse(raw);
  if (!packages?.[""]) throw new Error(`${lockfile} has no root package entry`);
  return packages;
}

const sharedLockVersions = new Map();
if (matchLockVersions) {
  try {
    const packages = readLockedPackages(templateDir);
    const dependencies = { ...templatePkg.dependencies, ...templatePkg.devDependencies };
    for (const name of Object.keys(dependencies)) {
      const version = packages[`node_modules/${name}`]?.version;
      if (!version) throw new Error(`${lockfile} is missing a resolved version for ${name}`);
      sharedLockVersions.set(name, version);
    }
  } catch (error) {
    console.error(`Cannot read template dependency versions: ${error.message}`);
    process.exit(2);
  }
}

/** A template JSON file as the sim last synced it, or null when its stamp can't be read. */
function stampedTemplateJson(rel, stamp) {
  if (!existsSync(join(templateRepo, ".git")) || !/^[0-9a-f]{40}$/.test(stamp ?? "")) return null;
  try {
    return JSON.parse(git(templateRepo, "show", `${stamp}:${rel}`));
  } catch {
    return null;
  }
}

/** Biome's layout for a JSON file (Baton and the sims share the settings); unformatted without it. */
function formatJson(rel, value) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  const biome = join(batonRoot, "node_modules", ".bin", "biome");
  if (!existsSync(biome)) return text;
  const run = spawnSync(
    biome,
    ["format", "--indent-style=space", "--line-width=120", `--stdin-file-path=${basename(rel)}`],
    { cwd: batonRoot, input: text, encoding: "utf8" },
  );
  return run.status === 0 && run.stdout ? run.stdout : text;
}

/**
 * Rebuild an extendable JSON file as the template's content plus the sim's own additions at
 * the extendable paths. A value counts as the sim's own when neither the template now nor the
 * template at the sim's stamp has it, so a value the template changed or dropped does not
 * linger as an addition. Returns whether the file changed.
 */
function mergeExtendedJson(rel, extendable, sim, simDir, pkg) {
  const curText = readText(join(simDir, rel));
  const template = JSON.parse(readText(join(templateDir, rel)));
  const current = curText === null ? {} : JSON.parse(toTemplate(curText, sim));
  const stamped = stampedTemplateJson(rel, pkg.openlyceum?.template);
  const merged = structuredClone(template);
  for (const path of extendable) {
    const now = getPath(template, path);
    const cur = getPath(current, path);
    const listOf = (value) => (Array.isArray(value) ? value : []);
    const templateOnly = listOf(manifest.templateOnly.jsonArrayValues?.[rel]?.[path]);
    const inherited = new Set([...listOf(now), ...listOf(getPath(stamped, path)), ...templateOnly].map(stable));
    if (Array.isArray(now)) {
      const starter = new Set(templateOnly.map(stable));
      const own = listOf(cur).filter((x) => !inherited.has(stable(x)));
      setPath(merged, path, [...now.filter((x) => !starter.has(stable(x))), ...own]);
    } else if (now === undefined && cur !== undefined) setPath(merged, path, cur);
  }
  // Array order at an extendable path is the sim's business (the check ignores it too).
  const comparable = (value) => {
    const copy = structuredClone(value);
    for (const path of extendable) {
      const list = getPath(copy, path);
      if (Array.isArray(list)) setPath(copy, path, list.map(stable).sort());
    }
    return stable(copy);
  };
  if (comparable(merged) === comparable(current)) return false;
  writeFileSync(join(simDir, rel), formatJson(rel, JSON.parse(fromTemplate(stable(merged), sim))));
  return true;
}

/**
 * Resolve the template's direct dependencies in the sim's lockfile to the template's versions.
 * Installing the exact versions rewrites package.json's ranges, so those are put back and a
 * second pass records them; npm keeps a locked version that satisfies its range. On failure
 * both files are restored and the re-check reports the mismatch.
 */
function syncLockfile(simDir, approved) {
  const pkgPath = join(simDir, "package.json");
  const lockPath = join(simDir, lockfile);
  const pkgText = readText(pkgPath);
  const lockText = readText(lockPath);
  if (lockText === null) return false;
  const { packages } = JSON.parse(lockText);
  const wanted = [...sharedLockVersions]
    .filter(([name, version]) => !approved.has(name) && packages?.[`node_modules/${name}`]?.version !== version)
    .map(([name, version]) => `${name}@${version}`);
  const pkg = JSON.parse(pkgText);
  const sorted = (deps) => stable(Object.entries(deps ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)));
  const rangesMatch = ["dependencies", "devDependencies"].every(
    (field) => sorted(pkg[field]) === sorted(packages?.[""]?.[field]),
  );
  if (wanted.length === 0 && rangesMatch) return false;
  const npm = (...specs) => {
    const run = spawnSync(
      "npm",
      ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund", ...specs],
      { cwd: simDir, encoding: "utf8" },
    );
    if (run.status !== 0) console.error(`npm could not update ${lockPath}:\n${run.stderr ?? run.error?.message ?? ""}`);
    return run.status === 0;
  };
  let done = wanted.length === 0 || npm(...wanted);
  writeFileSync(pkgPath, pkgText);
  done = done && npm();
  writeFileSync(pkgPath, pkgText);
  if (!done) writeFileSync(lockPath, lockText);
  return done;
}

function evaluateSim(repoName, { allowFix = false, checkStamp = true } = {}) {
  const simDir = simDirOverride ?? join(workspace, repoName);
  const issues = [];
  const fixed = [];
  const pkgText = readText(join(simDir, "package.json"));
  if (!pkgText) {
    return { sim: repoName, issues: [{ kind: "missing", path: "package.json", detail: "no package.json" }], fixed };
  }
  const pkg = JSON.parse(pkgText);
  let pkgChanged = false;

  // Architecture exceptions belong in the overlay. Keep the shared policy and its
  // regression fixtures byte-identical, regardless of file/script carve-outs.
  for (const [rel, expected] of architectureFiles) {
    const current = readText(join(simDir, rel));
    if (current === expected) continue;
    if (allowFix) {
      mkdirSync(dirname(join(simDir, rel)), { recursive: true });
      writeFileSync(join(simDir, rel), expected);
      fixed.push(rel);
    } else {
      issues.push({
        kind: current === null ? "missing" : "differs",
        path: rel,
        detail: current === null ? "required architecture file missing" : "differs from template architecture file",
      });
    }
  }
  for (const name of architectureScripts) {
    const expected = templatePkg.scripts[name];
    if (pkg.scripts?.[name] === expected) continue;
    if (allowFix) {
      pkg.scripts ??= {};
      pkg.scripts[name] = expected;
      pkgChanged = true;
      fixed.push(`script ${name}`);
    } else {
      issues.push({ kind: "package", path: name, detail: `package.json script must be: ${expected}` });
    }
  }
  // Architecture mode only, and report only: these files carry other fleet policy,
  // so the full --fix restores them.
  for (const [rel, needle] of Object.entries(invocationFiles)) {
    if (!fileInvokes(readText(join(simDir, rel)), needle)) {
      issues.push({
        kind: "invocation",
        path: rel,
        detail: `must keep running the architecture check (\`${needle}\`)`,
      });
    }
  }
  for (const [name, needle] of Object.entries(invocationScripts)) {
    if (!scriptInvokes(pkg.scripts?.[name], needle)) {
      issues.push({ kind: "invocation", path: name, detail: `package.json script must include \`${needle}\`` });
    }
  }
  if (architectureOnly) {
    if (pkgChanged) writeFileSync(join(simDir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
    return { sim: repoName, issues, fixed };
  }

  const sim = { repoName, packageName: pkg.name };
  const approved = carveOuts(simDir);
  const isTemplate = repoName === manifest.template;
  const add = (kind, path, detail) => {
    if (!approved.has(path)) issues.push({ kind, path, detail });
  };
  const simDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  const meetsRequires = (req) =>
    !req ||
    ((!req.dependency || req.dependency in simDeps) && (!req.script || pkg.scripts?.[req.script] !== undefined));
  const describeRequires = (req) =>
    [req?.dependency && `dependency ${req.dependency}`, req?.script && `script ${req.script}`]
      .filter(Boolean)
      .join(" and ");

  // exact files, plus optional starters that must stay unforked when a sim keeps them
  const ownedIfPresent = new Set(manifest.ownedIfPresent ?? []);
  const isPrivate = privateRepos.has(repoName);
  for (const rel of [...manifest.exact, ...ownedIfPresent]) {
    const variant = isTemplate ? undefined : (isPrivate ? privateVariants : simVariants)[rel];
    if (variant && pinned) continue;
    const tplPath = variant ? join(batonRoot, variant) : join(templateDir, rel);
    const tpl = readText(tplPath);
    if (tpl === null) continue;
    const cur = readText(join(simDir, rel));
    if (cur === null && ownedIfPresent.has(rel)) continue;
    // Normalize both sides: a shared comment may legitimately mention this sim
    // as an example, while other shared comments retain the template's name.
    if (cur !== null && toTemplate(cur, sim) === toTemplate(tpl, sim)) continue;
    if (approved.has(rel)) continue;
    if (allowFix) {
      mkdirSync(dirname(join(simDir, rel)), { recursive: true });
      writeFileSync(join(simDir, rel), fromTemplate(tpl, sim));
      // Carry the template's permission bits so a newly copied hook or script stays executable.
      chmodSync(join(simDir, rel), statSync(tplPath).mode & 0o777);
      fixed.push(rel);
    } else {
      const source = variant ? `Baton ${variant}${isPrivate ? " (private repo)" : ""}` : "template";
      add(
        cur === null ? "missing" : "differs",
        rel,
        cur === null ? "template-owned file missing" : `differs from ${source}`,
      );
    }
  }

  // .gitignore-style files: every template line must be present
  for (const rel of manifest.linesSuperset) {
    const tpl = readText(join(templateDir, rel));
    const cur = readText(join(simDir, rel));
    if (tpl === null) continue;
    const have = new Set((cur ?? "").split("\n").map((l) => l.trim()));
    const missing = tpl
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#") && !have.has(l));
    if (missing.length === 0) continue;
    if (allowFix && !approved.has(rel)) {
      writeFileSync(
        join(simDir, rel),
        `${(cur ?? "").replace(/\n*$/, "\n")}\n# Template-owned entries\n${missing.join("\n")}\n`,
      );
      fixed.push(rel);
    } else add("differs", rel, `missing template lines: ${missing.join(", ")}`);
  }

  // JSON files a sim may extend only at the listed paths (arrays: superset of template)
  for (const [rel, extendable] of Object.entries(manifest.jsonExtend)) {
    const tplText = readText(join(templateDir, rel));
    if (tplText === null) continue;
    if (allowFix && !approved.has(rel) && mergeExtendedJson(rel, extendable, sim, simDir, pkg)) fixed.push(rel);
    const curText = readText(join(simDir, rel));
    if (curText === null) {
      add("missing", rel, "template-owned file missing");
      continue;
    }
    const tpl = JSON.parse(toTemplate(tplText, sim));
    const cur = JSON.parse(toTemplate(curText, sim));
    const problems = [];
    const unrecorded = [];
    for (const path of extendable) {
      const t = getPath(tpl, path);
      const c = getPath(cur, path);
      // Values beyond the template's need a fleet extension (manifest.fleetExtensions.jsonValues)
      // or a carve-out naming this file.
      if (!isTemplate && c !== undefined && stable(c) !== stable(t)) {
        const tplValues = new Set((Array.isArray(t) ? t : []).map(stable));
        const tplOnlyValues = new Set((manifest.templateOnly.jsonArrayValues?.[rel]?.[path] ?? []).map(stable));
        const fleet = manifest.fleetExtensions?.jsonValues?.[rel]?.[path] ?? {};
        const extras = Array.isArray(c)
          ? c.filter((x) => !tplValues.has(stable(x)) && !tplOnlyValues.has(stable(x)))
          : Array.isArray(t)
            ? []
            : [c];
        for (const x of extras) {
          const ext = typeof x === "string" ? fleet[x] : undefined;
          if (ext && meetsRequires(ext.requires)) continue;
          const why = ext ? ` (fleet extension needs ${describeRequires(ext.requires)})` : "";
          unrecorded.push(`${path} adds ${fromTemplate(stable(x), sim).slice(0, 120)}${why}`);
        }
      }
      if (Array.isArray(t)) {
        // Starter toolkit entries belong only to the template. Requiring them
        // in forks would hide orphan application modules and invent missing paths.
        const templateOnly = new Set(
          (isTemplate ? [] : (manifest.templateOnly.jsonArrayValues?.[rel]?.[path] ?? [])).map(stable),
        );
        const have = new Set((Array.isArray(c) ? c : []).map(stable));
        const lost = t.filter((x) => !templateOnly.has(stable(x)) && !have.has(stable(x)));
        if (lost.length) problems.push(`${path} drops ${lost.map(stable).join(", ").slice(0, 160)}`);
        const inherited = (Array.isArray(c) ? c : []).filter((x) => templateOnly.has(stable(x)));
        if (inherited.length)
          problems.push(`${path} retains template-only values: ${inherited.map(stable).join(", ")}`);
      } else if (t !== undefined && stable(t) !== stable(c)) problems.push(`${path} differs`);
      setPath(tpl, path, null);
      setPath(cur, path, null);
    }
    if (stable(tpl) !== stable(cur)) problems.push("differs outside extendable keys");
    if (problems.length) add("differs", rel, problems.join("; "));
    if (unrecorded.length) {
      add("extension", rel, `${unrecorded.join("; ")} — record why under ## Compliance carve-outs (\`${rel}\`)`);
    }
  }

  // package.json — shared scripts, dependency instances, and key order match the template.
  // Dependencies are fully alphabetical; overrides keep the shared block first; Biome orders scripts.
  const pj = manifest.packageJson;
  const templateScriptOrder = Object.keys(templatePkg.scripts ?? {}).filter(
    (name) => isTemplate || !manifest.templateOnly.scripts.includes(name),
  );
  const byName = (a, b) => a.localeCompare(b);
  const npmOrder = (a, b) => a.localeCompare(b, "en");
  const applyOrder = (label, current, ordered) => {
    if (approved.has(label) || stable(current ?? {}) === stable(ordered)) return;
    if (allowFix) {
      pkgChanged = true;
      fixed.push(`${label} order`);
      return true;
    }
    add(
      "package",
      label,
      `${label} order differs from the template ${label === "dependencies" || label === "devDependencies" ? "(alphabetical, as npm writes it)" : "(shared entries first, sim-specific after)"}`,
    );
    return false;
  };

  if (pj.requiredScriptsFromTemplate) {
    for (const name of templateScriptOrder) {
      if (architectureScripts.includes(name)) continue; // checked above without carve-outs
      const cmd = templatePkg.scripts[name];
      const cur = pkg.scripts?.[name];
      if (cur === cmd || approved.has(name)) continue;
      if (allowFix) {
        pkg.scripts ??= {};
        pkg.scripts[name] = cmd;
        pkgChanged = true;
        fixed.push(`script ${name}`);
      } else
        add("script", name, cur === undefined ? `missing script (template: ${cmd})` : `"${cur}" ≠ template "${cmd}"`);
    }
  }
  for (const name of isTemplate ? [] : manifest.templateOnly.scripts) {
    if (pkg.scripts?.[name] === undefined || approved.has(name)) continue;
    if (allowFix) {
      delete pkg.scripts[name];
      pkgChanged = true;
      fixed.push(`script ${name} (template-only)`);
    } else add("template-only", name, "template-only script in a sim");
  }
  // Script order is not checked here: Biome's useSortedPackageJson assist (template
  // biome.json) owns it, with lifecycle grouping (postinstall next to install) that a
  // plain sort would get wrong. `npm run lint` fails on a misordered block and
  // `npm run fix` (the pre-commit hook) rewrites it.
  if (pj.requiredDependenciesFromTemplate) {
    for (const field of ["dependencies", "devDependencies"]) {
      for (const [dep, ver] of Object.entries(templatePkg[field] ?? {})) {
        const cur = pkg.dependencies?.[dep] ?? pkg.devDependencies?.[dep];
        if (cur === undefined) {
          if (allowFix) {
            pkg[field] ??= {};
            pkg[field][dep] = ver;
            pkgChanged = true;
            fixed.push(`${field} ${dep}`);
          } else add("dependency", dep, `missing ${field} ${dep}@${ver}`);
        } else if (cur !== ver) {
          if (allowFix) {
            for (const slot of ["dependencies", "devDependencies"]) {
              if (pkg[slot]?.[dep] !== undefined) pkg[slot][dep] = ver;
            }
            pkgChanged = true;
            fixed.push(`${dep}@${ver}`);
          } else add("dependency", dep, `${dep}@${cur} ≠ template ${ver}`);
        }
      }
      const cur = pkg[field] ?? {};
      // Plain alphabetical order, the way `npm install <pkg>` writes it, so npm
      // never undoes the order this check enforces.
      const ordered = {};
      for (const dep of Object.keys(cur).sort(npmOrder)) ordered[dep] = cur[dep];
      if (applyOrder(field, cur, ordered)) pkg[field] = ordered;
    }
  }
  for (const key of pj.matchKeys) {
    if (stable(pkg[key]) === stable(templatePkg[key]) || approved.has(key)) continue;
    if (allowFix && templatePkg[key] !== undefined) {
      pkg[key] = templatePkg[key];
      pkgChanged = true;
      fixed.push(key);
    } else add("package", key, `package.json "${key}" ${stable(pkg[key])} ≠ template ${stable(templatePkg[key])}`);
  }
  if (pj.overridesSuperset) {
    const lost = Object.keys(templatePkg.overrides ?? {}).filter((k) => !(k in (pkg.overrides ?? {})));
    // Only a missing override is added. A different value may be a deliberate security pin.
    if (lost.length && allowFix && !approved.has("overrides")) {
      pkg.overrides = { ...pkg.overrides, ...Object.fromEntries(lost.map((k) => [k, templatePkg.overrides[k]])) };
      pkgChanged = true;
      fixed.push(`overrides ${lost.join(", ")}`);
    } else if (lost.length) add("package", "overrides", `missing overrides: ${lost.join(", ")}`);
    const cur = pkg.overrides ?? {};
    const ordered = {};
    for (const name of Object.keys(templatePkg.overrides ?? {})) if (name in cur) ordered[name] = cur[name];
    for (const name of Object.keys(cur)
      .filter((n) => !(n in ordered))
      .sort(byName))
      ordered[name] = cur[name];
    if (applyOrder("overrides", cur, ordered)) pkg.overrides = ordered;
  }

  // Additions beyond the template: a fleet extension (manifest.fleetExtensions), the
  // dedicated `openlyceum.template` stamp object, or a carve-out.
  const fleet = manifest.fleetExtensions ?? {};
  const record = "record why under ## Compliance carve-outs";
  if (!isTemplate) {
    // Validate `openlyceum` metadata object before generic string-valued `fleet.packageKeys`.
    if (pkg.openlyceum !== undefined) {
      if (typeof pkg.openlyceum !== "object" || pkg.openlyceum === null || Array.isArray(pkg.openlyceum)) {
        if (checkStamp) {
          add(
            "stamp",
            "openlyceum.template",
            'package.json "openlyceum" must be an object { "template": "<40-char sha>" }',
          );
        }
      } else {
        for (const subKey of Object.keys(pkg.openlyceum)) {
          if (subKey !== "template") {
            add(
              "extension",
              `openlyceum.${subKey}`,
              `package.json "openlyceum.${subKey}" is not in the template — ${record}`,
            );
          }
        }
        if (checkStamp) {
          const stamp = pkg.openlyceum.template;
          if (typeof stamp !== "string" || !/^[0-9a-f]{40}$/.test(stamp)) {
            add(
              "stamp",
              "openlyceum.template",
              `invalid template stamp ${stable(stamp)} (expected 40-char lowercase hex SHA)`,
            );
          } else if (expectedStamp !== null && stamp !== expectedStamp) {
            add(
              "stamp",
              "openlyceum.template",
              `template stamp ${stamp.slice(0, 12)} ≠ expected ${expectedStamp.slice(0, 12)} (${expectedStamp})`,
            );
          }
        }
      }
    } else if (checkStamp && expectedStamp !== null) {
      add("stamp", "openlyceum.template", `missing template stamp (expected ${expectedStamp})`);
    }

    const templateOnlyScripts = new Set(manifest.templateOnly.scripts);
    for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
      if (name in (templatePkg.scripts ?? {}) || templateOnlyScripts.has(name)) continue;
      const ext = fleet.scripts?.[name];
      if (!ext) add("extension", name, `sim-specific script "${cmd}" — ${record}`);
      else if (ext.command && ext.command !== cmd)
        add("extension", name, `"${cmd}" ≠ fleet "${ext.command}" — ${record}`);
      else if (!meetsRequires(ext.requires))
        add("extension", name, `fleet script needs ${describeRequires(ext.requires)}`);
    }
    const templateDeps = { ...templatePkg.dependencies, ...templatePkg.devDependencies };
    for (const field of ["dependencies", "devDependencies"]) {
      for (const dep of Object.keys(pkg[field] ?? {})) {
        if (dep in templateDeps) continue;
        const ext = fleet.dependencies?.[dep];
        if (!ext) add("extension", dep, `${field} ${dep} is not in the template — ${record}`);
        else if (!meetsRequires(ext.requires))
          add("extension", dep, `fleet dependency needs ${describeRequires(ext.requires)}`);
      }
    }
    for (const name of Object.keys(pkg.overrides ?? {})) {
      if (!(name in (templatePkg.overrides ?? {})))
        add("extension", name, `override ${name} is not in the template — ${record}`);
    }
    for (const [key, ext] of Object.entries(fleet.packageKeys ?? {})) {
      const expected = ext.publicOnly && isPrivate ? undefined : ext.value.replaceAll("{repoName}", repoName);
      if (pkg[key] === expected) continue;
      const detail =
        expected === undefined
          ? `package.json "${key}" must be absent in a private repo`
          : `package.json "${key}" ${stable(pkg[key])} ≠ ${stable(expected)}`;
      add("package", key, detail);
    }
    for (const key of Object.keys(pkg)) {
      if (!(key in templatePkg) && !(key in (fleet.packageKeys ?? {})) && key !== "openlyceum") {
        add("extension", key, `package.json key "${key}" is not in the template — ${record}`);
      }
    }
  }
  if (pkgChanged) {
    if (pkg.openlyceum !== undefined) {
      const meta = pkg.openlyceum;
      delete pkg.openlyceum;
      pkg.openlyceum = meta;
    }
    writeFileSync(join(simDir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
  }

  if (matchLockVersions) {
    if (allowFix && syncLockfile(simDir, approved)) fixed.push(lockfile);
    try {
      const packages = readLockedPackages(simDir);
      for (const [name, expected] of sharedLockVersions) {
        const version = packages[`node_modules/${name}`]?.version;
        if (version !== expected) {
          add("lockfile", name, `${lockfile} resolves ${version ?? "no version"} (template: ${expected})`);
        }
      }
    } catch (error) {
      add("lockfile", lockfile, error.message);
    }
  }

  // template-only and forbidden files
  for (const rel of [...(isTemplate ? [] : manifest.templateOnly.files), ...manifest.forbidden]) {
    const p = join(simDir, rel);
    if (!existsSync(p) || approved.has(rel)) continue;
    const kind = manifest.templateOnly.files.includes(rel) ? "template-only" : "forbidden";
    if (allowFix) {
      try {
        git(simDir, "rm", "-rq", "--", rel);
      } catch {
        rmSync(p, { recursive: true, force: true });
      }
      fixed.push(`${rel} removed`);
    } else add(kind, rel, kind === "forbidden" ? "file must not exist in a sim" : "template-only file in a sim");
  }

  // docs that must be sim-specific
  const ntc = manifest.noTemplateCopies;
  for (const rel of isTemplate ? [] : ntc.files) {
    const cur = readText(join(simDir, rel));
    const tpl = readText(join(templateDir, rel));
    if (cur === null || tpl === null) continue;
    const ratio = copyRatio(toTemplate(cur, sim), tpl);
    if (ratio >= ntc.threshold)
      add("template-copy", rel, `${Math.round(ratio * 100)}% of lines copied from the template`);
  }

  return { sim: repoName, issues, fixed };
}

function checkSim(repoName) {
  if (!fix) {
    return evaluateSim(repoName, { allowFix: false, checkStamp: !architectureOnly });
  }
  const repair = evaluateSim(repoName, { allowFix: true, checkStamp: false });
  const recheck = evaluateSim(repoName, { allowFix: false, checkStamp: false });
  if (recheck.issues.length > 0 || architectureOnly) {
    return { sim: repoName, issues: recheck.issues, fixed: repair.fixed };
  }
  if (repoName !== manifest.template && expectedStamp !== null) {
    const simDir = simDirOverride ?? join(workspace, repoName);
    const approved = carveOuts(simDir);
    if (!approved.has("openlyceum.template")) {
      const pkgPath = join(simDir, "package.json");
      const pkgText = readText(pkgPath);
      if (pkgText) {
        const pkg = JSON.parse(pkgText);
        const currentMeta = pkg.openlyceum;
        if (
          typeof currentMeta !== "object" ||
          currentMeta === null ||
          Array.isArray(currentMeta) ||
          currentMeta.template !== expectedStamp
        ) {
          const nextMeta =
            currentMeta && typeof currentMeta === "object" && !Array.isArray(currentMeta)
              ? { ...currentMeta, template: expectedStamp }
              : { template: expectedStamp };
          delete pkg.openlyceum;
          pkg.openlyceum = nextMeta;
          writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
          repair.fixed.push("openlyceum.template");
        }
      }
    }
  }
  const finalCheck = evaluateSim(repoName, { allowFix: false, checkStamp: true });
  return { sim: repoName, issues: finalCheck.issues, fixed: repair.fixed };
}

// ── run ───────────────────────────────────────────────────────────────────────
const results = pinProblem
  ? [{ sim: sims[0], issues: [{ kind: "stamp", path: "openlyceum.template", detail: pinProblem }], fixed: [] }]
  : sims.map(checkSim);
if (json) {
  const withIds = results.map((r) => ({
    ...r,
    source: "drift",
    result: r.issues.length ? "fail" : "pass",
    issues: r.issues.map((i) => ({
      ...i,
      ...finding({
        source: "drift",
        probe: i.kind,
        sim: r.sim,
        level: "fail",
        token: i.path,
        path: i.path,
        detail: i.detail,
      }),
    })),
  }));
  console.log(JSON.stringify(withIds, null, 2));
} else {
  for (const r of results) {
    if (r.fixed.length) console.log(`🔧 ${r.sim}: fixed ${r.fixed.join(", ")}`);
    if (r.issues.length === 0) {
      if (!quiet) console.log(`✅ ${r.sim}`);
      continue;
    }
    console.log(`❌ ${r.sim} (${r.issues.length})`);
    for (const i of r.issues) console.log(`   ${i.kind.padEnd(13)} ${i.path} — ${i.detail}`);
  }
  if (results.length > 1) {
    const bad = results.filter((r) => r.issues.length).length;
    const scope = architectureOnly ? "the template architecture policy" : "the template";
    console.log(`\n${results.length - bad}/${results.length} sims match ${scope}.`);
  }
}
process.exitCode = results.some((r) => r.issues.length) ? 1 : 0;
