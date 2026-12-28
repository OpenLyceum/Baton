// Run from Baton after building each named simulation. No network access needed.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { startDistServer } from "./lib/serve-dist.mjs";

const names = process.argv.slice(2);
assert(names.length, "Supply one or more simulation repository names");
const browser = await chromium.launch({ args: ["--enable-unsafe-webgpu", "--enable-unsafe-swiftshader"] });

async function check(name) {
  const mount = `/${name}/`;
  const { server, origin } = await startDistServer(resolve(import.meta.dirname, "..", "..", name, "dist"), { mount });
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(15000);
  try {
    // Use the real book and simulation origins with locally built content.
    const book = "https://quadriviumpress.github.io";
    const site = "https://openlyceum.github.io";
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === book) {
        await route.fulfill({ contentType: "text/html", body: `<iframe src="${site}${mount}"></iframe>` });
      } else if (url.origin === site && url.pathname.startsWith(mount)) {
        const response = await route.fetch({ url: origin + url.pathname + url.search });
        await route.fulfill({ response });
      } else {
        await route.abort();
      }
    });
    await page.goto(book);
    const frame = page.frames().find((candidate) => candidate.url().startsWith(site));
    assert(frame, "Missing simulation");
    await frame.waitForFunction(() => globalThis.phet?.joist?.sim?.isConstructionCompleteProperty.value);
    const sim = await frame.evaluateHandle(() => globalThis.phet.joist.sim);
    const profile = () => sim.evaluate((value) => value.preferencesModel.visualModel.colorProfileProperty.value);
    const send = async (data) =>
      page.evaluate(({ site, data }) => window.frames[0].postMessage(data, site), { site, data });
    const type = "openlyceum:setColorProfile";
    assert.equal(await profile(), "default");
    await frame.evaluate(
      ({ book, type }) => {
        const data = { type, profile: "projector" };
        for (const options of [
          { origin: `${book}.example.org`, source: parent, data },
          { origin: book, source: window, data },
          { origin: book, source: parent, data: { ...data, type: "other" } },
          { origin: book, source: parent, data: { type, profile: "unsupported" } },
        ]) {
          window.dispatchEvent(new MessageEvent("message", options));
        }
      },
      { book, type },
    );
    assert.equal(await profile(), "default", "Unexpected message changed the profile");
    for (const next of ["projector", "default"]) {
      await send({ type, profile: next });
      await frame.waitForFunction(
        ({ sim, next }) => sim.preferencesModel.visualModel.colorProfileProperty.value === next,
        { sim, next },
      );
      assert(await sim.evaluate((value) => value === globalThis.phet.joist.sim));
    }
    assert.equal(frame.url(), site + mount);
    console.log(name, "passed");
  } finally {
    await page.close();
    server.close();
  }
}

try {
  for (const name of names) {
    try {
      await check(name);
    } catch (error) {
      console.error(name, error);
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
}
