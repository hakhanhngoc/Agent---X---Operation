import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import httpProxy from "http-proxy";
const createProxyServer = httpProxy.createProxyServer ?? httpProxy.default?.createProxyServer ?? httpProxy;

const DIST = process.argv[2];
const PORT = Number(process.argv[3]);
const BE = process.argv[4];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js":   "text/javascript; charset=utf-8",
  ".mjs":  "text/javascript; charset=utf-8",
  ".css":  "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg":  "image/svg+xml",
  ".ico":  "image/x-icon",
  ".map":  "application/json",
  ".png":  "image/png",
  ".woff2": "font/woff2",
};

const proxy = createProxyServer({ target: BE, changeOrigin: true, ws: true });
proxy.on("error", (err, _req, res) => { res.writeHead(502); res.end("proxy error: " + err.message); });

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api") || req.url.startsWith("/ws") || req.url.startsWith("/actuator") || req.url.startsWith("/.well-known")) {
    proxy.web(req, res);
    return;
  }
  let urlPath = req.url.split("?")[0];
  let filePath = path.join(DIST, urlPath === "/" ? "index.html" : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, "index.html"); // SPA fallback
  }
  const ext = path.extname(filePath).toLowerCase();
  res.setHeader("Content-Type", MIME[ext] ?? "application/octet-stream");
  fs.createReadStream(filePath).pipe(res);
});
server.on("upgrade", (req, sock, head) => proxy.ws(req, sock, head));
server.listen(PORT, () => console.log("serving " + DIST + " on " + PORT + " (proxy → " + BE + ")"));
