import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
    assert.equal(keywords([3, ...SHARED.slice(1)])[0].detail, "package.json keywords: missing simulation");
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

describe("string-placeholders", () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "compliance-placeholders-"));
    mkdirSync(join(dir, "src/i18n"), { recursive: true });
    locale("en", {
      units: { valueUnitsPattern: "{{value}} {{units}}" },
      a11y: { snapped: "Snapped to {{period}} days.", plain: "Done." },
      one: { label: "{{a}}" },
      two: { label: "{{b}}" },
    });
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function locale(name, strings) {
    writeFileSync(join(dir, `src/i18n/strings_${name}.json`), JSON.stringify(strings));
  }

  function failures(source) {
    writeFileSync(join(dir, "src/View.ts"), source);
    return runRules(dir, ["string-placeholders"])
      .filter((r) => r.level !== "pass")
      .map((r) => r.detail);
  }

  it("fails a call that fills the wrong name, with its location", () => {
    assert.deepEqual(failures("\nStringUtils.fillIn(a11y.snappedStringProperty.value, { value: 1 });"), [
      "string placeholders: src/View.ts:2 does not fill {{period}} of a11y.snapped (it fills value)",
    ]);
  });

  it("accepts correct calls, shorthand values and extra names", () => {
    assert.deepEqual(failures("StringUtils.fillIn(a11y.snappedStringProperty.value, { period, extra: 1 });"), []);
    assert.deepEqual(failures("new PatternStringProperty(a11y.snappedStringProperty, { period: p });"), []);
  });

  it("follows DerivedProperty parameters and consts", () => {
    const derived = (values) =>
      `new DerivedProperty([p, a11y.snappedStringProperty], (x, pattern) => StringUtils.fillIn(pattern, ${values}));`;
    assert.equal(failures(derived("{ days: x }")).length, 1);
    assert.deepEqual(failures(derived("{ period: x }")), []);
    const local =
      "const values = { days: 1 }; const s = a11y.snappedStringProperty; new PatternStringProperty(s, values);";
    assert.equal(failures(local).length, 1);
  });

  it("lets a valuePattern leave {{value}}, and only {{value}}, for NumberDisplay", () => {
    const fill = (name) => `StringUtils.fillIn(units.valueUnitsPatternStringProperty.value, { ${name}: u })`;
    assert.deepEqual(failures(`const o = { valuePattern: ${fill("units")} };`), []);
    assert.equal(failures(`const o = { valuePattern: ${fill("unit")} };`).length, 1);
    assert.equal(failures(`const o = { label: ${fill("units")} };`).length, 1);
  });

  it("uses the group to tell same-named keys apart, and allows any when it can't", () => {
    assert.equal(failures("new PatternStringProperty(one.labelStringProperty, { b: 1 });").length, 1);
    assert.deepEqual(failures("new PatternStringProperty(strings.labelStringProperty, { b: 1 });"), []);
  });

  it("skips calls it cannot trace", () => {
    assert.deepEqual(failures("StringUtils.fillIn(a11y.snappedStringProperty.value, { ...values });"), []);
    assert.deepEqual(failures("function f(pattern) { return StringUtils.fillIn(pattern, { x: 1 }); }"), []);
  });

  it("fails a locale whose placeholders differ from English", () => {
    locale("fr", { a11y: { snapped: "Calé sur {{periode}} jours." } });
    assert.deepEqual(failures(""), [
      "string placeholders: src/i18n/strings_fr.json a11y.snapped has {{periode}}, English has {{period}}",
    ]);
  });
});
