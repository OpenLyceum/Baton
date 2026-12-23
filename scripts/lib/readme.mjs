/**
 * The generated parts of a sim's README.md: the Scripts table, the live-demo link, the
 * Node requirement and the "or later" in the license line. Everything else is the sim's
 * own prose and passes through untouched. Used by scripts/sync-readme.mjs.
 */
import { demoHost, LIFECYCLE_SCRIPTS, licenseAgrees, section } from "./shaped-probes.mjs";

const npmCommand = (script) => (script === "start" || script === "test" ? `npm ${script}` : `npm run ${script}`);
const tableRow = (commands, description) => `| ${commands.map((c) => `\`${c}\``).join(" / ")} | ${description} |`;

/** Rewrite the body of one `## Heading` section. The section must exist. */
function mapSection(markdown, heading, edit) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`) + 1;
  const next = lines.findIndex((l, i) => i >= start && /^## /.test(l));
  const end = next === -1 ? lines.length : next;
  return [...lines.slice(0, start), ...edit(lines.slice(start, end)), ...lines.slice(end)].join("\n");
}

/**
 * The scripts a table row's first cell names. Accepts `npm run x`, a bare `x` that
 * package.json defines, and a `:suffix` of the name before it. `other` is true when the
 * cell also runs something that is not an npm script, such as `npx playwright …`.
 */
function parseRow(line, defined) {
  const m = line.match(/^\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*$/);
  if (!m) return null;
  const scripts = [];
  let other = false;
  for (const [, code] of m[1].matchAll(/`([^`]+)`/g)) {
    const npm = code.match(/^npm (?:run )?([\w:.-]+)/)?.[1];
    if (npm) scripts.push(npm);
    else if (defined.has(code)) scripts.push(code);
    else if (code.startsWith(":") && scripts.length) scripts.push(scripts[0] + code);
    else other = true;
  }
  return { scripts, other, description: m[2], line };
}

function scriptsTable(oldLines, defined, sharedRows) {
  const old = oldLines
    .slice(2)
    .map((l) => parseRow(l, defined))
    .filter((r) => r !== null);
  const shared = new Set(sharedRows.flatMap((r) => r.scripts));
  const table = ["| Command | Description |", "|---|---|"];
  for (const row of sharedRows) {
    const present = row.scripts.filter((s) => defined.has(s));
    if (!present.length) continue;
    const own = row.simWording && old.find((r) => !r.other && r.scripts.length === 1 && r.scripts[0] === present[0]);
    table.push(
      tableRow(row.command ? [row.command] : present.map(npmCommand), own ? own.description : row.description),
    );
  }
  const removed = [];
  const documented = new Set(shared);
  for (const row of old) {
    if (row.other) {
      table.push(row.line);
      for (const s of row.scripts) documented.add(s);
      continue;
    }
    removed.push(...row.scripts.filter((s) => !defined.has(s) && s !== "install" && s !== "ci"));
    const simOwn = row.scripts.filter((s) => defined.has(s) && !shared.has(s));
    // An unchanged single-script row keeps its exact command, arguments included.
    if (simOwn.length === 1 && row.scripts.length === 1) table.push(row.line);
    else if (simOwn.length) table.push(tableRow(simOwn.map(npmCommand), row.description));
    for (const s of simOwn) documented.add(s);
  }
  return { table, removed, undescribed: [...defined].filter((s) => !documented.has(s)) };
}

const nodeParagraph = (major) => [
  `Requires **Node ${major}+** (run \`nvm alias default ${major}\` to select it locally). npm warns on`,
  "older Node, where scripts may fail. In Claude Code cloud sessions, `.claude/hooks/session-start.sh`",
  `installs Node ${major} and dependencies automatically.`,
];

/**
 * @param {string} readme
 * @param {{ sim: string, pkg: any, entry?: any, rows: any[] }} context package.json, catalog row, config/readme-scripts.json rows
 * @returns {{ text: string, changes: string[], problems: string[] }} problems need a person; the rest of the text is still valid
 */
export function syncReadme(readme, { sim, pkg, entry, rows }) {
  const changes = [];
  const problems = [];
  let text = readme;
  const apply = (label, next) => {
    if (next !== text) changes.push(label);
    text = next;
  };

  const missing = ["Quick Start", "Scripts", "License"].filter((h) => section(readme, h) === null);
  if (missing.length) return { text, changes, problems: missing.map((h) => `no "## ${h}" section`) };

  // Live-demo link: active public sims only, right under the CI badge (or the title).
  if (entry?.status === "active" && !entry.private) {
    const host = demoHost(entry, sim);
    if (!text.toLowerCase().includes(host.toLowerCase())) {
      const lines = text.split("\n");
      const badge = lines.findIndex((l) => l.startsWith("[![CI]"));
      const at = badge === -1 ? lines.findIndex((l) => l.startsWith("# ")) : badge;
      lines.splice(at + 1, 0, "", `**[Launch the simulation](https://${host}/)**`);
      apply("live-demo link", lines.join("\n"));
    }
  }

  // Node requirement: refresh the stock paragraph, or add it when Quick Start names no version.
  const major = String(pkg.engines?.node ?? "").match(/\d+/)?.[0];
  if (!major) problems.push("package.json has no engines.node");
  else {
    const quickStart = section(text, "Quick Start");
    const named = quickStart.match(/\bNode(?:\.js)?\s*(?:v|version\s*|>=\s*)*(\d+)/i)?.[1];
    const stock = /^Requires \*\*Node \d+\+\*\*[\s\S]*?(?=\n\s*\n)/m;
    if (stock.test(quickStart)) {
      const next = mapSection(text, "Quick Start", (lines) =>
        lines
          .join("\n")
          .replace(stock, () => nodeParagraph(major).join("\n"))
          .split("\n"),
      );
      apply("Node requirement", next);
    } else if (!named) {
      apply(
        "Node requirement",
        mapSection(text, "Quick Start", (lines) => ["", ...nodeParagraph(major), ...lines]),
      );
    } else if (named !== major) problems.push(`Quick Start names Node ${named}, package.json needs ${major}`);
  }

  // Scripts table: the first table in the section; the prose around it stays.
  const defined = new Set(Object.keys(pkg.scripts ?? {}).filter((s) => !LIFECYCLE_SCRIPTS.has(s)));
  const next = mapSection(text, "Scripts", (lines) => {
    const first = lines.findIndex((l) => /^\s*\|/.test(l));
    if (first === -1) {
      problems.push("Scripts section has no table");
      return lines;
    }
    const after = lines.findIndex((l, i) => i > first && !/^\s*\|/.test(l));
    const end = after === -1 ? lines.length : after;
    const { table, removed, undescribed } = scriptsTable(lines.slice(first, end), defined, rows);
    if (undescribed.length) problems.push(`write a Scripts row for: ${undescribed.join(", ")}`);
    if (removed.length) changes.push(`removed rows for missing scripts: ${removed.join(", ")}`);
    return [...lines.slice(0, first), ...table, ...lines.slice(end)];
  });
  apply("Scripts table", next);

  if (!licenseAgrees(section(text, "License"), pkg.license)) {
    apply(
      "license wording",
      mapSection(text, "License", (lines) =>
        lines
          .join("\n")
          .replace(/(GNU Affero General Public License v3\.0)(?! or later)/, "$1 or later")
          .split("\n"),
      ),
    );
    if (!licenseAgrees(section(text, "License"), pkg.license))
      problems.push(`License section disagrees with package.json "${pkg.license}"`);
  }
  return { text, changes, problems };
}
