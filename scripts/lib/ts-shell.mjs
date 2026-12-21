/**
 * TypeScript-AST helpers for the structural ("shaped") skill probes.
 *
 * Screens often get their defaults from a superclass or a factory (Resonance's
 * SingleOscillatorScreen, FieldBoundary's factory, RootFinding's superclass), so a probe
 * resolves the options a screen really receives instead of grepping main.ts.
 *
 * Load via require so CI can supply the pinned parser through NODE_PATH.
 * Without it, the probes report "unknown" rather than guessing.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function typescript() {
  try {
    require.resolve("typescript/package.json");
  } catch (error) {
    if (error.code === "MODULE_NOT_FOUND") return null;
    throw error;
  }
  const { API } = require("typescript/sync");
  const ast = require("typescript/ast");
  const api = new API();
  return { ast, api, [Symbol.dispose]: () => api.close() };
}

const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");

function visit(node, fn) {
  fn(node);
  node.forEachChild((child) => visit(child, fn));
}

/** Parsed view of a sim's src/ (and optionally test) files: classes, functions and their source text. */
export class ShellIndex {
  constructor(parser, files) {
    this.parser = parser;
    const ts = parser.ast;
    this.sources = new Map();
    this.classes = new Map();
    this.functions = new Map();
    for (const { rel, raw } of files) {
      // Only the local syntax tree is needed after indexing. Release the native copy.
      using lease = parser.api.createSourceFile(rel, raw);
      const sf = lease.sourceFile;
      this.sources.set(rel, sf);
      for (const stmt of sf.statements) {
        if (ts.isClassDeclaration(stmt) && stmt.name) {
          const heritage = stmt.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword);
          const base = heritage?.types[0]?.expression.getText(sf) ?? null;
          this.classes.set(stmt.name.text, { rel, base, text: stripComments(stmt.getText(sf)) });
        } else if (ts.isFunctionDeclaration(stmt) && stmt.name) {
          this.functions.set(stmt.name.text, { rel, text: stripComments(stmt.getText(sf)) });
        } else if (ts.isVariableStatement(stmt)) {
          for (const d of stmt.declarationList.declarations) {
            if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
              this.functions.set(d.name.text, { rel, text: stripComments(d.getText(sf)) });
            }
          }
        }
      }
    }
  }

  /** The class and its same-sim ancestors, nearest first. */
  chain(name) {
    const out = [];
    const seen = new Set();
    for (let cur = name; cur && this.classes.has(cur) && !seen.has(cur); cur = this.classes.get(cur).base) {
      seen.add(cur);
      out.push({ name: cur, ...this.classes.get(cur) });
    }
    return out;
  }

  chainText(name) {
    return this.chain(name).map((c) => c.text).join("\n");
  }
}

/** Matches an object-literal key `name: …` or shorthand `name` in source text. */
export const optionPattern = (name) => new RegExp(`(?:\\b${name}\\s*:|[{,]\\s*${name}\\s*[,}])`);

function objectProps(ts, sf, node, locals) {
  const props = new Map();
  const spreads = [];
  const add = (obj) => {
    for (const p of obj.properties) {
      if (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) {
        props.set(p.name.getText(sf), ts.isPropertyAssignment(p) ? p.initializer.getText(sf) : p.name.getText(sf));
      } else if (ts.isSpreadAssignment(p)) {
        const target = locals.get(p.expression.getText(sf));
        if (target && ts.isObjectLiteralExpression(target)) add(target);
        else spreads.push(p.expression.getText(sf));
      } else if (ts.isMethodDeclaration(p)) {
        props.set(p.name.getText(sf), p.getText(sf));
      }
    }
  };
  for (const arg of node.arguments ?? []) {
    if (ts.isObjectLiteralExpression(arg)) add(arg);
    else if (ts.isIdentifier(arg) && locals.get(arg.text) && ts.isObjectLiteralExpression(locals.get(arg.text))) add(locals.get(arg.text));
  }
  return { props, spreads };
}

/**
 * The screens a file constructs: the array passed to `new Sim(title, screens, …)`, or a
 * `const screens = [ … ]` (the headless soak builds the list without a Sim).
 * Each entry is { kind: "new" | "call" | "dynamic", name, props: Map, spreads: [], text }.
 */
export function screenConstructions(index, rel) {
  const ts = index.parser.ast;
  const sf = index.sources.get(rel);
  if (!sf) return null;
  const locals = new Map();
  let simCall = null;
  visit(sf, (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) locals.set(n.name.text, n.initializer);
    if (ts.isNewExpression(n) && n.expression.getText(sf) === "Sim") simCall = n;
  });
  // A harness may hand the list over as `screens: [ … ]` or `screens: () => [ … ]`.
  let screensProp = null;
  visit(sf, (n) => {
    if (!screensProp && ts.isPropertyAssignment(n) && n.name.getText(sf) === "screens") screensProp = n.initializer;
  });
  let list = simCall?.arguments?.[1] ?? locals.get("screens") ?? screensProp ?? null;
  for (let hops = 0; list && hops < 4; hops++) {
    if (ts.isIdentifier(list)) list = locals.get(list.text) ?? null;
    else if (ts.isArrowFunction(list) || ts.isFunctionExpression(list)) {
      const body = list.body;
      list = ts.isBlock(body) ? (body.statements.find(ts.isReturnStatement)?.expression ?? null) : body;
    } else if (ts.isParenthesizedExpression(list)) list = list.expression;
    else break;
  }
  if (!list || !ts.isArrayLiteralExpression(list)) return null;
  const out = [];
  const entry = (el, depth = 0) => {
    while (ts.isParenthesizedExpression(el) || ts.isAsExpression(el)) el = el.expression;
    if (ts.isIdentifier(el) && depth < 3 && locals.get(el.text)) return entry(locals.get(el.text), depth + 1);
    if (ts.isNewExpression(el) || ts.isCallExpression(el)) {
      const { props, spreads } = objectProps(ts, sf, el, locals);
      return { kind: ts.isNewExpression(el) ? "new" : "call", name: el.expression.getText(sf), props, spreads, text: el.getText(sf) };
    }
    return { kind: "dynamic", name: null, props: new Map(), spreads: [], text: el.getText(sf) };
  };
  for (const el of list.elements) out.push(entry(el));
  return { constructions: out, locals: new Map([...locals].map(([k, v]) => [k, v.getText(sf)])) };
}

/**
 * Source text that shapes one constructed screen: its class and ancestors, or the factory
 * function plus the classes the factory constructs.
 */
export function screenDefinitionText(index, c) {
  let text = "";
  if (c.kind === "new") text = index.chainText(c.name);
  else if (c.kind === "call") {
    const fn = index.functions.get(c.name.split(".").at(-1));
    if (!fn) return "";
    const built = [...fn.text.matchAll(/\bnew\s+(\w+)\s*[(<]/g)].map((m) => index.chainText(m[1]));
    text = [fn.text, ...built].join("\n");
  } else return "";
  return withHelpers(index, text);
}

/** Append same-sim helper functions the text calls (e.g. `super(...fieldBoundaryScreenSuperArgs(…))`), two levels deep. */
function withHelpers(index, text) {
  const seen = new Set();
  let frontier = text;
  let out = text;
  for (let depth = 0; depth < 2; depth++) {
    let next = "";
    for (const [, name] of frontier.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) {
      if (seen.has(name) || !index.functions.has(name)) continue;
      seen.add(name);
      next += `\n${index.functions.get(name).text}`;
    }
    if (!next) break;
    out += next;
    frontier = next;
  }
  return out;
}

/** True when a constructed screen receives option `name`: at the call site, through an unresolved spread, or from its definition. */
export function providesOption(index, c, name) {
  if (c.props.has(name)) return true;
  if (c.spreads.length > 0) return true;
  return optionPattern(name).test(screenDefinitionText(index, c));
}

/** ScreenView classes a screen builds or passes by reference (`viewConstructor: XScreenView`), with their ancestors' text. */
export function screenViewText(index, c) {
  const def = screenDefinitionText(index, c);
  const views = new Set([...def.matchAll(/\b(\w*View)\b/g)].map((m) => m[1]).filter((name) => index.classes.has(name)));
  return [...views].map((v) => withHelpers(index, index.chainText(v))).join("\n");
}

/** The key a screen name comes from: `screenNames.seriesRlcStringProperty` → "seriesRlc". */
export function screenNameKey(c) {
  const text = c.props.get("name");
  const m = text?.match(/\.(\w+)StringProperty\b/);
  return m ? m[1] : null;
}
