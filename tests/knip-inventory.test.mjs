import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import { capture, inventory, summarize } from "../scripts/inventory-knip.mjs";

describe("knip inventory", () => {
  let root;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "knip-inventory-"));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test("knip six counts files and exports without counting owners", () => {
    const report = {
      issues: [
        {
          file: "src/a.ts",
          files: [{ name: "a.ts" }],
          exports: [{ name: "unused" }],
          owners: [{ name: "team" }],
        },
      ],
    };
    assert.deepEqual(summarize(JSON.stringify(report)), { files: 1, exports: 1 });
    assert.deepEqual(summarize('{"issues":[]}'), {});
    assert.equal(summarize(""), null);
    assert.equal(summarize('{"issues":[null]}'), null);
  });

  const runInventory = async (code, stdout, stderr) => {
    const repo = path.join(root, "Example");
    fs.mkdirSync(path.join(repo, "node_modules/knip/bin"), { recursive: true });
    fs.writeFileSync(path.join(repo, "node_modules/knip/bin/knip.js"), "");
    fs.writeFileSync(path.join(repo, "node_modules/knip/package.json"), '{"version":"6.45.1"}');
    fs.writeFileSync(path.join(repo, "knip.json"), "{}");
    const output = path.join(root, "reports");
    fs.mkdirSync(output);

    const fakeCapture = async (command) => {
      if (command[0] === "git") return [0, "", ""];
      return [code, stdout, stderr];
    };

    const result = await inventory("Example", root, output, "node", fakeCapture);
    for (const mode of ["default", "production"]) {
      assert.equal(fs.readFileSync(path.join(output, "Example", `${mode}.json`), "utf8"), stdout);
      assert.equal(fs.readFileSync(path.join(output, "Example", `${mode}.stderr`), "utf8"), stderr);
      assert.equal(result.modes[mode].exitCode, code);
    }
    return result;
  };

  test("config hint exit is not mistaken for clean json", async () => {
    const result = await runInventory(1, '{"issues":[]}', "Configuration hints: stale ignore");
    assert.equal(result.status, "findings");
  });

  test("empty success output is an execution error", async () => {
    assert.equal((await runInventory(0, "", "")).status, "error");
  });

  test("timeout is an error", async () => {
    assert.equal((await runInventory(null, "", "timed out")).status, "error");
  });

  test("timeout preserves partial output", async () => {
    const script = 'process.stdout.write("partial"); process.stderr.write("diagnostic"); setInterval(() => {}, 1000);';
    const [code, stdout, stderr] = await capture([process.execPath, "-e", script], ".", 1);
    assert.equal(code, null);
    assert.equal(stdout, "partial");
    assert.ok(stderr.includes("diagnostic"));
  });

  test("warn only findings are not a clean baseline", async () => {
    const report = '{"issues":[{"file":"src/a.ts","cycles":[[{"name":"a"}]]}]}';
    assert.equal((await runInventory(0, report, "")).status, "findings");
  });

  test("clean requires zero exit and empty report", async () => {
    assert.equal((await runInventory(0, '{"issues":[]}', "")).status, "clean");
  });
});
