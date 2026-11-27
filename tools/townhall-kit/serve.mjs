#!/usr/bin/env node
// Local static server that applies the folder's _headers file the way Cloudflare Pages
// does (exact paths only), so local tests match production, subfolders included.
//
//   node tools/townhall-kit/serve.mjs sites/comuni --port 8081
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, resolve, extname, sep } from "node:path";

const args = process.argv.slice(2);
const root = resolve(args[0] || ".");
const port = Number(args[args.indexOf("--port") + 1]) || 8080;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

/** Parse a Pages _headers file into {path: {header: value}}. */
async function loadHeaders() {
  const rules = {};
  let text = "";
  try {
    text = await readFile(join(root, "_headers"), "utf8");
  } catch {
    return rules;
  }
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      current = line.trim();
      rules[current] = rules[current] || {};
    } else if (current) {
      const i = line.indexOf(":");
      rules[current][line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return rules;
}

createServer(async (req, res) => {
  const rules = await loadHeaders();
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = resolve(join(root, path));
  if (!file.startsWith(root + sep) && file !== root) {
    res.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(file)).isDirectory()) {
      res.writeHead(301, { Location: `${path}/` }).end();
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file)] || "application/octet-stream",
      // Data files may be cached briefly, as Pages lets the browser reuse them.
      "Cache-Control": path.includes("/data/") ? "max-age=60" : "no-store",
      ...(rules[path] || {}),
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`Serving ${root} at http://127.0.0.1:${port}/`));
