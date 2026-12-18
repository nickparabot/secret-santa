#!/usr/bin/env node
// Build: copy ./public to ./dist and inline the Phosphor icons used by the page as an SVG sprite (<use href="#i-name">).
import { readFileSync, writeFileSync, cpSync, rmSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });
// empty dist/ in place (removing the folder itself breaks a running `wrangler dev`)
for (const entry of readdirSync(dist)) rmSync(join(dist, entry), { recursive: true, force: true });
for (const entry of readdirSync(pub)) {
  if (entry === "icons" || entry === "index.html") continue;
  cpSync(join(pub, entry), join(dist, entry), { recursive: true });
}

let html = readFileSync(join(pub, "index.html"), "utf8");
const js = readFileSync(join(pub, "app.js"), "utf8");
const used = new Set([...`${html}\n${js}`.matchAll(/#i-([a-z-]+)/g)].map((m) => m[1]));
for (const m of js.matchAll(/icon\(\s*(?:[^)]*?\?\s*)?"([a-z-]+)"(?:\s*:\s*"([a-z-]+)")?/g)) { used.add(m[1]); if (m[2]) used.add(m[2]); }
const missing = [];
const symbols = [...used].sort().map((name) => {
  try {
    const svg = readFileSync(join(pub, "icons", `${name}.svg`), "utf8");
    const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
    const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
    return `<symbol id="i-${name}" viewBox="${viewBox}">${inner}</symbol>`;
  } catch { missing.push(name); return ""; }
});
if (missing.length) { console.error("missing icons:", missing.join(", ")); process.exit(1); }
html = html.replace("<!--icons-->", `<svg xmlns="http://www.w3.org/2000/svg" hidden>${symbols.join("")}</svg>`);
writeFileSync(join(dist, "index.html"), html);
console.log(`built dist/ (${used.size} icons, index.html ${html.length} bytes)`);
