#!/usr/bin/env node
/**
 * sync-readme.mjs
 *
 * Generate the boilerplate in each sim's README.md: the Scripts table (package.json plus
 * config/readme-scripts.json), the live-demo link (catalog), the Node requirement
 * (package.json engines) and "or later" in the license line. The sim's own prose, its
 * rows for scripts outside the config, and its wording for `npm test` and
 * `test:browser` are kept.
 *
 * Usage:
 *   node scripts/sync-readme.mjs <Sim> [<Sim> …]            # check only
 *   node scripts/sync-readme.mjs --all                      # local SceneryStack sims in the catalog
 *   node scripts/sync-readme.mjs --dir <path> [--name <Repo>]
 *   options: --diff (print the changes), --fix (write them), --json
 *
 * A problem the script cannot fix, such as a script nobody has described, is printed as
 * "by hand". Writes files only: committing and opening PRs is left to you or fleet-exec.sh.
 *
 * Exit status: 0 in sync (or fixed); 1 out of date or needs a hand edit; 2 on usage errors.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { syncReadme } from "./lib/readme.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const batonRoot = resolve(here, "..");
const workspace = resolve(process.env.FLEET_WORKSPACE || process.env.OPENPHYSICS_WORKSPACE || join(batonRoot, ".."));
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

const usage = (message) => {
  if (message) console.error(message);
  console.error("usage: sync-readme.mjs [--diff] [--fix] [--json] (--all | --dir <path> [--name <Repo>] | <Sim> …)");
  process.exit(2);
};

const flags = new Set();
const sims = [];
let dir = null;
let name = null;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (["--all", "--diff", "--fix", "--json"].includes(a)) flags.add(a);
  else if (a === "--dir" || a === "--name") {
    const value = args[++i];
    if (!value) usage(`${a} needs a value`);
    if (a === "--dir") dir = resolve(value);
    else name = value;
  } else if (a.startsWith("--")) usage(`unknown option ${a}`);
  else sims.push({ sim: a, dir: join(workspace, a) });
}

const catalog = readJson(join(batonRoot, "structure", "repos.json")).repos;
const { rows } = readJson(join(batonRoot, "config", "readme-scripts.json"));
if (flags.has("--all")) {
  for (const r of catalog) {
    if (r.isSimulation && r.framework === "SceneryStack" && existsSync(join(workspace, r.name)))
      sims.push({ sim: r.name, dir: join(workspace, r.name) });
  }
}
if (dir) sims.push({ sim: name ?? basename(dir), dir });
if (!sims.length) usage();

const results = sims.map(({ sim, dir: simDir }) => {
  const path = join(simDir, "README.md");
  if (!existsSync(path) || !existsSync(join(simDir, "package.json"))) usage(`${simDir}: no README.md or package.json`);
  const before = readFileSync(path, "utf8");
  const entry = catalog.find((r) => r.name === sim);
  const { text, changes, problems } = syncReadme(before, {
    sim,
    pkg: readJson(join(simDir, "package.json")),
    entry,
    rows,
  });
  if (flags.has("--diff") && !flags.has("--json") && text !== before) {
    const labels = ["--label", `a/${sim}/README.md`, "--label", `b/${sim}/README.md`];
    process.stdout.write(spawnSync("diff", ["-u", ...labels, path, "-"], { input: text, encoding: "utf8" }).stdout);
  }
  const fixed = flags.has("--fix") && text !== before;
  if (fixed) writeFileSync(path, text);
  return { sim, changes, problems, fixed };
});

if (flags.has("--json")) console.log(JSON.stringify(results, null, 2));
else {
  for (const { sim, changes, problems, fixed } of results) {
    console.log(`${problems.length || (changes.length && !fixed) ? "❌" : "✅"} ${sim}`);
    if (changes.length) console.log(`   ${fixed ? "fixed" : "out of date"}: ${changes.join("; ")}`);
    for (const p of problems) console.log(`   by hand: ${p}`);
  }
}
process.exit(results.some((r) => r.problems.length || (r.changes.length && !r.fixed)) ? 1 : 0);
