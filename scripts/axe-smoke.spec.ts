import { readFile, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const SCREEN_BUTTON = /^(?!.*full ?screen).+ screen$/i;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

interface KnownIssue {
  rule: string;
  selector: string;
}

interface Finding {
  screen: number;
  rule: string;
  help: string;
  html: string;
}

test("axe checks the default state of each simulation screen", async ({ page }, testInfo) => {
  const moduleUrl = process.env["AXE_PLAYWRIGHT_MODULE"];
  const knownIssuesPath = process.env["AXE_KNOWN_ISSUES"];
  if (!moduleUrl || !knownIssuesPath) throw new Error("Run this spec with scripts/test-axe.sh");
  const { default: AxeBuilder } = await import(moduleUrl);
  const knownIssues: KnownIssue[] = JSON.parse(await readFile(knownIssuesPath, "utf8")).issues;
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/?ea&homeScreen=false&initialScreen=1");
  const reset = page.getByRole("button", { name: /^(reset all|reset simulation|reset)$/i }).first();
  await expect(reset).toBeVisible({ timeout: 30_000 });
  const screenButtons = page.getByRole("navigation").getByRole("button", { name: SCREEN_BUTTON });
  const screenCount = Math.max(1, await screenButtons.count());
  const findings: Finding[] = [];
  const known: Record<string, number> = {};

  for (let screen = 1; screen <= screenCount; screen++) {
    await test.step(`Scan screen ${screen}`, async () => {
      if (screen > 1) await page.goto(`/?ea&homeScreen=false&initialScreen=${screen}`);
      await expect(reset).toBeVisible({ timeout: 30_000 });
      await reset.press("Space");
      const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      const filename = `axe-screen-${screen}.json`;
      const path = testInfo.outputPath(filename);
      await writeFile(path, JSON.stringify(result, null, 2));
      await testInfo.attach(filename, { path, contentType: "application/json" });
      for (const { id, help, nodes } of result.violations) {
        const selectors = knownIssues.filter((issue) => issue.rule === id).map((issue) => issue.selector);
        for (const { target, html } of nodes) {
          // An element that is gone, or sits in a frame or shadow root, counts as a new finding.
          const isKnown = await page.evaluate(
            ([css, list]) => {
              const element = typeof css === "string" ? document.querySelector(css) : null;
              return element !== null && list.some((selector) => element.matches(selector));
            },
            [target.length === 1 ? target[0] : null, selectors] as const,
          );
          if (isKnown) known[id] = (known[id] ?? 0) + 1;
          else findings.push({ screen, rule: id, help, html: html.slice(0, 300) });
        }
      }
    });
  }

  const summaryPath = process.env["AXE_SUMMARY"];
  if (summaryPath) {
    await writeFile(summaryPath, `${JSON.stringify({ screens: screenCount, findings, known, pageErrors }, null, 2)}\n`);
  }
  for (const { screen, rule, help, html } of findings) console.log(`Screen ${screen}: ${rule} (${help})\n  ${html}`);
  const knownTotal = Object.values(known).reduce((sum, count) => sum + count, 0);
  console.log(`${findings.length} new and ${knownTotal} known axe findings across ${screenCount} screen(s)`);
  expect(pageErrors, "Simulation errors during the axe scan").toEqual([]);
  if (process.env["AXE_STRICT"] === "1") {
    expect(findings, "new axe violations").toEqual([]);
  }
});
