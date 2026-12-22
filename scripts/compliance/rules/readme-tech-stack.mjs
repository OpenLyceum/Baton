export const id = "readme-tech-stack";

const TOOLS = {
  SceneryStack: "scenerystack",
  Vite: "vite",
  TypeScript: "typescript",
  Biome: "@biomejs/biome",
  Vitest: "vitest",
  Playwright: "@playwright/test",
  "vite-plugin-pwa": "vite-plugin-pwa",
};

/** README Tech Stack versions match the package.json majors. */
export function check(ctx) {
  if (!ctx.exists("README.md")) return []; // readme-outline reports the missing file
  const { dependencies, devDependencies } = ctx.packageJson();
  const deps = { ...dependencies, ...devDependencies };
  const section = ctx.read("README.md").match(/^## Tech Stack\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] ?? "";
  const stale = [];
  for (const line of section.split("\n")) {
    for (const [name, dep] of Object.entries(TOOLS)) {
      const wanted = deps[dep]?.match(/\d+/)?.[0];
      const label = RegExp.escape(name);
      if (!wanted || !new RegExp(`(\\[|\\b)${label}(\\]|\\b)(?!-)`).test(line)) continue;
      const found = line.match(new RegExp(`${label}\\]?(?:\\([^)]*\\))?\\s*(?:\\|\\s*)?\\^?~?v?(\\d+)`))?.[1];
      if (found && found !== wanted) stale.push(`${name} ${found} (package.json ${wanted})`);
    }
  }
  return stale.length
    ? [{ level: "fail", detail: `README Tech Stack versions are stale: ${stale.join("; ")}` }]
    : [{ level: "pass", detail: "README Tech Stack versions match package.json" }];
}
