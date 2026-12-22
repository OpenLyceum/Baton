#!/usr/bin/env node
/**
 * check-template-pin.mjs
 *
 * Checks config/template-manifest.json's `approvedRevision`, which every sim's CI, create-sim.sh
 * and template-sync.yml resolve against the published SceneryStackTemplate:
 *   - FAIL when the revision is not on the template's origin/main. Pushing Baton before the
 *     template would break the compliance job of every sim at checkout.
 *   - FAIL when a Dependabot variant for sims lets Dependabot bump a package the template owns
 *     at that revision.
 *   - WARN when origin/main has newer commits touching template-owned files, i.e. a template
 *     change nobody has approved for the fleet yet.
 *
 * Usage: node scripts/check-template-pin.mjs [--template <dir>] [--fetch]
 *   --template  template checkout (default: ../SceneryStackTemplate)
 *   --fetch     update origin/main first (otherwise the last fetched state is used)
 *
 * Exit status: 0 when nothing fails, 1 otherwise, 2 on usage errors.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const batonRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLISHED = "refs/remotes/origin/main";
const VERSION_UPDATES = ["major", "minor", "patch"].map((level) => `version-update:semver-${level}`);

/** Packages a Dependabot config ignores for every version update. */
export function ignoredPackages(yaml) {
  const ignored = new Set();
  for (const entry of yaml.split(/^\s*- dependency-name:/m).slice(1)) {
    const [first, second = ""] = entry.split("\n");
    const name = /"([^"]+)"/.exec(first)?.[1];
    const types = /^\s+update-types:/.test(second) ? second : null;
    if (name && (types === null || VERSION_UPDATES.every((type) => types.includes(type)))) ignored.add(name);
  }
  return ignored;
}

function main() {
  let values;
  try {
    ({ values } = parseArgs({
      options: { template: { type: "string" }, fetch: { type: "boolean" }, help: { type: "boolean", short: "h" } },
    }));
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  if (values.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]);
    return 0;
  }
  const manifestPath = process.env.TEMPLATE_MANIFEST || join(batonRoot, "config", "template-manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const template = resolve(values.template ?? join(batonRoot, "..", manifest.template));
  if (!existsSync(join(template, ".git"))) {
    console.error(`${template} is not a git checkout of ${manifest.template}`);
    return 2;
  }
  const git = (...args) => spawnSync("git", ["-C", template, ...args], { encoding: "utf8" });
  if (values.fetch && git("fetch", "--quiet", "origin", "main:refs/remotes/origin/main").status !== 0) {
    console.error(`could not fetch origin/main in ${template}`);
    return 2;
  }
  if (git("rev-parse", "--verify", "--quiet", PUBLISHED).status !== 0) {
    console.error(`${template} has no origin/main; fetch it first`);
    return 2;
  }

  const approved = manifest.approvedRevision;
  const short = approved.slice(0, 12);
  const inActions = process.env.GITHUB_ACTIONS === "true";
  let failures = 0;
  const fail = (message) => {
    failures++;
    console.log(inActions ? `::error title=Template pin::${message}` : `FAIL: ${message}`);
  };
  const warn = (message) => console.log(inActions ? `::warning title=Template pin::${message}` : `WARN: ${message}`);

  if (git("merge-base", "--is-ancestor", approved, PUBLISHED).status !== 0) {
    fail(`approved revision ${short} is not on ${manifest.template} origin/main; push the template before Baton`);
  } else {
    const owned = [
      ...manifest.exact,
      ...(manifest.ownedIfPresent ?? []),
      ...manifest.linesSuperset,
      ...Object.keys(manifest.jsonExtend),
      ...(manifest.architecture?.files ?? []),
      "package.json",
      "package-lock.json",
    ];
    const pending = git("log", "--format=%h %s", `${approved}..${PUBLISHED}`, "--", ...owned)
      .stdout.split("\n")
      .filter(Boolean);
    if (pending.length > 0) {
      warn(`${pending.length} template commit(s) not approved for the fleet: ${pending.join("; ")}`);
    }
  }

  const pkgText = git("show", `${approved}:package.json`);
  if (pkgText.status !== 0) {
    fail(`cannot read package.json at ${short} in ${template}`);
  } else {
    const pkg = JSON.parse(pkgText.stdout);
    const owned = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    const files = new Set(
      [manifest.simVariants, manifest.privateVariants].map((v) => v?.[".github/dependabot.yml"]).filter(Boolean),
    );
    for (const file of files) {
      const ignored = ignoredPackages(readFileSync(join(batonRoot, file), "utf8"));
      const missing = owned.filter((name) => !ignored.has(name));
      if (missing.length > 0) fail(`${file} must ignore version updates of template-owned ${missing.join(", ")}`);
    }
  }
  if (failures === 0) console.log(`Template pin ${short}: published, and the Dependabot variants cover its packages`);
  return failures === 0 ? 0 : 1;
}

if (import.meta.main) process.exitCode = main();
