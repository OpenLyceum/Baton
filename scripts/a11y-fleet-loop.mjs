#!/usr/bin/env node
/**
 * a11y-fleet-loop.mjs — slow, rate-limit-friendly fleet a11y pass.
 *
 * Dispatches small batches to Codex and Claude **one agent at a time**, with a
 * long cooldown between batches, until the queue is empty or the deadline hits.
 *
 * Defaults (override via env / flags):
 *   --hours 10           wall-clock budget
 *   --batch-size 2       sims per agent invocation
 *   --cooldown-min 18    quiet minutes after a batch finishes before the next
 *   --agent-timeout-min 45  kill/abandon a stuck agent
 *
 * Only ONE of {codex, claude} runs at a time. Agents alternate.
 *
 * State: doc/a11y-fleet-loop-state.json (resume-safe)
 * Logs:  $A11Y_LOOP_DIR/logs/ (default /tmp/openlyceum-a11y-agents)
 *
 * Usage:
 *   node scripts/a11y-fleet-loop.mjs --init          # build queue, write state
 *   node scripts/a11y-fleet-loop.mjs --run            # blocking dispatcher
 *   node scripts/a11y-fleet-loop.mjs --status         # print progress
 *   node scripts/a11y-fleet-loop.mjs --tick           # one dispatch step (for monitors)
 */
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const BATON = resolve(HERE, "..");
const WORKSPACE = resolve(process.env.FLEET_WORKSPACE || join(BATON, ".."));
const LOOP_DIR = resolve(process.env.A11Y_LOOP_DIR || "/tmp/openlyceum-a11y-agents");
const STATE_PATH = join(BATON, "doc/a11y-fleet-loop-state.json");
const NODE26 = process.env.NODE26_BIN || `${process.env.HOME}/.nvm/versions/node/v26.13.1/bin`;

const args = process.argv.slice(2);
function flag(name, fallback = null) {
  const i = args.indexOf(`--${name}`);
  if (i === -1) {
    return fallback;
  }
  const next = args[i + 1];
  if (!next || next.startsWith("--")) {
    return true;
  }
  return next;
}

const MODE = args.includes("--init")
  ? "init"
  : args.includes("--status")
    ? "status"
    : args.includes("--tick")
      ? "tick"
      : args.includes("--run")
        ? "run"
        : null;

if (!MODE) {
  console.error(`Usage: a11y-fleet-loop.mjs --init | --run | --tick | --status
  --hours 10 --batch-size 2 --cooldown-min 18 --agent-timeout-min 45`);
  process.exit(2);
}

const HOURS = Number(flag("hours", 10));
const BATCH_SIZE = Number(flag("batch-size", 2));
const COOLDOWN_MIN = Number(flag("cooldown-min", 18));
const AGENT_TIMEOUT_MIN = Number(flag("agent-timeout-min", 45));

function ensureDirs() {
  for (const d of [LOOP_DIR, join(LOOP_DIR, "logs"), join(LOOP_DIR, "prompts"), join(LOOP_DIR, "runs")]) {
    mkdirSync(d, { recursive: true });
  }
}

function catalogSims() {
  const out = execFileSync(join(HERE, "parse-repos.sh"), ["names", "--simulation"], {
    encoding: "utf8",
    cwd: BATON,
  });
  return out
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => existsSync(join(WORKSPACE, s, "src")))
    .sort((a, b) => a.localeCompare(b));
}

/** add-a11y --json exits 1 when gaps exist but still prints JSON on stdout. */
function readAuditJson() {
  try {
    const raw = execFileSync(`${NODE26}/node`, [join(HERE, "add-a11y.mjs"), "--json"], {
      encoding: "utf8",
      cwd: BATON,
      env: { ...process.env, PATH: `${NODE26}:${process.env.PATH}` },
      stdio: ["ignore", "pipe", "pipe"],
    });
    return JSON.parse(raw);
  } catch (e) {
    const raw = e.stdout != null ? String(e.stdout) : "";
    if (!raw.trim()) {
      return null;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
}

function prioritySims() {
  const data = readAuditJson();
  if (!data?.results) {
    return [];
  }
  return data.results
    .filter((r) => (r.gaps?.length || 0) + (r.notes?.length || 0) > 0)
    .map((r) => r.sim);
}

function loadState() {
  if (!existsSync(STATE_PATH)) {
    return null;
  }
  return JSON.parse(readFileSync(STATE_PATH, "utf8"));
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

function logLine(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  appendFileSync(join(LOOP_DIR, "logs/dispatcher.log"), `${line}\n`, "utf8");
}

function buildPrompt(sims, agent) {
  return `# Slow fleet a11y quality pass (${agent})

Workspace: ${WORKSPACE}
Node: put \`${NODE26}\` first on PATH (fleet requires Node 26).

## Sims in this batch (do these only — stop after them)
${sims.map((s) => `- ${s}`).join("\n")}

## Authority
- ${BATON}/ACCESSIBILITY.md
- ${BATON}/skills/scenerystack-accessibility/SKILL.md
- ${BATON}/skills/scenerystack-keyboard-help-dialog/SKILL.md
- ${BATON}/doc/a11y-fleet-status.md

Audit: \`cd ${BATON} && node scripts/add-a11y.mjs <Sim>\`

## Per sim (minimal, high-value only)
1. If screen summary is only inline \`new ScreenSummaryContent\`, extract a dedicated \`*ScreenSummaryContent.ts\` (keep live details).
2. If keyboard help is a BasicActions-only stub, add real sections matching the screen.
3. If a \`DragListener\` has no keyboard path, add Rich/KeyboardDrag/AccessibleSlider **or** a \`pointer-only\` comment naming the slider/hotkey.
4. Keep top-level \`a11y\` + \`getA11yStrings\` / \`*A11yStrings\` shape; en/es/fr parity.
5. \`npm run check\` (and \`npm run lint\` if quick) inside the sim with Node 26.

## Rules
- Independent git repos: \`cd\` into each sim. **Do not commit or push.**
- Small diffs; no drive-by refactors.
- If a sim is already fine, say so and move on — do not churn.
- Return a short per-sim summary of files changed + check result.
`;
}

function pidAlive(pid) {
  if (!pid) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function spawnAgent(agent, sims, state) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const promptPath = join(LOOP_DIR, "prompts", `${agent}-${stamp}.md`);
  const logPath = join(LOOP_DIR, "logs", `${agent}-${stamp}.log`);
  const prompt = buildPrompt(sims, agent);
  writeFileSync(promptPath, prompt, "utf8");

  const env = {
    ...process.env,
    PATH: `${NODE26}:${process.env.PATH}`,
    // Discourage interactive prompts
    CI: "1",
  };

  let child;
  if (agent === "codex") {
    // workspace-write sandbox; non-interactive exec
    child = spawn(
      "codex",
      ["exec", "--cd", WORKSPACE, "-s", "workspace-write", prompt],
      { cwd: WORKSPACE, env, detached: true, stdio: ["ignore", "pipe", "pipe"] },
    );
  } else {
    // Claude: prompt on stdin
    child = spawn(
      "bash",
      [
        "-c",
        `claude -p --permission-mode acceptEdits --allowedTools "Read,Edit,Write,Bash,Glob,Grep" --add-dir "${WORKSPACE}" < "${promptPath}"`,
      ],
      { cwd: WORKSPACE, env, detached: true, stdio: ["ignore", "pipe", "pipe"] },
    );
  }

  const out = (chunk) => appendFileSync(logPath, chunk);
  child.stdout?.on("data", out);
  child.stderr?.on("data", out);
  child.unref();

  state.inFlight = {
    agent,
    sims,
    pid: child.pid,
    startedAt: new Date().toISOString(),
    promptPath,
    logPath,
  };
  state.nextAgent = agent === "codex" ? "claude" : "codex";
  saveState(state);
  logLine(`Started ${agent} pid=${child.pid} sims=[${sims.join(", ")}] log=${logPath}`);
  return child.pid;
}

function finalizeInFlight(state, status) {
  const flight = state.inFlight;
  if (!flight) {
    return;
  }
  for (const sim of flight.sims) {
    state.done.push({
      sim,
      agent: flight.agent,
      status,
      finishedAt: new Date().toISOString(),
      logPath: flight.logPath,
    });
  }
  state.lastBatchFinishedAt = new Date().toISOString();
  state.inFlight = null;
  saveState(state);
  logLine(`Finished batch (${status}): [${flight.sims.join(", ")}] via ${flight.agent}`);
}

function reclaimInFlight(state) {
  const flight = state.inFlight;
  if (!flight) {
    return false;
  }
  if (pidAlive(flight.pid)) {
    const started = Date.parse(flight.startedAt);
    const ageMin = (Date.now() - started) / 60000;
    if (ageMin > AGENT_TIMEOUT_MIN) {
      try {
        process.kill(flight.pid, "SIGTERM");
      } catch {
        /* ignore */
      }
      logLine(`Timed out ${flight.agent} pid=${flight.pid} after ${ageMin.toFixed(1)}m — abandoning`);
      finalizeInFlight(state, "timeout");
      return true;
    }
    return false; // still running
  }
  // process exited
  finalizeInFlight(state, "completed");
  return true;
}

function cooldownRemainingMs(state) {
  if (!state.lastBatchFinishedAt) {
    return 0;
  }
  const elapsed = Date.now() - Date.parse(state.lastBatchFinishedAt);
  const need = COOLDOWN_MIN * 60 * 1000;
  return Math.max(0, need - elapsed);
}

function deadlinePassed(state) {
  return Date.now() >= Date.parse(state.deadlineAt);
}

function takeBatch(state) {
  const batch = [];
  while (batch.length < BATCH_SIZE && state.queue.length > 0) {
    batch.push(state.queue.shift());
  }
  return batch;
}

function printStatus(state) {
  const now = new Date();
  const leftMs = Math.max(0, Date.parse(state.deadlineAt) - now.getTime());
  const hoursLeft = (leftMs / 3600000).toFixed(2);
  const done = state.done.length;
  const queued = state.queue.length;
  const total = done + queued + (state.inFlight?.sims.length || 0);
  console.log(`a11y fleet loop
  started:   ${state.startedAt}
  deadline:  ${state.deadlineAt} (${hoursLeft}h left)
  pace:      batch=${state.batchSize} cooldown=${state.cooldownMin}m one-agent-at-a-time
  progress:  done=${done} queued=${queued} total≈${total}
  nextAgent: ${state.nextAgent}
  cooldown:  ${(cooldownRemainingMs(state) / 60000).toFixed(1)}m remaining
  inFlight:  ${
    state.inFlight
      ? `${state.inFlight.agent} [${state.inFlight.sims.join(", ")}] pid=${state.inFlight.pid} alive=${pidAlive(state.inFlight.pid)}`
      : "(idle)"
  }`);
  if (state.done.length) {
    const recent = state.done.slice(-6);
    console.log("  recent:");
    for (const d of recent) {
      console.log(`    - ${d.sim} (${d.agent}, ${d.status})`);
    }
  }
}

function init() {
  ensureDirs();
  const all = catalogSims();
  const priority = prioritySims();
  const rest = all.filter((s) => !priority.includes(s));
  const queue = [...priority, ...rest];
  const startedAt = new Date();
  const deadlineAt = new Date(startedAt.getTime() + HOURS * 3600 * 1000);
  const state = {
    startedAt: startedAt.toISOString(),
    deadlineAt: deadlineAt.toISOString(),
    batchSize: BATCH_SIZE,
    cooldownMin: COOLDOWN_MIN,
    agentTimeoutMin: AGENT_TIMEOUT_MIN,
    nextAgent: "codex",
    queue,
    priorityFirst: priority,
    done: [],
    inFlight: null,
    lastBatchFinishedAt: null,
    updatedAt: startedAt.toISOString(),
    workspace: WORKSPACE,
  };
  saveState(state);
  logLine(
    `Initialized queue=${queue.length} (priority=${priority.length}) deadline=${state.deadlineAt} batch=${BATCH_SIZE} cooldown=${COOLDOWN_MIN}m`,
  );
  printStatus(state);
}

function tickOnce(state) {
  ensureDirs();
  if (deadlinePassed(state)) {
    if (state.inFlight && pidAlive(state.inFlight.pid)) {
      logLine("Deadline reached — leaving in-flight agent to finish; no new batches");
      return "deadline-inflight";
    }
    if (state.inFlight) {
      reclaimInFlight(state);
    }
    logLine("Deadline reached — stopping");
    return "deadline";
  }

  if (state.inFlight) {
    const finished = reclaimInFlight(state);
    if (!finished) {
      return "waiting-agent";
    }
    // just finished — enforce cooldown before starting another
  }

  if (state.queue.length === 0) {
    logLine("Queue empty — done");
    return "done";
  }

  const cool = cooldownRemainingMs(state);
  if (cool > 0) {
    logLine(`Cooldowning ${(cool / 60000).toFixed(1)}m before next batch (rate-limit pacing)`);
    return "cooling";
  }

  const batch = takeBatch(state);
  if (batch.length === 0) {
    return "done";
  }
  const agent = state.nextAgent === "claude" ? "claude" : "codex";
  spawnAgent(agent, batch, state);
  return "spawned";
}

async function runLoop() {
  ensureDirs();
  let state = loadState();
  if (!state) {
    init();
    state = loadState();
  }
  logLine("Dispatcher --run started (slow mode)");
  while (true) {
    state = loadState();
    const result = tickOnce(state);
    state = loadState();
    if (result === "done" || result === "deadline") {
      printStatus(state);
      // refresh fleet status doc
      try {
        execFileSync(`${NODE26}/node`, [join(HERE, "add-a11y.mjs"), "--write-status"], {
          cwd: BATON,
          env: { ...process.env, PATH: `${NODE26}:${process.env.PATH}` },
          stdio: "ignore",
        });
      } catch {
        /* ignore */
      }
      break;
    }
    if (result === "waiting-agent") {
      await sleep(60_000); // poll every minute while agent works
      continue;
    }
    if (result === "cooling") {
      const ms = Math.min(cooldownRemainingMs(loadState()), 60_000);
      await sleep(Math.max(ms, 15_000));
      continue;
    }
    if (result === "spawned" || result === "deadline-inflight") {
      await sleep(60_000);
      continue;
    }
    await sleep(30_000);
  }
  logLine("Dispatcher --run exited");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ── main ────────────────────────────────────────────────────────────────────
if (MODE === "init") {
  init();
} else if (MODE === "status") {
  const state = loadState();
  if (!state) {
    console.error("No state — run --init first");
    process.exit(1);
  }
  reclaimInFlight(state);
  printStatus(loadState());
} else if (MODE === "tick") {
  let state = loadState();
  if (!state) {
    init();
    state = loadState();
  }
  const result = tickOnce(state);
  printStatus(loadState());
  console.log(`tick_result=${result}`);
} else if (MODE === "run") {
  await runLoop();
}
