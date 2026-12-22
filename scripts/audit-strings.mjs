#!/usr/bin/env node
/**
 * audit-strings.mjs — audit OpenLyceum sims against the string-management standard in
 * CONVENTIONS.md §4 (StringManager + strings_*.json layout).
 *
 * Usage (from Baton, or with FLEET_WORKSPACE set):
 *   node scripts/audit-strings.mjs                 # table of deviations for every local sim
 *   node scripts/audit-strings.mjs DopplerEffect   # one or more named sims (or repo paths)
 *   node scripts/audit-strings.mjs --json          # machine-readable
 *   node scripts/audit-strings.mjs --write-status  # refresh doc/strings-fleet-status.md
 *   node scripts/audit-strings.mjs --compliance .  # WARN: lines for check-repo-compliance.sh
 *
 * File location, locale set and the satisfies parity pair are asserted by
 * check-repo-compliance.sh directly; this script covers the shape of the JSON and of the
 * StringManager API.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const BATON = resolve(HERE, "..");
const WORKSPACE = resolve(process.env.FLEET_WORKSPACE || join(BATON, ".."));
const STATUS_MD = join(BATON, "doc/strings-fleet-status.md");

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const names = args.filter((a) => !a.startsWith("--"));

/** Check ids, in report order. Descriptions double as the remediation hint. */
export const CHECKS = {
  "A11Y-SHAPE": 'a11y text nested per screen: "a11y.<screenKey>.screenSummary" for every "screens" key, nothing flat',
  "A11Y-GETTER": "StringManager has getA11yStrings() returning the whole a11y tree",
  SKELETON:
    'JSON has "title" (string), "screens", "a11y", "preferences"; getTitleStringProperty/getScreenNames/getPreferences exist',
  "KEY-ORDER": 'top-level JSON keys start "title", "screens" and end "a11y", "preferences"',
  "GETTER-NAMES": "group getters are named get<Group>Strings (fixed names and get<Screen>A11yStrings excepted)",
  "MANUAL-FILL": "no String.replace on {{placeholders}}; use PatternStringProperty or StringUtils.fillIn",
  "KEY-IDS": "every JSON key is a valid JS identifier",
  "SM-BOILERPLATE": "StringManager.ts keeps the template header, module-level stringProperties and singleton",
  "ESCAPE-HATCH": "no getAllStringProperties() or other getter returning the whole string tree",
};

const FIXED_GETTERS = new Set(["getInstance", "getTitleStringProperty", "getScreenNames", "getPreferences"]);
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const MANUAL_FILL = /\.replace(?:All)?\(\s*(?:["'`][^"'`\n]*\{\{|\/(?:\\\{\\\{|\{\{))/;

function catalogSims() {
  const out = execFileSync(join(HERE, "parse-repos.sh"), ["names", "--simulation"], { encoding: "utf8", cwd: BATON });
  return out
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

function walkTs(dir, acc = []) {
  if (!existsSync(dir)) {
    return acc;
  }
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      walkTs(p, acc);
    } else if (name.endsWith(".ts")) {
      acc.push(p);
    }
  }
  return acc;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function badKeys(node, path = "", acc = []) {
  if (isObject(node)) {
    for (const [key, value] of Object.entries(node)) {
      const here = path ? `${path}.${key}` : key;
      if (!IDENTIFIER.test(key)) {
        acc.push(here);
      }
      badKeys(value, here, acc);
    }
  }
  return acc;
}

function manualFills(dir) {
  const hits = [];
  for (const file of walkTs(join(dir, "src"))) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (MANUAL_FILL.test(line) && !/no-manual-placeholder-replace/.test(lines[i - 1] ?? "")) {
        hits.push(`${file.slice(dir.length + 1)}:${i + 1}`);
      }
    });
  }
  return hits;
}

/** Returns { sim, deviations: { [check]: detail } } for one repo directory. */
export function auditSim(dir) {
  const sim = basename(dir);
  const deviations = {};
  const smPath = join(dir, "src/i18n/StringManager.ts");
  const enPath = join(dir, "src/i18n/strings_en.json");
  if (!existsSync(smPath) || !existsSync(enPath)) {
    return { sim, missing: true, deviations };
  }
  const sm = readFileSync(smPath, "utf8");
  const en = JSON.parse(readFileSync(enPath, "utf8"));
  const getters = [...sm.matchAll(/public\s+(?:static\s+)?(get\w+)\s*\(/g)].map((m) => m[1]);
  const keys = Object.keys(en);
  const screens = isObject(en.screens) ? Object.keys(en.screens) : [];
  const a11y = isObject(en.a11y) ? en.a11y : {};

  const missingScreens = screens.filter((key) => !(isObject(a11y[key]) && isObject(a11y[key].screenSummary)));
  const stray = ["screenSummary", "voicing"].filter((key) => key in en);
  if (!screens.length || missingScreens.length || "screenSummary" in a11y || stray.length) {
    const parts = [];
    if (!screens.length) parts.push('no "screens" group');
    if ("screenSummary" in a11y) parts.push("flat a11y.screenSummary");
    if (missingScreens.length) parts.push(`no a11y.<key>.screenSummary for: ${missingScreens.join(", ")}`);
    if (stray.length) parts.push(`top-level ${stray.join(", ")}`);
    deviations["A11Y-SHAPE"] = parts.join("; ");
  }
  if (!getters.includes("getA11yStrings")) {
    deviations["A11Y-GETTER"] = "getA11yStrings() missing";
  }
  const skeleton = [];
  if (typeof en.title !== "string") skeleton.push('"title"');
  for (const key of ["screens", "a11y", "preferences"]) {
    if (!isObject(en[key])) skeleton.push(`"${key}"`);
  }
  for (const getter of ["getTitleStringProperty", "getScreenNames", "getPreferences"]) {
    if (!getters.includes(getter)) skeleton.push(`${getter}()`);
  }
  if (skeleton.length) {
    deviations.SKELETON = `missing ${skeleton.join(", ")}`;
  }
  if (keys[0] !== "title" || keys[1] !== "screens" || keys.at(-2) !== "a11y" || keys.at(-1) !== "preferences") {
    deviations["KEY-ORDER"] = `top-level order: ${keys.slice(0, 2).join(", ")} … ${keys.slice(-2).join(", ")}`;
  }
  const badNames = getters.filter((g) => !FIXED_GETTERS.has(g) && !g.endsWith("A11yStrings") && !g.endsWith("Strings"));
  if (badNames.length) {
    deviations["GETTER-NAMES"] = badNames.join(", ");
  }
  const fills = manualFills(dir);
  if (fills.length) {
    deviations["MANUAL-FILL"] = `${fills.length} site(s), e.g. ${fills.slice(0, 3).join(", ")}`;
  }
  const bad = badKeys(en);
  if (bad.length) {
    deviations["KEY-IDS"] = `${bad.length} key(s), e.g. ${bad.slice(0, 3).join(", ")}`;
  }
  const boiler = [];
  if (!/How to add a string/.test(sm)) boiler.push("template header");
  if (!/^const stringProperties = LocalizedString\.getNestedStringProperties\(/m.test(sm)) {
    boiler.push("module-level stringProperties");
  }
  if (!/private static instance: StringManager \| null = null;/.test(sm)) boiler.push("`| null = null` instance");
  if (!/private constructor\(/.test(sm)) boiler.push("private constructor");
  if (!/^export class StringManager\b/m.test(sm)) boiler.push("named `export class StringManager`");
  if (boiler.length) {
    deviations["SM-BOILERPLATE"] = boiler.join(", ");
  }
  if (getters.includes("getAllStringProperties") || /return\s+(?:this\.)?stringProperties\s*;/.test(sm)) {
    deviations["ESCAPE-HATCH"] = "a getter returns the whole string tree";
  }
  return { sim, deviations };
}

function resolveTargets() {
  if (!names.length) {
    return catalogSims().map((name) => join(WORKSPACE, name));
  }
  return names.map((name) => (name.includes("/") || name === "." ? resolve(name) : join(WORKSPACE, name)));
}

function statusMarkdown(results) {
  const ids = Object.keys(CHECKS);
  const today = new Date().toISOString().slice(0, 10);
  const present = results.filter((r) => !r.missing);
  const clean = present.filter((r) => !Object.keys(r.deviations).length).map((r) => r.sim);
  const lines = [
    "# Strings fleet status",
    "",
    `_Last refreshed ${today} by \`node scripts/audit-strings.mjs --write-status\` (\`npm run strings:status\`)._`,
    "",
    "Standard: [`CONVENTIONS.md` §4](../CONVENTIONS.md#4-internationalization). Baseline and plan:",
    "[`strings-audit-2026-12.md`](archive/strings-audit-2026-12.md).",
    "",
    `On-target: **${clean.length} / ${present.length}** sims.`,
    "",
    "| Check | Requirement | Sims off-target |",
    "|---|---|---|",
    ...ids.map((id) => `| \`${id}\` | ${CHECKS[id]} | ${present.filter((r) => id in r.deviations).length} |`),
    "",
    "## Open deviations",
    "",
    "| Sim | Deviations |",
    "|---|---|",
  ];
  for (const r of present.filter((x) => Object.keys(x.deviations).length)) {
    lines.push(
      `| ${r.sim} | ${Object.keys(r.deviations)
        .map((id) => `\`${id}\``)
        .join(", ")} |`,
    );
  }
  const missing = results.filter((r) => r.missing).map((r) => r.sim);
  if (missing.length) {
    lines.push("", `Not audited (no local checkout or no src/i18n): ${missing.join(", ")}`);
  }
  return `${lines.join("\n")}\n`;
}

function main() {
  const results = resolveTargets().map((dir) =>
    existsSync(dir) ? auditSim(dir) : { sim: basename(dir), missing: true, deviations: {} },
  );
  if (flags.has("--compliance")) {
    for (const r of results) {
      for (const [id, detail] of Object.entries(r.deviations)) {
        console.log(`WARN: strings ${id}: ${detail} (CONVENTIONS.md §4)`);
      }
    }
    return;
  }
  if (flags.has("--json")) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  if (flags.has("--write-status")) {
    writeFileSync(STATUS_MD, statusMarkdown(results));
    console.log(`wrote ${STATUS_MD}`);
    return;
  }
  for (const r of results) {
    const ids = Object.entries(r.deviations);
    if (r.missing) {
      console.log(`${r.sim}: not audited`);
    } else if (!ids.length) {
      console.log(`${r.sim}: on-target`);
    } else {
      console.log(`${r.sim}:`);
      for (const [id, detail] of ids) {
        console.log(`  ${id}: ${detail}`);
      }
    }
  }
}

main();
