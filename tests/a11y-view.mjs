// Run with node tests/a11y-view.mjs [--fleet | Simulation ...] after installing Playwright.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";
import { launch } from "../scripts/a11y-view.mjs";
import catalog from "../structure/repos.json" with { type: "json" };

const args = process.argv.slice(2);
const names = args.includes("--fleet")
  ? catalog.repos.filter((r) => r.isSimulation && r.framework === "SceneryStack").map((r) => r.name)
  : args.length
    ? args
    : ["StandingWaves", "QuantumPotential", "DataLab"];

async function check(browser, name) {
  const { server, url } = await launch(name);
  const page = await browser.newPage();
  page.setDefaultTimeout(35000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const [simResponse] = await Promise.all([
      page.waitForResponse((r) => r.request().resourceType() === "document" && new URL(r.url()).pathname === "/"),
      page.goto(url),
    ]);
    const headers = simResponse.headers();
    assert.match(headers["content-security-policy"], /frame-ancestors 'self'/);
    assert.equal(headers["x-frame-options"], "SAMEORIGIN");
    await page.waitForFunction(() => document.querySelector('[data-view="formatted"]').textContent.trim());
    const frame = page.frames()[1];
    await page.getByText("Development view", { exact: true }).click();
    await page.locator(".development-container").waitFor();
    if (name === "StandingWaves") {
      await frame.locator(".a11y-pdom-root button").first().focus();
      await page.locator(".development-focus-highlight").first().waitFor();
      await page.keyboard.press("Enter");
      // biome-ignore lint/performance/useDomNodeTextContent: rendered text, not hidden PDOM content
      await frame.waitForFunction(() => !document.body.innerText.includes("Welcome to Standing Waves"));
    }
    await frame.evaluate(() => {
      const root = document.querySelector(".a11y-pdom-root");
      const probe = document.createElement("p");
      probe.textContent = "Baton test control";
      root.append(probe);
      const live = document.createElement("div");
      live.id = "baton-test-live";
      live.setAttribute("aria-live", "polite");
      document.body.append(live);
      live.textContent = "Baton test announcement";
    });
    await page.locator('[data-view="development"]').getByText("Baton test control", { exact: false }).first().waitFor();
    await page.locator("#alert-list").getByText("Baton test announcement").waitFor();
    await frame.evaluate(() => {
      const live = document.getElementById("baton-test-live");
      live.setAttribute("aria-live", "assertive");
      /** @type {Text} */ (live.firstChild).data = "Baton updated announcement";
    });
    await page.locator("#alert-list .assertive").getByText("Baton updated announcement").waitFor();
    await page.locator("#clear-activity-log-button").click();
    assert.equal(
      await page
        .locator("#alert-list")
        .getByText(/Baton .*announcement/)
        .count(),
      0,
    );
    await page.getByText("Legacy view", { exact: true }).click();
    await page.locator('[data-view="legacy"]').waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS", name);
  } finally {
    await page.close();
    await server.close();
  }
}

// Node caches a separate Vite and plugin dependency tree per checkout. Release
// those modules between batches to keep the fleet check usable on a laptop.
const batchSize = 9;
if (names.length > batchSize) {
  let failed = false;
  while (names.length) {
    const batch = names.splice(0, batchSize);
    const result = spawnSync(process.execPath, [import.meta.filename, ...batch], { stdio: "inherit" });
    if (result.error) throw result.error;
    if (result.signal) throw Error(`Browser checks interrupted by ${result.signal}`);
    if (result.status !== 0) failed = true;
  }
  process.exit(failed ? 1 : 0);
}

const browser = await chromium.launch();
try {
  async function worker() {
    while (names.length) {
      const name = names.shift();
      try {
        await check(browser, name);
      } catch (error) {
        console.error("FAIL", name, error.message);
        process.exitCode = 1;
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
} finally {
  await browser.close();
}
