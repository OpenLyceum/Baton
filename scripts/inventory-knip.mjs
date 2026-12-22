#!/usr/bin/env node
/**
 * inventory-knip.mjs
 *
 * Read-only Knip inventory: no installs, fixes, commits, or finding suppression.
 *
 * Usage:
 *   node scripts/inventory-knip.mjs --output DIR [--workspace DIR] [--only REPO] [--jobs N] [--node PATH]
 * Exit status: 2 when any repo is unavailable or errored (and on usage errors), else 0.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const BATON = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PROG = "inventory-knip.mjs";
const DESCRIPTION = "Read-only Knip inventory: no installs, fixes, commits, or finding suppression.";
const USAGE = `usage: ${PROG} [-h] [--workspace WORKSPACE] --output OUTPUT
                          [--only ONLY] [--jobs JOBS] [--node NODE]`;
const HELP = `${USAGE}

${DESCRIPTION}

options:
  -h, --help            show this help message and exit
  --workspace WORKSPACE
  --output OUTPUT       New output directory; existing paths are rejected
  --only ONLY           One catalog repository (default: simulations plus
                        template)
  --jobs JOBS
  --node NODE           Path to the fleet Node 26 binary`;

class UsageError extends Error {}

function toJson(data) {
  return JSON.stringify(data, null, 2).replace(
    /[\u0080-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

function writeJson(path, data) {
  writeFileSync(path, `${toJson(data)}\n`);
}

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function utcNow() {
  return new Date().toISOString().replace("Z", "000+00:00");
}

/** Resolves [exitCode | null, stdout, stderr]; null on timeout (partial output kept) or spawn failure. */
export function capture(command, cwd, timeout = 120) {
  return new Promise((done) => {
    const stdout = [];
    const stderr = [];
    let timedOut = false;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      done(value);
    };
    const text = (chunks) => Buffer.concat(chunks).toString("utf8");
    const child = spawn(command[0], command.slice(1), { cwd, stdio: ["inherit", "pipe", "pipe"] });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeout * 1000);
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", (error) => finish([null, "", error.message]));
    child.on("exit", () => {
      if (!timedOut) return;
      const quoted = command.map((part) => `'${part}'`).join(", ");
      finish([null, text(stdout), `${text(stderr)}\nCommand '[${quoted}]' timed out after ${timeout} seconds`]);
    });
    child.on("close", (code) => {
      if (timedOut) return;
      const newlines = (value) => value.replace(/\r\n?/g, "\n");
      finish([code, newlines(text(stdout)), newlines(text(stderr))]);
    });
  });
}

/** Knip 6 emits {issues: [...]} with unused files inside each issue row. */
export function summarize(stdout) {
  let report;
  try {
    report = JSON.parse(stdout);
  } catch {
    return null;
  }
  const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
  if (!isObject(report) || !Array.isArray(report.issues)) return null;
  const counts = new Map();
  for (const issue of report.issues) {
    if (!isObject(issue)) return null;
    for (const [key, values] of Object.entries(issue)) {
      if (key !== "owners" && Array.isArray(values)) counts.set(key, (counts.get(key) ?? 0) + values.length);
    }
  }
  return Object.fromEntries([...counts].filter(([, count]) => count));
}

export async function inventory(name, workspace, output, node, run = capture) {
  const cwd = join(workspace, name);
  const destination = join(output, name);
  mkdirSync(destination);
  const result = { repo: name, modes: {} };
  const config = join(cwd, "knip.json");
  const binary = join(cwd, "node_modules/knip/bin/knip.js");
  if (!isFile(config) || !isFile(binary)) {
    result.status = "unavailable";
    result.reason = "Missing checkout/config or installed Knip; run npm ci in this repo";
  } else {
    result.head = (await run(["git", "rev-parse", "HEAD"], cwd))[1].trim();
    result.dirty = (await run(["git", "status", "--porcelain"], cwd))[1].trim();
    for (const [key, path] of [
      ["configSha256", config],
      ["lockSha256", join(cwd, "package-lock.json")],
    ]) {
      result[key] = isFile(path) ? createHash("sha256").update(readFileSync(path)).digest("hex") : null;
    }
    result.knipVersion = JSON.parse(readFileSync(join(cwd, "node_modules/knip/package.json"), "utf8")).version;
    for (const mode of ["default", "production"]) {
      // Inventory records every finding, including ones a sim's suppressions file hides.
      const args = mode === "production" ? ["--production", "--no-suppressions"] : ["--no-suppressions"];
      const [code, stdout, stderr] = await run([node, binary, ...args, "--reporter", "json"], cwd);
      writeFileSync(join(destination, `${mode}.json`), stdout);
      writeFileSync(join(destination, `${mode}.stderr`), stderr);
      const counts = summarize(stdout);
      result.modes[mode] = { exitCode: code, validReport: counts !== null, counts };
    }
    const modes = Object.values(result.modes);
    if (modes.some((mode) => !mode.validReport || ![0, 1].includes(mode.exitCode))) {
      result.status = "error";
    } else if (modes.every((mode) => mode.exitCode === 0 && !Object.values(mode.counts).some(Boolean))) {
      result.status = "clean";
    } else {
      result.status = "findings";
    }
  }
  writeJson(join(destination, "metadata.json"), result);
  console.log(`${name}: ${result.status}`);
  return result;
}

async function mapBounded(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function parse(argv) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        help: { type: "boolean", short: "h" },
        workspace: { type: "string" },
        output: { type: "string" },
        only: { type: "string" },
        jobs: { type: "string" },
        node: { type: "string" },
      },
    }));
  } catch (error) {
    throw new UsageError(error.message);
  }
  if (values.help) return { help: true };
  if (values.output === undefined) throw new UsageError("the following arguments are required: --output");
  let jobs = 3;
  if (values.jobs !== undefined) {
    if (!/^\s*[+-]?\d+\s*$/.test(values.jobs)) {
      throw new UsageError(`argument --jobs: invalid int value: '${values.jobs}'`);
    }
    jobs = Number.parseInt(values.jobs, 10);
  }
  if (jobs < 1) throw new UsageError("--jobs must be positive");
  return {
    workspace: values.workspace ?? dirname(BATON),
    output: values.output,
    only: values.only,
    jobs,
    node: values.node ?? "node",
  };
}

async function run(argv, capture) {
  const args = parse(argv);
  if (args.help) {
    console.log(HELP);
    return 0;
  }
  const [code, version, error] = await capture([args.node, "--version"], BATON);
  if (code !== 0 || !version.startsWith("v26.")) {
    throw new UsageError(`Use the fleet Node 26 runtime: ${version || error}`);
  }
  const catalog = JSON.parse(readFileSync(join(BATON, "structure/repos.json"), "utf8"));
  let names = catalog.repos
    .filter((repo) => repo.isSimulation || repo.name === "SceneryStackTemplate")
    .map((repo) => repo.name);
  if (args.only) names = names.filter((name) => name === args.only);
  if (names.length === 0) throw new UsageError("No catalog repositories matched");
  const output = resolve(args.output);
  if (existsSync(output)) throw new Error(`File exists: '${output}'`);
  mkdirSync(output, { recursive: true });
  const started = utcNow();
  const workspace = resolve(args.workspace);
  const results = await mapBounded(names, args.jobs, (name) => inventory(name, workspace, output, args.node, capture));
  writeJson(join(output, "summary.json"), {
    startedAt: started,
    finishedAt: utcNow(),
    node: version.trim(),
    results: [...results].sort((a, b) => (a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : 0)),
  });
  console.log(`Reports: ${output}`);
  return results.some((result) => ["error", "unavailable"].includes(result.status)) ? 2 : 0;
}

export async function main(argv = process.argv.slice(2), { capture: runner = capture } = {}) {
  try {
    return await run(argv, runner);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(USAGE);
    console.error(`${PROG}: error: ${error.message}`);
    return 2;
  }
}

if (import.meta.main) {
  process.exitCode = await main();
}
