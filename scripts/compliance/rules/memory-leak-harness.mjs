export const id = "memory-leak-harness";

const SUITE = "tests/memory-leak.test.ts";
const TRIVIAL = new Set(["TimeModel", "NumberProperty"]);

/** The suite runs on the shared harness and covers real disposables (CONVENTIONS.md §5). */
export function check(ctx) {
  if (!ctx.exists(SUITE)) return []; // memory-leak-suite reports the missing file
  const source = ctx.read(SUITE);
  const records = [
    /function forceGC/.test(source) || !source.includes("helpers/memoryLeak")
      ? {
          level: "fail",
          detail: `${SUITE} must use tests/helpers/memoryLeak.ts (describeDisposalLeaks / forceGC), not a local forceGC`,
        }
      : { level: "pass", detail: "memory-leak suite uses the shared harness" },
  ];
  // The template ships only TimeModel by design.
  if (ctx.packageJson().name !== "scenerystack-template" && isHollow(source)) {
    records.push({
      level: "fail",
      detail: `${SUITE} is hollow — list real disposables, or describeDisposalLeaks([], { emptyOk }) plus custom forceGC/expectNoListenerGrowth coverage`,
    });
  }
  return records;
}

/**
 * An empty case list needs emptyOk plus custom coverage. A list holding only TimeModel or
 * NumberProperty, with no other coverage, tests the harness rather than the sim.
 */
function isHollow(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const custom = text.includes("forceGC(") || text.includes("expectNoListenerGrowth(");
  const call = text.match(/describeDisposalLeaks\s*\(\s*(\[[\s\S]*?\])\s*(?:,\s*(\{[\s\S]*?\}))?\s*\)/);
  // An unusual form (a mapped array, say) needs some sign of coverage.
  if (!call) return !(custom || text.includes("keepAlive"));
  const names = [...call[1].matchAll(/name:\s*["']([^"']+)["']/g)].map((m) => m[1]);
  if (!names.length) return !(custom && /emptyOk\s*:/.test(call[2] ?? ""));
  return names.length === 1 && TRIVIAL.has(names[0]) && !custom;
}
