import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  existsSync,
  readFileSync,
  realpathSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { screenshotScenes } from "../scripts/lib/screenshot-scenes.mjs";

const baton = resolve(import.meta.dirname, "..");
const sims = JSON.parse(
  readFileSync(join(baton, "structure/repos.json")),
).repos.filter(
  (r) =>
    r.type === "simulation" &&
    r.status === "active" &&
    !r.private &&
    /^[a-zA-Z0-9][\w.-]*$/.test(r.name),
);
const simulation = z.enum(sims.map((s) => s.name));
const server = new McpServer({ name: "baton", version: "1.0.0" });
function tool(id, description, inputSchema, fn) {
  server.registerTool(
    id,
    { description, inputSchema, annotations: { readOnlyHint: true } },
    (args) => {
      const data = fn(args);
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: data,
      };
    },
  );
}
const path = (name) => resolve(baton, "..", name);
const local = (name) =>
  existsSync(join(path(name), ".git")) &&
  realpathSync(path(name)) === path(name);
function run(cmd, args, cwd = baton) {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    timeout: 100000,
    maxBuffer: 5e6,
  });
  if (r.error) throw r.error;
  return {
    exitCode: r.status,
    signal: r.signal,
    stdout: r.stdout,
    stderr: r.stderr.slice(-4000),
  };
}
function info({ name, displayName, physicsTopics, screens, deployedUrl }) {
  return {
    name,
    displayName,
    physicsTopics,
    screens,
    deployedUrl,
    local: local(name),
    preparedScene: Object.hasOwn(screenshotScenes, name),
  };
}
tool(
  "list_simulations",
  "Search public active simulations by name or topic.",
  { query: z.string().optional() },
  ({ query = "" }) => ({
    simulations: sims
      .filter((s) =>
        [s.name, s.displayName, ...s.physicsTopics]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
      )
      .map((s) => ({
        name: s.name,
        title: s.displayName,
        screens: s.screens.length,
        local: local(s.name),
      })),
  }),
);
tool(
  "compare_simulations",
  "Compare catalog topics, screens and prepared scene availability.",
  { simulations: z.array(simulation).min(1).max(8) },
  ({ simulations }) => ({
    simulations: sims.filter((s) => simulations.includes(s.name)).map(info),
  }),
);
tool(
  "fleet_status",
  "Local Git status against cached upstream refs. No fetch.",
  { simulation: simulation.optional() },
  ({ simulation }) => ({
    results: sims
      .filter((s) => !simulation || s.name === simulation)
      .map(({ name }) => {
        if (!local(name)) return { name, missing: true };
        const r = run(
          "git",
          ["--no-optional-locks", "status", "--porcelain=v1", "--branch"],
          path(name),
        );
        const [branch, ...changes] = r.stdout.trimEnd().split("\n");
        return {
          name,
          branch,
          changed: changes.length,
          sample: changes.slice(0, 5),
          error: r.stderr || undefined,
        };
      }),
  }),
);
tool(
  "check_template_drift",
  "Compare a simulation with the approved template, optionally its own pin.",
  { simulation, pinned: z.boolean().default(false) },
  ({ simulation, pinned }) =>
    run(process.execPath, [
      "scripts/check-template-drift.mjs",
      "--json",
      ...(pinned ? ["--pinned"] : []),
      simulation,
    ]),
);
tool(
  "audit_accessibility",
  "Run Baton structural accessibility checks, with no fixes.",
  { simulation: simulation.optional() },
  ({ simulation }) => {
    const names = simulation ? [simulation] : sims.map((s) => s.name);
    if (!names.length) throw Error("No active simulations");
    const r = run(process.execPath, [
      "scripts/add-a11y.mjs",
      "--json",
      ...names,
    ]);
    return r.stdout ? JSON.parse(r.stdout) : r;
  },
);
tool(
  "check_fleet_health",
  "Run shared compliance on one simulation or inspect all public checkouts for essential files.",
  { simulation: simulation.optional() },
  ({ simulation }) => {
    if (simulation)
      return run("bash", [
        "scripts/check-repo-compliance.sh",
        path(simulation),
      ]);
    const files = [
      ".git",
      "package.json",
      "AGENTS.md",
      ".github/workflows/ci.yml",
      "src",
    ];
    return {
      checked: sims.length,
      gaps: sims
        .map(({ name }) => ({
          name,
          missing: files.filter((f) => !existsSync(join(path(name), f))),
        }))
        .filter((s) => s.missing.length),
    };
  },
);
server.registerTool(
  "capture_prepared_screenshot",
  {
    description:
      "Capture a local dist build using Baton scene defaults. Runs the simulation in Chromium and returns a PNG.",
    inputSchema: { simulation },
  },
  ({ simulation }) => {
    const dist = join(path(simulation), "dist");
    if (
      !local(simulation) ||
      !existsSync(join(dist, "index.html")) ||
      realpathSync(dist) !== dist
    )
      throw Error("Local dist build required");
    const dir = mkdtempSync(join(tmpdir(), "baton-mcp-"));
    try {
      const out = join(dir, "scene.png");
      const r = run(process.execPath, [
        "scripts/screenshot.mjs",
        "--dist",
        dist,
        "--sim",
        simulation,
        "--out",
        out,
      ]);
      if (r.exitCode !== 0)
        throw Error(r.stderr || r.stdout || "Capture failed");
      return {
        content: [
          {
            type: "image",
            mimeType: "image/png",
            data: readFileSync(out, "base64"),
          },
        ],
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
await server.connect(new StdioServerTransport());
