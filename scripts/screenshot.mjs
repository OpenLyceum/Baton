#!/usr/bin/env node

/**
 * screenshot.mjs — capture a SceneryStack simulation's screen as a PNG.
 *
 * Capture a local build or deployed URL. Catalog scenes use the compositor
 * so video and GPU layers appear. Other local captures use ScreenshotGenerator.
 *
 * Usage:
 *   node screenshot.mjs (--dist <dir> | --url <url>) --out <file.png> [options]
 *
 * Options:
 *   --sim <name>      Catalog name (inferred from the parent of --dist).
 *   --screen <n>      Override the catalog screen (otherwise screen 1 for unlisted sims).
 *   --width <px>      Viewport width  (default: 1154, matches existing assets).
 *   --height <px>     Viewport height (default: 753).
 *   --timeout <ms>    Max wait for the sim to be ready (default: 60000).
 *   --settle <ms>     Extra wait after ready, lets layout settle (default: 1500).
 *
 * Env:
 *   PLAYWRIGHT_CHROMIUM_EXECUTABLE   Override the Chromium binary to launch.
 *
 * Exit codes: 0 ok, 1 capture/launch failure, 2 bad arguments.
 */

import { existsSync, readdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { screenshotScenes } from "./lib/screenshot-scenes.mjs";
import { startDistServer } from "./lib/serve-dist.mjs";

// ── argument parsing ─────────────────────────────────────────────────────────
function parseArgs(argv) {
  const out = {
    width: 1154,
    height: 753,
    timeout: 60000,
    settle: 1500,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case "--sim":
        out.sim = next();
        break;
      case "--url":
        out.url = next();
        break;
      case "--dist":
        out.dist = next();
        break;
      case "--out":
        out.out = next();
        break;
      case "--screen":
        out.screen = Number(next());
        break;
      case "--width":
        out.width = Number(next());
        break;
      case "--height":
        out.height = Number(next());
        break;
      case "--timeout":
        out.timeout = Number(next());
        break;
      case "--settle":
        out.settle = Number(next());
        break;
      case "-h":
      case "--help":
        out.help = true;
        break;
      default:
        throw new Error(`Unknown argument: ${a}`);
    }
  }
  return out;
}

// ── locate a usable Chromium binary ──────────────────────────────────────────
// Playwright pins a browser build per release; a system may only have a nearby
// cached build. Launching by executablePath bypasses the strict version check.
function findChromium() {
  const override = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  if (override && existsSync(override)) return override;

  const bundled = (() => {
    try {
      return chromium.executablePath();
    } catch {
      return null;
    }
  })();
  if (bundled && existsSync(bundled)) return null; // let Playwright use its own

  // Fall back to the newest cached Playwright Chromium build.
  const cacheRoot = join(homedir(), ".cache", "ms-playwright");
  if (existsSync(cacheRoot)) {
    const builds = readdirSync(cacheRoot)
      .filter((d) => d.startsWith("chromium-"))
      .map((d) => ({ d, n: Number(d.split("-")[1]) || 0 }))
      .sort((a, b) => b.n - a.n);
    for (const { d } of builds) {
      for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
        const p = join(cacheRoot, d, sub);
        if (existsSync(p)) return p;
      }
    }
  }

  // Last resort: a system Chromium/Chrome.
  for (const p of ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"]) {
    if (existsSync(p)) return p;
  }
  return null;
}

// ── main ─────────────────────────────────────────────────────────────────────
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      "Usage: node screenshot.mjs (--dist <dir> | --url <url>) --out <file.png> [--sim NAME] [--screen N] [--width W --height H]",
    );
    return 0;
  }
  if (!!opts.dist === !!opts.url || !opts.out) {
    console.error("error: supply --out and exactly one of --dist or --url");
    return 2;
  }
  if (opts.dist && !existsSync(join(opts.dist, "index.html"))) {
    console.error(`error: ${opts.dist}/index.html not found (build the sim first)`);
    return 2;
  }

  const name = opts.sim ?? (opts.dist && basename(dirname(resolve(opts.dist))));
  const profile = screenshotScenes[name];
  const screen = opts.screen ?? profile?.screen ?? 1;
  const scene = screen === profile?.screen ? profile : undefined;
  const local = opts.dist && (await startDistServer(opts.dist, { crossOrigin: true }));
  const url = new URL(opts.url ?? local.origin);
  url.searchParams.set("screens", screen);
  for (const [key, value] of Object.entries(scene?.query ?? {})) url.searchParams.set(key, value);
  const executablePath = findChromium();
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: profile?.webgpu
      ? [
          "--enable-unsafe-webgpu",
          "--enable-features=Vulkan",
          "--use-vulkan=swiftshader",
          "--use-angle=vulkan",
          "--disable-vulkan-surface",
        ]
      : ["--no-sandbox", "--disable-gpu", "--use-gl=swiftshader"],
  });

  let exitCode = 0;
  try {
    const page = await browser.newPage({
      viewport: { width: opts.width, height: opts.height },
      deviceScaleFactor: 1,
    });
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));

    await page.goto(url.href, { waitUntil: "load", timeout: opts.timeout });

    // Wait until the sim is fully constructed and the screenshot API exists.
    await page.waitForFunction(
      () => {
        const sim = globalThis.phet?.joist?.sim;
        return !!(sim?.isConstructionCompleteProperty?.value && globalThis.phet?.joist?.ScreenshotGenerator);
      },
      null,
      { timeout: opts.timeout },
    );

    if (scene?.load) await page.evaluate(scene.load);
    if (scene?.loaded) await page.waitForFunction(scene.loaded, null, { timeout: opts.timeout });
    if (scene?.setup) await page.evaluate(scene.setup);
    if (scene?.ready) await page.waitForFunction(scene.ready, null, { timeout: opts.timeout });

    // Let layout/animation settle for a clean frame.
    await page.waitForTimeout(opts.settle);

    if (profile || opts.url) {
      // The compositor includes embedded video and GPU-backed canvas layers.
      await page.screenshot({ path: opts.out, type: "png", timeout: opts.timeout });
    } else {
      const dataUrl = await page.evaluate(() =>
        globalThis.phet.joist.ScreenshotGenerator.generateScreenshot(globalThis.phet.joist.sim, "image/png"),
      );
      if (!dataUrl?.startsWith("data:image/png")) throw new Error("ScreenshotGenerator returned no PNG data");
      await writeFile(opts.out, Buffer.from(dataUrl.split(",")[1], "base64"));
    }
    console.log(
      `ok  ${opts.out}  (${opts.width}x${opts.height}, screen ${screen}` +
        (pageErrors.length ? `, ${pageErrors.length} page error(s)` : "") +
        ")",
    );
    if (pageErrors.length) {
      console.log("    first error:", pageErrors[0].split("\n")[0]);
    }
  } catch (err) {
    console.error("FAIL", opts.out, "-", err.message);
    exitCode = 1;
  } finally {
    await browser.close();
    local?.server?.close();
  }
  return exitCode;
}

main().then((code) => process.exit(code));
