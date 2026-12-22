#!/usr/bin/env node
/**
 * conformance-report.mjs
 *
 * The trusted reporting step (PLAN.md §5.1–5.2, doc/conformance.md). Merges the JSON the
 * untrusted audit jobs uploaded — conformance-score records, fleet-health rows, and the
 * GitHub metadata/settings check output — into one scorecard for active public sims, then
 * writes:
 *
 *   conformance.json   merged records (one per sim, level recomputed with GitHub findings)
 *   conformance.html   the Pages scorecard (docs/conformance.html)
 *   summary.md         body of the rolling weekly summary issue
 *   issues.json        desired per-sim issue state for sync-conformance-issues.sh
 *
 * Missing or stale input (older than --max-age-days, default 8) is "unknown", never green.
 *
 * Usage:
 *   node scripts/conformance-report.mjs --out <dir> [--scores <dir|file>] [--health <dir>]
 *        [--github <dir>] [--max-age-days <n>] [--now <iso>]
 *   node scripts/conformance-report.mjs --placeholder --out <dir>    # page with no data
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { levelOf } from "./conformance-score.mjs";
import { finding } from "./lib/findings.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const catalogPath = process.env.FLEET_CATALOG || join(here, "..", "structure", "repos.json");
const DAY = 24 * 60 * 60 * 1000;

function jsonFiles(path) {
  if (!path || !existsSync(path)) return [];
  if (statSync(path).isFile()) return [path];
  return readdirSync(path, { recursive: true })
    .map((f) => join(path, String(f)))
    .filter((f) => f.endsWith(".json") && statSync(f).isFile());
}

function readRecords(path) {
  const out = [];
  for (const file of jsonFiles(path)) {
    try {
      const data = JSON.parse(readFileSync(file, "utf8"));
      out.push(...(Array.isArray(data) ? data : [data]));
    } catch {
      console.error(`conformance-report: skipping unreadable ${file}`);
    }
  }
  return out;
}

/**
 * Parse `sync-github-metadata.sh --check` / `sync-github-settings.sh --check` output.
 * Returns null when the file is missing (unknown), else Map(sim → {status, items}).
 * Metadata prints nothing for clean repos, so absent sims are ok when the run finished.
 */
export function parseGithubCheck(text) {
  if (text == null) return null;
  /** @type {Map<string, { status: string, items: string[] }> & { complete?: boolean }} */
  const out = new Map();
  let current = null;
  for (const line of text.split("\n")) {
    const head = line.match(/^([A-Za-z0-9._-]+): (ok|DIFF|DRIFT|ERROR)\b(.*)$/);
    if (head) {
      current = { status: head[2] === "ok" ? "pass" : head[2] === "ERROR" ? "error" : "warn", items: [] };
      if (head[2] === "ERROR") current.items.push(head[3].replace(/^\s*—\s*/, ""));
      out.set(head[1], current);
      continue;
    }
    const item = line.match(/^ {2}- (.+)$/);
    if (item && current) {
      current.items.push(item[1]);
      if (/^PERMISSION\b/.test(item[1])) current.status = "error";
      continue;
    }
    if (!line.startsWith("  ")) current = null;
  }
  out.complete = /^ok=\d+ (?:diff|drift)=\d+ errors=\d+/m.test(text);
  return out;
}

function githubSource(sim, kind, parsed) {
  if (!parsed?.complete) return { source: { status: "unknown" }, findings: [] };
  const entry = parsed.get(sim);
  if (!entry) return { source: { status: "pass" }, findings: [] };
  if (entry.status === "error") return { source: { status: "error", error: entry.items.join("; ") }, findings: [] };
  return {
    source: { status: entry.status },
    findings: entry.items.map((item) =>
      finding({
        source: "github",
        probe: kind,
        sim,
        level: "warn",
        token: item,
        path: null,
        detail: `planned change: ${item}`,
      }),
    ),
  };
}

/** Merge the inputs for every active public sim. Pure apart from its arguments. */
export function mergeReport({ catalog, scores, health, metadata, settings, now = new Date(), maxAgeDays = 8 }) {
  const fresh = (iso) => iso && Number(now) - Number(new Date(iso)) <= maxAgeDays * DAY;
  const latest = (rows) =>
    rows.reduce((best, r) => (!best || new Date(r.generatedAt) > new Date(best.generatedAt) ? r : best), null);
  const sims = catalog.repos.filter((r) => r.isSimulation && r.status === "active" && r.private !== true);
  return sims.map((repo) => {
    const sim = repo.name;
    const score = latest(scores.filter((s) => s.sim === sim && fresh(s.generatedAt)));
    const row = latest(health.filter((h) => h.sim === sim && fresh(h.generatedAt)));
    const meta = githubSource(sim, "metadata", metadata);
    const sets = githubSource(sim, "settings", settings);
    const record = score
      ? {
          ...score,
          sources: { ...score.sources, githubMetadata: meta.source, githubSettings: sets.source },
          findings: [...score.findings, ...meta.findings, ...sets.findings],
        }
      : {
          sim,
          sha: null,
          generatedAt: null,
          templateStamp: null,
          expectedStamp: null,
          sources: { compliance: { status: "unknown" }, githubMetadata: meta.source, githubSettings: sets.source },
          findings: [...meta.findings, ...sets.findings],
          carveOuts: [],
          leakGaps: [],
        };
    const { level, reasons } = score ? levelOf(record) : { level: "unknown", reasons: ["no fresh conformance data"] };
    const healthStatus = row ? row.status : "unknown";
    return {
      ...record,
      level,
      levelReasons: reasons,
      health: row
        ? {
            status: healthStatus,
            sha: row.sha,
            generatedAt: row.generatedAt,
            runUrl: row.runUrl ?? null,
            steps: row.steps ?? {},
          }
        : { status: "unknown" },
    };
  });
}

/**
 * Desired issue state. Open: compliance fails, a fail-level probe or drift (L0/L1), or fleet
 * health fails. Close: both sources known and green (L2+ and health pass). Otherwise keep.
 */
export function issuePlan(records) {
  return records.map((r) => {
    const failing = r.level === "L0" || r.level === "L1" || r.health.status === "fail";
    const green = (r.level === "L2" || r.level === "L3") && r.health.status === "pass";
    const action = failing ? "open" : green ? "close" : "keep";
    return { sim: r.sim, action, title: `conformance: ${r.sim}`, body: failing ? issueBody(r) : null };
  });
}

function issueBody(r) {
  const lines = [
    `<!-- fleet-conformance:${r.sim} -->`,
    `**Level:** ${r.level}${r.levelReasons.length ? ` — ${r.levelReasons.join("; ")}` : ""}`,
    "",
  ];
  if (r.health.status === "fail") {
    const bad = Object.entries(r.health.steps)
      .filter(([, v]) => v === "fail")
      .map(([k]) => k);
    lines.push(
      `**Fleet health:** failing${bad.length ? ` (${bad.join(", ")})` : ""}${r.health.runUrl ? ` — [run](${r.health.runUrl})` : ""}`,
      "",
    );
  }
  const blocking = r.findings.filter((f) => f.level === "fail");
  if (blocking.length) {
    lines.push("**Blocking findings:**", "");
    for (const f of blocking.slice(0, 50)) lines.push(`- \`${f.id}\` ${f.detail}`);
    if (blocking.length > 50) lines.push(`- … ${blocking.length - 50} more`);
    lines.push("");
  }
  lines.push(
    `Audited commit: \`${r.sha ?? "unknown"}\`. This issue closes automatically when compliance and fleet health are both green.`,
  );
  return lines.join("\n");
}

export function summaryMarkdown(records, generatedAt) {
  const by = (pred) => records.filter(pred).length;
  const levels = ["L3", "L2", "L1", "L0", "unknown"].map((l) => `${l}: ${by((r) => r.level === l)}`).join(" · ");
  const healthLine = ["pass", "fail", "unknown"].map((s) => `${s}: ${by((r) => r.health.status === s)}`).join(" · ");
  const lines = [
    "<!-- fleet-conformance:summary -->",
    `Fleet conformance as of ${generatedAt} for ${records.length} active sims.`,
    "",
    `- **Levels:** ${levels}`,
    `- **Fleet health:** ${healthLine}`,
    "",
    "| Sim | Level | Health | Fail | Warn | Expired carve-outs |",
    "|---|:--:|:--:|--:|--:|--:|",
  ];
  for (const r of records) {
    lines.push(
      `| ${r.sim} | ${r.level} | ${r.health.status} | ${r.findings.filter((f) => f.level === "fail").length} | ${r.findings.filter((f) => f.level === "warn").length} | ${r.carveOuts.filter((c) => c.expired).length} |`,
    );
  }
  return `${lines.join("\n")}\n`;
}

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

export function renderHtml(
  records,
  {
    generatedAt,
    org = "OpenLyceum",
    placeholder = false,
  } = /** @type {{ generatedAt?: string, org?: string, placeholder?: boolean }} */ ({}),
) {
  const rows = records
    .map((r) => {
      const fail = r.findings.filter((f) => f.level === "fail").length;
      const warn = r.findings.filter((f) => f.level === "warn").length;
      const findings = r.findings
        .slice(0, 200)
        .map(
          (f) =>
            `<li class="${esc(f.level)}"><code>${esc(f.probe)}</code> ${esc(f.detail)}${f.path ? ` <span class="path">${esc(f.path)}</span>` : ""}</li>`,
        )
        .join("");
      return `<tr data-level="${esc(r.level)}">
  <td><a href="https://github.com/${esc(org)}/${esc(r.sim)}">${esc(r.sim)}</a></td>
  <td><span class="badge ${esc(r.level)}">${esc(r.level)}</span></td>
  <td class="${esc(r.sources.compliance?.status)}">${esc(r.sources.compliance?.status ?? "unknown")}</td>
  <td class="${esc(r.sources.drift?.status ?? "unknown")}">${esc(r.sources.drift?.status ?? "unknown")}</td>
  <td class="${esc(r.health.status)}">${r.health.runUrl ? `<a href="${esc(r.health.runUrl)}">${esc(r.health.status)}</a>` : esc(r.health.status)}</td>
  <td>${fail}</td><td>${warn}</td>
  <td>${r.carveOuts.length}${r.carveOuts.some((c) => c.expired) ? ` (${r.carveOuts.filter((c) => c.expired).length} expired)` : ""}</td>
  <td>${r.findings.length ? `<details><summary>${esc(r.levelReasons.join("; ") || "findings")}</summary><ul>${findings}</ul></details>` : esc(r.levelReasons.join("; "))}</td>
</tr>`;
    })
    .join("\n");
  const counts = ["L3", "L2", "L1", "L0", "unknown"]
    .map((l) => `<span class="badge ${l}">${l}: ${records.filter((r) => r.level === l).length}</span>`)
    .join(" ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(org)} fleet conformance</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; margin: 2rem auto; max-width: 80rem; padding: 0 1rem; color: #1b1f24; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border-bottom: 1px solid #d0d7de; padding: .35rem .5rem; text-align: left; vertical-align: top; }
  th { background: #f6f8fa; position: sticky; top: 0; }
  .badge { border-radius: .75rem; padding: 0 .55rem; font-weight: 600; white-space: nowrap; }
  .L3 { background: #2da44e; color: #fff; } .L2 { background: #9be9a8; } .L1 { background: #fff8c5; }
  .L0 { background: #cf222e; color: #fff; } .unknown { background: #d0d7de; }
  td.pass { color: #1a7f37; } td.fail { color: #cf222e; font-weight: 600; } td.warn { color: #9a6700; }
  li.fail { color: #cf222e; } .path { color: #57606a; font-size: .85em; }
  details summary { cursor: pointer; }
</style>
</head>
<body>
<h1>${esc(org)} fleet conformance</h1>
${placeholder ? "<p>No conformance data has been published yet; every sim is <strong>unknown</strong>.</p>" : `<p>Generated ${esc(generatedAt)} from the weekly compliance audit and fleet health run. Missing or stale data is shown as <em>unknown</em>. Levels: L0 compliance fails · L1 compliance passes · L2 drift-clean with no failing probes · L3 no warnings, expired carve-outs or stale template stamp. Details: <a href="https://github.com/${esc(org)}/Baton/blob/main/doc/conformance.md">doc/conformance.md</a>.</p>`}
<p>${counts}</p>
<table>
<thead><tr><th>Sim</th><th>Level</th><th>Compliance</th><th>Drift</th><th>Health</th><th>Fail</th><th>Warn</th><th>Carve-outs</th><th>Why not higher</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
<p><a href="./">← All simulations</a></p>
</body>
</html>
`;
}

function main() {
  const args = process.argv.slice(2);
  const opt = { maxAgeDays: 8 };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--out") opt.out = resolve(args[++i] ?? "");
    else if (a === "--scores") opt.scores = resolve(args[++i] ?? "");
    else if (a === "--health") opt.health = resolve(args[++i] ?? "");
    else if (a === "--github") opt.github = resolve(args[++i] ?? "");
    else if (a === "--max-age-days") opt.maxAgeDays = Number(args[++i]);
    else if (a === "--now") opt.now = new Date(args[++i]);
    else if (a === "--placeholder") opt.placeholder = true;
    else {
      console.error(`unknown option ${a}`);
      process.exit(2);
    }
  }
  if (!opt.out) {
    console.error(
      "usage: conformance-report.mjs --out <dir> [--scores <p>] [--health <dir>] [--github <dir>] [--max-age-days <n>] | --placeholder --out <dir>",
    );
    process.exit(2);
  }
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  const now = opt.now ?? new Date();
  const generatedAt = now.toISOString();
  mkdirSync(opt.out, { recursive: true });
  if (opt.placeholder) {
    const records = mergeReport({ catalog, scores: [], health: [], metadata: null, settings: null, now });
    writeFileSync(
      join(opt.out, "conformance.html"),
      renderHtml(records, { generatedAt, org: catalog.organization, placeholder: true }),
    );
    return;
  }
  const readText = (name) => {
    const p = opt.github && join(opt.github, name);
    return p && existsSync(p) ? readFileSync(p, "utf8") : null;
  };
  const records = mergeReport({
    catalog,
    scores: readRecords(opt.scores),
    health: readRecords(opt.health),
    metadata: parseGithubCheck(readText("metadata.txt")),
    settings: parseGithubCheck(readText("settings.txt")),
    now,
    maxAgeDays: opt.maxAgeDays,
  });
  writeFileSync(join(opt.out, "conformance.json"), `${JSON.stringify({ generatedAt, records }, null, 2)}\n`);
  writeFileSync(join(opt.out, "conformance.html"), renderHtml(records, { generatedAt, org: catalog.organization }));
  writeFileSync(join(opt.out, "summary.md"), summaryMarkdown(records, generatedAt));
  writeFileSync(join(opt.out, "issues.json"), `${JSON.stringify(issuePlan(records), null, 2)}\n`);
  const tally = ["L3", "L2", "L1", "L0", "unknown"]
    .map((l) => `${l}=${records.filter((r) => r.level === l).length}`)
    .join(" ");
  console.log(`conformance-report: ${records.length} sims ${tally}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
