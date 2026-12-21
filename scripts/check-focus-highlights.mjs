// Advisory only. Inspect direct shape constructors, where the geometry is known.
// Parsed with Baton's pinned TypeScript so examples in comments and strings don't trigger warnings.
import { globSync, readFileSync } from "node:fs";
import { lineOf, parseSource, typescript, visit } from "./lib/ts-shell.mjs";

const SHAPES = new Set(["Circle", "Line", "Path"]);

using parser = typescript();
if (!parser) {
  console.error(
    "check-focus-highlights.mjs: Baton's pinned typescript is not installed (npm ci in Baton, or set NODE_PATH)",
  );
  process.exit(2);
}
const ts = parser.ast;

for (const file of globSync("src/**/*.ts").sort()) {
  const source = readFileSync(file, "utf8");
  if (!source.includes("focusable") && !source.includes("button")) continue;
  const sf = parseSource(parser, file, source);
  visit(sf, (node) => {
    if (!ts.isNewExpression(node)) return;
    const type = shapeType(node.expression);
    if (!type) return;

    // Only the constructor's own options, excluding nested child nodes.
    let focusable;
    let button = false;
    let highlight = false;
    for (const arg of node.arguments ?? []) {
      if (!ts.isObjectLiteralExpression(arg)) continue;
      for (const prop of arg.properties) {
        // `{ focusHighlight }` sets the highlight as much as `focusHighlight: …` does.
        if (ts.isShorthandPropertyAssignment(prop) && prop.name.getText(sf) === "focusHighlight") highlight = true;
        if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) continue;
        const init = prop.initializer;
        if (prop.name.text === "focusable") focusable = init.kind === ts.SyntaxKind.TrueKeyword;
        if (prop.name.text === "tagName") button = ts.isStringLiteral(init) && init.text === "button";
        if (prop.name.text === "focusHighlight") highlight = true;
      }
    }
    if (!(focusable ?? button) || highlight) return;

    // A moving or resizing target may assign the outline in a property listener.
    const target = assignedName(node);
    if (target && hasHighlightAssignment(node, target)) return;
    console.log(`${file}:${lineOf(sf, node.getStart(sf))} (${type})`);
  });
}

/** `Circle` in `new Circle(…)` or `new (InteractiveHighlighting(Circle))(…)`. */
function shapeType(expr) {
  while (ts.isParenthesizedExpression(expr)) expr = expr.expression;
  if (
    ts.isCallExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === "InteractiveHighlighting"
  ) {
    expr = expr.arguments[0];
  }
  return expr && ts.isIdentifier(expr) && SHAPES.has(expr.text) ? expr.text : null;
}

/** The local or field the new shape is stored in: { name, field }. */
function assignedName(node) {
  const parent = node.parent;
  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) return { name: parent.name.text, field: false };
  if (ts.isPropertyDeclaration(parent) && ts.isIdentifier(parent.name)) return { name: parent.name.text, field: true };
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    if (ts.isIdentifier(parent.left)) return { name: parent.left.text, field: false };
    if (ts.isPropertyAccessExpression(parent.left)) return { name: parent.left.name.text, field: true };
  }
  return null;
}

// A local is searched to the end of its enclosing block, so a same-named handle in another
// function never matches. A field such as this.marker can also be updated by a separate method.
function hasHighlightAssignment(node, { name, field }) {
  let scope = node.parent;
  if (field) {
    while (!ts.isSourceFile(scope)) scope = scope.parent;
  } else {
    while (!ts.isBlock(scope) && !ts.isSourceFile(scope)) scope = scope.parent;
  }
  let found = false;
  visit(scope, (n) => {
    if (found || n.pos < node.pos || !ts.isBinaryExpression(n) || n.operatorToken.kind !== ts.SyntaxKind.EqualsToken)
      return;
    const left = n.left;
    if (!ts.isPropertyAccessExpression(left) || left.name.text !== "focusHighlight") return;
    const owner = left.expression;
    if (field) found = ts.isPropertyAccessExpression(owner) && owner.name.text === name;
    else found = ts.isIdentifier(owner) && owner.text === name;
  });
  return found;
}
