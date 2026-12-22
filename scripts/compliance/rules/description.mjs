export const id = "description";

const META = ['name="description"', 'property="og:description"', 'name="twitter:description"'];
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

function unescapeHtml(text) {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (entity, hex, dec, name) => {
    if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
    if (dec) return String.fromCodePoint(Number(dec));
    return ENTITIES[name] ?? entity;
  });
}

/** One description: package.json feeds index.html (%SIM_DESCRIPTION%) and the PWA manifest. */
export function check(ctx) {
  if (!ctx.exists("index.html") || !ctx.exists("vite.config.ts")) return [];
  const description = ctx.packageJson().description ?? "";
  if (!description.trim() || description.startsWith("A SceneryStack simulation:")) {
    return [
      {
        level: "fail",
        detail:
          "description: package.json description is the rename-sim placeholder — write a real one-sentence description",
      },
    ];
  }
  const page = ctx.read("index.html");
  const mismatched = [];
  for (const attribute of META) {
    const content = page.match(new RegExp(`${RegExp.escape(attribute)}\\s+content="([^"]*)"`))?.[1];
    if (content !== undefined && content !== "%SIM_DESCRIPTION%" && unescapeHtml(content) !== description) {
      mismatched.push(`index.html ${attribute.split("=")[1]}`);
    }
  }
  const manifest = ctx.read("vite.config.ts").match(/\n\s*description:\s*\n?\s*("(?:[^"\\]|\\.)*")/)?.[1];
  if (manifest && JSON.parse(manifest) !== description) mismatched.push("vite.config.ts manifest description");
  return mismatched.length
    ? [
        {
          level: "fail",
          detail: `description: disagrees with package.json (use %SIM_DESCRIPTION% / package.json like the template): ${mismatched.join(", ")}`,
        },
      ]
    : [{ level: "pass", detail: "index.html and manifest descriptions come from package.json" }];
}
