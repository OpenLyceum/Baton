import { lineOf, parseSource, typescript, visit } from "../../lib/ts-shell.mjs";

export const id = "string-placeholders";

const ENGLISH = "src/i18n/strings_en.json";

/**
 * Every `{{placeholder}}` in a string is filled by the code that uses it, and every locale has
 * the same placeholders as English (CONVENTIONS.md §4). A mismatch shows, or speaks, the raw
 * `{{name}}`. TypeScript cannot see either mistake.
 *
 * Calls whose pattern or values can't be traced to a string key and an object literal are
 * skipped. When a key name occurs in several groups, a call passes if it satisfies any of them.
 */
export function check(ctx) {
  if (!ctx.exists(ENGLISH)) return []; // i18n-files reports the missing file
  const english = flatten(JSON.parse(ctx.read(ENGLISH)));
  const problems = [];

  for (const file of ctx.files("src/i18n", ".json")) {
    if (file === ENGLISH || !/\/strings_\w+\.json$/.test(file)) continue;
    for (const [key, names] of flatten(JSON.parse(ctx.read(file)))) {
      const expected = english.get(key);
      if (expected?.symmetricDifference(names).size) {
        problems.push(`${file} ${key} has ${list(names)}, English has ${list(expected)}`);
      }
    }
  }

  const sources = ctx
    .files("src", ".ts")
    .map((file) => ({ file, text: ctx.read(file) }))
    .filter(({ text }) => /\bfillIn\(|\bPatternStringProperty\(/.test(text));
  if (sources.length) {
    using parser = typescript();
    if (!parser) {
      return [
        ...report(problems),
        {
          level: "warn",
          detail: "string placeholder calls not checked: Baton's pinned typescript is not installed (npm ci in Baton)",
        },
      ];
    }
    for (const { file, text } of sources) problems.push(...checkCalls(parser, file, text, english));
  }
  return problems.length
    ? report(problems)
    : [{ level: "pass", detail: "string placeholders match their callers and every locale" }];
}

const report = (problems) => problems.map((p) => ({ level: "fail", detail: `string placeholders: ${p}` }));
const list = (names) => (names.size ? [...names].map((n) => `{{${n}}}`).join(" ") : "none");

/** Map of dotted key → Set of placeholder names, for every string in a strings_*.json tree. */
function flatten(tree, prefix = "", out = new Map()) {
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") {
      out.set(prefix + key, new Set([...value.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1])));
    } else if (value && typeof value === "object") flatten(value, `${prefix}${key}.`, out);
  }
  return out;
}

/** Strings a property path may refer to: those sharing its longest trailing run of names. */
function candidates(english, path) {
  for (let from = 0; from < path.length; from++) {
    const suffix = path.slice(from).join(".");
    const matches = [...english].filter(([key]) => key === suffix || key.endsWith(`.${suffix}`));
    if (matches.length) return matches;
  }
  return [];
}

function checkCalls(parser, file, text, english) {
  const ts = parser.ast;
  const sf = parseSource(parser, file, text);
  const problems = [];
  visit(sf, (node) => {
    const isFill =
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.getText(sf) === "StringUtils.fillIn";
    const isPattern = ts.isNewExpression(node) && node.expression.getText(sf) === "PatternStringProperty";
    if (!isFill && !isPattern) return;
    const [pattern, values] = node.arguments ?? [];
    const filled = values && filledNames(ts, values);
    if (!pattern || !filled) return;
    if (isValuePattern(ts, node)) filled.add("value");
    for (const path of patternPaths(ts, pattern)) {
      const strings = candidates(english, path);
      if (!strings.length || strings.some(([, names]) => names.isSubsetOf(filled))) continue;
      const [key, names] = strings[0];
      problems.push(
        `${file}:${lineOf(sf, node.getStart(sf))} does not fill ${list(names.difference(filled))} of ${key} (it fills ${[...filled].join(", ") || "nothing"})`,
      );
    }
  });
  return problems;
}

/** Inside a `valuePattern`, `{{value}}` is left on purpose: NumberDisplay fills it. */
function isValuePattern(ts, node) {
  for (let n = node.parent; n && !ts.isStatement(n); n = n.parent) {
    if ((ts.isPropertyAssignment(n) || ts.isVariableDeclaration(n)) && n.name.getText() === "valuePattern") return true;
  }
  return false;
}

/** Names the values object provides, or null when they can't all be known. */
function filledNames(ts, node, depth = 0) {
  const expr = unwrap(ts, node);
  if (ts.isIdentifier(expr) && depth < 3) {
    const value = resolveIdentifier(ts, expr);
    return value ? filledNames(ts, value, depth + 1) : null;
  }
  if (!ts.isObjectLiteralExpression(expr)) return null;
  const names = new Set();
  for (const prop of expr.properties) {
    if (!prop.name || !(ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))) return null;
    names.add(prop.name.text);
  }
  return names;
}

/** Property paths a pattern argument may read: `a11y.responses.fooStringProperty.value` → [["a11y", "responses", "foo"]]. */
function patternPaths(ts, node, depth = 0) {
  let expr = unwrap(ts, node);
  if (depth > 4) return [];
  if (ts.isConditionalExpression(expr)) {
    return [expr.whenTrue, expr.whenFalse].flatMap((branch) => patternPaths(ts, branch, depth + 1));
  }
  if (ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression)) {
    if (expr.expression.name.text !== "get") return [];
    return patternPaths(ts, expr.expression.expression, depth + 1);
  }
  if (ts.isIdentifier(expr)) {
    const value = resolveIdentifier(ts, expr);
    return value ? patternPaths(ts, value, depth + 1) : [];
  }
  if (ts.isPropertyAccessExpression(expr) && expr.name.text === "value") {
    return patternPaths(ts, expr.expression, depth + 1);
  }
  const path = [];
  while (ts.isPropertyAccessExpression(expr)) {
    path.unshift(expr.name.text);
    expr = unwrap(ts, expr.expression);
  }
  if (ts.isIdentifier(expr)) path.unshift(expr.text);
  const last = path.pop();
  return last?.endsWith("StringProperty") ? [[...path, last.slice(0, -"StringProperty".length)]] : [];
}

function unwrap(ts, node) {
  let expr = node;
  while (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr)) {
    expr = expr.expression;
  }
  return expr;
}

/**
 * What a local name stands for: a const's initializer, or, for a callback parameter in
 * `new DerivedProperty([a, b], (a, b) => …)`, the dependency at the same position.
 */
function resolveIdentifier(ts, identifier) {
  const name = identifier.text;
  for (let scope = identifier.parent; scope; scope = scope.parent) {
    if (ts.isArrowFunction(scope) || ts.isFunctionExpression(scope)) {
      const index = scope.parameters.findIndex((p) => ts.isIdentifier(p.name) && p.name.text === name);
      if (index >= 0) {
        const deps = scope.parent?.arguments?.[0];
        return deps && ts.isArrayLiteralExpression(deps) ? (deps.elements[index] ?? null) : null;
      }
    } else if (scope.parameters?.some((p) => p.name.text === name)) {
      return null;
    } else if (ts.isBlock(scope) || ts.isSourceFile(scope)) {
      for (const statement of scope.statements) {
        if (!ts.isVariableStatement(statement)) continue;
        for (const declaration of statement.declarationList.declarations) {
          if (!ts.isIdentifier(declaration.name) || declaration.name.text !== name) continue;
          const isConst = /^\s*(?:export\s+)?const\b/.test(statement.getText());
          return isConst ? (declaration.initializer ?? null) : null;
        }
      }
    }
  }
  return null;
}
