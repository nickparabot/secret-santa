// Local browser QA: layout at 3 widths in light + dark, then the real flow
// (create -> organizer -> send state -> participant unwrap -> wishlist -> cover up -> locked organizer -> delete).
// Usage: BASE=http://127.0.0.1:8798/ CHROME_PATH=/path/to/chrome node test/browser-qa.mjs
// Needs a dev server with a migrated local D1 (see README) and playwright-core (devDependency).
import { chromium } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://127.0.0.1:8798/";
const OUT = process.env.OUT || "/tmp/santa-qa";
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--force-color-profile=srgb"] });
const report = { layout: {}, flow: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const audit = (page) => page.evaluate(() => {
  const vw = innerWidth;
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return {
    overflowX: document.documentElement.scrollWidth > vw,
    wide: [...document.querySelectorAll("body *")].filter((e) => visible(e) && !e.closest(".sr,.skip,.wrapping") && e.getBoundingClientRect().right > vw + 1).map((e) => e.tagName + "." + e.className).slice(0, 5),
    smallTargets: [...document.querySelectorAll("a,button,input,select,textarea,summary")].filter((e) => visible(e) && !e.closest(".foot,.sr,.skip") && e.getBoundingClientRect().height < 40).map((e) => `${e.tagName}#${e.id}.${e.className}(${Math.round(e.getBoundingClientRect().height)})`).slice(0, 8),
    wrappedBtns: [...document.querySelectorAll(".btn")].filter((b) => visible(b) && b.getBoundingClientRect().height > 72).map((b) => b.textContent.trim()).slice(0, 5),
    hiddenShown: [...document.querySelectorAll("[hidden]")].filter((e) => getComputedStyle(e).display !== "none").map((e) => e.id || e.className),
    fonts: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family),
    missingIcons: [...document.querySelectorAll("svg.ico use")].filter((u) => !document.querySelector(u.getAttribute("href"))).length,
    dashes: /[\u2013\u2014]/.test(document.body.innerText),
    pageOverflowY: document.documentElement.scrollHeight - innerHeight,
  };
});

const watch = (page, bag) => {
  page.on("console", (m) => m.type() === "error" && bag.push(m.text()));
  page.on("pageerror", (e) => bag.push(String(e)));
  page.on("response", (r) => r.status() >= 400 && bag.push(r.status() + " " + r.url()));
  page.on("dialog", (d) => { bag.push("native dialog: " + d.message()); d.dismiss(); });
};

const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });

// ---------------------------------------------------------------- layout
for (const scheme of ["light", "dark"]) {
  for (const [name, w, h] of [["mobile", 390, 844], ["tablet", 768, 1024], ["desktop", 1440, 900]]) {
    const page = await context.newPage();
    const errors = [];
    watch(page, errors);
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await sleep(300);
    report.layout[`${scheme}-${name}`] = { ...(await audit(page)), errors };
    await page.screenshot({ path: `${OUT}/home-${scheme}-${name}.png` });
    await page.close();
  }
}

// ---------------------------------------------------------------- real flow on a phone
const page = await context.newPage();
const flowErrors = [];
watch(page, flowErrors);
await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE, { waitUntil: "networkidle" });

// empty submit shows inline errors, not a dead button
await page.click("#create-submit");
report.flow.emptyErrors = await page.evaluate(() => [...document.querySelectorAll(".err:not([hidden])")].map((e) => e.textContent));

await page.fill("#f-title", "Paradzayi Family Christmas");
await page.fill("#f-budget", "US$20");
await page.fill("#f-date", "2026-12-24");
await page.fill("#f-note", "Gifts under the tree at Gogo's after lunch.");
for (const n of ["Tendai", "Rufaro"]) { await page.fill("#f-person", n); await page.press("#f-person", "Enter"); }
// paste a list, including a duplicate in another case
await page.focus("#f-person");
await page.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData("text/plain", "Chipo\nTafadzwa\nNyasha\nFarai\nrufaro");
  document.getElementById("f-person").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
report.flow.names = await page.$$eval("#people-list .tag-name", (s) => s.map((x) => x.textContent));
report.flow.dupeMsg = await page.$eval("#people-err", (e) => (!e.hidden ? e.textContent : null));
// keep apart: two tags on screen, no selects
await page.click('#apart-pick button[aria-label="Tendai"]');
await page.click('#apart-pick button[aria-label="Rufaro"]');
report.flow.pairs = await page.$$eval("#apart-list li span", (s) => s.map((x) => x.textContent));
await page.screenshot({ path: `${OUT}/flow-1-form.png` });

await page.click("#create-submit");
await page.waitForSelector("#org-body:not([hidden])", { timeout: 8000 });
await sleep(300);
report.flow.orgUrl = page.url().replace(/\/o\/.+/, "/o/:token");
report.flow.org = await page.evaluate(() => ({
  title: document.getElementById("org-title").textContent,
  meta: [...document.querySelectorAll("#org-meta span")].map((l) => l.textContent),
  people: [...document.querySelectorAll(".person")].map((p) => p.querySelector(".tag-name").textContent + ":" + p.querySelector(".state").textContent.trim()),
  wa: decodeURIComponent(document.querySelector("#org-wa").href).slice(0, 300),
  progress: document.getElementById("org-progress").textContent,
  toast: document.getElementById("toast").textContent,
  device: JSON.parse(localStorage.getItem("secret-santa.draws") || "[]").length,
}));
report.flow.orgAudit = await audit(page);
await page.screenshot({ path: `${OUT}/flow-2-organizer.png`, fullPage: true });

// "Sent" is device-local: copying a link marks that person sent, and the row offers "Send again"
await page.click('.person-actions button[aria-label^="Copy"]');
await sleep(300);
report.flow.afterCopy = await page.$$eval(".person", (ps) => ps.map((p) => p.querySelector(".tag-name").textContent + ":" + p.querySelector(".state").textContent.trim() + ":" + p.querySelector(".person-actions .btn").textContent.trim()));
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#org-body:not([hidden])");
report.flow.sentSurvivesReload = await page.$$eval(".state", (s) => s.map((x) => x.textContent.trim()));

// links come from the API the page used (the page only shows them inside share messages)
const orgToken = page.url().split("/o/")[1].split("?")[0];
const links = await page.evaluate(async (t) => (await (await fetch(`/api/organizer/${t}`)).json()).people.map((p) => [p.name, p.link]), orgToken);

// participant: Rufaro writes a wishlist first, so her Santa sees it
const p2 = await context.newPage();
watch(p2, flowErrors);
await p2.setViewportSize({ width: 390, height: 844 });
const rufaro = links.find(([n]) => n === "Rufaro")[1];
await p2.goto(`${BASE}p/${rufaro}`, { waitUntil: "networkidle" });
await p2.waitForSelector("#p-body:not([hidden])");
await p2.fill("#p-wishlist", "A good novel\nRooibos tea\nWarm socks (size 6)");
await p2.click("#wish-save");
await p2.waitForFunction(() => document.getElementById("wish-status").textContent.startsWith("Saved"));
report.flow.wishStatus = await p2.$eval("#wish-status", (e) => e.textContent);

// everyone unwraps; find who drew Rufaro and record the reveal
const drawn = {};
for (const [name, link] of links) {
  await p2.goto(`${BASE}p/${link}`, { waitUntil: "networkidle" });
  await p2.waitForSelector("#p-body:not([hidden])");
  if (name === "Tendai") await p2.screenshot({ path: `${OUT}/flow-3-person-before.png` });
  await p2.click("#p-unwrap");
  await p2.waitForSelector("#p-tag.is-open");
  await sleep(900);
  drawn[name] = await p2.$eval("#p-recipient", (e) => e.textContent);
  if (drawn[name] === "Rufaro") {
    report.flow.santaOfRufaroSees = await p2.$eval("#their-wish", (e) => e.textContent);
    report.flow.personAudit = await audit(p2);
    await p2.screenshot({ path: `${OUT}/flow-4-person-revealed.png`, fullPage: true });
  }
}
report.flow.drawn = drawn;
report.flow.valid = Object.keys(drawn).every((g) => drawn[g] !== g) && new Set(Object.values(drawn)).size === links.length && drawn.Tendai !== "Rufaro" && drawn.Rufaro !== "Tendai";

// cover up, then re-open: the same name, no extra reveal
// (this is also the return visit: every participant above has already unwrapped)
await p2.goto(`${BASE}p/${links[0][1]}`, { waitUntil: "networkidle" });
await p2.waitForSelector("#p-body:not([hidden])");
await p2.waitForSelector("#p-tag.is-open");
await sleep(800);
const first = await p2.$eval("#p-recipient", (e) => e.textContent);
report.flow.returnVisit = await p2.evaluate(() => ({
  open: document.getElementById("p-tag").classList.contains("is-open"),
  button: document.getElementById("p-unwrap").textContent,
  guard: document.getElementById("p-guard").textContent,
  guardHidden: document.getElementById("p-guard").hidden,
}));
await p2.click("#p-hide");
await sleep(600);
report.flow.covered = await p2.evaluate(() => ({ open: document.getElementById("p-tag").classList.contains("is-open"), hideHidden: document.getElementById("p-hide").hidden, focus: document.activeElement.id, button: document.getElementById("p-unwrap").textContent, guardHidden: document.getElementById("p-guard").hidden }));
await p2.screenshot({ path: `${OUT}/flow-4b-person-return-covered.png`, fullPage: true });
await p2.click("#p-unwrap");
await sleep(900);
report.flow.reopened = (await p2.$eval("#p-recipient", (e) => e.textContent)) === first;

// organizer sees everyone unwrapped and locked
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#org-body:not([hidden])");
report.flow.orgAfter = await page.evaluate(() => ({
  progress: document.getElementById("org-progress").textContent,
  locked: !document.getElementById("org-locked").hidden,
  addHidden: document.getElementById("o-add-block").hidden,
  redrawHidden: document.getElementById("o-redraw-block").hidden,
  peopleHidden: document.getElementById("org-people").hidden,
  text: document.body.innerText,
}));
report.flow.orgLeak = Object.entries(drawn).some(([g, r]) => report.flow.orgAfter.text.includes(`${g} gives ${r}`) || report.flow.orgAfter.text.includes(`${g} → ${r}`) || report.flow.orgAfter.text.includes(`${g}: ${r}`));
delete report.flow.orgAfter.text;
await page.screenshot({ path: `${OUT}/flow-5-organizer-after.png`, fullPage: true });

// dark participant
await p2.emulateMedia({ colorScheme: "dark" });
await p2.reload({ waitUntil: "networkidle" });
await p2.waitForSelector("#p-body:not([hidden])");
await p2.screenshot({ path: `${OUT}/flow-6-person-dark.png` });

// organizer edits on a fresh draw: add, keep apart, redraw, remove, delete, all in-page dialogs
{
  const o = await context.newPage();
  watch(o, flowErrors);
  await o.setViewportSize({ width: 1280, height: 900 });
  await o.goto(BASE, { waitUntil: "networkidle" });
  const t = await o.evaluate(async () => (await (await fetch("/api/draws", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Office", people: ["Ana", "Ben", "Cleo"] }) })).json()).organizer);
  await o.goto(`${BASE}o/${t}`, { waitUntil: "networkidle" });
  await o.waitForSelector("#org-body:not([hidden])");
  const names = () => o.$$eval(".person .tag-name", (n) => n.map((x) => x.textContent));
  await o.fill("#o-person", "Dumi");
  await o.press("#o-person", "Enter");
  await sleep(600);
  const afterAdd = await names();
  await o.click('#o-apart-pick button[aria-label="Ana"]');
  await o.click('#o-apart-pick button[aria-label="Ben"]');
  await sleep(600);
  const pairs = await o.$$eval("#o-apart-list li span", (x) => x.map((y) => y.textContent));
  await o.click("#o-redraw");
  await o.waitForSelector("#dialog[open]");
  await o.click("#dialog-ok");
  await sleep(600);
  await o.click("#org-edit");
  await o.click(".person-remove");
  await o.waitForSelector("#dialog[open]");
  await o.click("#dialog-ok");
  await sleep(800);
  const afterRemove = await names();
  const pairsAfterRemove = await o.$$eval("#o-apart-list li", (x) => x.length);
  await o.screenshot({ path: `${OUT}/flow-7-organizer-desktop.png`, fullPage: true });
  await o.click("#o-delete-block summary");
  await o.click("#o-delete");
  await o.waitForSelector("#dialog[open]");
  await o.click("#dialog-ok");
  await o.waitForSelector("#view-error:not([hidden])");
  const deleted = await o.$eval("#err-title", (e) => e.textContent);
  report.flow.orgEdits = { afterAdd, pairs, afterRemove, pairsAfterRemove, deleted, error: await o.$eval("#org-error", (e) => (!e.hidden ? e.textContent : null)) };
  await o.close();
}

// bad link
await p2.goto(`${BASE}p/AAAAAAAAAAAAAAAAAAAAAA`, { waitUntil: "networkidle" });
await sleep(300);
report.flow.badLink = await p2.$eval("#err-title", (e) => e.textContent);
report.flow.errors = flowErrors.filter((e) => !e.includes("/api/p/AAAA") && !/404 \(Not Found\)/.test(e));
console.log(JSON.stringify(report, null, 2));
await browser.close();
