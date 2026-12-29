#!/usr/bin/env node
/**
 * check-skill-conformance.mjs
 *
 * Automated form of the skill-conformance probe sheet that used to live (by hand) in the
 * superproject's review-log.md (removed 2026-12-21). Each probe is a grep-level check distilled from a
 * Baton/skills/<skill>/SKILL.md. Probes that the compliance audit, Biome plugins or
 * dependency-cruiser already enforce are not repeated here (memory-leak tests,
 * preferences, StringManager/locales, toFixed/Math.random/hardcoded Text/inline colors,
 * model→view imports).
 *
 * Use level "fail" only for probes that identify a specific required convention
 * and can reliably distinguish violations from valid alternatives. Keep heuristic
 * probes at "warn" even when the fleet has zero gaps. A "fail" gap exits 1;
 * --strict also fails on "warn" gaps.
 *
 * A sim approves a deviation with a bullet under its AGENTS.md "## Compliance carve-outs":
 *   - `skill:drag-listener`: the caliper's arrow keys are already owned by the jaw slider
 *
 * Usage:
 *   node scripts/check-skill-conformance.mjs <Sim> [<Sim> …]
 *   node scripts/check-skill-conformance.mjs --all              # every local SceneryStack sim in the catalog
 *   node scripts/check-skill-conformance.mjs --dir <path> [--name <Repo>]
 *   --unused-strings also warns about unreferenced English keys (see doc/skill-conformance.md)
 *   options: --json, --summary (per-probe fleet counts), --strict (also fail on "warn" probes)
 *
 * Exit status: 1 when an unapproved gap exists in a "fail" probe (or any probe with --strict),
 * 0 otherwise; 2 on usage errors.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readCarveOuts } from "./lib/carve-outs.mjs";
import { finding } from "./lib/findings.mjs";
import { SHAPED_PROBES } from "./lib/shaped-probes.mjs";
import { ShellIndex, typescript } from "./lib/ts-shell.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const batonRoot = resolve(here, "..");
const workspace = resolve(process.env.FLEET_WORKSPACE || process.env.OPENPHYSICS_WORKSPACE || join(batonRoot, ".."));
const catalogPath = process.env.FLEET_CATALOG || join(batonRoot, "structure", "repos.json");

// ── args ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
let all = false;
let json = false;
let summary = false;
let strict = false;
let unusedStrings = false;
let dirOverride = null;
let nameOverride = null;
const sims = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--all") all = true;
  else if (a === "--json") json = true;
  else if (a === "--summary") summary = true;
  else if (a === "--unused-strings") unusedStrings = true;
  else if (a === "--strict") strict = true;
  else if (a === "--dir") dirOverride = resolve(args[++i] ?? "");
  else if (a === "--name") nameOverride = args[++i];
  else if (a.startsWith("--")) {
    console.error(`unknown option ${a}`);
    process.exit(2);
  } else sims.push(a);
}
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
if (all) {
  for (const r of catalog.repos) {
    if (r.isSimulation && r.framework === "SceneryStack" && existsSync(join(workspace, r.name, "src")))
      sims.push(r.name);
  }
}
if (dirOverride) sims.push(nameOverride ?? basename(dirOverride));
if (sims.length === 0) {
  console.error(
    "usage: check-skill-conformance.mjs [--json] [--summary] [--strict] [--unused-strings] (--all | --dir <path> | <Sim> …)",
  );
  process.exit(2);
}

// ── helpers ───────────────────────────────────────────────────────────────────
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "generated") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.ts$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

/** Source with comments blanked, so a pattern quoted in a doc comment is not a hit. */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

function carveOuts(simDir) {
  let text = "";
  try {
    text = readFileSync(join(simDir, "AGENTS.md"), "utf8");
  } catch {
    return new Set();
  }
  const approved = new Set();
  const re = /^## Compliance carve-outs?\s*$([\s\S]*?)(?=^## |(?![\s\S]))/gm;
  for (const m of text.matchAll(re)) {
    for (const t of m[1].matchAll(/^\s*[-*] +`skill:([a-z-]+)`/gm)) approved.add(t[1]);
  }
  return approved;
}

// ── probes ────────────────────────────────────────────────────────────────────
// Each probe gets the sim's source files ({ rel, code }) and returns:
//   null            — not applicable (feature absent)
//   { ok: true }    — follows the skill
//   { ok: false, path, detail } — gap (one representative path)
const firstHit = (files, re, filter = (_rel) => true) => files.find((f) => filter(f.rel) && re.test(f.code));
const anyHit = (files, re, filter) => firstHit(files, re, filter) !== undefined;
const gap = (path, detail) => ({ ok: false, path, detail });
const OK = { ok: true };
const voicingOn = (files) =>
  /\bsupportsVoicing\s*:\s*true\b/.test(files.find((f) => f.rel === "src/init.ts")?.code ?? "");
const VOICING_API =
  /\bVoicing\s*\(|\bVoicingNode\b|\bVoicingText\b|\bVoicingRichText\b|\bReadingBlock\s*\(|\bvoicingSpeak\w*\s*\(|\bvoicingUtteranceQueue\b|\bvoicing(?:Name|Object|Context|Hint)Response\b/;
const isModel = (rel) => /(^|\/)model\//.test(rel);
const isView = (rel) => /(^|\/)view\//.test(rel) || /View\.ts$|Node\.ts$/.test(rel);

// ── conditional code in shared views (keyboard-help-sections) ────────────────
const PAIRS = { "(": ")", "[": "]", "{": "}" };

/** Index of the bracket that closes the one at `open`, skipping strings (comments are already stripped). */
function closeOf(code, open) {
  const stack = [];
  for (let i = open; i < code.length; i++) {
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      for (i++; i < code.length && code[i] !== ch; i++) if (code[i] === "\\") i++;
    } else if (PAIRS[ch]) stack.push(PAIRS[ch]);
    else if (ch === ")" || ch === "]" || ch === "}") {
      stack.pop();
      if (stack.length === 0) return i;
    }
  }
  return code.length - 1;
}

const blank = (s) => s.replace(/[^\n]/g, " ");

/**
 * Blank out code that only runs on some branches: `if` / `else` bodies and bracketed or
 * `new X(…)` ternary arms. A view shared by several screens often builds a control for one
 * of them only (`if (drive) { new TimeControlNode(…) }`, `...(isLab ? [comboBox(…)] : [])`).
 */
export function stripConditional(code) {
  let out = code;
  const cut = (from, to) => {
    out = out.slice(0, from) + blank(out.slice(from, to + 1)) + out.slice(to + 1);
  };
  // Blank the statement or block that starts at `i` (after an if condition or an else).
  const body = (i) => {
    while (/\s/.test(out[i] ?? "")) i++;
    if (out[i] === "{") {
      const end = closeOf(out, i);
      cut(i + 1, end - 1);
      return end + 1;
    }
    const semi = out.indexOf(";", i);
    const end = semi === -1 ? out.length - 1 : semi;
    cut(i, end);
    return end + 1;
  };
  for (const m of [...code.matchAll(/\bif\s*\(/g)]) {
    if (out.slice(m.index, m.index + 2) !== "if") continue; // already blanked
    let i = body(closeOf(out, m.index + m[0].length - 1) + 1);
    for (;;) {
      const rest = /^\s*else\b\s*/.exec(out.slice(i));
      if (!rest) break;
      i += rest[0].length;
      if (out.startsWith("if", i) && /\W/.test(out[i + 2] ?? " ")) i = body(closeOf(out, out.indexOf("(", i)) + 1);
      else i = body(i);
    }
  }
  // Ternary arms: `cond ? [ … ] : [ … ]`, `cond ? new X(…) : …` (not `?.`, `??` or `x?: T`).
  const arm = (i) => {
    while (/\s/.test(out[i] ?? "")) i++;
    if (PAIRS[out[i]]) {
      const end = closeOf(out, i);
      cut(i, end);
      return end + 1;
    }
    const neu = /^new\s+[\w.]+\s*(?:<[^>]*>)?\s*\(/.exec(out.slice(i));
    if (neu) {
      const end = closeOf(out, i + neu[0].length - 1);
      cut(i, end);
      return end + 1;
    }
    return -1;
  };
  for (let q = out.indexOf("?"); q !== -1; q = out.indexOf("?", q + 1)) {
    if (out[q + 1] === "." || out[q + 1] === "?" || out[q - 1] === "?" || /^\?\s*:/.test(out.slice(q))) continue;
    const after = arm(q + 1);
    if (after === -1) continue;
    const colon = /^\s*:/.exec(out.slice(after));
    if (colon) arm(after + colon[0].length);
  }
  return out;
}

const HIDDEN_SLIDER = /\bsliderOptions\s*:\s*\{[^{}]*\bvisible\s*:\s*false\b/;

/**
 * Rename `new NumberControl(` calls whose slider is hidden (`sliderOptions: { visible: false }`,
 * inline or through a spread options constant) so they do not count as sliders: what is left
 * is a title, a readout and arrow buttons.
 */
export function sliderlessNumberControls(code) {
  const hidden = new Set();
  for (const m of code.matchAll(/\b(?:const|let)\s+(\w+)\s*(?::[^=]+)?=\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    if (HIDDEN_SLIDER.test(code.slice(open, closeOf(code, open) + 1))) hidden.add(m[1]);
  }
  let out = code;
  for (const m of [...code.matchAll(/\bnew\s+NumberControl\s*\(/g)].reverse()) {
    const open = m.index + m[0].length - 1;
    const args = code.slice(open, closeOf(code, open) + 1);
    const spreads = [...args.matchAll(/\.\.\.(\w+)/g)].map((s) => s[1]);
    if (HIDDEN_SLIDER.test(args) || spreads.some((name) => hidden.has(name))) {
      out = `${out.slice(0, m.index)}new SliderlessNumberControl(${out.slice(open + 1)}`;
    }
  }
  return out;
}

// ── import following for keyboard-help-sections ──────────────────────────────
const IMPORT_RE =
  /^\s*(?:import|export(?=\s*\{))\s+(?!type\s)([^;]*?)\s+from\s+["'](\.{1,2}\/[^"']+|@openlyceum\/[^"']+)\.js["']/gm;

/**
 * Where an import specifier points, as a rel path. A shared fleet package
 * (`@openlyceum/<pkg>/<path>.js`, e.g. Keystone's video-analysis engine) maps to the
 * TypeScript source it ships under node_modules/@openlyceum/<pkg>/src/.
 */
function importTarget(fromRel, spec) {
  const pkg = spec.match(/^@openlyceum\/([^/]+)\/(.+)$/);
  const rel = pkg ? `node_modules/@openlyceum/${pkg[1]}/src/${pkg[2]}.ts` : join(dirname(fromRel), `${spec}.ts`);
  return rel.split("\\").join("/");
}

/**
 * Load a shared-package source file on demand. Reads the sim's installed copy, or the
 * package's own checkout beside the sim (Keystone/ for @openlyceum/keystone) when the sim
 * has not run npm install. Returns undefined when neither exists.
 */
function packageFile(simDir, rel) {
  const m = rel.match(/^node_modules\/@openlyceum\/([^/]+)\/(src\/.+)$/);
  if (!m) return undefined;
  const repo = m[1].charAt(0).toUpperCase() + m[1].slice(1);
  for (const p of [join(simDir, rel), join(simDir, "..", repo, m[2])]) {
    if (existsSync(p)) {
      const raw = readFileSync(p, "utf8");
      return { rel, raw, code: stripComments(raw) };
    }
  }
  return undefined;
}

/** Each help file's code followed by the shared-package help class it extends, if any. */
function helpCodeWithBases(help, simDir) {
  return help.map((f) => {
    const bases = [];
    for (const m of f.code.matchAll(IMPORT_RE)) {
      if (!m[2].startsWith("@openlyceum/")) continue;
      const extended = importedNames(m[1]).filter(
        ({ local }) => /KeyboardHelp/.test(local) && new RegExp(`\\bextends\\s+${local}\\b`).test(f.code),
      );
      const base = extended.length ? packageFile(simDir, importTarget(f.rel, m[2])) : undefined;
      if (base) bases.push(base.code);
    }
    return [f.code, ...bases].join("\n");
  });
}

/** The names an import clause brings in: `{ a, b as c }`, a default, or `* as ns` ("*"). */
function importedNames(clause) {
  const out = [];
  const braces = clause.match(/\{([^}]*)\}/);
  if (braces) {
    for (const part of braces[1].split(",")) {
      const p = part.trim();
      if (!p || p.startsWith("type ")) continue;
      const [imported, local] = p.split(/\s+as\s+/);
      out.push({ imported, local: local ?? imported });
    }
  }
  const head = clause
    .replace(/\{[^}]*\}/, "")
    .replace(/,/g, " ")
    .trim();
  if (/^\*\s+as\s+(\w+)/.test(head)) out.push({ imported: "*", local: head.match(/^\*\s+as\s+(\w+)/)[1] });
  else if (/^\w+/.test(head)) out.push({ imported: "*", local: head.match(/^\w+/)[0] });
  return out;
}

/**
 * The part of a module that the wanted exports pull in: everything before the first export
 * (imports, module constants, private helpers) plus each wanted top-level export block.
 * "*" (a default or namespace import, or the screen itself) keeps the whole file.
 */
function usedCode(code, wanted) {
  if (!wanted || wanted.has("*")) return code;
  const starts = [
    ...code.matchAll(
      /^export\s+(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|const|let|class|type|interface)\s+(\w+)/gm,
    ),
  ];
  if (starts.length === 0) return code;
  const parts = [code.slice(0, starts[0].index)];
  // An exported class may call another exported helper in the same module.
  const pending = new Map(starts.map((m, i) => [m[1], code.slice(m.index, starts[i + 1]?.index ?? code.length)]));
  for (const name of wanted) {
    if (pending.has(name)) parts.push(pending.get(name));
    pending.delete(name);
  }
  for (const part of parts) {
    for (const name of part.match(/\w+/g) ?? []) {
      if (pending.has(name)) parts.push(pending.get(name));
      pending.delete(name);
    }
  }
  return parts.join("\n");
}

// Only count stock sections placed directly in a column. A constructor inside
// a ternary, conditional spread or if block need not appear on this screen.
function columnSections(code) {
  const sections = new Set();
  const tokens = /(?:\bsuper\s*\(|\bconst\s+\w+\s*=)\s*\[|\]\s*,\s*\[|\[|\]|\bnew\s+(\w+)KeyboardHelpSection\s*\(/g;
  const stack = [];
  for (const match of code.matchAll(tokens)) {
    const [token, name] = match;
    if (name) {
      if (!stack.at(-1) || !["[", ","].includes(code.slice(0, match.index).trimEnd().at(-1))) continue;
      const options = code.slice(match.index + token.length);
      if (!/^\s*\{[^}]*\bvisibleProperty\s*:/.test(options)) sections.add(name);
    } else if (token === "]") stack.pop();
    else if (!token.startsWith("]")) stack.push(token !== "[");
  }
  return sections;
}

function stringKeys(group, prefix = "") {
  return Object.entries(group).flatMap(([key, value]) =>
    typeof value === "string" ? [prefix + key] : stringKeys(value, `${prefix + key}.`),
  );
}

function unusedStringKeys(files, simDir, sim) {
  const path = "src/i18n/strings_en.json";
  if (!existsSync(join(simDir, path))) return null;
  const keys = stringKeys(JSON.parse(readFileSync(join(simDir, path), "utf8")));
  const allow = JSON.parse(readFileSync(join(batonRoot, "config/dynamic-string-keys.json"), "utf8"));
  const patterns = (allow[sim] ?? []).map(
    (glob) => new RegExp(`^${glob.split("*").map(RegExp.escape).join("[^.]*")}$`),
  );
  // Group getters hide the path. A matching leaf anywhere is evidence of
  // possible use, even for destructured properties or duplicate leaf names.
  const references = new Set();
  for (const { code } of files) {
    for (const [word] of code.matchAll(/[\w$]+StringProperty\b/g)) references.add(word);
    for (const [, key] of code.matchAll(/["'`]([\w$.-]+)["'`]/g)) references.add(key);
  }
  const dead = keys.filter((key) => {
    const leaf = key.split(".").at(-1);
    return (
      !references.has(`${leaf}StringProperty`) &&
      !references.has(key) &&
      !references.has(leaf) &&
      !patterns.some((pattern) => pattern.test(key))
    );
  });
  return dead.length ? gap(path, `${dead.length} possibly unused string keys — ${dead.join(", ")}`) : OK;
}

function balancedParenSlice(code, openParenIdx) {
  let depth = 0;
  let quote = null;
  for (let i = openParenIdx; i < code.length; i++) {
    const ch = code[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
    } else if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) return code.slice(openParenIdx + 1, i);
    }
  }
  return code.slice(openParenIdx + 1);
}

/** @type {Array<{ id: string, level: string, skill?: string, run: (...args: any[]) => any }>} */
const PROBES = [
  {
    id: "coding-conventions",
    level: "fail",
    skill: "scenerystack-coding-conventions",
    run(files) {
      const hit = firstHit(files, /^\s*(export\s+)?(declare\s+)?(const\s+)?(enum\s+\w+|namespace\s+\w+\s*\{)/m);
      return hit ? gap(hit.rel, "enum or namespace declaration") : OK;
    },
  },
  {
    id: "model-tmodel-import",
    level: "fail",
    skill: "scenerystack-model",
    run(files) {
      const hit = firstHit(files, /import[^;]*\bTModel\b[^;]*from\s+["']scenerystack\/sim["']/);
      return hit ? gap(hit.rel, "TModel imported from scenerystack/sim (use scenerystack/joist)") : OK;
    },
  },
  {
    id: "screen-view",
    level: "fail",
    skill: "scenerystack-screen-view",
    run(files) {
      if (!files.some((f) => f.rel === "src/main.ts")) return gap("src/main.ts", "missing");
      if (!files.some((f) => /Screen\.ts$/.test(f.rel))) return gap("src/", "no *Screen.ts");
      if (!files.some((f) => /ScreenView\.ts$/.test(f.rel))) return gap("src/", "no *ScreenView.ts");
      return OK;
    },
  },
  {
    id: "screen-name",
    level: "fail",
    skill: "scenerystack-screen-view",
    run(files) {
      const main = files.find((f) => f.rel === "src/main.ts");
      if (!main) return null;
      const calls = [...main.code.matchAll(/\bnew\s+(\w*Screen)\s*\(/g)];
      if (calls.length === 0) return null;

      // Track *Screen classes that supply a default `name` themselves (or via a parent *Screen).
      const parents = new Map();
      const selfNamed = new Set();
      for (const f of files) {
        if (!/Screen\.ts$/.test(f.rel)) continue;
        for (const m of f.code.matchAll(/\bclass\s+(\w+)\s+extends\s+(\w*Screen)\b/g)) {
          parents.set(m[1], m[2]);
          if (/\bname\s*:|[{,]\s*name\s*[,}]/.test(f.code)) selfNamed.add(m[1]);
        }
      }
      const hasDefaultName = (cls) => {
        const seen = new Set();
        for (let cur = cls; cur && !seen.has(cur); cur = parents.get(cur)) {
          if (selfNamed.has(cur)) return true;
          seen.add(cur);
        }
        return false;
      };

      for (const m of calls) {
        const cls = m[1];
        if (hasDefaultName(cls)) continue;
        const args = balancedParenSlice(main.code, main.code.indexOf("(", m.index));
        if (!/\bname\s*:|[{,]\s*name\s*[,}]/.test(args)) {
          return gap("src/main.ts", `${cls} constructed without a screen name (required even for single-screen sims)`);
        }
      }
      return OK;
    },
  },
  {
    id: "query-parameters",
    level: "fail",
    skill: "scenerystack-query-parameters",
    run(files) {
      const schema = files.find((f) => /^src\/preferences\/[^/]*QueryParameters\.ts$/.test(f.rel));
      if (!schema || !/QueryStringMachine/.test(schema.code)) {
        return gap(schema?.rel ?? "src/preferences/", "no QueryStringMachine schema");
      }
      const hand = firstHit(files, /\blocation\.search\b|\bnew URLSearchParams\b/);
      return hand ? gap(hand.rel, "hand-parsed query string (location.search / URLSearchParams)") : OK;
    },
  },
  {
    id: "keyboard-help-dialog",
    level: "warn",
    skill: "scenerystack-keyboard-help-dialog",
    run(files, simDir) {
      const help = files.filter((f) => /KeyboardHelpContent\.ts$/.test(f.rel));
      if (help.length === 0) return gap("src/", "no *KeyboardHelpContent.ts");
      // Anything beyond the template's BasicActionsKeyboardHelpSection counts as real content,
      // including sections a shared-package base class (Keystone) supplies.
      const real = helpCodeWithBases(help, simDir).some((code) =>
        /fromHotkeyData|\w*KeyboardHelpSection(Row)?\b/.test(code.replace(/BasicActionsKeyboardHelpSection/g, "")),
      );
      return real ? OK : gap(help[0].rel, "template stub only (BasicActionsKeyboardHelpSection)");
    },
  },
  {
    // Each screen's keyboard-help dialog must list a section for every control family the
    // screen actually builds. Per screen: follow relative imports from the *Screen.ts that
    // extends Screen; files named *KeyboardHelp* are the dialog, every other file is the
    // screen's controls. A section counts when the dialog's text names the family at all, so
    // custom sections (e.g. "ComboBox" in a sim-specific KeyboardHelpSection) also pass.
    id: "keyboard-help-sections",
    level: "warn",
    skill: "scenerystack-keyboard-help-dialog",
    run(files, simDir) {
      const byRel = new Map(files.map((f) => [f.rel, f]));
      // Shared-package sources join the map the first time an import reaches them.
      const known = (rel) => {
        if (!byRel.has(rel)) {
          const f = packageFile(simDir, rel);
          if (f) byRel.set(rel, f);
        }
        return byRel.has(rel);
      };
      const screens = files.filter((f) => /Screen\.ts$/.test(f.rel) && /\bextends\s+Screen\s*</.test(f.code));
      if (screens.length === 0) return null;
      // Follow named imports only: a shared factory module counts just for the helpers a
      // screen's code actually imports and calls, not for every control the module can build.
      const reachOf = (screen, codeOf) => {
        const wanted = new Map([[screen.rel, new Set(["*"])]]);
        const queue = [screen.rel];
        while (queue.length > 0) {
          const rel = queue.pop();
          if (!known(rel)) continue;
          const code = codeOf(rel);
          const body = usedCode(code, wanted.get(rel)).replace(IMPORT_RE, "");
          for (const m of code.matchAll(IMPORT_RE)) {
            const target = importTarget(rel, m[2]);
            if (!known(target)) continue;
            const requested = wanted.get(rel);
            const names = importedNames(m[1]).filter(({ local }) =>
              m[0].trimStart().startsWith("export")
                ? requested.has("*") || requested.has(local)
                : new RegExp(`\\b${local}\\b`).test(body),
            );
            if (names.length === 0) continue;
            const set = wanted.get(target) ?? new Set();
            const before = set.size;
            for (const { imported } of names) set.add(imported);
            wanted.set(target, set);
            if (set.size !== before) queue.push(target);
          }
        }
        return [...wanted.keys()]
          .filter((rel) => byRel.has(rel))
          .map((rel) => ({ rel, code: usedCode(codeOf(rel), wanted.get(rel)) }));
      };
      const full = new Map(screens.map((s) => [s.rel, reachOf(s, (rel) => byRel.get(rel).code)]));
      // A view reached from several screens may build a control for only some of them. Code
      // under an if/else or a ternary arm there is optional per screen: at least one of the
      // screens that reach it must list the family, not every one.
      const reachCount = new Map();
      for (const reach of full.values())
        for (const { rel } of reach) reachCount.set(rel, (reachCount.get(rel) ?? 0) + 1);
      const stripped = new Map();
      const unconditional = (rel) => {
        if ((reachCount.get(rel) ?? 0) < 2 || /KeyboardHelp/.test(rel)) return byRel.get(rel).code;
        if (!stripped.has(rel)) stripped.set(rel, stripConditional(byRel.get(rel).code));
        return stripped.get(rel);
      };
      /** @type {Array<[string, RegExp, RegExp, string]>} */
      const families = [
        ["ComboBox", /\bnew\s+\w*ComboBox\s*[(<]|\bextends\s+ComboBox\b/, /ComboBox/, "ComboBox"],
        ["NumberSpinner", /\bnew\s+NumberSpinner\s*\(|\bextends\s+NumberSpinner\b/, /Spinner/, "SpinnerControls"],
        [
          "TimeControlNode",
          /\bnew\s+(TimeControlNode|PlayPauseStepButtonGroup)\s*\(|\bextends\s+TimeControlNode\b/,
          /TimeControl/,
          "TimeControls",
        ],
        [
          "slider",
          /\bnew\s+(HSlider|VSlider|Slider|NumberControl)\s*\(|\bextends\s+(HSlider|VSlider|Slider|NumberControl)\b/,
          /Slider/,
          "SliderControls",
        ],
      ];
      const optional = new Map(); // family → { screens: labels lacking it, listed: some dialog lists it }
      const missing = [];
      const extra = [];
      let firstPath;
      for (const screen of screens) {
        const reach = full.get(screen.rel);
        const help = reach.filter((f) => /KeyboardHelp/.test(f.rel));
        if (help.length === 0) continue; // keyboard-help-dialog reports a missing dialog
        const helpText = help.map((f) => f.code).join("\n");
        const controlsOf = (list) =>
          list
            .filter((f) => !/KeyboardHelp/.test(f.rel))
            .map((f) => f.code)
            .join("\n");
        const controls = sliderlessNumberControls(controlsOf(reach));
        const required = sliderlessNumberControls(controlsOf(reachOf(screen, unconditional)));
        const label = basename(screen.rel, ".ts");
        const lacking = families
          .filter(([, uses, listed]) => uses.test(required) && !listed.test(helpText))
          .map(([name]) => name);
        for (const [name, uses, listed] of families) {
          if (!uses.test(controls) || uses.test(required)) continue;
          const entry = optional.get(name) ?? { screens: [], listed: false };
          if (listed.test(helpText)) entry.listed = true;
          else entry.screens.push(label);
          optional.set(name, entry);
          if (!entry.listed) firstPath ??= screen.rel;
        }
        if (!/BasicActionsKeyboardHelpSection/.test(helpText)) lacking.push("BasicActions");
        const sections = columnSections(helpText);
        // A shared navigation control or standalone play button can justify a
        // section without requiring one in every dialog.
        const possible = `${controls}\n${byRel.get("src/main.ts")?.code ?? ""}`;
        const surplus = families
          .filter(
            ([, uses, , section]) =>
              sections.has(section) &&
              !uses.test(possible) &&
              !(section === "SpinnerControls" && /\bnew\s+NumberPicker\b/.test(possible)) &&
              !(section === "SliderControls" && /\bAccessibleSlider\s*\(/.test(possible)) &&
              !(section === "TimeControls" && /\bnew\s+PlayPauseButton\b/.test(possible)),
          )
          .map(([name]) => name);
        if (lacking.length || surplus.length) firstPath ??= screen.rel;
        if (lacking.length) missing.push(`${label}: ${lacking.join(", ")}`);
        if (surplus.length) extra.push(`${label}: ${surplus.join(", ")}`);
      }
      for (const [name, { screens: labels, listed }] of optional) {
        if (!listed)
          missing.push(
            `${labels.join(", ")}: ${name} (built conditionally in a shared view; no screen's dialog lists it)`,
          );
      }
      const messages = [];
      if (missing.length)
        messages.push(`help dialog lacks sections for controls the screen builds — ${missing.join("; ")}`);
      if (extra.length) messages.push(`help dialog lists sections without matching controls — ${extra.join("; ")}`);
      return messages.length ? gap(firstPath, messages.join("; ")) : OK;
    },
  },
  {
    id: "accessible-context-response",
    level: "warn",
    skill: "scenerystack-accessibility",
    run(files) {
      // Every sim should announce at least one context response for its main interaction
      // (imperative addAccessible[Context]Response, declarative accessibleContextResponse*,
      // or slider pdomCreateContextResponseAlert). Ratchet to "fail" once the fleet passes.
      return anyHit(
        files,
        /\b(?:addAccessible(?:Context)?Response|accessibleContextResponse\w*|pdomCreateContextResponseAlert)\b/,
      )
        ? OK
        : gap(
            "src/",
            "no accessible context response (addAccessibleContextResponse / addAccessibleResponse / accessibleContextResponse* / pdomCreateContextResponseAlert)",
          );
    },
  },
  {
    id: "accessible-help-text",
    level: "warn",
    skill: "scenerystack-accessibility",
    run(files) {
      // Non-obvious controls should carry accessibleHelpText explaining what they do or
      // how to interact with them. Ratchet to "fail" once the fleet passes.
      return anyHit(files, /\b(?:accessibleHelpText(?!Behavior\b)\w*|setAccessibleHelpText)\b/)
        ? OK
        : gap("src/", "no accessibleHelpText set on any control");
    },
  },
  {
    id: "optionize",
    level: "warn",
    skill: "scenerystack-optionize",
    run(files) {
      return anyHit(files, /\boptionize\b|\bcombineOptions\b/) ? OK : gap("src/", "no optionize/combineOptions call");
    },
  },
  {
    id: "layout",
    level: "warn",
    skill: "scenerystack-layout",
    run(files) {
      return anyHit(files, /\blayoutBounds\b|\bnew [VH]Box\b|\bAlignBox\b|\bGridBox\b/, isView)
        ? OK
        : gap("src/", "no layoutBounds / VBox / HBox in any view");
    },
  },
  {
    id: "ui-controls",
    level: "warn",
    skill: "scenerystack-ui-controls",
    run(files) {
      return anyHit(files, /from\s+["']scenerystack\/sun["']/) ? OK : gap("src/", "no scenerystack/sun import");
    },
  },
  {
    id: "model-view-transform",
    level: "fail",
    skill: "scenerystack-model-view-transform",
    run(files) {
      if (!anyHit(files, /\bModelViewTransform2\b/)) return null;
      const hit = firstHit(files, /\bModelViewTransform2\b/, isModel);
      return hit ? gap(hit.rel, "ModelViewTransform2 used inside model/") : OK;
    },
  },
  {
    id: "step-back-name",
    level: "warn",
    skill: "scenerystack-ui-controls",
    run(files) {
      // SceneryStack gives both step buttons the name "Step Forward".
      const users = files.filter((f) =>
        /\bincludeStepBackwardButton\s*:(?!\s*false\b)|\bnew StepBackwardButton\b/.test(f.code),
      );
      if (users.length === 0) return null;
      const bare = users.find((f) =>
        [...f.code.matchAll(/\bstepBackwardButtonOptions\s*:\s*\{|\bnew StepBackwardButton\s*\(/g)].every((m) => {
          const open = m.index + m[0].length - 1;
          return !/\b(accessibleName|innerContent)\b/.test(f.code.slice(open, closeOf(f.code, open)));
        }),
      );
      return bare ? gap(bare.rel, 'step-back button without its own accessibleName (announced as "Step Forward")') : OK;
    },
  },
  {
    id: "slider-shift-step",
    level: "warn",
    skill: "scenerystack-ui-controls",
    run(files) {
      const sliders = files.flatMap((f) =>
        [...f.code.matchAll(/\bnew [HV]?Slider\s*\(/g)].map((m) => {
          const open = m.index + m[0].length - 1;
          return { rel: f.rel, args: f.code.slice(open, closeOf(f.code, open)) };
        }),
      );
      const stepped = sliders.filter((s) => /\bkeyboardStep\b/.test(s.args));
      if (stepped.length === 0) return null;
      const bare = stepped.find((s) => !/\bshiftKeyboardStep\b/.test(s.args));
      return bare ? gap(bare.rel, "keyboardStep without shiftKeyboardStep (Shift+arrow falls back to range/100)") : OK;
    },
  },
  {
    id: "drag-listener",
    level: "warn",
    skill: "scenerystack-drag-listener",
    run(files) {
      // Per file, as the skill reads: a plain DragListener is right when something else
      // already owns the keys (a KeyboardListener / HotkeyData, an AccessibleSlider), and the
      // file says so in a "pointer-only" comment naming the keyboard path.
      const drags = files.filter((f) => /\bnew DragListener\b/.test(f.code));
      if (drags.length === 0) return null;
      const keyboard =
        /\b(KeyboardDragListener|RichDragListener|SoundRichDragListener|KeyboardListener|AccessibleSlider|AccessibleValueHandler)\b/;
      const bare = drags.find((f) => !keyboard.test(f.code) && !/pointer-only/i.test(f.raw));
      return bare
        ? gap(
            bare.rel,
            "DragListener with no keyboard listener in the file and no 'pointer-only' comment naming the keyboard path",
          )
        : OK;
    },
  },
  {
    id: "custom-drawing",
    level: "warn",
    skill: "scenerystack-custom-drawing",
    run(files) {
      // Offscreen canvases (ImageData buffers, sprites, textures, GPU targets, pixel
      // readback) are fine when the result is painted through CanvasNode / Image / Pattern /
      // Sprites. The skill forbids a canvas *displayed* outside scenery.
      if (!anyHit(files, /\.getContext\(|\bHTMLCanvasElement\b|document\.createElement\(\s*["']canvas["']/))
        return null;
      const shown = firstHit(
        files,
        /\bnew DOM\(\s*[\w.]*[Cc]anvas\b|\.(appendChild|append|prepend)\(\s*[\w.]*[Cc]anvas\b/,
      );
      return shown
        ? gap(
            shown.rel,
            "canvas displayed through a DOM node or attached to the document (paint it through CanvasNode / Image)",
          )
        : OK;
    },
  },
  {
    id: "sound",
    level: "warn",
    skill: "scenerystack-sound",
    run(files) {
      const raw = firstHit(files, /\bnew (Audio|AudioContext|webkitAudioContext)\s*\(/);
      if (raw) return gap(raw.rel, "raw Web Audio API (use tambo soundManager)");
      if (!anyHit(files, /\bsoundManager\b/)) return null;
      const init = files.find((f) => f.rel === "src/init.ts");
      return init && /supportsSound\s*:\s*true/.test(init.code)
        ? OK
        : gap("src/init.ts", "soundManager used but init.ts does not set supportsSound: true");
    },
  },
  {
    // The queue skips responseCollector (the Preferences > Audio "Sim Voicing Options"
    // checkboxes) and the node's own voicing visibility.
    id: "voicing-raw-queue",
    level: "fail",
    skill: "scenerystack-voicing",
    run(files) {
      const hit = firstHit(files, /\bvoicingUtteranceQueue\b/);
      if (hit)
        return gap(
          hit.rel,
          "voicingUtteranceQueue used directly (speak through a Voicing node's voicingSpeak*Response)",
        );
      return voicingOn(files) ? OK : null;
    },
  },
  {
    id: "voicing-dead-code",
    level: "fail",
    skill: "scenerystack-voicing",
    run(files) {
      if (voicingOn(files)) return null;
      const hit = firstHit(files, VOICING_API);
      return hit ? gap(hit.rel, "Voicing API used but init.ts does not set supportsVoicing: true") : OK;
    },
  },
  {
    // Joist's VoicingPanelSection already offers the Object / Context / Hint toggles.
    id: "voicing-audio-preferences",
    level: "fail",
    skill: "scenerystack-voicing",
    run(files) {
      if (!voicingOn(files)) return null;
      const main = files.find((f) => f.rel === "src/main.ts");
      const at = main?.code.search(/\baudioOptions\s*:\s*\{/) ?? -1;
      if (at === -1) return OK;
      const open = main.code.indexOf("{", at);
      const block = main.code.slice(open, closeOf(main.code, open) + 1);
      return /\bcustomPreferences\b/.test(block)
        ? gap("src/main.ts", "audioOptions.customPreferences beside Voicing (use the built-in Sim Voicing Options)")
        : OK;
    },
  },
  {
    // Per file: a PDOM-only alert with no voicingSpeak* or voicing response beside it is silent in Voicing.
    id: "voicing-silent-alerts",
    level: "warn",
    skill: "scenerystack-voicing",
    run(files) {
      if (!voicingOn(files)) return null;
      const silent = files.find(
        (f) =>
          /\b(?:addAccessible(?:Context|Object|Help)?Response|pdomCreateContextResponseAlert)\b/.test(f.code) &&
          !/\bvoicingSpeak\w*\s*\(|\bvoicing(?:Object|Context)Response\b/.test(f.code),
      );
      return silent
        ? gap(
            silent.rel,
            "PDOM-only response (addAccessible*Response / pdomCreateContextResponseAlert) with no Voicing counterpart in the file",
          )
        : OK;
    },
  },
  {
    id: "voicing-unvoiced-focusable",
    level: "warn",
    skill: "scenerystack-voicing",
    run(files) {
      if (!voicingOn(files)) return null;
      const bare = files.find(
        (f) =>
          /\bfocusable\s*[:=]\s*true\b/.test(f.code) &&
          !/\bVoicing\s*\(|\bVoicingNode\b|\bReadingBlock\s*\(|\bVoicing\.BASIC_ACCESSIBLE_NAME_BEHAVIOR\b|\bvoicing(?:Name|Hint)Response\b/.test(
            f.code,
          ),
      );
      return bare ? gap(bare.rel, "focusable custom node that does not compose Voicing (silent on focus)") : OK;
    },
  },
];

// ── run ───────────────────────────────────────────────────────────────────────
PROBES.push(...SHAPED_PROBES);
if (unusedStrings) PROBES.push({ id: "unused-strings", level: "warn", run: unusedStringKeys });
using ts = typescript();
if (!ts)
  console.error(
    "check-skill-conformance: typescript is not installed in Baton (npm ci); parser-backed probes report unknown",
  );
const results = [];
for (const sim of sims) {
  const simDir = dirOverride && sim === (nameOverride ?? basename(dirOverride)) ? dirOverride : join(workspace, sim);
  if (!existsSync(join(simDir, "src"))) {
    results.push({ sim, error: "no src/ directory", probes: [] });
    continue;
  }
  const files = walk(join(simDir, "src")).map((p) => ({
    rel: relative(simDir, p).split("\\").join("/"),
    raw: readFileSync(p, "utf8"),
    code: stripComments(readFileSync(p, "utf8")),
  }));
  const approved = carveOuts(simDir);
  const ctx = {
    index: ts ? new ShellIndex(ts, files) : null,
    entry: catalog.repos.find((r) => r.name === sim),
    carveTokens: new Set(readCarveOuts(simDir).flatMap((b) => b.tokens)),
  };
  const probes = PROBES.map((probe) => {
    const r = probe.run(files, simDir, sim, ctx);
    const base = { id: probe.id, level: probe.level };
    if (r === null) return { ...base, status: "n/a" };
    if (r.unknown) return { ...base, status: "unknown", detail: r.detail };
    if (r.ok) return { ...base, status: "follow" };
    const ids = finding({
      source: "skill",
      probe: probe.id,
      sim,
      level: probe.level,
      token: r.token ?? r.path,
      path: r.path,
      detail: r.detail,
    });
    if (approved.has(probe.id))
      return { ...base, status: "carved-out", path: r.path, detail: r.detail, findingId: ids.id };
    return { ...base, status: "gap", path: r.path, detail: r.detail, findingId: ids.id };
  });
  results.push({ sim, source: "skill", probes });
}

const gaps = (r) => r.probes.filter((p) => p.status === "gap");
if (json) {
  console.log(JSON.stringify(results, null, 2));
} else if (summary) {
  console.log("| Probe | Level | follow | gap | carved-out | n/a | unknown |");
  console.log("|---|---|---:|---:|---:|---:|---:|");
  for (const probe of PROBES) {
    const count = (s) => results.filter((r) => r.probes.some((p) => p.id === probe.id && p.status === s)).length;
    console.log(
      `| ${probe.id} | ${probe.level} | ${count("follow")} | ${count("gap")} | ${count("carved-out")} | ${count("n/a")} | ${count("unknown")} |`,
    );
  }
} else {
  for (const r of results) {
    if (r.error) {
      console.log(`❌ ${r.sim}: ${r.error}`);
      continue;
    }
    const g = gaps(r);
    if (g.length === 0) {
      console.log(`✅ ${r.sim}`);
      continue;
    }
    console.log(`${g.some((p) => p.level === "fail") ? "❌" : "⚠️ "} ${r.sim} (${g.length})`);
    for (const p of g) console.log(`   ${p.level.padEnd(5)} ${p.id.padEnd(22)} ${p.path} — ${p.detail}`);
  }
}
const failing = results.some((r) => r.error || gaps(r).some((p) => strict || p.level === "fail"));
process.exitCode = failing ? 1 : 0;
