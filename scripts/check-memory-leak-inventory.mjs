#!/usr/bin/env node
/**
 * check-memory-leak-inventory.mjs
 *
 * Disposal inventory for one or more SceneryStack sims: every src/ class that defines
 * dispose() (a method in its own body, or inherited from a parent class in the same sim)
 * must be exercised by tests/memory-leak.test.ts or carved out as `memory-leak:<Class>`
 * under AGENTS.md "## Compliance carve-outs". *ScreenView / *Screen / *Sim / YourModel,
 * and any class descending from ScreenView, skip. Classes whose only cleanup is this.disposeEmitter.addListener / this.addDisposable
 * on an external base are listed in --json as disposeEmitterOnly, not flagged. A class whose
 * JSDoc says `@memoryLeakRequires webgpu|webgl|webaudio` needs a context happy-dom cannot
 * provide; it is listed in --json as requiresCapability, not flagged.
 *
 * Sources are parsed with Baton's pinned TypeScript (the TS 7.1 API, via lib/ts-shell.mjs;
 * CI supplies it through NODE_PATH). Members are read from the class's own body only, so a
 * neighbouring class's dispose() never leaks in and a dispose() late in a long class is
 * never missed. Without the parser the script exits 2 rather than guessing.
 *
 * The suite covers a class when, outside comments and strings, it
 *   - imports it as a value binding (`import type` alone does not count), or
 *   - names it as an identifier (`new Foo()`, `makeFoo(Foo)`, `ns.Foo`), or
 *   - names it in a describeDisposalLeaks case string (`name: "Foo"` / `name: "Foo (x)"`), or
 *   - declares it in a comment for factory probes that never name the class:
 *       // memory-leak-covers: GlassView, DetectorView (owned by DetectorPanel)
 *       // memory-leak-covers-subclasses: BaseElement (every element via createDefaultElement)
 *     (comma-separated; parenthesised notes are ignored; may span lines in one comment;
 *     the -subclasses form covers the named class and every same-sim descendant).
 * A class that only appears in an import path, a string or a prose comment is not covered.
 * An abstract class counts as covered when a concrete subclass in the sim is covered.
 *
 * Carve-outs naming a class that would not be flagged (covered, absent, skipped, or
 * without disposal) are reported as orphaned.
 *
 * Usage:
 *   node scripts/check-memory-leak-inventory.mjs [--json] <SimDir> [<SimDir> …]
 * Text output: "<Sim>: ok" or "<Sim>: A, B", plus "<Sim>: orphaned memory-leak carve-outs: X".
 * Exit status: 1 when any sim has an uncovered class (orphans do not fail), 2 on usage errors
 * or when the TypeScript parser is not installed.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { commentRanges, lineOf, parseSource, typescript, visit } from "./lib/ts-shell.mjs";

// ── Classes ──────────────────────────────────────────────────────────────────

/** Last identifier of an `extends` target: `a.b.Base<T>` → Base, `Mixin(Base)` → Mixin. */
function heritageName(ts, expr) {
  while (ts.isCallExpression(expr) || ts.isParenthesizedExpression(expr)) expr = expr.expression;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  if (ts.isIdentifier(expr)) return expr.text;
  return null;
}

const isThis = (ts, n) => n.kind === ts.SyntaxKind.ThisKeyword;

/** dispose() defined in the class's own body: a method with a body, or an initialized property. */
function ownDispose(ts, sf, cls) {
  for (const m of cls.members) {
    if (!m.name || !ts.isIdentifier(m.name) || m.name.text !== "dispose") continue;
    if ((ts.isMethodDeclaration(m) && m.body) || (ts.isPropertyDeclaration(m) && m.initializer)) {
      return { line: lineOf(sf, m.name.getStart(sf)) };
    }
  }
  return null;
}

/** this.disposeEmitter.addListener(...) / this.addDisposable(...) anywhere in the class body. */
function disposeEmitterCleanup(ts, sf, cls) {
  let found = null;
  visit(cls, (n) => {
    if (found || !ts.isPropertyAccessExpression(n)) return;
    if (n.name.text === "addDisposable" && isThis(ts, n.expression)) found = n.name;
    else if (
      n.name.text === "addListener" &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text === "disposeEmitter" &&
      isThis(ts, n.expression.expression)
    ) {
      found = n.expression.name;
    }
  });
  return found ? { line: lineOf(sf, found.getStart(sf)) } : null;
}

/** All named class declarations/expressions in one parsed file. */
export function parseClasses(ts, sf) {
  const classes = [];
  visit(sf, (n) => {
    if (!(ts.isClassDeclaration(n) || ts.isClassExpression(n)) || !n.name) return;
    const heritage = n.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword);
    const target = heritage?.types[0]?.expression;
    const own = ownDispose(ts, sf, n);
    const emitter = own ? null : disposeEmitterCleanup(ts, sf, n);
    classes.push({
      name: n.name.text,
      line: lineOf(sf, n.name.getStart(sf)),
      endLine: lineOf(sf, n.end),
      abstract: (n.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.AbstractKeyword),
      parent: target ? heritageName(ts, target) : null,
      disposeLine: own?.line ?? null,
      cleanupLine: emitter?.line ?? null,
    });
  });
  return classes;
}

// ── Suite coverage ───────────────────────────────────────────────────────────

const COVERS_RE = /memory-leak-covers(-subclasses)?\s*:/g;

/** Identifiers from one declaration: comma-separated, parenthesised notes dropped. */
function declaredNames(text) {
  let body = text;
  let prev;
  do {
    prev = body;
    body = body.replace(/\([^()]*\)/g, " ");
  } while (body !== prev);
  const names = [];
  for (const piece of body.split(",")) {
    const id = /^[\s*]*([A-Za-z_$][\w$]*)/.exec(piece);
    if (id) names.push(id[1]);
  }
  return names;
}

/** Names the leak suite exercises, per the rules in the header. */
export function suiteCoverage(ts, sf) {
  const declared = new Set();
  const declaredSubtrees = new Set();
  for (const { text } of commentRanges(ts, sf)) {
    const marks = [...text.matchAll(COVERS_RE)];
    marks.forEach((m, idx) => {
      const end = idx + 1 < marks.length ? marks[idx + 1].index : text.length;
      const names = declaredNames(text.slice(m.index + m[0].length, end));
      for (const name of names) (m[1] ? declaredSubtrees : declared).add(name);
    });
  }

  const valueImports = new Set();
  const typeImports = new Set();
  const identifiers = new Set();
  const caseNames = [];
  const walk = (n) => {
    if (ts.isImportDeclaration(n)) {
      const clause = n.importClause;
      if (!clause) return;
      const typeOnly = clause.isTypeOnly;
      if (clause.name) (typeOnly ? typeImports : valueImports).add(clause.name.text);
      const bindings = clause.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) (typeOnly ? typeImports : valueImports).add(bindings.name.text);
      else if (bindings) {
        for (const el of bindings.elements) (typeOnly || el.isTypeOnly ? typeImports : valueImports).add(el.name.text);
      }
      return;
    }
    if (ts.isIdentifier(n)) identifiers.add(n.text);
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && n.name.text === "name") {
      const init = n.initializer;
      if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) caseNames.push(init.text);
      else if (ts.isTemplateExpression(init)) caseNames.push(init.head.text);
    }
    n.forEachChild(walk);
  };
  walk(sf);
  return {
    declaredSubtrees,
    covers(name) {
      if (declared.has(name) || valueImports.has(name)) return true;
      if (identifiers.has(name) && !typeImports.has(name)) return true;
      const word = new RegExp(`(^|[^\\w$])${name.replace(/\$/g, "\\$")}([^\\w$]|$)`);
      return caseNames.some((s) => word.test(s));
    },
  };
}

// ── Carve-outs ───────────────────────────────────────────────────────────────

export function memoryLeakCarveOuts(agents) {
  const carved = new Map();
  const section = /^## Compliance carve-outs?\s*$([\s\S]*?)(?=^## |(?![\s\S]))/gm;
  for (const m of agents.matchAll(section)) {
    for (const bullet of m[1].split(/\n(?=\s*[-*] )/)) {
      const lead = /^\s*[-*] +`([^`\n]+)`/.exec(bullet);
      if (lead?.[1].startsWith("memory-leak:")) carved.set(lead[1].slice("memory-leak:".length).trim(), true);
    }
  }
  return [...carved.keys()];
}

// ── Runtime capabilities ─────────────────────────────────────────────────────

/** Contexts Vitest/happy-dom cannot provide; a class that needs one says so with a JSDoc tag. */
export const CAPABILITIES = ["webgpu", "webgl", "webaudio"];

/**
 * Classes whose JSDoc carries `@memoryLeakRequires <capability>`: they need a real GPU device,
 * WebGL context or Web Audio graph, so the happy-dom leak suite cannot build them. The tag must
 * sit in the doc comment directly above the class. Returns name → capability.
 */
export function requiredCapabilities(src) {
  const out = new Map();
  const re = /\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([\w$]+)/g;
  for (const m of src.matchAll(re)) {
    const tag = /@memoryLeakRequires\s+(\w+)/.exec(m[1]);
    if (tag && CAPABILITIES.includes(tag[1])) out.set(m[2], tag[1]);
  }
  return out;
}

// ── Inventory ────────────────────────────────────────────────────────────────

const skipped = (name) => /(ScreenView|Screen|Sim)$/.test(name) || name === "YourModel";

function walkTs(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walkTs(p, out);
    else if (entry.endsWith(".ts") && !entry.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

export function inventory(parser, simDir) {
  const ts = parser.ast;
  const sim = resolve(simDir);
  const suitePath = join(sim, "tests", "memory-leak.test.ts");
  if (!existsSync(suitePath)) return { sim: basename(sim), error: "no tests/memory-leak.test.ts" };
  const suite = suiteCoverage(ts, parseSource(parser, "memory-leak.test.ts", readFileSync(suitePath, "utf8")));
  const agentsPath = join(sim, "AGENTS.md");
  const carved = memoryLeakCarveOuts(existsSync(agentsPath) ? readFileSync(agentsPath, "utf8") : "");

  const classes = [];
  const requires = new Map();
  for (const file of walkTs(join(sim, "src")).sort()) {
    const src = readFileSync(file, "utf8");
    for (const c of parseClasses(ts, parseSource(parser, relative(sim, file), src))) {
      classes.push({ ...c, file: relative(sim, file) });
    }
    for (const [name, capability] of requiredCapabilities(src)) requires.set(name, capability);
  }
  const byName = new Map();
  for (const c of classes) {
    if (!byName.has(c.name)) byName.set(c.name, []);
    byName.get(c.name).push(c);
  }
  // Disposal: own dispose(), or one inherited from a same-sim parent. disposeEmitter /
  // addDisposable cleanup on top of an external base (Node, Panel) is reported, not flagged:
  // the convention inventories classes that define dispose().
  const memo = new Map();
  const disposal = (c, seen = new Set()) => {
    if (memo.has(c)) return memo.get(c);
    let why = null;
    if (c.disposeLine) why = `dispose() at ${c.file}:${c.disposeLine}`;
    else if (c.parent && !seen.has(c.parent)) {
      seen.add(c.parent);
      for (const p of byName.get(c.parent) ?? []) {
        if (disposal(p, seen)) {
          why = `inherits dispose() from ${p.name}`;
          break;
        }
      }
    }
    memo.set(c, why);
    return why;
  };
  const ancestors = (c) => {
    const out = [];
    const seen = new Set([c.name]);
    let parent = c.parent;
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      out.push(parent);
      parent = byName.get(parent)?.[0]?.parent ?? null;
    }
    return out;
  };
  const subclasses = (name, seen = new Set()) => {
    const out = [];
    for (const c of classes) {
      if (c.parent === name && !seen.has(c.name)) {
        seen.add(c.name);
        out.push(c.name, ...subclasses(c.name, seen));
      }
    }
    return out;
  };
  const covered = (c) =>
    suite.covers(c.name) ||
    suite.declaredSubtrees.has(c.name) ||
    ancestors(c).some((a) => suite.declaredSubtrees.has(a)) ||
    (c.abstract && subclasses(c.name).some((s) => suite.covers(s)));

  const flagged = new Map(); // name → reason, before carve-outs
  const cleanupOnly = new Set();
  for (const c of classes) {
    // A ScreenView subclass lives for the life of the sim whatever its name (a shared base
    // such as OpticsLab's RayTracingCommonView), so it is skipped like *ScreenView.
    if (skipped(c.name) || ancestors(c).includes("ScreenView")) continue;
    const why = disposal(c);
    if (!why) {
      if (c.cleanupLine && !covered(c)) cleanupOnly.add(c.name);
      continue;
    }
    if (covered(c)) continue;
    if (requires.has(c.name)) continue;
    if (!flagged.has(c.name)) flagged.set(c.name, why);
  }
  const missing = [...flagged.keys()].filter((n) => !carved.includes(n)).sort();
  const orphaned = carved.filter((n) => !flagged.has(n)).sort();
  return {
    sim: basename(sim),
    missing: missing.map((name) => ({ name, why: flagged.get(name) })),
    orphaned,
    disposeEmitterOnly: [...cleanupOnly].sort(),
    requiresCapability: Object.fromEntries([...requires].sort()),
  };
}

// ── CLI ──────────────────────────────────────────────────────────────────────

function main(argv) {
  const json = argv.includes("--json");
  const dirs = argv.filter((a) => a !== "--json");
  if (dirs.length === 0 || dirs.some((d) => d.startsWith("--"))) {
    console.error("Usage: check-memory-leak-inventory.mjs [--json] <SimDir> [<SimDir> …]");
    return 2;
  }
  using parser = typescript();
  if (!parser) {
    console.error(
      "check-memory-leak-inventory.mjs: Baton's pinned typescript is not installed (npm ci in Baton, or set NODE_PATH)",
    );
    return 2;
  }
  const results = dirs.map((dir) => inventory(parser, dir));
  if (json) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    for (const r of results) {
      if (r.error) console.log(`${r.sim}: ${r.error}`);
      else console.log(`${r.sim}: ${r.missing.length ? r.missing.map((m) => m.name).join(", ") : "ok"}`);
      if (r.orphaned?.length) console.log(`${r.sim}: orphaned memory-leak carve-outs: ${r.orphaned.join(", ")}`);
    }
  }
  return results.some((r) => r.error || r.missing.length) ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("check-memory-leak-inventory.mjs")) {
  process.exitCode = main(process.argv.slice(2));
}
