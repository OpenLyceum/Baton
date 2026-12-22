import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { createServer as httpServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import catalog from "../structure/repos.json" with { type: "json" };

const baton = dirname(dirname(fileURLToPath(import.meta.url)));
const workspace = resolve(process.env.FLEET_WORKSPACE || dirname(baton));
const sims = catalog.repos.filter((r) => r.isSimulation && r.framework === "SceneryStack");
const host = "127.0.0.1";
const route = "/a11y-view/";

function installed(name) {
  return existsSync(resolve(workspace, name, "node_modules/vite/package.json"));
}

// Only this Vite instance needs to allow its own viewer to frame the sim.
function viewerPlugin(name) {
  const files = new Map(
    ["index.html", "viewer.js", "viewer.css"].map((file) => [
      route + (file === "index.html" ? "" : file),
      readFileSync(resolve(baton, "tools/a11y-view", file), "utf8").replaceAll("{{SIM}}", name),
    ]),
  );
  return {
    name: "baton-a11y-view",
    configResolved(config) {
      config.server.headers ??= {};
      const headers = config.server.headers;
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === "content-security-policy") {
          headers[key] = headers[key].replace(/frame-ancestors\s+'none'/i, "frame-ancestors 'self'");
        }
        if (key.toLowerCase() === "x-frame-options") headers[key] = "SAMEORIGIN";
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url.split("?")[0];
        if (!files.has(path)) return next();
        const type = path.endsWith(".js") ? "javascript" : path.endsWith(".css") ? "css" : "html";
        res.writeHead(200, {
          ...server.config.server.headers,
          "Content-Type": `text/${type}; charset=utf-8`,
          "Cache-Control": "no-store",
        });
        res.end(files.get(path));
      });
    },
  };
}

export async function launch(name) {
  if (!sims.some((r) => r.name === name)) throw Error(`Unknown SceneryStack simulation: ${name}`);
  const root = resolve(workspace, name);
  if (!installed(name)) throw Error(`Check FLEET_WORKSPACE and install dependencies in ${root}`);
  const require = createRequire(resolve(root, "package.json"));
  const { createServer } = await import(pathToFileURL(require.resolve("vite")).href);
  const server = await createServer({
    root,
    base: "/",
    plugins: [viewerPlugin(name)],
    server: { host, port: 0, open: false },
  });
  try {
    await server.listen();
    const url = new URL(route, server.resolvedUrls.local[0]).href;
    console.log(`${name} viewer: ${url}`);
    return { server, url };
  } catch (error) {
    await server.close();
    throw error;
  }
}

// One launcher owns one simulation. Close the picker after redirecting the browser.
async function pick() {
  const available = sims.filter((r) => installed(r.name));
  if (!available.length) throw Error(`No installed simulations in ${workspace}. Check FLEET_WORKSPACE.`);
  let busy = false;
  let origin;
  const picker = httpServer(async (req, res) => {
    if (req.headers.host !== new URL(origin).host) return res.writeHead(403).end();
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      });
      return res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
        <title>OpenLyceum accessibility viewer</title>
        <style>body{font:18px system-ui;color:#17334a;margin:10vh auto;padding:1rem;max-width:36rem}
        select,button{font:inherit;padding:.6rem;margin-top:1rem}button{background:#145778;color:white;border:none}</style>
        <h1>OpenLyceum accessibility viewer</h1>
        <form method="post"><label>Installed simulation<br><select name="sim">
        ${available.map((r) => `<option>${r.name}</option>`).join("")}
        </select></label> <button>Inspect</button></form></html>`);
    }
    if (req.method !== "POST" || req.url !== "/" || req.headers.origin !== origin || busy) {
      return res.writeHead(403).end();
    }
    busy = true;
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 256) throw Error("Invalid selection");
      }
      const { url } = await launch(new URLSearchParams(body).get("sim"));
      res.writeHead(303, { Location: url }).end();
      picker.close();
    } catch (error) {
      busy = false;
      res.writeHead(400, { "Content-Type": "text/plain" }).end(error.message);
    }
  });
  picker.listen(0, host);
  await once(picker, "listening");
  origin = `http://${host}:${/** @type {import("node:net").AddressInfo} */ (picker.address()).port}`;
  console.log(`Choose a simulation: ${origin}/`);
}

if (import.meta.main) {
  const name = process.argv[2];
  await (name ? launch(name) : pick()).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
