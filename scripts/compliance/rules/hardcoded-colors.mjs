export const id = "hardcoded-colors";

// Quoted text survives so prose in a comment that mentions rgb() is not taken for a color.
const STRING_OR_COMMENT = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
// \b keeps names that end in rgb (encodeSrgb, oklabToSrgb, a WGSL srgb()) from matching.
const COLOR = /"#[0-9a-fA-F]{3,8}"|\brgba?\(/;
const TRANSPARENT = /rgba\( *0, *0, *0, *0 *\)/g;
// A template literal whose three channels are all ${} interpolations is a color computed at
// run time (colormap, spectrum, blend), not a hardcoded value; the alpha may be a literal.
const COMPUTED = /rgba?\(\s*\$\{[^}]*\}\s*,\s*\$\{[^}]*\}\s*,\s*\$\{[^}]*\}\s*(?:,\s*(?:\$\{[^}]*\}|[0-9.]+)\s*)?\)/g;
const CARVE_OUT = /hardcoded colou?rs/i;

/**
 * Hardcoded colors in view code (heuristic): ProfileColorProperty entries belong in
 * <Prefix>Colors.ts. Transparent hit areas and icon/brand palettes are accepted; anything
 * else should be themed or documented as a carve-out in AGENTS.md.
 */
export function check(ctx) {
  const hits = [];
  for (const path of ctx.files("src", ".ts")) {
    if (["Colors.ts", "Icon", "brand.ts"].some((token) => path.includes(token))) continue;
    const code = ctx.read(path).replace(STRING_OR_COMMENT, (text, quoted) => quoted ?? text.replace(/[^\n]+/g, ""));
    code.split("\n").forEach((line, i) => {
      if (COLOR.test(line.replace(TRANSPARENT, "").replace(COMPUTED, ""))) hits.push(`${path}:${i + 1}:${line}`);
    });
  }

  const agents = ctx.exists("AGENTS.md") ? ctx.read("AGENTS.md") : "";
  if (hits.length) {
    if (/^## Compliance carve-outs/m.test(agents) && CARVE_OUT.test(agents)) {
      return [{ level: "pass", detail: `hardcoded color carve-outs documented in AGENTS.md (${hits.length} hit(s))` }];
    }
    return [
      {
        level: "warn",
        detail:
          "possible hardcoded colors outside <Prefix>Colors.ts (theme or document under AGENTS.md ## Compliance carve-outs):",
      },
      ...hits.map((hit) => ({ level: "note", detail: hit })),
    ];
  }
  const section = agents.match(/^## Compliance carve-outs?[ \t]*$([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] ?? "";
  if (CARVE_OUT.test(section)) {
    return [
      {
        level: "warn",
        detail:
          "no hardcoded colors outside <Prefix>Colors.ts, but AGENTS.md still carves them out — delete the stale hardcoded-colors carve-out",
      },
    ];
  }
  return [{ level: "pass", detail: "no hardcoded colors outside <Prefix>Colors.ts" }];
}
