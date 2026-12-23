/**
 * Structural ("shaped") skill probes: PLAN.md §5.3, documented in doc/conformance.md.
 *
 * They check how a sim's shell is wired (main.ts, init.ts, i18n, preferences, screens),
 * how its metadata agrees with the catalog, and how its docs and test floor look. All of
 * them start at "warn". A probe moves to "fail" only once every active sim passes it.
 *
 * run(files, simDir, sim, ctx) returns null (not applicable), { ok: true },
 * { ok: false, path, detail, token? }, or { unknown: true, detail } when it cannot decide
 * (for example the pinned TypeScript parser is not installed). ctx holds
 * { index: ShellIndex | null, entry: catalog row | undefined, carveTokens: Set<string> }.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  providesOption,
  screenConstructions,
  screenDefinitionText,
  screenNameKey,
  screenViewText,
} from "./ts-shell.mjs";

const OK = { ok: true };
const gap = (path, detail, token) => ({ ok: false, path, detail, token });
const unknown = (detail) => ({ unknown: true, detail });
const needsParser = (ctx) => (ctx.index ? null : unknown("pinned TypeScript parser not installed (npm ci in Baton)"));

const read = (dir, rel) => {
  try {
    return readFileSync(join(dir, rel), "utf8");
  } catch {
    return null;
  }
};
const readJson = (dir, rel) => {
  const text = read(dir, rel);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** Body of a `## Heading` section (up to the next `## `), or null. */
export function section(markdown, heading) {
  const lines = String(markdown ?? "").split("\n");
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start === -1) return null;
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n");
}

export const camel = (id) => String(id).replace(/-(\w)/g, (_, c) => c.toUpperCase());

/** Comparable screen key: catalog `series-rlc`, main.ts `seriesRlc` and a redundant `…Screen` suffix all fold together. */
export const screenKey = (key) =>
  camel(key)
    .replace(/Screen$/i, "")
    .toLowerCase();

function walkFiles(dir, re, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkFiles(p, re, out);
    else if (re.test(name)) out.push(p);
  }
  return out;
}

const describeScreen = (c) => c.name ?? c.text.slice(0, 40);

// ── shell-main ────────────────────────────────────────────────────────────────
function shellMain(files, _simDir, _sim, ctx) {
  const main = files.find((f) => f.rel === "src/main.ts");
  if (!main) return gap("src/main.ts", "missing", "main");
  const problems = [];
  const firstImport = main.code.match(/^\s*import\s[^;]*?["']([^"']+)["']/m)?.[1];
  if (firstImport !== "./brand.js") problems.push(`first import is ${firstImport ?? "missing"}, not ./brand.js`);
  if (!/\bonReadyToLaunch\s*\(/.test(main.code)) problems.push("no onReadyToLaunch(…)");
  for (const flag of ["supportsProjectorMode", "supportsInteractiveHighlights", "supportsDynamicLocale"]) {
    if (!new RegExp(`\\b${flag}\\s*:\\s*true\\b`).test(main.code))
      problems.push(`PreferencesModel lacks ${flag}: true`);
  }
  const init = files.find((f) => f.rel === "src/init.ts")?.code ?? "";
  for (const flag of ["supportsSound", "supportsVoicing"]) {
    const inMain = new RegExp(`\\b${flag}\\s*:\\s*true\\b`).test(main.code);
    const inInit = new RegExp(`\\b${flag}\\s*:\\s*true\\b`).test(init);
    if (inMain !== inInit)
      problems.push(`${flag} is ${inMain ? "on" : "off"} in main.ts but ${inInit ? "on" : "off"} in init.ts`);
  }
  if (!ctx.index) {
    if (problems.length) return gap("src/main.ts", problems.join("; "), problems[0]);
    return needsParser(ctx);
  }
  const shell = screenConstructions(ctx.index, "src/main.ts");
  if (!shell) problems.push("could not find the screens passed to new Sim(…)");
  else {
    const fromNames = new Set(
      [...shell.locals].filter(([, init]) => /\bgetScreenNames\s*\(\s*\)/.test(init)).map(([name]) => name),
    );
    for (const c of shell.constructions) {
      if (c.kind === "dynamic") continue;
      const label = describeScreen(c);
      const name = c.props.get("name");
      const nameRoot = name?.match(/^[\w$]+/)?.[0];
      if (!providesOption(ctx.index, c, "name")) problems.push(`${label} has no name`);
      else if (name && !/\bgetScreenNames\s*\(\s*\)/.test(name) && !fromNames.has(nameRoot)) {
        problems.push(`${label} name does not come from getScreenNames()`);
      }
      if (!providesOption(ctx.index, c, "tandem")) problems.push(`${label} has no tandem`);
      if (!providesOption(ctx.index, c, "backgroundColorProperty"))
        problems.push(`${label} has no backgroundColorProperty`);
    }
  }
  return problems.length ? gap("src/main.ts", problems.join("; "), problems[0]) : OK;
}

// ── shell-init ────────────────────────────────────────────────────────────────
const INIT_REQUIRED = {
  brand: /^\s*brand\s*:\s*"made-with-scenerystack"\s*,?\s*$/m,
  locale: /^\s*locale\s*:\s*"en"\s*,?\s*$/m,
  splashDataURI: /^\s*splashDataURI\s*:\s*madeWithSceneryStackSplashDataURI\s*,?\s*$/m,
  allowLocaleSwitching: /^\s*allowLocaleSwitching\s*:\s*true\s*,?\s*$/m,
  colorProfiles: /^\s*colorProfiles\s*:\s*\[\s*"default"\s*,\s*"projector"\s*\]\s*,?\s*$/m,
  version: /^\s*version\s*,?\s*$/m,
};
const INIT_ALLOWED_EXTRA = new Set(["supportsSound", "supportsVoicing", "supportsInteractiveDescription"]);

function shellInit(files, simDir) {
  const init = files.find((f) => f.rel === "src/init.ts");
  if (!init) return gap("src/init.ts", "missing", "init");
  const body = init.code.match(/\binit\s*\(\s*\{([\s\S]*)\}\s*\)\s*;?/)?.[1];
  if (body === undefined) return gap("src/init.ts", "no init({ … }) call", "no-init-call");
  const problems = [];
  const pkgName = readJson(simDir, "package.json")?.name;
  if (pkgName && !new RegExp(`^\\s*name\\s*:\\s*"${pkgName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "m").test(body)) {
    problems.push(`name is not package.json's "${pkgName}"`);
  }
  for (const [key, re] of Object.entries(INIT_REQUIRED))
    if (!re.test(body)) problems.push(`${key} differs from the template`);
  const keys = [...body.matchAll(/^\s*(\w+)\s*(?::|,|$)/gm)].map((m) => m[1]);
  const known = new Set(["name", "availableLocales", ...Object.keys(INIT_REQUIRED)]);
  const extra = keys.filter((k) => !known.has(k) && !INIT_ALLOWED_EXTRA.has(k));
  if (extra.length) problems.push(`flags outside the allowed list: ${[...new Set(extra)].join(", ")}`);
  return problems.length ? gap("src/init.ts", problems.join("; "), problems[0]) : OK;
}

// ── shell-i18n ────────────────────────────────────────────────────────────────
const A11Y_ALLOWED_SIBLINGS = new Set(["common", "keyboardHelp"]);

function shellI18n(files, simDir, _sim, ctx) {
  const manager = files.find((f) => f.rel === "src/i18n/StringManager.ts");
  if (!manager) return gap("src/i18n/StringManager.ts", "missing", "string-manager");
  const problems = [];
  const fileLocales = existsSync(join(simDir, "src/i18n"))
    ? readdirSync(join(simDir, "src/i18n"))
        .map((n) => n.match(/^strings_(\w+)\.json$/)?.[1])
        .filter(Boolean)
    : [];
  const imported = [...manager.code.matchAll(/from\s+["']\.\/strings_(\w+)\.json["']/g)].map((m) => m[1]);
  const mapBody = manager.code.match(/getNestedStringProperties\s*\(\s*\{([^}]*)\}/)?.[1] ?? "";
  const mapped = [...mapBody.matchAll(/(?:^|,)\s*(\w+)\s*(?::|,|$)/g)].map((m) => m[1]);
  const initCode = files.find((f) => f.rel === "src/init.ts")?.code ?? "";
  const available = [...(initCode.match(/availableLocales\s*:\s*\[([^\]]*)\]/)?.[1] ?? "").matchAll(/"(\w+)"/g)].map(
    (m) => m[1],
  );
  const norm = (list) => [...new Set(list)].sort().join(",");
  const sets = { files: norm(fileLocales), imports: norm(imported), map: norm(mapped), "init.ts": norm(available) };
  if (new Set(Object.values(sets)).size > 1) {
    problems.push(
      `locale sets disagree (${Object.entries(sets)
        .map(([k, v]) => `${k}: ${v || "none"}`)
        .join("; ")})`,
    );
  }
  const en = readJson(simDir, "src/i18n/strings_en.json");
  const a11y = en?.a11y ?? {};
  // Screen keys come from main.ts's screen names; the catalog ids stand in when main.ts can't be read.
  const fromMain = ctx.index
    ? (screenConstructions(ctx.index, "src/main.ts")?.constructions ?? []).map(screenNameKey)
    : [];
  const keys =
    fromMain.length && fromMain.every(Boolean) ? fromMain : (ctx.entry?.screens ?? []).map((s) => camel(s.id));
  const a11yKeyFor = (k) => Object.keys(a11y).find((a) => screenKey(a) === screenKey(k));
  const complete = (s) =>
    s && ["playArea", "controlArea", "interactionHint"].every((k) => typeof s[k] === "string" && s[k].trim());
  const fallback = complete(a11y.common?.screenSummary);
  const lacking = keys.filter((k) => !complete(a11y[a11yKeyFor(k)]?.screenSummary) && !fallback);
  if (lacking.length) problems.push(`a11y.<screen>.screenSummary incomplete for: ${lacking.join(", ")}`);
  const screenA11y = new Set(keys.map(a11yKeyFor).filter(Boolean));
  const siblings = Object.keys(a11y).filter((k) => !screenA11y.has(k) && !A11Y_ALLOWED_SIBLINGS.has(k));
  if (siblings.length) problems.push(`non-standard a11y siblings: ${siblings.join(", ")}`);
  const voicingGroups = [...screenA11y].filter((k) => a11y[k] && typeof a11y[k] === "object" && "voicing" in a11y[k]);
  if (voicingGroups.length) {
    problems.push(`a11y.<screen>.voicing groups (move under screenSummary): ${voicingGroups.join(", ")}`);
  }
  return problems.length ? gap("src/i18n/", problems.join("; "), problems[0]) : OK;
}

// ── shell-preferences ─────────────────────────────────────────────────────────
const PREFERENCE_CONTROL =
  /\bnew\s+(?:Checkbox|ToggleSwitch|\w*RadioButtonGroup|\w*ComboBox|\w*Slider|NumberControl|NumberSpinner|NumberPicker|\w*Button|PreferencesControl)\s*[(<]|\bnew\s+\w*Control\s*\(/;

function shellPreferences(files) {
  const nodes = files.filter((f) => /^src\/preferences\/\w*PreferencesNode\.ts$/.test(f.rel));
  const model = files.find((f) => /^src\/preferences\/\w*PreferencesModel\.ts$/.test(f.rel));
  if (nodes.length === 0 && !model) return null;
  const problems = [];
  for (const node of nodes) {
    if (!PREFERENCE_CONTROL.test(node.code))
      problems.push(`${node.rel} has no preference control (empty or title-only panel)`);
  }
  if (model) {
    if (!/^export\s+(?:default\s+)?class\b/m.test(model.code)) problems.push(`${model.rel} does not export its class`);
    if (!/\.register\s*\(/.test(model.code)) problems.push(`${model.rel} does not register with the namespace`);
    if (!/\breset\s*\(\s*\)\s*(?::\s*void\s*)?\{/.test(model.code)) problems.push(`${model.rel} has no reset()`);
  }
  return problems.length ? gap(nodes[0]?.rel ?? model.rel, problems.join("; "), problems[0]) : OK;
}

// ── shell-screens ─────────────────────────────────────────────────────────────
function shellScreens(_files, _simDir, _sim, ctx) {
  const pending = needsParser(ctx);
  if (pending) return pending;
  const shell = screenConstructions(ctx.index, "src/main.ts");
  if (!shell) return gap("src/main.ts", "could not find the screens passed to new Sim(…)", "no-screens");
  const missing = { keyboardHelp: [], screenSummary: [], optionize: [] };
  for (const c of shell.constructions) {
    if (c.kind === "dynamic") continue;
    const label = describeScreen(c);
    if (!providesOption(ctx.index, c, "createKeyboardHelpNode")) missing.keyboardHelp.push(label);
    const view = screenViewText(ctx.index, c);
    const def = screenDefinitionText(ctx.index, c);
    if (
      !/\b(?:screenSummaryContent|createScreenSummaryContent|setScreenSummaryContent)\b/.test(view + def) &&
      !c.props.has("screenSummaryContent")
    ) {
      missing.screenSummary.push(label);
    }
    if (!/\boptionize\b|\bcombineOptions\b/.test(def)) missing.optionize.push(label);
  }
  const parts = [];
  if (missing.keyboardHelp.length) parts.push(`no createKeyboardHelpNode: ${missing.keyboardHelp.join(", ")}`);
  if (missing.screenSummary.length) parts.push(`no screen summary: ${missing.screenSummary.join(", ")}`);
  if (missing.optionize.length) parts.push(`no optionize: ${missing.optionize.join(", ")}`);
  return parts.length ? gap("src/main.ts", parts.join("; "), parts[0]) : OK;
}

// ── catalog-screens ───────────────────────────────────────────────────────────
function catalogScreens(_files, _simDir, _sim, ctx) {
  if (!ctx.entry) return null;
  const pending = needsParser(ctx);
  if (pending) return pending;
  const shell = screenConstructions(ctx.index, "src/main.ts");
  if (!shell) return gap("src/main.ts", "could not find the screens passed to new Sim(…)", "no-screens");
  // A spread or mapped list (RootFinding builds its screens from a table) can't be counted statically.
  if (shell.constructions.some((c) => c.kind === "dynamic")) return null;
  const catalog = (ctx.entry.screens ?? []).map((s) => screenKey(s.id));
  const keys = shell.constructions.map((c) => screenNameKey(c));
  if (keys.some((k) => k === null)) {
    return keys.length === catalog.length
      ? OK
      : gap("src/main.ts", `main.ts builds ${keys.length} screen(s), catalog lists ${catalog.length}`, "count");
  }
  const normalized = keys.map(screenKey);
  // Single-screen sims keep the template's `sim` screen-name key.
  if (normalized.length === 1 && catalog.length === 1 && normalized[0] === "sim") return OK;
  const extra = normalized.filter((k) => !catalog.includes(k));
  const absent = catalog.filter((k) => !normalized.includes(k));
  if (!extra.length && !absent.length) return OK;
  const parts = [];
  if (extra.length) parts.push(`in main.ts, not the catalog: ${extra.join(", ")}`);
  if (absent.length) parts.push(`in the catalog, not main.ts: ${absent.join(", ")}`);
  return gap("src/main.ts", `screens differ from catalog screens[].id — ${parts.join("; ")}`, parts.join("; "));
}

// ── sim-config ────────────────────────────────────────────────────────────────
function simConfig(_files, simDir, _sim, ctx) {
  const cfg = readJson(simDir, "sim.config.json");
  if (cfg === null) return null;
  if (cfg === undefined) return gap("sim.config.json", "not valid JSON", "invalid-json");
  const problems = [];
  if (ctx.entry?.displayName && cfg.title !== ctx.entry.displayName) {
    problems.push(`title "${cfg.title}" ≠ catalog displayName "${ctx.entry.displayName}"`);
  }
  if (typeof cfg.shortName === "string" && cfg.shortName.length > 12)
    problems.push(`shortName "${cfg.shortName}" is longer than 12 characters`);
  const approved = (key) =>
    ctx.carveTokens.has(key) || ctx.carveTokens.has(`sim.config.json:${key}`) || ctx.carveTokens.has("sim.config.json");
  for (const key of ["connectSrc", "allowPermissions"]) {
    if (Array.isArray(cfg[key]) && cfg[key].length && !approved(key))
      problems.push(`${key} is non-empty without a carve-out`);
  }
  return problems.length ? gap("sim.config.json", problems.join("; "), problems[0]) : OK;
}

// ── docs-readme ───────────────────────────────────────────────────────────────
export const LIFECYCLE_SCRIPTS = new Set([
  "prepare",
  "preinstall",
  "install",
  "postinstall",
  "prepublishOnly",
  "prepack",
  "postpack",
]);

export function readmeScriptNames(scripts) {
  const names = new Set();
  for (const line of String(scripts ?? "").split("\n")) {
    if (!/^\s*\|/.test(line)) continue;
    const firstCell = line.split("|")[1] ?? "";
    for (const m of firstCell.matchAll(/`npm (?:run )?([\w:.-]+)[^`]*`/g))
      names.add(m[1] === "start" || m[1] === "test" ? m[1] : m[1]);
  }
  return names;
}

export function licenseAgrees(text, license) {
  if (!license) return true;
  if (/^AGPL/i.test(license)) {
    if (!/Affero|AGPL/i.test(text)) return false;
    return /-or-later$/i.test(license) ? /or later|\bor-later\b|\+/i.test(text) : true;
  }
  if (/^GPL/i.test(license)) return /General Public License|GPL/i.test(text);
  return new RegExp(license.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&"), "i").test(text);
}

/** Where an active public sim runs, without the scheme: `openlyceum.github.io/<Sim>`. */
export const demoHost = (entry, sim) =>
  (entry.deployedUrl ?? `openlyceum.github.io/${sim}`).replace(/^https?:\/\//, "").replace(/\/$/, "");

function docsReadme(_files, simDir, sim, ctx) {
  const readme = read(simDir, "README.md");
  if (readme === null) return gap("README.md", "missing", "missing");
  const pkg = readJson(simDir, "package.json") ?? {};
  const problems = [];
  const h1 = readme.match(/^# (.+)$/m)?.[1].trim();
  if (ctx.entry?.displayName && h1 !== ctx.entry.displayName)
    problems.push(`H1 "${h1 ?? ""}" ≠ catalog displayName "${ctx.entry.displayName}"`);
  const rows = readmeScriptNames(section(readme, "Scripts"));
  const defined = Object.keys(pkg.scripts ?? {}).filter((s) => !LIFECYCLE_SCRIPTS.has(s));
  const undocumented = defined.filter((s) => !rows.has(s));
  const stale = [...rows].filter((s) => !(s in (pkg.scripts ?? {})) && s !== "install" && s !== "ci");
  if (undocumented.length) problems.push(`Scripts table lacks: ${undocumented.join(", ")}`);
  if (stale.length) problems.push(`Scripts table lists missing scripts: ${stale.join(", ")}`);
  if (!licenseAgrees(section(readme, "License") ?? "", pkg.license))
    problems.push(`License section disagrees with package.json "${pkg.license}"`);
  if (ctx.entry?.status === "active" && !ctx.entry.private) {
    const url = demoHost(ctx.entry, sim);
    if (!readme.toLowerCase().includes(url.toLowerCase())) problems.push(`no live-demo link (${url})`);
  }
  if (!/\bNode(?:\.js)?\s*(?:v|version\s*)?(?:>=\s*)?26\b/i.test(section(readme, "Quick Start") ?? ""))
    problems.push("Quick Start does not name Node 26");
  return problems.length ? gap("README.md", problems.join("; "), problems[0]) : OK;
}

// ── docs-agents ───────────────────────────────────────────────────────────────
const AGENTS_CORE = ["Project", "Key files", "Accessibility", "Compliance carve-outs", "Testing"];
const AGENTS_STUBS = {
  Testing: /Add sim-specific unit tests under `tests\/` as physics and UI logic land/,
  Accessibility: /Document any intentional deviations under Compliance carve-outs\.?\s*$/,
};

function docsAgents(_files, simDir) {
  const agents = read(simDir, "AGENTS.md");
  if (agents === null) return gap("AGENTS.md", "missing", "missing");
  const headings = [...agents.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1]);
  const problems = [];
  const absent = AGENTS_CORE.filter((h) => !headings.includes(h));
  if (absent.length) problems.push(`missing core sections: ${absent.join(", ")}`);
  const order = headings.filter((h) => AGENTS_CORE.includes(h));
  const expected = AGENTS_CORE.filter((h) => order.includes(h));
  if (order.join("|") !== expected.join("|")) problems.push(`core sections out of order (${order.join(" → ")})`);
  for (const [heading, stub] of Object.entries(AGENTS_STUBS)) {
    const body = section(agents, heading);
    if (body && stub.test(body.trim()) && body.trim().split(/\s+/).length < 60)
      problems.push(`${heading} is the boilerplate stub`);
  }
  return problems.length ? gap("AGENTS.md", problems.join("; "), problems[0]) : OK;
}

// ── docs-credits ──────────────────────────────────────────────────────────────
function docsCredits(_files, simDir, _sim, ctx) {
  const credits = read(simDir, "CREDITS.md");
  if (credits === null) return gap("CREDITS.md", "missing", "missing");
  const problems = [];
  if (/^# .*SceneryStackTemplate/m.test(credits)) problems.push("H1 still names SceneryStackTemplate");
  if (/Reusable[^\n]*template/i.test(credits)) problems.push('still says "Reusable … template"');
  const up = ctx.entry?.upstream;
  if (ctx.entry?.lineage && ctx.entry.lineage !== "original" && up) {
    const host = up.url ? up.url.replace(/^https?:\/\//, "").split("/")[0] : null;
    const names = [up.org, up.name, host].filter(Boolean).map((s) => s.toLowerCase());
    if (!names.some((n) => credits.toLowerCase().includes(n)))
      problems.push(`no upstream credit for ${ctx.entry.lineage} lineage (${up.org ?? up.url})`);
  }
  return problems.length ? gap("CREDITS.md", problems.join("; "), problems[0]) : OK;
}

// ── test-floor ────────────────────────────────────────────────────────────────
const TEMPLATE_TESTS = /(^|\/)(memory-leak|TimeModel|setup)\.test\.ts$|\/soak\/|\/helpers\//;

function testFloor(_files, simDir, _sim, ctx) {
  const problems = [];
  const unit = walkFiles(join(simDir, "tests"), /\.test\.ts$/)
    .map((p) => relative(simDir, p).split("\\").join("/"))
    .filter((rel) => !TEMPLATE_TESTS.test(rel));
  const executable = unit.filter((rel) => {
    const code = read(simDir, rel) ?? "";
    return /\b(?:it|test)(?:\.each\([^)]*\))?\s*\(/.test(code) && /from\s+["'][^"']*\/model\/[^"']+["']/.test(code);
  });
  if (executable.length === 0) problems.push("no executable unit test importing a local model/ module");
  const browserSpecs = walkFiles(join(simDir, "tests/browser"), /\.spec\.ts$/);
  const pkg = readJson(simDir, "package.json") ?? {};
  if (browserSpecs.length && !pkg.scripts?.["test:browser"])
    problems.push("tests/browser/*.spec.ts without a test:browser script");
  if (
    browserSpecs.length &&
    !browserSpecs.some((p) => /\btest(?:\.describe)?\s*\(/.test(read(simDir, relative(simDir, p)) ?? ""))
  ) {
    problems.push("tests/browser has no runnable Playwright test");
  }
  if (ctx.index) {
    const main = screenConstructions(ctx.index, "src/main.ts");
    const soakRaw = read(simDir, "tests/soak/headless.soak.ts");
    if (main && soakRaw !== null && !main.constructions.some((c) => c.kind === "dynamic")) {
      const soakIndex = new ctx.index.constructor(ctx.index.parser, [{ rel: "soak.ts", raw: soakRaw }]);
      const soak = screenConstructions(soakIndex, "soak.ts");
      const names = (s) =>
        s.constructions
          .map((c) => c.name ?? "?")
          .sort()
          .join(",");
      if (!soak) problems.push("headless soak builds no screens list");
      else if (names(soak) !== names(main))
        problems.push(`headless soak screens (${names(soak)}) ≠ main.ts screens (${names(main)})`);
    }
  } else if (problems.length === 0) {
    return needsParser(ctx);
  }
  return problems.length ? gap("tests/", problems.join("; "), problems[0]) : OK;
}

export const SHAPED_PROBES = [
  { id: "shell-main", level: "warn", skill: "scenerystack-sim-shell", run: shellMain },
  { id: "shell-init", level: "warn", skill: "scenerystack-sim-shell", run: shellInit },
  { id: "shell-i18n", level: "warn", skill: "scenerystack-i18n", run: shellI18n },
  { id: "shell-preferences", level: "warn", skill: "scenerystack-preferences", run: shellPreferences },
  { id: "shell-screens", level: "warn", skill: "scenerystack-screen-view", run: shellScreens },
  { id: "catalog-screens", level: "warn", skill: "catalog", run: catalogScreens },
  { id: "sim-config", level: "warn", skill: "catalog", run: simConfig },
  { id: "docs-readme", level: "warn", skill: "docs", run: docsReadme },
  { id: "docs-agents", level: "warn", skill: "docs", run: docsAgents },
  { id: "docs-credits", level: "warn", skill: "docs", run: docsCredits },
  { id: "test-floor", level: "warn", skill: "testing", run: testFloor },
];
