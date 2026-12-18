// Tests: the draw algorithm, input validation, and the full API against an in-memory SQLite stand-in for D1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { makeAssignment, isValidAssignment } from "../src/draw.js";
import { validateDraw } from "../src/validate.js";
import { handleApi, privateHead } from "../src/worker.js";

// ---------------------------------------------------------------- draw
test("everyone gives once, receives once, never draws themselves", () => {
  for (let n = 3; n <= 60; n++) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    const a = makeAssignment(ids);
    assert.ok(isValidAssignment(ids, a), `n=${n}`);
  }
});

test("without exclusions the draw is one loop, so nobody swaps with their own Santa", () => {
  const ids = Array.from({ length: 12 }, (_, i) => i);
  for (let t = 0; t < 50; t++) {
    const a = makeAssignment(ids);
    let cur = 0;
    const seen = new Set();
    do { seen.add(cur); cur = a.get(cur); } while (cur !== 0);
    assert.equal(seen.size, ids.length);
  }
});

test("keep-apart pairs are respected both ways", () => {
  const ids = ["Tendai", "Rufaro", "Chipo", "Tafadzwa", "Nyasha", "Farai"];
  const apart = [["Tendai", "Rufaro"], ["Chipo", "Tafadzwa"], ["Nyasha", "Farai"]];
  for (let t = 0; t < 200; t++) {
    const a = makeAssignment(ids, apart);
    assert.ok(isValidAssignment(ids, a, apart));
    for (const [x, y] of apart) {
      assert.notEqual(a.get(x), y);
      assert.notEqual(a.get(y), x);
    }
  }
});

test("returns null when no valid draw exists", () => {
  assert.equal(makeAssignment(["a", "b"]), null); // too few
  // a is kept apart from everyone
  assert.equal(makeAssignment(["a", "b", "c", "d"], [["a", "b"], ["a", "c"], ["a", "d"]]), null);
});

test("heavily constrained draws fall back to the search and still succeed", () => {
  // 4 people, only one valid loop shape family left
  const ids = ["a", "b", "c", "d"];
  const apart = [["a", "b"], ["c", "d"], ["a", "c"]];
  const a = makeAssignment(ids, apart);
  assert.ok(isValidAssignment(ids, a, apart));
});

test("draws are spread across all possible recipients (not biased)", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const counts = {};
  for (let t = 0; t < 4000; t++) {
    const r = makeAssignment(ids).get("a");
    counts[r] = (counts[r] || 0) + 1;
  }
  assert.deepEqual(Object.keys(counts).sort(), ["b", "c", "d", "e"]);
  for (const c of Object.values(counts)) assert.ok(c > 800 && c < 1200, JSON.stringify(counts));
});

test("200 people with many exclusions is fast", () => {
  const ids = Array.from({ length: 200 }, (_, i) => i);
  const apart = Array.from({ length: 100 }, (_, i) => [2 * i, 2 * i + 1]);
  const t0 = performance.now();
  const a = makeAssignment(ids, apart);
  assert.ok(isValidAssignment(ids, a, apart));
  assert.ok(performance.now() - t0 < 500);
});

// ---------------------------------------------------------------- validation
test("validation trims, rejects too few people and duplicate names", () => {
  assert.equal(validateDraw({ title: "X", people: ["a", "b"] }).ok, false);
  const dup = validateDraw({ title: "X", people: ["Chipo", "chipo ", "Farai"] });
  assert.equal(dup.ok, false);
  assert.match(dup.errors.people, /share a name/);
  const ok = validateDraw({ title: "  Family  ", people: [" Tendai ", "Rufaro", "", "Chipo"], keepApart: [[0, 1], [0, 0], [5, 1], ["x", 1]], date: "2026-12-24" });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.title, "Family");
  assert.deepEqual(ok.data.people, ["Tendai", "Rufaro", "Chipo"]);
  assert.deepEqual(ok.data.keepApart, [[0, 1]]);
  assert.equal(validateDraw({ title: "X", people: ["a", "b", "c"], date: "2026-02-31" }).ok, false);
  assert.equal(validateDraw({ people: ["a", "b", "c"] }).ok, false);
});

// ---------------------------------------------------------------- API (D1 shim on node:sqlite)
function makeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: r.changes } }; },
  });
  return {
    raw: db,
    prepare: (sql) => stmt(sql),
    batch: async (stmts) => {
      db.exec("BEGIN");
      try {
        const out = stmts.map((s) => db.prepare(s.sql).run(...s.args));
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
const ORIGIN = "https://santa.test";
const call = async (env, method, path, body, headers = {}) => {
  const res = await handleApi(new Request(ORIGIN + path, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), origin: ORIGIN, ...headers },
    body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, body: await res.json() };
};

const NAMES = ["Tendai", "Rufaro", "Chipo", "Tafadzwa", "Nyasha", "Farai"];

test("API: full organizer + participant flow keeps the secret", async () => {
  const env = { DB: makeD1() };
  const created = await call(env, "POST", "/api/draws", {
    title: "Family Christmas 2026", budget: "US$20", date: "2026-12-24", note: "At Gogo's house", people: NAMES, keepApart: [[0, 1]],
  });
  assert.equal(created.status, 201);
  const org = created.body.organizer;
  assert.match(org, /^[A-Za-z0-9_-]{32}$/);

  // organizer view: links + status, never the pairings
  const view = await call(env, "GET", `/api/organizer/${org}`);
  assert.equal(view.status, 200);
  assert.equal(view.body.people.length, 6);
  assert.equal(view.body.locked, false);
  const flat = JSON.stringify(view.body);
  assert.ok(!/recipient/i.test(flat), "organizer payload must not mention recipients");
  for (const p of view.body.people) assert.deepEqual(Object.keys(p).sort(), ["id", "link", "name", "opened", "wishlist"]);
  // organizer token is only stored hashed
  const row = env.DB.raw.prepare("SELECT admin_hash FROM draws").get();
  assert.notEqual(row.admin_hash, org);

  // participant: no recipient before unwrapping
  const tendai = view.body.people.find((p) => p.name === "Tendai");
  const before = await call(env, "GET", `/api/p/${tendai.link}`);
  assert.equal(before.body.revealed, false);
  assert.equal(before.body.recipient, null);
  assert.equal(before.body.me.name, "Tendai");
  assert.equal(before.body.size, 6);

  // Rufaro writes a wishlist; whoever drew Rufaro will see it
  const rufaro = view.body.people.find((p) => p.name === "Rufaro");
  const wl = await call(env, "PUT", `/api/p/${rufaro.link}/wishlist`, { wishlist: "  Books\n\n\n\nTea  " });
  assert.equal(wl.body.wishlist, "Books\n\nTea");

  // everyone unwraps: a valid derangement with Tendai/Rufaro apart
  const got = {};
  for (const p of view.body.people) {
    const r = await call(env, "POST", `/api/p/${p.link}/reveal`);
    assert.equal(r.status, 200);
    got[p.name] = r.body.recipient.name;
    if (r.body.recipient.name === "Rufaro") assert.equal(r.body.recipient.wishlist, "Books\n\nTea");
  }
  assert.deepEqual(Object.values(got).sort(), [...NAMES].sort());
  for (const [g, r] of Object.entries(got)) assert.notEqual(g, r);
  assert.notEqual(got.Tendai, "Rufaro");
  assert.notEqual(got.Rufaro, "Tendai");

  // re-opening shows the same name
  const again = await call(env, "GET", `/api/p/${tendai.link}`);
  assert.equal(again.body.revealed, true);
  assert.equal(again.body.recipient.name, got.Tendai);

  // now locked
  const after = await call(env, "GET", `/api/organizer/${org}`);
  assert.equal(after.body.locked, true);
  assert.equal(after.body.opened, 6);
  assert.equal((await call(env, "POST", `/api/organizer/${org}/redraw`)).status, 409);
  assert.equal((await call(env, "POST", `/api/organizer/${org}/people`, { name: "Late" })).status, 409);
  // details can still be edited
  const patched = await call(env, "PATCH", `/api/organizer/${org}`, { title: "Family Xmas", budget: "US$25", date: "", note: "" });
  assert.equal(patched.body.draw.title, "Family Xmas");

  // delete removes everything
  assert.equal((await call(env, "DELETE", `/api/organizer/${org}`)).status, 200);
  assert.equal((await call(env, "GET", `/api/p/${tendai.link}`)).status, 404);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM people").get().n, 0);
});

test("API: add, remove, keep apart and redraw before anyone opens", async () => {
  const env = { DB: makeD1() };
  const org = (await call(env, "POST", "/api/draws", { title: "Office", people: NAMES.slice(0, 3) })).body.organizer;
  let v = (await call(env, "POST", `/api/organizer/${org}/people`, { name: "Farai" })).body;
  assert.equal(v.people.length, 4);
  assert.equal((await call(env, "POST", `/api/organizer/${org}/people`, { name: "farai" })).status, 422);

  const [a, b] = v.people;
  v = (await call(env, "POST", `/api/organizer/${org}/keep-apart`, { a: a.id, b: b.id })).body;
  assert.deepEqual(v.keepApart, [[a.id, b.id]]);

  const recipients = () => Object.fromEntries(env.DB.raw.prepare("SELECT id, recipient_id FROM people").all().map((r) => [r.id, r.recipient_id]));
  for (let i = 0; i < 20; i++) {
    await call(env, "POST", `/api/organizer/${org}/redraw`);
    const r = recipients();
    const ids = Object.keys(r);
    assert.ok(isValidAssignment(ids, new Map(Object.entries(r)), [[a.id, b.id]]));
  }

  v = (await call(env, "DELETE", `/api/organizer/${org}/people/${a.id}`)).body;
  assert.equal(v.people.length, 3);
  assert.deepEqual(v.keepApart, []);
  assert.equal((await call(env, "DELETE", `/api/organizer/${org}/people/${v.people[0].id}`)).status, 422); // would leave 2
  const r = recipients();
  assert.ok(isValidAssignment(Object.keys(r), new Map(Object.entries(r))));
});

test("API: impossible keep-apart sets are rejected with a clear message", async () => {
  const env = { DB: makeD1() };
  const res = await call(env, "POST", "/api/draws", { title: "X", people: ["a", "b", "c", "d"], keepApart: [[0, 1], [0, 2], [0, 3]] });
  assert.equal(res.status, 422);
  assert.ok(res.body.errors.keepApart);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM draws").get().n, 0);
});

test("API: race guard rolls back a redraw if someone unwrapped meanwhile", async () => {
  const env = { DB: makeD1() };
  const org = (await call(env, "POST", "/api/draws", { title: "X", people: NAMES })).body.organizer;
  const before = env.DB.raw.prepare("SELECT id, recipient_id FROM people ORDER BY id").all();
  // simulate: organizer state was read while unlocked, then someone unwraps before the batch runs
  const realBatch = env.DB.batch;
  env.DB.batch = async (stmts) => {
    env.DB.raw.prepare("UPDATE people SET revealed_at = datetime('now') WHERE position = 0").run();
    return realBatch(stmts);
  };
  const res = await call(env, "POST", `/api/organizer/${org}/redraw`);
  assert.equal(res.status, 409);
  assert.deepEqual(env.DB.raw.prepare("SELECT id, recipient_id FROM people ORDER BY id").all(), before);
});

test("API: bad tokens, cross-origin writes and junk bodies are refused", async () => {
  const env = { DB: makeD1() };
  assert.equal((await call(env, "GET", "/api/organizer/short")).status, 404);
  assert.equal((await call(env, "GET", "/api/p/AAAAAAAAAAAAAAAAAAAAAA")).status, 404);
  assert.equal((await call(env, "POST", "/api/draws", { title: "X", people: NAMES }, { origin: "https://evil.example" })).status, 403);
  const res = await handleApi(new Request(ORIGIN + "/api/draws", { method: "POST", headers: { "content-type": "application/json" }, body: "{nope" }), env);
  assert.equal(res.status, 400);
  assert.equal((await call(env, "GET", "/api/draws")).status, 405);
  assert.equal((await call(env, "GET", "/api/health")).body.ok, true);
});

test("API: rate limits draw creation per connection", async () => {
  const env = { DB: makeD1() };
  const h = { "cf-connecting-ip": "203.0.113.9" };
  for (let i = 0; i < 15; i++) assert.equal((await call(env, "POST", "/api/draws", { title: `D${i}`, people: NAMES }, h)).status, 201);
  assert.equal((await call(env, "POST", "/api/draws", { title: "one more", people: NAMES }, h)).status, 429);
});

// ---------------------------------------------------------------- private link previews
const HOME_HTML = `<!doctype html><html lang="en"><head>
<title>Secret Santa: draw names, keep the secret</title>
<meta name="description" content="Add everyone, send each person a private link.">
<meta property="og:title" content="Secret Santa: draw names, keep the secret">
<meta property="og:description" content="Add everyone, send each person a private link.">
</head><body>app</body></html>`;

test("private links get a generic preview title and description, never a name", () => {
  for (const kind of ["p", "o"]) {
    const html = privateHead(HOME_HTML, kind);
    const expected = kind === "p"
      ? ["Your Secret Santa link", "Open it to see who you're buying for."]
      : ["Your Secret Santa organizer page", "Send everyone their private link and see who has unwrapped."];
    assert.ok(html.includes(`<title>${expected[0]}</title>`));
    assert.ok(html.includes(`<meta name="description" content="${expected[1]}">`));
    assert.ok(html.includes(`<meta property="og:title" content="${expected[0]}">`));
    assert.ok(html.includes(`<meta property="og:description" content="${expected[1]}">`));
    assert.ok(!html.includes("draw names, keep the secret"));
    assert.ok(!html.includes("Tendai"), "no name in a preview");
  }
  assert.equal(privateHead(HOME_HTML, "x"), HOME_HTML, "other paths keep the home head");
});

test("the worker rewrites only the HTML of /p and /o, and keeps them out of caches", async () => {
  const worker = (await import("../src/worker.js")).default;
  const env = {
    DB: makeD1(),
    ASSETS: {
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (path.endsWith(".png")) return new Response("png", { headers: { "content-type": "image/png" } });
        return new Response(HOME_HTML, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'self'" } });
      },
    },
  };
  const get = (path) => worker.fetch(new Request(ORIGIN + path), env);

  const home = await get("/");
  assert.equal(await home.text(), HOME_HTML, "the home page head is untouched");

  const person = await get("/p/AAAAAAAAAAAAAAAAAAAAAA");
  const personHtml = await person.text();
  assert.match(personHtml, /<title>Your Secret Santa link<\/title>/);
  assert.equal(person.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(person.headers.get("cache-control"), "no-store");
  assert.equal(person.headers.get("content-security-policy"), "default-src 'self'", "other headers survive");

  const organizer = await get("/o/AAAAAAAAAAAAAAAAAAAAAA");
  assert.match(await organizer.text(), /<title>Your Secret Santa organizer page<\/title>/);

  const png = await get("/p/og.png");
  assert.equal(await png.text(), "png", "only HTML is rewritten");
});

// ---------------------------------------------------------------- deployed topology
// The head rewrite above only runs when the Worker runs first. wrangler.jsonc decides
// that, and the tests above mock ASSETS, so without this the previews silently regress
// to the home title in production (they did: run_worker_first was ["/api/*"]).
const runWorkerFirst = (() => {
  const raw = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  // wrangler.jsonc allows comments and trailing commas; strip both outside strings.
  const json = raw
    .replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*/g, (_m, str) => str ?? "")
    .replace(/,\s*([}\]])/g, "$1");
  return JSON.parse(json).assets.run_worker_first;
})();

const runsWorkerFirst = (pathname) => {
  if (runWorkerFirst === true) return true;
  return (runWorkerFirst || []).some((pattern) => {
    const re = new RegExp(`^${pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
    return re.test(pathname);
  });
};

test("the deployed topology runs the Worker first for /p/ and /o/, not just /api/", () => {
  for (const path of ["/p/AAAAAAAAAAAAAAAAAAAAAA", "/o/AAAAAAAAAAAAAAAAAAAAAA", "/api/health"]) {
    assert.ok(runsWorkerFirst(path), `${path} must run the Worker first (run_worker_first = ${JSON.stringify(runWorkerFirst)})`);
  }
});
