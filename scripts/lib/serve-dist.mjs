import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

export function startDistServer(root, { mount = "/", crossOrigin = false } = {}) {
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, "http://localhost").pathname;
      if (!pathname.startsWith(mount)) {
        response.writeHead(404).end("Not found");
        return;
      }
      // A callback lets the update test switch builds without changing the origin.
      const rootPath = resolve(typeof root === "function" ? root() : root);
      const relativePath = decodeURIComponent(pathname.slice(mount.length)) || "index.html";
      const filePath = resolve(rootPath, relativePath);
      const file = filePath.startsWith(rootPath + sep) && (await stat(filePath));
      if (!file?.isFile()) {
        response.writeHead(404).end("Not found");
        return;
      }
      const extension = extname(filePath).toLowerCase();
      const headers = {
        "Content-Type": MIME[extension] || "application/octet-stream",
        "Cache-Control": "no-cache",
        ...(crossOrigin && { "Cross-Origin-Resource-Policy": "cross-origin" }),
      };
      let range;
      if (headers["Content-Type"].startsWith("video/")) {
        const { size } = file;
        headers["Accept-Ranges"] = "bytes";
        headers["Content-Length"] = size;
        // Browsers use single byte ranges to seek to a selected video frame.
        const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
        if (match) {
          const start = Number(match[1]);
          const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
          if (start > end) {
            response.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
            return;
          }
          range = { start, end };
          headers["Content-Length"] = end - start + 1;
          headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
        }
      }
      response.writeHead(range ? 206 : 200, headers);
      const stream = createReadStream(filePath, range);
      response.on("close", () => stream.destroy());
      stream.on("error", () => response.destroy());
      stream.pipe(response);
    } catch {
      response.writeHead(404).end("Not found");
    }
  });
  return new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
      resolvePromise({ server, port, origin: `http://127.0.0.1:${port}` });
    });
  });
}
