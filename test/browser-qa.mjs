// Local browser QA: layout at 3 widths in light + dark, then the real flow (create -> organizer -> participant unwrap -> wishlist).
// Usage: BASE=http://127.0.0.1:8798/ node test/browser-qa.mjs
import puppeteer from "/home/kuda/work/zim-platform/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import fs from "node:fs";
const BASE = process.env.BASE || "http://127.0.0.1:8798/";
const OUT = process.env.OUT || "/home/kuda/.hermes/cache/scratch/santa-qa";
fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/home/kuda/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell",
  args: ["--no-sandbox", "--force-color-profile=srgb"],
});
const report = { layout: {}, flow: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const audit = (page) => page.evaluate(() => {
  const vw = innerWidth;
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest("[hidden]"); };
  return {
    overflowX: document.documentElement.scrollWidth > vw,
    wide: [...document.querySelectorAll("body *")].filter((e) => visible(e) && !e.closest(".sr,.skip,.gift") && (e.getBoundingClientRect().right > vw + 1)).map((e) => e.tagName + "." + e.className).slice(0, 5),
    smallTargets: [...document.querySelectorAll("a,button,input,select,textarea,summary")].filter((e) => visible(e) && !e.closest(".foot,.sr,.skip") && e.getBoundingClientRect().height < 40).map((e) => `${e.tagName}#${e.id}.${e.className}(${Math.round(e.getBoundingClientRect().height)})`).slice(0, 8),
    wrappedBtns: [...document.querySelectorAll(".btn")].filter((b) => visible(b) && b.getBoundingClientRect().height > 64).map((b) => b.textContent.trim()),
    hiddenShown: [...document.querySelectorAll("[hidden]")].filter((e) => getComputedStyle(e).display !== "none").map((e) => e.id || e.className),
    fonts: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family),
    icons: [...document.querySelectorAll("svg.ico use")].filter((u) => !document.querySelector(u.getAttribute("href"))).length,
    dashes: /[\u2013\u2014]/.test(document.body.innerText),
  };
});

const watch = (page, errors) => {
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => r.status() >= 400 && errors.push(r.status() + " " + r.url()));
};

for (const scheme of ["light", "dark"]) {
  for (const [name, w, h] of [["mobile", 390, 844], ["tablet", 820, 1180], ["desktop", 1440, 900]]) {
    const page = await browser.newPage();
    const errors = [];
    watch(page, errors);
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
    await page.setViewport({ width: w, height: h });
    await page.goto(BASE, { waitUntil: "networkidle0" });
    await sleep(400);
    report.layout[`${scheme}-${name}`] = { ...(await audit(page)), errors };
    await page.screenshot({ path: `${OUT}/home-${scheme}-${name}.png` });
    if (scheme === "light") await page.screenshot({ path: `${OUT}/home-${scheme}-${name}-full.png`, fullPage: true });
    await page.close();
  }
}

// ---- real flow on mobile
const page = await browser.newPage();
const errors = [];
watch(page, errors);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(BASE, { waitUntil: "networkidle0" });

// empty submit shows inline errors
await page.click("#create-submit");
report.flow.emptyErrors = await page.evaluate(() => [...document.querySelectorAll(".err:not([hidden])")].map((e) => e.textContent));

await page.type("#f-title", "Paradzayi Family Christmas");
await page.type("#f-budget", "US$20");
await page.$eval("#f-date", (e) => { e.value = "2026-12-24"; });
await page.type("#f-note", "Gifts under the tree at Gogo's after lunch.");
for (const n of ["Tendai", "Rufaro"]) { await page.type("#f-person", n); await page.keyboard.press("Enter"); }
// paste a list
await page.focus("#f-person");
await page.evaluate(() => {
  const dt = new DataTransfer(); dt.setData("text/plain", "Chipo\nTafadzwa\nNyasha\nFarai\nrufaro");
  document.getElementById("f-person").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
report.flow.chips = await page.$$eval("#people-list .chip span", (s) => s.map((x) => x.textContent));
report.flow.dupeMsg = await page.$eval("#f-people-err", (e) => !e.hidden && e.textContent);
await page.select("#f-apart-a", "Tendai");
await page.select("#f-apart-b", "Rufaro");
await page.click("#add-apart");
report.flow.pairs = await page.$$eval("#apart-list li span", (s) => s.map((x) => x.textContent));
await page.evaluate(() => document.getElementById("create").scrollIntoView());
await page.screenshot({ path: `${OUT}/flow-1-form.png`, fullPage: false });
await page.click("#create-submit");
await page.waitForSelector("#org-body:not([hidden])", { timeout: 8000 });
await sleep(300);
report.flow.orgUrl = page.url().replace(/\/o\/.+/, "/o/:token");
report.flow.org = await page.evaluate(() => ({
  title: document.getElementById("org-title").textContent,
  meta: [...document.querySelectorAll("#org-meta li")].map((l) => l.textContent),
  people: [...document.querySelectorAll(".person")].map((p) => p.querySelector(".person-name").textContent + ":" + p.querySelector(".state").textContent),
  wa: decodeURIComponent(document.querySelector(".person .btn").href).slice(0, 400),
  progress: document.getElementById("org-progress").textContent,
  toast: document.getElementById("toast").textContent,
}));
report.flow.orgAudit = await audit(page);
await page.screenshot({ path: `${OUT}/flow-2-organizer.png`, fullPage: true });

// grab links via the API the page used (the page shows them only inside share messages)
const orgToken = page.url().split("/o/")[1];
const links = await page.evaluate(async (t) => (await (await fetch(`/api/organizer/${t}`)).json()).people.map((p) => [p.name, p.link]), orgToken);

// participant: Rufaro writes a wishlist first
const p2 = await browser.newPage();
watch(p2, errors);
await p2.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const rufaro = links.find(([n]) => n === "Rufaro")[1];
await p2.goto(`${BASE}p/${rufaro}`, { waitUntil: "networkidle0" });
await p2.waitForSelector("#p-body:not([hidden])");
await p2.type("#p-wishlist", "A good novel\nRooibos tea\nWarm socks (size 6)");
await p2.click("#wish-save");
await sleep(500);
report.flow.wishStatus = await p2.$eval("#wish-status", (e) => e.textContent);

// everyone else unwraps; find who drew Rufaro and screenshot their reveal
const drawn = {};
for (const [name, link] of links) {
  await p2.goto(`${BASE}p/${link}`, { waitUntil: "networkidle0" });
  await p2.waitForSelector("#p-body:not([hidden])");
  if (name === "Tendai") await p2.screenshot({ path: `${OUT}/flow-3-person-before.png` });
  await p2.click("#p-unwrap");
  await p2.waitForSelector("#p-gift.is-open");
  await sleep(900);
  drawn[name] = await p2.$eval("#p-recipient", (e) => e.textContent);
  if (drawn[name] === "Rufaro") {
    report.flow.santaOfRufaroSees = await p2.$eval("#p-recipient-wish", (e) => e.textContent);
    report.flow.personAudit = await audit(p2);
    await p2.screenshot({ path: `${OUT}/flow-4-person-revealed.png` });
    await p2.screenshot({ path: `${OUT}/flow-4-person-revealed-full.png`, fullPage: true });
  }
}
report.flow.drawn = drawn;
report.flow.valid = Object.keys(drawn).every((g) => drawn[g] !== g) && new Set(Object.values(drawn)).size === links.length && drawn.Tendai !== "Rufaro" && drawn.Rufaro !== "Tendai";

// organizer sees everyone unwrapped + locked
await page.reload({ waitUntil: "networkidle0" });
await page.waitForSelector("#org-body:not([hidden])");
report.flow.orgAfter = await page.evaluate(() => ({
  progress: document.getElementById("org-progress").textContent,
  locked: !document.getElementById("org-locked").hidden,
  editorsHidden: document.getElementById("org-editors").hidden,
  pageText: document.body.innerText.includes("Rufaro") && document.body.innerText,
}));
// the organizer page must never show pairings: check no "X -> Y" style leak by comparing against drawn map
report.flow.orgLeak = Object.entries(drawn).some(([g, r]) => report.flow.orgAfter.pageText.includes(`${g} gives`) || report.flow.orgAfter.pageText.includes(`${g} → ${r}`));
delete report.flow.orgAfter.pageText;
await page.screenshot({ path: `${OUT}/flow-5-organizer-after.png`, fullPage: true });

// dark participant screenshot
await p2.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
await p2.reload({ waitUntil: "networkidle0" });
await p2.click("#p-unwrap");
await sleep(900);
await p2.screenshot({ path: `${OUT}/flow-6-person-dark.png` });

// organizer edits through the UI on a fresh draw (add, keep apart, redraw, remove)
{
  const o = await browser.newPage();
  watch(o, errors);
  o.on("dialog", (d) => d.accept());
  await o.setViewport({ width: 1280, height: 900 });
  await o.goto(BASE, { waitUntil: "networkidle0" });
  const t = await o.evaluate(async () => (await (await fetch("/api/draws", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Office", people: ["Ana", "Ben", "Cleo"] }) })).json()).organizer);
  await o.goto(`${BASE}o/${t}`, { waitUntil: "networkidle0" });
  await o.waitForSelector("#org-body:not([hidden])");
  const names = () => o.$$eval(".person-name", (n) => n.map((x) => x.textContent));
  await o.type("#o-person", "Dumi"); await o.keyboard.press("Enter"); await sleep(600);
  const afterAdd = await names();
  const ids = await o.$$eval("#o-apart-a option", (x) => x.map((y) => y.value).filter(Boolean));
  await o.select("#o-apart-a", ids[0]); await o.select("#o-apart-b", ids[1]); await o.click("#o-add-apart"); await sleep(600);
  const pairs = await o.$$eval("#o-apart-list li span", (x) => x.map((y) => y.textContent));
  await o.click("#o-redraw"); await sleep(600);
  await o.click(".person-remove"); await sleep(800);
  const afterRemove = await names();
  const pairsAfterRemove = await o.$$eval("#o-apart-list li", (x) => x.length);
  await o.screenshot({ path: `${OUT}/flow-7-organizer-desktop.png`, fullPage: true });
  report.flow.orgEdits = { afterAdd, pairs, afterRemove, pairsAfterRemove, error: await o.$eval("#org-error", (e) => !e.hidden && e.textContent) };
  await o.close();
}

// bad link
await p2.goto(`${BASE}p/AAAAAAAAAAAAAAAAAAAAAA`, { waitUntil: "networkidle0" });
await sleep(300);
report.flow.badLink = await p2.$eval("#err-title", (e) => e.textContent);
report.flow.errors = errors.filter((e) => !e.includes("/api/p/AAAA") && !/404 \(Not Found\)/.test(e));
console.log(JSON.stringify(report, null, 2));
await browser.close();
