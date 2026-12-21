import assert from "node:assert/strict";
import { after, test } from "node:test";
import { commentRanges, parseSource, textWithoutComments, typescript } from "../scripts/lib/ts-shell.mjs";

const parser = typescript();
after(() => parser.api.close());

/** Trimmed comment bodies found in `source`. */
function comments(source) {
  const sf = parseSource(parser, "a.ts", source);
  return commentRanges(parser.ast, sf).map((c) => c.text.trim());
}

test("finds line and block comments in source order", () => {
  assert.deepEqual(comments("// one\nconst a = 1; /* two */ const b = a / 2; // three"), ["one", "two", "three"]);
});

test("ignores comment markers inside strings, regexes and templates", () => {
  const source = [
    'const url = "https://example.org";',
    "const re = /[/*]\\/\\//;",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: fixture source for a template literal
    "const t = `// ${url /* real */} /* no */ ${re} //`;",
  ].join("\n");
  assert.deepEqual(comments(source), ["real"]);
});

test("reads a comment that runs to the end of the file", () => {
  assert.deepEqual(comments("const a = 1; // last"), ["last"]);
});

test("blanks comments without moving the surrounding text", () => {
  const source = 'const a = /* x */ "/* kept */"; // y';
  const sf = parseSource(parser, "a.ts", source);
  const text = textWithoutComments(sf, sf.statements[0], commentRanges(parser.ast, sf));
  assert.equal(text, 'const a =         "/* kept */";');
});
