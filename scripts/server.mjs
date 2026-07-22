import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const requestedRoot = process.argv[2] || "src";
const root = resolve(requestedRoot === "src" ? "." : requestedRoot);
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".webp": "image/webp", ".mov": "video/quicktime", ".xml": "application/xml", ".txt": "text/plain" };

const port = Number(process.env.AIPM_PORT || 4173);
createServer((req, res) => {
  let pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (requestedRoot === "src") {
    if (pathname.startsWith("/assets/") || pathname.startsWith("/frames/") || pathname === "/og.png") pathname = `/public${pathname}`;
    else if (pathname === "/config.js") {
      res.writeHead(200, { "content-type": mime[".js"] });
      res.end(`window.AIPMLAB_CONFIG={formEndpoint:${JSON.stringify(process.env.PUBLIC_FORM_ENDPOINT || "")},analyticsId:${JSON.stringify(process.env.PUBLIC_ANALYTICS_ID || "")}};`);
      return;
    } else pathname = `/src${pathname === "/" ? "/index.html" : pathname}`;
  } else if (pathname === "/") pathname = "/index.html";
  const file = normalize(join(root, pathname));
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404); res.end("Not found"); return;
  }
  const type = mime[extname(file).toLowerCase()] || "application/octet-stream";
  const size = statSync(file).size;
  const range = req.headers.range;
  if (range) {
    const [startText, endText] = range.replace("bytes=", "").split("-");
    const start = Number(startText);
    const end = endText ? Number(endText) : size - 1;
    res.writeHead(206, { "content-type": type, "content-length": end - start + 1, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "cache-control": "no-cache" });
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { "content-type": type, "content-length": size, "accept-ranges": "bytes", "cache-control": "no-cache" });
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`Local URL: http://127.0.0.1:${port}`));
