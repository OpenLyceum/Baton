#!/usr/bin/env node
/**
 * rewrite-org-refs.mjs
 *
 * Rewrite org-qualified references inside one member repo checkout.
 *
 * Driven by sync-repo-docs.sh. Reads its inputs from the environment so the shell
 * side stays readable:
 *
 *   ORG            target organization login
 *   PAGES_BASE     target Pages base, e.g. https://org.github.io
 *   REPO, DIR      the repo being rewritten and its checkout path
 *   FROM_OWNERS    newline-separated owners to rewrite FROM
 *   CATALOG_REPOS  newline-separated fleet repo names (the collision guard)
 *   DRY_RUN        "1" to report without writing
 *
 * Exits 10 when something changed (or would change), 0 when already in sync.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "coverage",
  ".venv",
  ".mypy_cache",
  "build",
  ".next",
  "__pycache__",
]);
const TEXT_SUFFIXES = new Set([
  ".md",
  ".json",
  ".yml",
  ".yaml",
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".html",
  ".sh",
  ".txt",
  ".toml",
  ".css",
]);
// Extensionless files worth rewriting.
const TEXT_NAMES = new Set(["CODEOWNERS", "Dockerfile", "LICENSE", "LICENSE-MIT", "NOTICE"]);

// Python's Unicode-aware \b: a word character is a letter, a number or "_".
const WORD = "[\\p{L}\\p{N}_]";
const B = `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`;

// GitHub resolves ../../ against the repo serving the README, so the CI badge
// needs no owner or repo name and survives any future rename.
const BADGE = new RegExp(
  "\\[!\\[CI\\]\\(https://github\\.com/[^/)]+/[^/)]+/actions/workflows/ci\\.yml/badge\\.svg\\)\\]" +
    "\\(https://github\\.com/[^/)]+/[^/)]+/actions/workflows/ci\\.yml\\)",
  "gu",
);
const BADGE_REL = "[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)";

function env(name) {
  const value = process.env[name];
  if (value === undefined) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function lines(value) {
  return value.split("\n").filter(Boolean);
}

function alternation(values) {
  return values.map((value) => RegExp.escape(value)).join("|");
}

function buildRewrite(org, pagesBase, fromOwners, catalogRepos) {
  const owners = alternation(fromOwners);
  const repos = alternation(catalogRepos);
  // A fleet repo reference is only rewritten when BOTH the owner is one we were
  // told to rewrite AND the repo is a known fleet repo. That keeps third-party
  // links (github.com/phetsims/..., github.com/someone/Resonance) untouched.
  const rules = [
    // https://github.com/OWNER/FleetRepo...
    [new RegExp(`(https://github\\.com/)(?:${owners})(/(?:${repos})${B})`, "gu"), (_, a, b) => a + org + b],
    // git@github.com:OWNER/FleetRepo...
    [new RegExp(`(git@github\\.com:)(?:${owners})(/(?:${repos})${B})`, "gu"), (_, a, b) => a + org + b],
    // Bare OWNER/FleetRepo - covers `uses: Org/Baton/.github/workflows/...`
    // and CODEOWNERS-style references.
    [new RegExp(`${B}(?:${owners})(/(?:${repos})${B})`, "gu"), (_, a) => org + a],
  ];
  // Pages hosts belonging to the owners we are rewriting from.
  for (const owner of fromOwners) {
    rules.push([new RegExp(`https://${RegExp.escape(owner)}\\.github\\.io`, "giu"), () => pagesBase]);
  }
  // Whole-word bare org mentions in prose ("the <Org> fleet").
  const bare = new RegExp(`${B}(?:${owners})${B}`, "gu");
  // The lowercase form shows up in cache paths (~/.cache/org/...), npm package
  // names, plugin keywords and Pages hosts written as link text. It has to map to
  // the lowercase target rather than the CamelCase login.
  const bareLower = new RegExp(`${B}(?:${alternation(fromOwners.map((o) => o.toLowerCase()))})${B}`, "gu");

  return (text, name) => {
    let out = name === "README.md" ? text.replace(BADGE, () => BADGE_REL) : text;
    for (const [pattern, replace] of rules) out = out.replace(pattern, replace);
    out = out.replace(bare, () => org);
    return out.replace(bareLower, () => org.toLowerCase());
  };
}

function extension(name) {
  const stem = name.replace(/^\.+/, "");
  const dot = stem.lastIndexOf(".");
  return dot === -1 ? "" : stem.slice(dot);
}

function isText(name) {
  return TEXT_NAMES.has(name) || TEXT_SUFFIXES.has(extension(name));
}

function isDir(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Only rewrite files git tracks. Ignored scratch (fuzz output, caches, local
// notes) can hold absolute paths that merely look like org references, and
// rewriting those corrupts data without changing anything that ships.
function trackedFiles(dir) {
  const result = spawnSync("git", ["-C", dir, "ls-files", "-z"], { maxBuffer: 1 << 30 });
  if (result.error || result.status !== 0) return null;
  try {
    const tracked = new Set(new TextDecoder("utf-8", { fatal: true }).decode(result.stdout).split("\0"));
    tracked.delete("");
    return tracked;
  } catch {
    return null;
  }
}

function* walk(root) {
  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  const dirs = [];
  const files = [];
  for (const entry of entries) {
    const directory = entry.isDirectory() || (entry.isSymbolicLink() && isDir(join(root, entry.name)));
    (directory ? dirs : files).push(entry);
  }
  yield [root, files.map((entry) => entry.name)];
  for (const entry of dirs) {
    if (!entry.isDirectory()) continue;
    if (SKIP_DIRS.has(entry.name)) continue;
    // Nested checkouts are their own repos and get their own pass.
    if (isDir(join(root, entry.name, ".git"))) continue;
    yield* walk(join(root, entry.name));
  }
}

function readText(path) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
    return text.replace(/\r\n?/g, "\n");
  } catch {
    return null;
  }
}

function main() {
  const org = env("ORG");
  const pagesBase = env("PAGES_BASE").replace(/\/+$/, "");
  const repo = env("REPO");
  const dir = env("DIR");
  const dryRun = process.env.DRY_RUN === "1";
  const rewrite = buildRewrite(org, pagesBase, lines(env("FROM_OWNERS")), lines(env("CATALOG_REPOS")));

  const tracked = trackedFiles(dir);
  const changed = [];
  for (const [root, names] of walk(dir)) {
    for (const name of names) {
      const path = join(root, name);
      if (!isText(name)) continue;
      if (tracked !== null && !tracked.has(relative(dir, path))) continue;
      const before = readText(path);
      if (before === null) continue;
      const after = rewrite(before, name);
      if (after === before) continue;
      changed.push(relative(dir, path));
      if (!dryRun) writeFileSync(path, after);
    }
  }

  if (changed.length === 0) return 0;
  console.log(`${dryRun ? "WOULD UPDATE" : "UPDATED"} ${repo} (${changed.length} file(s))`);
  for (const rel of changed.sort()) console.log(`    ${rel}`);
  return 10;
}

if (import.meta.main) {
  process.exitCode = main();
}
