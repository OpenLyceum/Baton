import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { runRules } from "../scripts/compliance/run.mjs";

const RUN = join(dirname(fileURLToPath(import.meta.url)), "../scripts/compliance/run.mjs");
const SHARED = ["simulation", "SceneryStack", "interactive", "physics", "education", "pwa"];

describe("package-keywords", () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "compliance-rules-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function keywords(value) {
    writeFileSync(join(dir, "package.json"), JSON.stringify(value === undefined ? {} : { keywords: value }));
    return runRules(dir, ["package-keywords"]);
  }

  it("passes the shared set plus domain keywords", () => {
    assert.deepEqual(keywords([...SHARED, "optics"]), [
      { level: "pass", probe: "package-keywords", detail: "package.json keywords include the shared set" },
    ]);
  });

  it("fails when keywords is missing or not an array", () => {
    for (const value of [undefined, "simulation", { simulation: true }]) {
      assert.deepEqual(keywords(value), [
        { level: "fail", probe: "package-keywords", detail: "package.json keywords: keywords must be an array" },
      ]);
    }
  });

  it("ignores non-string entries", () => {
    assert.equal(keywords([...SHARED, 3, null])[0].level, "pass");
    assert.equal(
      keywords([3, ...SHARED.slice(1)])[0].detail,
      "package.json keywords: missing simulation",
    );
  });

  it("reports missing and wrong-case keywords together, in required order", () => {
    const result = keywords(["scenerystack", "interactive", "Physics", "pwa"]);
    assert.deepEqual(result, [
      {
        level: "fail",
        probe: "package-keywords",
        detail:
          "package.json keywords: missing simulation, education; wrong casing scenerystack (use SceneryStack); Physics (use physics)",
      },
    ]);
  });

  it("names the first wrong-case alternative when there are several", () => {
    const result = keywords([...SHARED.filter((k) => k !== "pwa"), "PWA", "Pwa"]);
    assert.equal(result[0].detail, "package.json keywords: wrong casing PWA (use pwa)");
  });

  it("CLI prints tab-separated records and fails on an unknown rule", () => {
    writeFileSync(join(dir, "package.json"), JSON.stringify({ keywords: SHARED }));
    const ok = spawnSync(process.execPath, [RUN, "--dir", dir, "package-keywords"], { encoding: "utf8" });
    assert.equal(ok.status, 0);
    assert.equal(ok.stdout, "pass\tpackage-keywords\tpackage.json keywords include the shared set\n");
    const bad = spawnSync(process.execPath, [RUN, "--dir", dir, "no-such-rule"], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /unknown compliance rule: no-such-rule/);
  });

  it("CLI fails on unreadable package.json", () => {
    writeFileSync(join(dir, "package.json"), "{ not json");
    const result = spawnSync(process.execPath, [RUN, "--dir", dir, "package-keywords"], { encoding: "utf8" });
    assert.equal(result.status, 1);
  });
});
