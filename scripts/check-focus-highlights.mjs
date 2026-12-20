// Advisory only. Inspect direct shape constructors, where the geometry is known.
// Reuse the inventory lexer so examples in comments and strings don't trigger warnings.
import { globSync, readFileSync } from "node:fs";
import { lex } from "./check-memory-leak-inventory.mjs";

for (const file of globSync("src/**/*.ts").sort()) {
  const source = readFileSync(file, "utf8");
  if (!source.includes("focusable") && !source.includes("button")) continue;
  const { tokens } = lex(source);
  const values = tokens.map(({ t, v }) => (t === "id" || t === "p" ? v : ""));
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== "new") continue;
    const wrapped = values.slice(i + 1, i + 4).join("") === "(InteractiveHighlighting(";
    const type = values[i + (wrapped ? 4 : 1)];
    if (!["Circle", "Line", "Path"].includes(type)) continue;
    const start = i + (wrapped ? 7 : 2);
    if (values[start] !== "(") continue;

    // Only check the constructor's own options, excluding nested child nodes.
    let depth = 0;
    let focusable;
    let button = false;
    let highlight = false;
    for (let j = start; j < values.length; j++) {
      const value = values[j];
      if (["(", "{", "["].includes(value)) depth++;
      if ([")", "}", "]"].includes(value)) {
        depth--;
        if (depth === 0) break;
      }
      if (depth !== 2 || values[j + 1] !== ":") continue;
      if (value === "focusable") focusable = values[j + 2] === "true";
      if (value === "tagName") button = tokens[j + 2]?.t === "str" && tokens[j + 2].v === "button";
      if (value === "focusHighlight") highlight = true;
    }
    if (!(focusable ?? button) || highlight) continue;

    // A moving or resizing target may assign the outline in a property listener.
    const name = values[i - 1] === "=" ? values[i - 2] : null;
    if (name && hasHighlightAssignment(values, i, name)) continue;
    console.log(`${file}:${tokens[i].line} (${type})`);
  }
}

// Stop at the end of the local scope to avoid matching a same-named handle in another function.
// A field such as this.marker can also be updated by a separate method.
function hasHighlightAssignment(values, start, name) {
  const field = values[start - 3] === ".";
  let depth = 0;
  for (let k = start; k < values.length; k++) {
    if (values[k] === "{") depth++;
    if (values[k] === "}") depth--;
    if (!field && depth < 0) break;
    if (values[k] !== name || field !== (values[k - 1] === ".")) continue;
    if (values[k + 1] === "." && values[k + 2] === "focusHighlight" && values[k + 3] === "=") return true;
  }
  return false;
}
