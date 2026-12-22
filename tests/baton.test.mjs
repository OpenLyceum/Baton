import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, GROUPS, INTERNAL } from "../scripts/baton.mjs";

const BATON = join(dirname(fileURLToPath(import.meta.url)), "..");

function baton(...args) {
  return spawnSync(process.execPath, [join(BATON, "scripts/baton.mjs"), ...args], { encoding: "utf8" });
}

test("every script is grouped once and the README block is current", () => {
  assert.deepEqual(check(), []);
  const names = GROUPS.flatMap((g) => g.commands.map(([name]) => name));
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.equal(name in INTERNAL, false, `${name} is both a command and internal`);
});

test("runs a command by name with or without its extension", () => {
  const bare = baton("parse-repos", "--help");
  const full = baton("parse-repos.sh", "--help");
  assert.equal(bare.status, 0);
  assert.match(bare.stdout, /Usage: parse-repos\.sh/);
  assert.equal(full.stdout, bare.stdout);
  assert.equal(baton("help", "parse-repos").stdout, bare.stdout);
});

test("propagates the command's exit status", () => {
  assert.notEqual(baton("parse-repos", "no-such-subcommand").status, 0);
});

test("rejects an unknown command with exit 2", () => {
  const result = baton("no-such-command");
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown command 'no-such-command'/);
});

test("lists every group", () => {
  const result = baton();
  assert.equal(result.status, 0);
  for (const g of GROUPS) assert.match(result.stdout, new RegExp(`^${g.title}:$`, "m"));
});
