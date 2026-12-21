const REQUIRED = ["simulation", "SceneryStack", "interactive", "physics", "education", "pwa"];

export const id = "package-keywords";

/** Shared keyword set. Domain keywords may be added; casing is exact (SceneryStack, not scenerystack). */
export function check(ctx) {
  const keywords = ctx.packageJson().keywords;
  if (!Array.isArray(keywords)) return [{ level: "fail", detail: "package.json keywords: keywords must be an array" }];
  const folded = new Map();
  for (const kw of keywords) {
    if (typeof kw !== "string") continue;
    const key = kw.toLowerCase();
    if (!folded.has(key)) folded.set(key, []);
    folded.get(key).push(kw);
  }
  const missing = [];
  const badCase = [];
  for (const kw of REQUIRED) {
    if (keywords.includes(kw)) continue;
    const alts = (folded.get(kw.toLowerCase()) ?? []).filter((alt) => alt !== kw);
    if (alts.length) badCase.push(`${alts[0]} (use ${kw})`);
    else missing.push(kw);
  }
  const parts = [];
  if (missing.length) parts.push(`missing ${missing.join(", ")}`);
  if (badCase.length) parts.push(`wrong casing ${badCase.join("; ")}`);
  return parts.length
    ? [{ level: "fail", detail: `package.json keywords: ${parts.join("; ")}` }]
    : [{ level: "pass", detail: "package.json keywords include the shared set" }];
}
