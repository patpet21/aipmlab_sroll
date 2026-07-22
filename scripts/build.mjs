import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const src = new URL("../src/", import.meta.url);
const out = new URL("../dist/", import.meta.url);
const client = new URL("client/", out);
const assets = new URL("../public/assets/", import.meta.url);
const hosting = JSON.parse(await readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"));
const siteUrl = (process.env.PUBLIC_SITE_URL || "https://your-domain.example").replace(/\/$/, "");

await rm(out, { recursive: true, force: true });
await mkdir(new URL("assets/", client), { recursive: true });
await mkdir(new URL("server/", out), { recursive: true });

for (const file of ["index.html", "styles.css", "script.js", "robots.txt", "sitemap.xml"]) {
  const source = await readFile(new URL(file, src), "utf8");
  await writeFile(new URL(file, client), source.replaceAll("__SITE_URL__", siteUrl));
}
await cp(assets, new URL("assets/", client), { recursive: true });
await cp(new URL("../public/frames/", import.meta.url), new URL("frames/", client), { recursive: true });
await cp(new URL("../public/og.png", import.meta.url), new URL("og.png", client));
await writeFile(new URL("config.js", client), `window.AIPMLAB_CONFIG=${JSON.stringify({
  formEndpoint: process.env.PUBLIC_FORM_ENDPOINT || "",
  analyticsId: process.env.PUBLIC_ANALYTICS_ID || "",
})};\n`);

const worker = `export default { async fetch(request, env) {
  const url = new URL(request.url);
  if (url.pathname === '/api/assessment' && request.method === 'POST') {
    const endpoint = env.FORM_ENDPOINT;
    if (!endpoint) return Response.json({ error: 'Form destination is not configured.' }, { status: 503 });
    const body = await request.text();
    return fetch(endpoint, { method: 'POST', headers: { 'content-type': request.headers.get('content-type') || 'application/json' }, body });
  }
  return env.ASSETS.fetch(request);
}};\n`;
await writeFile(new URL("server/index.js", out), worker);
await mkdir(new URL(".openai/", out), { recursive: true });
await writeFile(new URL(".openai/hosting.json", out), JSON.stringify({ project_id: hosting.project_id }, null, 2));
console.log(`Built ${join(new URL(out).pathname, "")} for ${siteUrl}`);
