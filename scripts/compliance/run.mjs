#!/usr/bin/env node
/**
 * Run compliance rules against a sim checkout and print one record per line:
 *   <pass|warn|fail>\t<probe>\t<detail>
 * check-repo-compliance.sh replays each record through its own pass/warn/fail, so the
 * human log, the finding IDs and the exit status stay owned by that script.
 *
 *   node scripts/compliance/run.mjs [--dir <repo>] <rule-id>...
 *
 * Exit 0 whenever the rules ran, whatever they found; non-zero only when the runner
 * itself failed (unknown rule, a rule threw).
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import * as packageKeywords from "./rules/package-keywords.mjs";

export const RULES = new Map([packageKeywords].map((rule) => [rule.id, rule]));

export function context(dir) {
  let pkg;
  return {
    dir,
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
      if (!["pass", "warn", "fail"].includes(level)) throw new Error(`${ruleId}: bad level ${level}`);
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
