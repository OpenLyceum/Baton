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

/** Parse `text` and release the native copy; the returned syntax tree stays readable. */
export function parseSource(parser, fileName, text) {
  using lease = parser.api.createSourceFile(fileName, text);
  return lease.sourceFile;
}

/** 1-based line of a source position. */
export const lineOf = (sf, pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;

export function visit(node, fn) {
  fn(node);
  node.forEachChild((child) => visit(child, fn));
}

/**
 * Every comment in the file as { pos, end, text }, in source order. Literal ranges come from
 * the parser, so `//` inside a string, template or regex literal is never taken for a comment.
 */
export function commentRanges(ts, sf) {
  const literals = [];
  visit(sf, (n) => {
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n) ||
      ts.isRegularExpressionLiteral(n)
    ) {
      literals.push([n.getStart(sf), n.end]);
    }
  });
  literals.sort((a, b) => a[0] - b[0]);
  const src = sf.text;
  const out = [];
  let lit = 0;
  for (let i = 0; i < src.length; i++) {
    while (lit < literals.length && literals[lit][1] <= i) lit++;
    if (lit < literals.length && literals[lit][0] <= i) {
      i = literals[lit][1] - 1;
      continue;
    }
    if (src[i] !== "/") continue;
    if (src[i + 1] === "/") {
      const nl = src.indexOf("\n", i);
      const end = nl === -1 ? src.length : nl;
      out.push({ pos: i, end, text: src.slice(i + 2, end) });
      i = end - 1;
    } else if (src[i + 1] === "*") {
      const close = src.indexOf("*/", i + 2);
      const end = close === -1 ? src.length : close + 2;
      out.push({ pos: i, end, text: src.slice(i + 2, close === -1 ? src.length : close) });
      i = end - 1;
    }
  }
  return out;
}

/** Source text of `node` with its comments blanked out. */
export function textWithoutComments(sf, node, comments) {
  const start = node.getStart(sf);
  let text = sf.text.slice(start, node.end);
  for (const c of comments) {
    if (c.end <= start || c.pos >= node.end) continue;
    const from = Math.max(c.pos, start) - start;
    const to = Math.min(c.end, node.end) - start;
    text = text.slice(0, from) + " ".repeat(to - from) + text.slice(to);
  }
  return text;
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
      const sf = parseSource(parser, rel, raw);
      const comments = commentRanges(ts, sf);
      const stripComments = (node) => textWithoutComments(sf, node, comments);
      this.sources.set(rel, sf);
      for (const stmt of sf.statements) {
        if (ts.isClassDeclaration(stmt) && stmt.name) {
          const heritage = stmt.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword);
          const base = heritage?.types[0]?.expression.getText(sf) ?? null;
          this.classes.set(stmt.name.text, { rel, base, text: stripComments(stmt) });
        } else if (ts.isFunctionDeclaration(stmt) && stmt.name) {
          this.functions.set(stmt.name.text, { rel, text: stripComments(stmt) });
        } else if (ts.isVariableStatement(stmt)) {
          for (const d of stmt.declarationList.declarations) {
            if (
              ts.isIdentifier(d.name) &&
              d.initializer &&
              (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))
            ) {
              this.functions.set(d.name.text, { rel, text: stripComments(d) });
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
    return this.chain(name)
      .map((c) => c.text)
      .join("\n");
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
    else if (ts.isIdentifier(arg) && locals.get(arg.text) && ts.isObjectLiteralExpression(locals.get(arg.text)))
      add(locals.get(arg.text));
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
      return {
        kind: ts.isNewExpression(el) ? "new" : "call",
        name: el.expression.getText(sf),
        props,
        spreads,
        text: el.getText(sf),
      };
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
