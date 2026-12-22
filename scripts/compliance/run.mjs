#!/usr/bin/env node
/**
 * Run compliance rules against a sim checkout and print one record per line:
 *   <pass|warn|fail|note>\t<probe>\t<detail>
 * check-repo-compliance.sh replays each record through its own pass/warn/fail, so the
 * human log, the finding IDs and the exit status stay owned by that script. A note is an
 * extra log line under the record before it; it is not a finding.
 *
 *   node scripts/compliance/run.mjs [--dir <repo>] <rule-id>...
 *
 * Exit 0 whenever the rules ran, whatever they found; non-zero only when the runner
 * itself failed (unknown rule, a rule threw).
 */
import { existsSync, globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import * as description from "./rules/description.mjs";
import * as hardcodedColors from "./rules/hardcoded-colors.mjs";
import * as keyboardHelp from "./rules/keyboard-help.mjs";
import * as memoryLeakHarness from "./rules/memory-leak-harness.mjs";
import * as packageKeywords from "./rules/package-keywords.mjs";
import * as readmeTechStack from "./rules/readme-tech-stack.mjs";
import * as stringPlaceholders from "./rules/string-placeholders.mjs";

export const RULES = new Map(
  [
    description,
    hardcodedColors,
    keyboardHelp,
    memoryLeakHarness,
    packageKeywords,
    readmeTechStack,
    stringPlaceholders,
  ].map((rule) => [rule.id, rule]),
);

const LEVELS = ["pass", "warn", "fail", "note"];

export function context(dir) {
  let pkg;
  return {
    dir,
    exists: (path) => existsSync(join(dir, path)),
    /** Repo-relative paths of the files under `folder` with this extension, sorted. */
    files: (folder, extension) => globSync(`${folder}/**/*${extension}`, { cwd: dir }).sort(),
    read: (path) => readFileSync(join(dir, path), "utf8"),
    packageJson() {
      pkg ??= JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      return pkg;
    },
  };
}

export function runRules(dir, ids) {
  const ctx = context(dir);
  const records = [];
  for (const ruleId of ids) {
    const rule = RULES.get(ruleId);
    if (!rule) throw new Error(`unknown compliance rule: ${ruleId}`);
    for (const { level, detail } of rule.check(ctx)) {
      if (!LEVELS.includes(level)) throw new Error(`${ruleId}: bad level ${level}`);
      records.push({ level, probe: rule.id, detail: String(detail).replace(/[\t\n]+/g, " ") });
    }
  }
  return records;
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ options: { dir: { type: "string" } }, allowPositionals: true });
  if (!positionals.length) {
    console.error("Usage: run.mjs [--dir <repo>] <rule-id>...");
    process.exit(2);
  }
  try {
    for (const r of runRules(resolve(values.dir ?? "."), positionals)) {
      process.stdout.write(`${r.level}\t${r.probe}\t${r.detail}\n`);
    }
  } catch (error) {
    console.error(`compliance runner: ${error.message}`);
    process.exit(1);
  }
}
