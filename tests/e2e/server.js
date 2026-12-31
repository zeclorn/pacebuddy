/*
 * Tiny zero-dependency static server for the browser tests. It serves
 * public/ and applies the headers from public/_headers, so the tests run
 * under the same Content-Security-Policy as the live site.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../../public");
const PORT = Number(process.env.PORT) || 4173;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

// Reads the indented "Name: value" lines under the "/*" rule.
const readSiteHeaders = () => {
  const headers = {};
  let inAllPathsRule = false;
  for (const line of fs.readFileSync(path.join(ROOT, "_headers"), "utf8").split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      inAllPathsRule = line.trim() === "/*";
      continue;
    }
    if (!inAllPathsRule) continue;
    const separator = line.indexOf(":");
    headers[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return headers;
};

const siteHeaders = readSiteHeaders();

http
  .createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch (error) {
      response.writeHead(400).end();
      return;
    }
    if (pathname.endsWith("/")) pathname += "index.html";

    const file = path.join(ROOT, pathname);
    const type = TYPES[path.extname(file)];
    // Stay inside public/ and only serve known site file types.
    if (!file.startsWith(ROOT + path.sep) || !type || !fs.existsSync(file)) {
      // Same behaviour as Cloudflare Pages: unknown paths get 404.html.
      response.writeHead(404, { ...siteHeaders, "Content-Type": TYPES[".html"] });
      fs.createReadStream(path.join(ROOT, "404.html")).pipe(response);
      return;
    }

    response.writeHead(200, { ...siteHeaders, "Content-Type": type });
    fs.createReadStream(file).pipe(response);
  })
  .listen(PORT, "127.0.0.1", () => {
    console.log(`Pace Buddy test server on http://127.0.0.1:${PORT}`);
  });
