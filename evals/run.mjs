#!/usr/bin/env node
/**
 * run.mjs: replays real fleet failures against a chosen version of the agent's guidance.
 *
 *   node evals/run.mjs verify                              check the graders against history (no model calls)
 *   node evals/run.mjs run --variant baseline --trials 3   run the agent and grade it
 *   node evals/run.mjs regrade <run-id ...>                grade saved runs again after a grader fix (no model calls)
 *   node evals/run.mjs report [run-id ...]                 compare finished runs
 *
 * See evals/README.md.
 */
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const BATON = dirname(HERE);
const HOME = homedir();
/** The real superproject: source of the sims' history and node_modules, and the path the agent sees. */
const FLEET = process.env.EVAL_FLEET_DIR ?? join(HOME, "OpenLyceum");
const GITHUB = process.env.EVAL_GITHUB_DIR ?? join(FLEET, ".github");
/** The superproject checkout whose root files (AGENTS.md, .claude) the agent gets. */
const ROOT = process.env.EVAL_ROOT_DIR ?? FLEET;
const RESULTS = process.env.EVAL_RESULTS_DIR ?? join(HOME, ".cache", "openlyceum-evals");

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    variant: { type: "string", default: "live" },
    case: { type: "string", multiple: true },
    split: { type: "string" },
    trials: { type: "string", default: "1" },
    jobs: { type: "string" },
    model: { type: "string", default: "claude-opus-5-6" },
    effort: { type: "string", default: "medium" },
    timeout: { type: "string", default: "1500" },
    verbose: { type: "boolean", default: false },
    "keep-workspaces": { type: "boolean", default: false },
  },
});

/** Grading alone is light; agent runs also build and test. */
const jobs = (fallback) => Number(flags.jobs ?? fallback);

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function loadCases() {
  return readdirSync(join(HERE, "cases"))
    .sort()
    .map((id) => ({ id, dir: join(HERE, "cases", id), ...readJson(join(HERE, "cases", id, "case.json")) }))
    .filter((c) => !flags.case || flags.case.includes(c.id))
    .filter((c) => !flags.split || c.split === flags.split);
}

/** Unpacks one commit of a repo, without its history. */
function exportCommit(repo, ref, target) {
  mkdirSync(target, { recursive: true });
  const tar = execFileSync("git", ["-C", repo, "archive", ref], { maxBuffer: 1 << 30 });
  execFileSync("tar", ["-x", "-C", target], { input: tar });
}

/** Copies a repo's working tree (tracked and new files, not ignored ones). */
function exportWorktree(repo, target) {
  mkdirSync(target, { recursive: true });
  const files = git(repo, "ls-files", "-co", "--exclude-standard").split("\n");
  const present = files.filter((file) => file && existsSync(join(repo, file)));
  const tar = execFileSync("tar", ["-c", "-C", repo, "-T", "-"], { input: present.join("\n"), maxBuffer: 1 << 30 });
  execFileSync("tar", ["-x", "-C", target], { input: tar });
}

const exportRepo = (repo, source, target) =>
  source === "worktree" ? exportWorktree(repo, target) : exportCommit(repo, source, target);

/** Removes the code under test. Each edit must match exactly once, so a drifting marker fails loudly. */
function strip(simDir, edits) {
  for (const { file, from, to, with: replacement = "", delete: remove } of edits) {
    const path = join(simDir, file);
    if (remove) {
      rmSync(path, { recursive: true });
      // Unit tests that import a removed folder would only spell out its old structure.
      for (const test of existsSync(join(simDir, "tests")) ? readdirSync(join(simDir, "tests"), { recursive: true }) : []) {
        const testFile = join(simDir, "tests", String(test));
        if (!file.endsWith(".ts") && testFile.endsWith(".test.ts") && readFileSync(testFile, "utf8").includes(`${file}/`)) {
          rmSync(testFile);
        }
      }
      continue;
    }
    const text = readFileSync(path, "utf8");
    const start = text.indexOf(from);
    if (start < 0 || text.indexOf(from, start + 1) >= 0) {
      throw new Error(`${file}: "${from.slice(0, 60)}" must match exactly once`);
    }
    const end = to === undefined ? start + from.length : to === "$EOF" ? text.length : text.indexOf(to, start);
    if (end < 0) {
      throw new Error(`${file}: end marker "${to}" not found`);
    }
    writeFileSync(path, text.slice(0, start) + replacement + text.slice(end));
  }
}

const baseOf = (c) => c.base ?? `${c.fix}^`;

/** Builds the superproject the agent works in: guidance from the variant, the sim just before the failure. */
function buildWorkspace(c, variant, variantName, workspace) {
  exportRepo(ROOT, variant.root, workspace);
  exportRepo(GITHUB, variant[".github"], join(workspace, ".github"));
  exportRepo(BATON, variant.Baton, join(workspace, "Baton"));
  // The agent must not find the graders.
  rmSync(join(workspace, "Baton", "evals"), { recursive: true, force: true });
  const sim = join(workspace, c.sim);
  exportCommit(join(FLEET, c.sim), baseOf(c), sim);
  strip(sim, c.strip);
  // Last, so that it can also replace a sim's own files.
  const overlay = join(HERE, "variants", variantName);
  if (existsSync(overlay) && (!variant.overlayCases || variant.overlayCases.includes(c.id))) {
    strip(sim, variant.edits ?? []);
    cpSync(overlay, workspace, { recursive: true });
    rmSync(join(workspace, "system-prompt.md"), { force: true });
  }
  mkdirSync(join(sim, "node_modules"), { recursive: true });
  // One commit, so the removed code is not in the history either.
  git(sim, "init", "-q", "-b", "main");
  git(sim, "add", "-A");
  git(sim, "-c", "user.name=eval", "-c", "user.email=eval@localhost", "-c", "core.hooksPath=/dev/null", "commit", "-qm", "Import");
  return sim;
}

/**
 * The sandbox: the machine is read-only, the workspace is mounted over the real fleet path (so every
 * absolute path in the guidance works and the fixed sims are out of sight), and transcripts, memories,
 * other agents' state and the GitHub login are hidden. Nothing can be pushed.
 */
function sandbox(c, workspace, { network }) {
  const hide = [".claude/projects", ".codex", ".t3", ".config/gh", ".ssh", ".cache/claude-tmp", ".cache/openlyceum-evals"]
    .map((path) => join(HOME, path))
    .filter((path) => existsSync(path));
  return [
    ...["--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp"],
    ...["--bind", join(HOME, ".claude"), join(HOME, ".claude")],
    ...["--bind", join(HOME, ".claude.json"), join(HOME, ".claude.json")],
    ...hide.flatMap((path) => ["--tmpfs", path]),
    ...["--bind", workspace, FLEET],
    ...["--overlay-src", join(FLEET, c.sim, "node_modules"), "--tmp-overlay", join(FLEET, c.sim, "node_modules")],
    ...["--setenv", "CLAUDE_CODE_TMPDIR", "/tmp", "--setenv", "TMPDIR", "/tmp", "--unsetenv", "CLAUDECODE"],
    ...(network ? [] : ["--unshare-net"]),
    "--die-with-parent",
  ];
}

function exec(command, args, { input, timeout, logFile } = {}) {
  return new Promise((done) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    const out = [];
    const err = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    const timer = setTimeout(() => child.kill("SIGKILL"), timeout * 1000);
    child.on("close", (code) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(out).toString();
      const stderr = Buffer.concat(err).toString();
      if (logFile) {
        writeFileSync(logFile, stdout);
        writeFileSync(`${logFile}.stderr`, stderr);
      }
      done({ code, stdout, stderr });
    });
    child.stdin.end(input ?? "");
  });
}

/** Runs the hidden tests, the type check and the linter on whatever is in the workspace. */
async function grade(c, workspace, outDir, { testsOnly = false } = {}) {
  const tests = join(workspace, c.sim, "tests", "_eval");
  const box = [...sandbox(c, workspace, { network: false }), "--chdir", join(FLEET, c.sim)];
  const [check, lint] = testsOnly
    ? [{}, {}]
    : await Promise.all([
        exec("bwrap", [...box, "npx", "tsc", "--noEmit"], { timeout: 300 }),
        exec("bwrap", [...box, "npx", "biome", "check", "--error-on-warnings", "."], { timeout: 120 }),
      ]);
  mkdirSync(tests, { recursive: true });
  cpSync(join(HERE, "lib"), tests, { recursive: true });
  cpSync(join(c.dir, "hidden.test.ts"), join(tests, "hidden.test.ts"));
  // SOAK_HEADLESS turns on real locale and colour-profile switching in every sim's tests/setup.ts.
  const run = await exec(
    "bwrap",
    [...box, "--setenv", "SOAK_HEADLESS", "1", "npx", "vitest", "run", "tests/_eval", "--reporter=json", "--outputFile=tests/_eval/out.json"],
    { timeout: 300, logFile: join(outDir, "vitest.log") },
  );
  const file = join(tests, "out.json");
  const assertions = existsSync(file) ? readJson(file).testResults.flatMap((r) => r.assertionResults) : [];
  const results = assertions.map((a) => ({
    name: a.title,
    passed: a.status === "passed",
    message: a.failureMessages?.[0]?.split("\n").slice(0, 3).join(" ").slice(0, 300),
  }));
  const group = (tag) => results.filter((r) => r.name.startsWith(tag));
  const all = (tag) => group(tag).length > 0 && group(tag).every((r) => r.passed);
  rmSync(tests, { recursive: true, force: true });
  return {
    target: all("[target]"),
    checksPassed: group("[target]").filter((r) => r.passed).length,
    checks: group("[target]").length,
    basic: all("[basic]"),
    check: check.code === 0,
    lint: lint.code === 0,
    results,
    ...(assertions.length === 0 ? { error: (run.stderr || run.stdout).slice(-1500) } : {}),
  };
}

/** What the agent consulted, from its transcript. */
function summarizeTranscript(stdout) {
  const events = stdout.split("\n").flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const calls = events
    .filter((e) => e.type === "assistant")
    .flatMap((e) => e.message.content)
    .filter((block) => block.type === "tool_use");
  const text = calls.map((call) => JSON.stringify(call.input)).join("\n");
  const result = events.find((e) => e.type === "result") ?? {};
  return {
    toolCalls: calls.length,
    skills: [...new Set(calls.filter((call) => call.name === "Skill").map((call) => call.input.skill))],
    skillFiles: [...new Set([...text.matchAll(/skills\/(scenerystack-[a-z0-9-]+)/g)].map((m) => m[1]))],
    readSharedGuide: /\.github\/AGENTS\.md/.test(text),
    readAccessibility: /ACCESSIBILITY\.md/.test(text),
    costUsd: result.total_cost_usd ?? null,
    seconds: result.duration_ms ? result.duration_ms / 1000 : null,
    failure: result.is_error || !result.type ? String(result.result ?? result.subtype ?? "no result").slice(0, 300) : null,
  };
}

/** An agent stopped by a quota, login or API error, at the start or midway, is not a failed attempt. A timeout is. */
const cutOff = (r) => Boolean(r.failure) && (r.toolCalls === 0 || /limit|API Error|overloaded|log ?in/i.test(r.failure));

let outOfQuota = false;

async function runTrial(c, variant, trial, runDir) {
  const outDir = join(runDir, `${c.id}-${trial}`);
  mkdirSync(outDir, { recursive: true });
  const workspace = mkdtempSync(join(RESULTS, "ws-"));
  try {
    const sim = buildWorkspace(c, variant, flags.variant, workspace);
    const systemPrompt = join(HERE, "variants", flags.variant, "system-prompt.md");
    const args = [
      ...["-p", "--output-format", "stream-json", "--verbose", "--strict-mcp-config"],
      ...["--model", flags.model, "--effort", flags.effort],
      ...["--permission-mode", "acceptEdits", "--allowedTools", "Bash,Read,Edit,Write,Skill,Glob,Grep"],
      ...["--disallowedTools", "WebFetch,WebSearch,Agent,SendMessage,PushNotification,RemoteTrigger,CronCreate,CronDelete,ScheduleWakeup,SavePlugin,EnterWorktree"],
      ...(variant.plugin === "workspace"
        ? ["--plugin-dir", join(FLEET, "Baton"), "--settings", '{"enabledPlugins":{"scenerystack@baton":false}}']
        : []),
      ...(existsSync(systemPrompt) ? ["--append-system-prompt", readFileSync(systemPrompt, "utf8")] : []),
    ];
    const agent = await exec(
      "bwrap",
      [...sandbox(c, workspace, { network: true }), "--chdir", FLEET, "claude", ...args],
      { input: readFileSync(join(c.dir, "prompt.md"), "utf8"), timeout: Number(flags.timeout), logFile: join(outDir, "transcript.jsonl") },
    );
    const usage = summarizeTranscript(agent.stdout);
    git(sim, "add", "-A");
    writeFileSync(join(outDir, "agent.diff"), execFileSync("git", ["-C", sim, "diff", "--cached", "--binary", "HEAD"], { maxBuffer: 1 << 28 }));
    const graded = cutOff(usage) ? { invalid: true } : await grade(c, workspace, outDir);
    const record = { case: c.id, class: c.class, split: c.split, trial, ...graded, ...usage };
    writeFileSync(join(outDir, "result.json"), JSON.stringify(record, null, 2));
    return record;
  } finally {
    if (!flags["keep-workspaces"]) {
      rmSync(workspace, { recursive: true, force: true });
    }
  }
}

async function pool(tasks, size) {
  const results = [];
  const queue = [...tasks];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let task = queue.shift(); task; task = queue.shift()) {
        results.push(await task());
      }
    }),
  );
  return results;
}

const mark = (value) => (value ? "pass" : "FAIL");

/** The graders must fail the code that really shipped and pass the code that fixed it. */
async function verify() {
  mkdirSync(RESULTS, { recursive: true });
  let bad = 0;
  await pool(
    loadCases().map((c) => async () => {
      const line = [c.id.padEnd(24)];
      for (const [label, ref, expected] of [
        ["shipped", baseOf(c), false],
        ["fixed", c.fix, true],
      ]) {
        if (!ref) {
          line.push("fixed: none yet");
          continue;
        }
        const workspace = mkdtempSync(join(RESULTS, "ws-"));
        exportCommit(join(FLEET, c.sim), ref, join(workspace, c.sim));
        mkdirSync(join(workspace, c.sim, "node_modules"), { recursive: true });
        const g = await grade(c, workspace, workspace, { testsOnly: true });
        rmSync(workspace, { recursive: true, force: true });
        const ok = g.basic && g.target === expected;
        bad += ok ? 0 : 1;
        line.push(`${label}: basic ${mark(g.basic)}, target ${mark(g.target)} (${g.checksPassed}/${g.checks})${ok ? "" : "  <-- UNEXPECTED"}`);
        if (!ok || flags.verbose) {
          line.push(JSON.stringify(g.error ?? g.results.filter((r) => !r.passed), null, 1));
        }
      }
      console.log(line.join("  "));
    }),
    jobs(8),
  );
  process.exitCode = bad ? 1 : 0;
}

function summarize(records) {
  const valid = records.filter((r) => !r.invalid && !cutOff(r));
  const rate = (rows, test) => `${rows.filter(test).length}/${rows.length}`;
  const total = (rows, key) => rows.reduce((sum, r) => sum + (r[key] ?? 0), 0);
  const checks = (rows) => `${total(rows, "checksPassed")}/${total(rows, "checks")}`;
  const solved = (r) => r.target && r.basic && r.check;
  const rows = [...new Set(valid.map((r) => r.case))].sort().map((id) => {
    const of = valid.filter((r) => r.case === id);
    return { split: of[0].split, case: id, solved: rate(of, solved), target: rate(of, (r) => r.target), checks: checks(of), basic: rate(of, (r) => r.basic), "tsc": rate(of, (r) => r.check), lint: rate(of, (r) => r.lint), skill: rate(of, (r) => r.skills.length + r.skillFiles.length > 0) };
  });
  console.table(rows);
  for (const split of ["dev", "holdout"]) {
    const of = valid.filter((r) => r.split === split);
    if (of.length) {
      console.log(`${split}: solved ${rate(of, solved)}, target ${rate(of, (r) => r.target)}, checks ${checks(of)}`);
    }
  }
  const cost = valid.reduce((sum, r) => sum + (r.costUsd ?? 0), 0);
  console.log(`API-equivalent cost $${cost.toFixed(2)}; invalid runs (cut off by quota or an API error): ${records.length - valid.length}`);
}

async function run() {
  const variant = readJson(join(HERE, "variants", `${flags.variant}.json`));
  const runDir = join(RESULTS, `${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}-${flags.variant}`);
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, "run.json"), JSON.stringify({ ...flags, variantConfig: variant, baton: git(BATON, "rev-parse", "HEAD") }, null, 2));
  const tasks = loadCases().flatMap((c) =>
    Array.from({ length: Number(flags.trials) }, (_, i) => async () => {
      if (outOfQuota) {
        console.log(`${c.id} #${i + 1}: skipped, out of quota`);
        return { case: c.id, split: c.split, invalid: true };
      }
      const r = await runTrial(c, variant, i + 1, runDir);
      outOfQuota ||= Boolean(r.invalid) && /limit/i.test(r.failure);
      console.log(r.invalid ? `${c.id} #${i + 1}: did not run (${r.failure})` : `${c.id} #${i + 1}: target ${mark(r.target)} (${r.checksPassed}/${r.checks}), basic ${mark(r.basic)}, tsc ${mark(r.check)}, ${r.toolCalls} calls, ${Math.round(r.seconds ?? 0)} s, $${(r.costUsd ?? 0).toFixed(2)}`);
      return r;
    }),
  );
  summarize(await pool(tasks, jobs(3)));
  console.log(runDir);
}

function report(ids) {
  const runs = ids.length ? ids : readdirSync(RESULTS).filter((name) => /^\d{4}-/.test(name)).sort();
  for (const id of runs) {
    const dir = existsSync(id) ? resolve(id) : join(RESULTS, id);
    const records = readdirSync(dir)
      .map((name) => join(dir, name, "result.json"))
      .filter((file) => existsSync(file))
      .map(readJson);
    console.log(`\n${id}`);
    if (records.length) {
      summarize(records);
    }
  }
}

/** Rebuilds each saved attempt from its diff and grades it with the graders as they are now. */
async function regrade(ids) {
  const cases = new Map(loadCases().map((c) => [c.id, c]));
  for (const id of ids) {
    const runDir = join(RESULTS, id);
    const names = readdirSync(runDir).filter((name) => existsSync(join(runDir, name, "result.json")));
    const records = await pool(
      names.map((name) => async () => {
        const outDir = join(runDir, name);
        const old = readJson(join(outDir, "result.json"));
        const c = cases.get(old.case);
        if (!c || old.invalid || cutOff(old)) {
          return old;
        }
        const workspace = mkdtempSync(join(RESULTS, "ws-"));
        try {
          const sim = join(workspace, c.sim);
          exportCommit(join(FLEET, c.sim), baseOf(c), sim);
          strip(sim, c.strip);
          mkdirSync(join(sim, "node_modules"), { recursive: true });
          git(sim, "init", "-q", "-b", "main");
          if (readFileSync(join(outDir, "agent.diff"), "utf8").trim()) {
            git(sim, "apply", "--recount", "--whitespace=nowarn", join(outDir, "agent.diff"));
          }
          const { error: _, ...rest } = old;
          const record = { ...rest, ...(await grade(c, workspace, outDir)) };
          writeFileSync(join(outDir, "result.json"), JSON.stringify(record, null, 2));
          if (record.target !== old.target || record.basic !== old.basic) {
            console.log(`${name}: target ${mark(old.target)} -> ${mark(record.target)}, basic ${mark(old.basic)} -> ${mark(record.basic)}`);
          }
          return record;
        } finally {
          rmSync(workspace, { recursive: true, force: true });
        }
      }),
      jobs(6),
    );
    console.log(`\n${id}`);
    summarize(records);
  }
}

const [command, ...rest] = positionals;
if (command === "verify") {
  await verify();
} else if (command === "run") {
  await run();
} else if (command === "regrade") {
  await regrade(rest);
} else if (command === "report") {
  report(rest);
} else {
  console.error("usage: run.mjs verify | run | regrade | report  (see evals/README.md)");
  process.exitCode = 2;
}
