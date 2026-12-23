import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { syncReadme } from "../scripts/lib/readme.mjs";

const BATON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { rows } = JSON.parse(fs.readFileSync(path.join(BATON, "config", "readme-scripts.json"), "utf8"));

const PKG = {
  license: "AGPL-3.0-or-later",
  engines: { node: ">=26" },
  scripts: { start: "vite", dev: "vite", test: "vitest run", watch: "tsc --watch", prepare: "true" },
};
const PUBLIC = { status: "active" };
const readme = ({ table = ["| `npm start` | Old words |"], quickStart = "", after = "" } = {}) =>
  `# Demo

[![CI](ci.svg)](ci.yml)

Intro prose.

## Features

- One

## Quick Start
${quickStart}
\`\`\`bash
npm install
\`\`\`

## Scripts

| Command | Description |
|---|---|
${table.join("\n")}
${after}
## Tech Stack

| [Vite](https://vite.dev) | ^8 | Build |

## License

GNU Affero General Public License v3.0 — see the org license.

## Contributing

See the org.
`;
const run = (text, { pkg = PKG, entry = PUBLIC } = {}) => syncReadme(text, { sim: "Demo", pkg, entry, rows });

describe("syncReadme", () => {
  test("fills every generated part, keeps the prose, and is idempotent", () => {
    const { text, changes, problems } = run(readme({ after: "\nSim note.\n" }));
    assert.deepEqual(changes, ["live-demo link", "Node requirement", "Scripts table", "license wording"]);
    assert.deepEqual(problems, []);
    assert.match(
      text,
      /ci\.yml\)\n\n\*\*\[Launch the simulation\]\(https:\/\/openlyceum\.github\.io\/Demo\/\)\*\*\n\nIntro/,
    );
    assert.match(text, /## Quick Start\n\nRequires \*\*Node 26\+\*\*/);
    assert.match(text, /\| `npm start` \/ `npm run dev` \| Start Vite dev server \|/);
    assert.match(text, /`npm run watch`/);
    assert.doesNotMatch(text, /prepare|Old words|test:soak/);
    assert.match(text, /\n\nSim note\.\n/);
    assert.match(text, /\| \[Vite\]\(https:\/\/vite\.dev\) \| \^8 \| Build \|/);
    assert.match(text, /v3\.0 or later — see/);
    const again = run(text);
    assert.equal(again.text, text);
    assert.deepEqual(again.changes, []);
  });

  test("keeps the sim's own rows and its wording for npm test", () => {
    const pkg = { ...PKG, scripts: { ...PKG.scripts, "fetch-data": "x", "test:a": "a", "test:b": "b" } };
    const own = [
      "| `npm test` | Unit tests of the parser |",
      "| `npm run fetch-data` | New `a || b` snapshot |",
      "| `npm run test:a` / `test:b` | Diagnostics |",
      "| `npx playwright test tests/browser` | End to end |",
    ];
    const { text, problems } = run(readme({ table: own }), { pkg });
    assert.deepEqual(problems, []);
    for (const row of [own[0], own[1], own[3]]) assert.ok(text.includes(row), row);
    assert.ok(text.includes("| `npm run test:a` / `npm run test:b` | Diagnostics |"));
  });

  test("reports undescribed scripts and drops rows for missing ones", () => {
    const pkg = { ...PKG, scripts: { ...PKG.scripts, mystery: "x" } };
    const { text, changes, problems } = run(readme({ table: ["| `npm run gone` | Gone |"] }), { pkg });
    assert.deepEqual(problems, ["write a Scripts row for: mystery"]);
    assert.ok(changes.includes("removed rows for missing scripts: gone"));
    assert.doesNotMatch(text, /Gone/);
  });

  test("gives private and draft sims no demo link", () => {
    for (const entry of [{ status: "draft" }, { status: "active", private: true }, null])
      assert.doesNotMatch(run(readme(), { entry }).text, /github\.io/);
  });

  test("follows a Node bump in its own paragraph and flags hand-written ones", () => {
    const bumped = { ...PKG, engines: { node: ">=28" } };
    const text = run(run(readme()).text, { pkg: bumped }).text;
    assert.match(text, /Requires \*\*Node 28\+\*\*/);
    assert.doesNotMatch(text, /26/);
    const byHand = readme({ quickStart: "\nUse Node.js 26.\n" });
    assert.ok(run(byHand).text.includes("Use Node.js 26."));
    assert.deepEqual(run(byHand, { pkg: bumped }).problems, ["Quick Start names Node 26, package.json needs 28"]);
  });
});

test("the CLI checks without writing, fixes, then passes", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sync-readme-"));
  try {
    const file = path.join(dir, "README.md");
    fs.writeFileSync(file, readme());
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(PKG));
    const cli = (...args) =>
      spawnSync(process.execPath, [path.join(BATON, "scripts/sync-readme.mjs"), "--dir", dir, ...args]).status;
    assert.equal(cli(), 1);
    assert.equal(cli("--diff"), 1);
    assert.equal(fs.readFileSync(file, "utf8"), readme());
    assert.equal(cli("--fix"), 0);
    assert.equal(cli(), 0);
    assert.equal(cli("--bogus"), 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
