#!/usr/bin/env node
/**
 * conformance-score.mjs
 *
 * Normalizes the four checkers' JSON for each sim into one scorecard record and a level
 * (PLAN.md §5.4, doc/conformance.md):
 *
 *   { sim, sha, templateStamp, expectedStamp, level, levelReasons,
 *     sources: { compliance, drift, skill, carveOuts, leakInventory },
 *     findings: [{ id, source, probe, level, path, detail }], carveOuts: [...], leakGaps: [...] }
 *
 * Levels:
 *   L0  compliance fails
 *   L1  compliance passes
 *   L2  L1, drift-clean against the approved template revision, and no "fail" probe gaps
 *   L3  L2, no warn findings or unknown probes, no expired or unread carve-outs, no leak gaps,
 *       current stamp. "Unread" means the bullet names no backticked token a checker can match.
 * A source that could not run makes the level "unknown"; missing data is never green.
 *
 * Usage:
 *   node scripts/conformance-score.mjs <Sim> [<Sim> …]
 *   node scripts/conformance-score.mjs --all [--status active|draft|…]   # local catalog sims
 *   node scripts/conformance-score.mjs --dir <path> --name <Repo>
 *   options: --json, --live (compliance also queries GitHub security settings; default is --local),
 *            --template <dir>, --revision <ref>, --jobs <n>
 *
 * Drafts are scored locally (`--all --status draft`); nothing about a draft is posted from
 * public Baton. Exit status: 0; 2 on usage errors. Reporting only.
 */
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { finding } from "./lib/findings.mjs";

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const batonRoot = resolve(here, "..");
const workspace = resolve(process.env.FLEET_WORKSPACE || process.env.OPENPHYSICS_WORKSPACE || join(batonRoot, ".."));
const catalogPath = process.env.FLEET_CATALOG || join(batonRoot, "structure", "repos.json");

export const LEVELS = ["L0", "L1", "L2", "L3"];

/** Level and the reasons it is not one higher. Pure: tests and the report call it directly. */
export function levelOf(record) {
  const { sources } = record;
  const ran = (s) => s && s.status !== "error" && s.status !== "unknown";
  if (!ran(sources.compliance)) return { level: "unknown", reasons: ["compliance did not run"] };
  if (sources.compliance.status === "fail") return { level: "L0", reasons: ["compliance fails"] };

  // A definite L2 blocker settles L1; otherwise an unverifiable L2 input means "unknown".
  const blockers = [];
  if (sources.drift?.status === "fail") blockers.push("drifts from the approved template");
  const failGaps = record.findings.filter((f) => f.source === "skill" && f.level === "fail");
  if (failGaps.length) blockers.push(`${failGaps.length} fail probe gap(s)`);
  if (blockers.length) return { level: "L1", reasons: blockers };
  const unverified = ["drift", "skill"].filter((name) => !ran(sources[name]));
  if (unverified.length) return { level: "unknown", reasons: unverified.map((name) => `${name} did not run`) };

  const reasons = [];
  const warns = record.findings.filter((f) => f.level === "warn");
  if (warns.length) reasons.push(`${warns.length} warn finding(s)`);
  if (sources.skill.unknownProbes?.length) reasons.push(`unknown probes: ${sources.skill.unknownProbes.join(", ")}`);
  const expired = record.carveOuts.filter((c) => c.expired);
  if (expired.length) reasons.push(`${expired.length} expired carve-out(s)`);
  const unread = record.carveOuts.filter((c) => c.unread);
  if (unread.length) reasons.push(`${unread.length} unread carve-out(s)`);
  if (record.leakGaps.length) reasons.push(`${record.leakGaps.length} leak-inventory gap(s)`);
  for (const [name, s] of Object.entries(sources)) {
    if (!["compliance", "drift", "skill"].includes(name) && !ran(s)) reasons.push(`${name} unknown`);
  }
  if (!record.expectedStamp || record.templateStamp !== record.expectedStamp)
    reasons.push("template stamp is not current");
  return { level: reasons.length ? "L2" : "L3", reasons };
}

async function jsonOf(cmd, args, opts = {}) {
  try {
    const { stdout } = await run(cmd, args, { maxBuffer: 64 * 1024 * 1024, ...opts });
    return { ok: true, data: JSON.parse(stdout) };
  } catch (err) {
    // Checkers exit 1 when they find problems; their stdout is still the report.
    if (err.stdout) {
      try {
        return { ok: true, data: JSON.parse(err.stdout) };
      } catch {}
    }
    return {
      ok: false,
      error: String(err.stderr || err.message)
        .trim()
        .split("\n")
        .slice(-3)
        .join(" "),
    };
  }
}

/** Score one sim checkout by running every checker against it. */
export async function scoreSim(sim, simDir, opts = {}) {
  const script = (name) => join(batonRoot, "scripts", name);
  const templateArgs = [
    ...(opts.template ? ["--template", opts.template] : []),
    ...(opts.revision ? ["--revision", opts.revision] : []),
  ];
  const env = { ...process.env, ...(opts.live ? { GITHUB_REPOSITORY: `${opts.org ?? "OpenLyceum"}/${sim}` } : {}) };
  const [compliance, drift, skill, carve, leak, stamp] = await Promise.all([
    jsonOf("bash", [script("check-repo-compliance.sh"), ...(opts.live ? [] : ["--local"]), "--json", simDir], { env }),
    jsonOf("node", [script("check-template-drift.mjs"), "--json", ...templateArgs, "--dir", simDir, "--name", sim]),
    jsonOf("node", [script("check-skill-conformance.mjs"), "--json", "--dir", simDir, "--name", sim]),
    jsonOf("node", [script("list-carve-outs.mjs"), "--json", "--dir", simDir, "--name", sim]),
    jsonOf("node", [script("check-memory-leak-inventory.mjs"), "--json", simDir]),
    run("node", [script("check-template-drift.mjs"), "--print-stamp", ...templateArgs])
      .then((r) => r.stdout.trim())
      .catch(() => null),
  ]);

  const findings = [];
  const sources = {};
  if (compliance.ok) {
    sources.compliance = { status: compliance.data.result };
    findings.push(...compliance.data.findings);
  } else sources.compliance = { status: "error", error: compliance.error };

  const driftReport = drift.ok ? drift.data[0] : null;
  if (driftReport) {
    sources.drift = { status: driftReport.issues.length ? "fail" : "pass" };
    for (const i of driftReport.issues) {
      findings.push(
        i.id
          ? { id: i.id, source: i.source, probe: i.probe, level: i.level, path: i.path, detail: i.detail }
          : finding({
              source: "drift",
              probe: i.kind,
              sim,
              level: "fail",
              token: i.path,
              path: i.path,
              detail: i.detail,
            }),
      );
    }
  } else sources.drift = { status: "error", error: drift.error ?? "no report" };

  const skillReport = skill.ok ? skill.data[0] : null;
  if (skillReport && !skillReport.error) {
    const unknownProbes = skillReport.probes.filter((p) => p.status === "unknown").map((p) => p.id);
    const gaps = skillReport.probes.filter((p) => p.status === "gap");
    sources.skill = {
      status: gaps.some((p) => p.level === "fail") ? "fail" : gaps.length ? "warn" : "pass",
      unknownProbes,
    };
    for (const p of gaps) {
      findings.push({
        id: p.findingId,
        source: "skill",
        probe: `skill/${p.id}`,
        level: p.level,
        path: p.path ?? null,
        detail: p.detail ?? "",
      });
    }
  } else sources.skill = { status: "error", error: skillReport?.error ?? skill.error ?? "no report" };

  const carveReport = carve.ok ? carve.data[0] : null;
  sources.carveOuts = carveReport
    ? { status: "pass", total: carveReport.total }
    : { status: "error", error: carve.error };
  const leakReport = leak.ok ? leak.data[0] : null;
  sources.leakInventory = leakReport ? { status: "pass" } : { status: "error", error: leak.error };

  let pkg = {};
  try {
    pkg = JSON.parse(readFileSync(join(simDir, "package.json"), "utf8"));
  } catch {}
  let sha = null;
  try {
    sha = (await run("git", ["-C", simDir, "rev-parse", "HEAD"])).stdout.trim();
  } catch {}

  const record = {
    sim,
    sha,
    generatedAt: new Date().toISOString(),
    templateStamp: pkg.openlyceum?.template ?? null,
    expectedStamp: stamp,
    sources,
    findings,
    carveOuts: (carveReport?.bullets ?? []).map((b) => ({
      tokens: b.tokens,
      text: b.text,
      review: b.review,
      expired: b.expired,
      unread: b.tokens.length === 0,
      ids: b.ids,
    })),
    leakGaps: (leakReport?.missing ?? []).map((m) => m.name),
  };
  const { level, reasons } = levelOf(record);
  return { ...record, level, levelReasons: reasons };
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  let all = false;
  let json = false;
  let status = null;
  let dir = null;
  let name = null;
  let jobs = 4;
  const opts = {};
  const sims = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--all") all = true;
    else if (a === "--json") json = true;
    else if (a === "--live") opts.live = true;
    else if (a === "--status") status = args[++i];
    else if (a === "--dir") dir = resolve(args[++i] ?? "");
    else if (a === "--name") name = args[++i];
    else if (a === "--template") opts.template = resolve(args[++i] ?? "");
    else if (a === "--revision") opts.revision = args[++i];
    else if (a === "--jobs") jobs = Number(args[++i]) || 1;
    else if (a.startsWith("--")) {
      console.error(`unknown option ${a}`);
      process.exit(2);
    } else sims.push(a);
  }
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  opts.org = catalog.organization;
  if (all) {
    for (const r of catalog.repos) {
      if (!r.isSimulation || r.framework !== "SceneryStack") continue;
      if ((status ?? "active") !== "any" && r.status !== (status ?? "active")) continue;
      if (existsSync(join(workspace, r.name))) sims.push(r.name);
    }
  }
  const targets = sims.map((s) => ({ sim: s, dir: join(workspace, s) }));
  if (dir) targets.push({ sim: name ?? basename(dir), dir });
  if (targets.length === 0) {
    console.error(
      "usage: conformance-score.mjs [--json] [--live] [--template <dir>] [--revision <ref>] (--all [--status <s>] | --dir <path> [--name <Repo>] | <Sim> …)",
    );
    process.exit(2);
  }
  const records = await pool(targets, jobs, (t) => scoreSim(t.sim, t.dir, opts));
  if (json) {
    process.stdout.write(`${JSON.stringify(records, null, 2)}\n`);
    return;
  }
  console.log("| Sim | Level | Compliance | Drift | Skill | Findings | Carve-outs | Why not higher |");
  console.log("|---|:--:|:--:|:--:|:--:|--:|--:|---|");
  for (const r of records) {
    const s = r.sources;
    console.log(
      `| ${r.sim} | ${r.level} | ${s.compliance.status} | ${s.drift.status} | ${s.skill.status} | ${r.findings.length} | ${r.carveOuts.length} | ${r.levelReasons.join("; ")} |`,
    );
  }
  const counts = Object.fromEntries(
    [...LEVELS, "unknown"].map((l) => [l, records.filter((r) => r.level === l).length]),
  );
  console.log(
    `\n${Object.entries(counts)
      .map(([l, n]) => `${l}: ${n}`)
      .join("  ")}`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
