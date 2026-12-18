// Secret Santa: static app from ./dist (Workers static assets, SPA fallback) + JSON API under /api/* backed by D1.
//
//   POST   /api/draws                          create a draw, returns the organizer's private token
//   GET    /api/organizer/:token               organizer view: people, private links, who has opened (never who drew whom)
//   PATCH  /api/organizer/:token               edit title / budget / date / note (any time)
//   DELETE /api/organizer/:token               delete the whole draw
//   POST   /api/organizer/:token/people        add a person (re-draws; only before anyone has opened)
//   DELETE /api/organizer/:token/people/:id    remove a person (same rule)
//   POST   /api/organizer/:token/keep-apart    add a keep-apart pair (same rule)
//   DELETE /api/organizer/:token/keep-apart    remove a keep-apart pair (same rule)
//   POST   /api/organizer/:token/redraw        reshuffle (same rule)
//   GET    /api/p/:token                       participant view (recipient only once revealed)
//   POST   /api/p/:token/reveal                unwrap: returns who they're buying for, marks the link as opened
//   PUT    /api/p/:token/wishlist              save the participant's own wishlist (their Santa sees it)
import { makeAssignment, isValidAssignment, MIN_PEOPLE, MAX_PEOPLE } from "./draw.js";
import { validateDraw, validateDetails, cleanPersonName, cleanMultiline, LIMITS } from "./validate.js";

const MAX_DRAWS_PER_HOUR = 15;
const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex",
};
export const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const fail = (status, message, extra = {}) => json({ error: message, ...extra }, status);

export function randomToken(bytes = 16) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;

// Private links share one generic preview: never a name, never a draw title.
const PRIVATE_HEADS = {
  p: { title: "Your Secret Santa link", description: "Open it to see who you're buying for." },
  o: { title: "Your Secret Santa organizer page", description: "Send everyone their private link and see who has unwrapped." },
};

export function privateHead(html, kind) {
  const head = PRIVATE_HEADS[kind];
  if (!head) return html;
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${head.title}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${head.description}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${head.title}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${head.description}">`);
}

async function readJson(request, max = 20_000) {
  const type = request.headers.get("content-type") || "";
  if (!type.includes("application/json")) throw new HttpError(415, "Send JSON.");
  const raw = await request.text();
  if (raw.length > max) throw new HttpError(413, "That's too much text.");
  try {
    return JSON.parse(raw || "{}");
  } catch {
    throw new HttpError(400, "Something went wrong. Please try again.");
  }
}
class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const drawDetails = (d) => ({ title: d.title, budget: d.budget, date: d.exchange_date, note: d.note });

// ---------- create ----------
async function createDraw(request, env) {
  const v = validateDraw(await readJson(request));
  if (!v.ok) throw new HttpError(422, "Please fix the highlighted fields.", { errors: v.errors });
  const { title, budget, date, note, people, keepApart } = v.data;

  const ip = request.headers.get("cf-connecting-ip") || "local";
  const ipHash = await sha256(`${env.IP_SALT || "santa"}:${ip}`);
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM draws WHERE ip_hash = ?1 AND created_at > datetime('now', '-1 hour')",
  ).bind(ipHash).first();
  if (recent && recent.n >= MAX_DRAWS_PER_HOUR) throw new HttpError(429, "Too many draws from this connection. Try again in an hour.");

  const ids = people.map(() => randomToken(9));
  const pairs = keepApart.map(([a, b]) => [ids[a], ids[b]]);
  const assignment = makeAssignment(ids, pairs);
  if (!assignment || !isValidAssignment(ids, assignment, pairs)) {
    throw new HttpError(422, "No draw works with those keep-apart pairs. Remove one or two and try again.", {
      errors: { keepApart: "Too many keep-apart pairs: nobody has anyone left to draw. Remove one or two." },
    });
  }

  const drawId = randomToken(9);
  const admin = randomToken(24);
  const stmts = [
    env.DB.prepare("INSERT INTO draws (id, admin_hash, title, budget, exchange_date, note, ip_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
      .bind(drawId, await sha256(admin), title, budget, date, note, ipHash),
    ...people.map((name, i) =>
      env.DB.prepare("INSERT INTO people (id, draw_id, position, name, token, recipient_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
        .bind(ids[i], drawId, i, name, randomToken(16), assignment.get(ids[i])),
    ),
    ...dedupePairs(pairs).map(([a, b]) =>
      env.DB.prepare("INSERT INTO keep_apart (draw_id, a_id, b_id) VALUES (?1, ?2, ?3)").bind(drawId, a, b),
    ),
  ];
  await env.DB.batch(stmts);
  return json({ organizer: admin }, 201);
}

function dedupePairs(pairs) {
  const seen = new Set();
  return pairs.filter(([a, b]) => {
    const k = [a, b].sort().join("|");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------- organizer ----------
async function loadOrganizer(env, token) {
  if (!TOKEN_RE.test(token)) throw new HttpError(404, "We couldn't find that draw. Check the link.");
  const draw = await env.DB.prepare("SELECT * FROM draws WHERE admin_hash = ?1").bind(await sha256(token)).first();
  if (!draw) throw new HttpError(404, "We couldn't find that draw. Check the link, or it may have been deleted.");
  const people = (await env.DB.prepare("SELECT * FROM people WHERE draw_id = ?1 ORDER BY position").bind(draw.id).all()).results;
  const pairs = (await env.DB.prepare("SELECT a_id, b_id FROM keep_apart WHERE draw_id = ?1").bind(draw.id).all()).results
    .map((r) => [r.a_id, r.b_id]);
  return { draw, people, pairs, locked: people.some((p) => p.revealed_at) };
}

function organizerView({ draw, people, pairs, locked }) {
  return {
    draw: drawDetails(draw),
    created: draw.created_at,
    drawnAt: draw.drawn_at,
    locked,
    opened: people.filter((p) => p.revealed_at).length,
    people: people.map((p) => ({
      id: p.id,
      name: p.name,
      link: p.token,
      opened: Boolean(p.revealed_at),
      wishlist: Boolean(p.wishlist),
    })),
    keepApart: pairs,
  };
}

function assertUnlocked(state) {
  if (state.locked) {
    throw new HttpError(409, `${state.people.filter((p) => p.revealed_at).length} people have already unwrapped their names, so the draw is locked. Start a new draw if you need to change who's in it.`);
  }
}

// Re-draw for a new roster in one D1 batch with the roster change, so a failure leaves nothing half-done.
async function redrawWith(env, state, ids, pairs, before = [], after = []) {
  if (ids.length < MIN_PEOPLE) throw new HttpError(422, `A draw needs at least ${MIN_PEOPLE} people.`);
  if (ids.length > MAX_PEOPLE) throw new HttpError(422, `A draw can have up to ${MAX_PEOPLE} people.`);
  const assignment = makeAssignment(ids, pairs);
  if (!assignment || !isValidAssignment(ids, assignment, pairs)) {
    throw new HttpError(422, "No draw works with those keep-apart pairs. Remove one and try again.");
  }
  const stmts = [
    ...before,
    ...ids.map((id) => env.DB.prepare("UPDATE people SET recipient_id = ?1 WHERE id = ?2 AND draw_id = ?3").bind(assignment.get(id), id, state.draw.id)),
    env.DB.prepare("UPDATE draws SET drawn_at = datetime('now') WHERE id = ?1").bind(state.draw.id),
    ...after,
  ];
  // Race guard: if someone unwrapped between our read and this write, this insert violates NOT NULL
  // and D1 rolls the whole batch back, so nobody's recipient changes after they've seen it.
  stmts.unshift(
    env.DB.prepare("INSERT INTO keep_apart (draw_id, a_id, b_id) SELECT NULL, NULL, NULL WHERE EXISTS (SELECT 1 FROM people WHERE draw_id = ?1 AND revealed_at IS NOT NULL)")
      .bind(state.draw.id),
  );
  try {
    await env.DB.batch(stmts);
  } catch (err) {
    if (/NOT NULL/i.test(String(err && err.message))) throw new HttpError(409, "Someone just unwrapped their name, so the draw is now locked.");
    throw err;
  }
  return loadOrganizer(env, state.token);
}

async function organizer(request, env, token, rest) {
  const state = await loadOrganizer(env, token);
  state.token = token;
  const m = request.method;
  const mutating = m !== "GET";
  if (mutating) checkOrigin(request);

  if (rest === "" && m === "GET") return json(organizerView(state));

  if (rest === "" && m === "PATCH") {
    const { errors, data } = validateDetails(await readJson(request));
    if (Object.keys(errors).length) throw new HttpError(422, "Please fix the highlighted fields.", { errors });
    await env.DB.prepare("UPDATE draws SET title = ?1, budget = ?2, exchange_date = ?3, note = ?4 WHERE id = ?5")
      .bind(data.title, data.budget, data.date, data.note, state.draw.id).run();
    return json(organizerView(await loadOrganizer(env, token)));
  }

  if (rest === "" && m === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM keep_apart WHERE draw_id = ?1").bind(state.draw.id),
      env.DB.prepare("DELETE FROM people WHERE draw_id = ?1").bind(state.draw.id),
      env.DB.prepare("DELETE FROM draws WHERE id = ?1").bind(state.draw.id),
    ]);
    return json({ deleted: true });
  }

  if (rest === "/redraw" && m === "POST") {
    assertUnlocked(state);
    return json(organizerView(await redrawWith(env, state, state.people.map((p) => p.id), state.pairs)));
  }

  if (rest === "/people" && m === "POST") {
    assertUnlocked(state);
    const name = cleanPersonName((await readJson(request)).name);
    if (!name) throw new HttpError(422, "Type a name first.");
    if (state.people.some((p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      throw new HttpError(422, `${name} is already in this draw. Add a surname or initial to tell them apart.`);
    }
    const id = randomToken(9);
    const position = state.people.reduce((max, p) => Math.max(max, p.position), -1) + 1;
    const insert = env.DB.prepare("INSERT INTO people (id, draw_id, position, name, token) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(id, state.draw.id, position, name, randomToken(16));
    return json(organizerView(await redrawWith(env, state, [...state.people.map((p) => p.id), id], state.pairs, [insert])), 201);
  }

  const personMatch = rest.match(/^\/people\/([A-Za-z0-9_-]{6,20})$/);
  if (personMatch && m === "DELETE") {
    assertUnlocked(state);
    const id = personMatch[1];
    if (!state.people.some((p) => p.id === id)) throw new HttpError(404, "That person isn't in this draw.");
    const ids = state.people.map((p) => p.id).filter((x) => x !== id);
    const pairs = state.pairs.filter(([a, b]) => a !== id && b !== id);
    const removal = [
      env.DB.prepare("DELETE FROM keep_apart WHERE draw_id = ?1 AND (a_id = ?2 OR b_id = ?2)").bind(state.draw.id, id),
      env.DB.prepare("DELETE FROM people WHERE id = ?1 AND draw_id = ?2").bind(id, state.draw.id),
    ];
    return json(organizerView(await redrawWith(env, state, ids, pairs, removal)));
  }

  if (rest === "/keep-apart" && (m === "POST" || m === "DELETE")) {
    assertUnlocked(state);
    const body = await readJson(request);
    const a = String(body.a || "");
    const b = String(body.b || "");
    const known = new Set(state.people.map((p) => p.id));
    if (!known.has(a) || !known.has(b) || a === b) throw new HttpError(422, "Pick two different people.");
    const same = ([x, y]) => (x === a && y === b) || (x === b && y === a);
    const ids = state.people.map((p) => p.id);
    if (m === "POST") {
      if (state.pairs.some(same)) return json(organizerView(state));
      const insert = env.DB.prepare("INSERT INTO keep_apart (draw_id, a_id, b_id) VALUES (?1, ?2, ?3)").bind(state.draw.id, a, b);
      return json(organizerView(await redrawWith(env, state, ids, [...state.pairs, [a, b]], [insert])));
    }
    const del = env.DB.prepare("DELETE FROM keep_apart WHERE draw_id = ?1 AND ((a_id = ?2 AND b_id = ?3) OR (a_id = ?3 AND b_id = ?2))").bind(state.draw.id, a, b);
    return json(organizerView(await redrawWith(env, state, ids, state.pairs.filter((p) => !same(p)), [del])));
  }

  throw new HttpError(404, "Not found.");
}

// ---------- participant ----------
async function participant(request, env, token, rest) {
  if (!TOKEN_RE.test(token)) throw new HttpError(404, "This link doesn't work. Ask your organizer to send it again.");
  const me = await env.DB.prepare("SELECT * FROM people WHERE token = ?1").bind(token).first();
  if (!me) throw new HttpError(404, "This link doesn't work. The draw may have been changed or deleted. Ask your organizer for your link.");
  const draw = await env.DB.prepare("SELECT * FROM draws WHERE id = ?1").bind(me.draw_id).first();
  if (!draw) throw new HttpError(404, "This draw has been deleted.");
  const m = request.method;
  if (m !== "GET") checkOrigin(request);

  const recipientOf = async () => {
    const r = me.recipient_id ? await env.DB.prepare("SELECT name, wishlist FROM people WHERE id = ?1").bind(me.recipient_id).first() : null;
    if (!r) throw new HttpError(409, "Your organizer is still setting this draw up. Try again in a minute.");
    return { name: r.name, wishlist: r.wishlist };
  };
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM people WHERE draw_id = ?1").bind(draw.id).first();
  const view = async (revealed) => ({
    draw: drawDetails(draw),
    size: count ? count.n : 0,
    me: { name: me.name, wishlist: me.wishlist },
    revealed,
    recipient: revealed ? await recipientOf() : null,
  });

  if (rest === "" && m === "GET") return json(await view(Boolean(me.revealed_at)));

  if (rest === "/reveal" && m === "POST") {
    const recipient = await recipientOf();
    if (!me.revealed_at) await env.DB.prepare("UPDATE people SET revealed_at = datetime('now') WHERE id = ?1 AND revealed_at IS NULL").bind(me.id).run();
    return json({ ...(await view(true)), recipient });
  }

  if (rest === "/wishlist" && m === "PUT") {
    const wishlist = cleanMultiline((await readJson(request, 5000)).wishlist, LIMITS.wishlist);
    await env.DB.prepare("UPDATE people SET wishlist = ?1 WHERE id = ?2").bind(wishlist, me.id).run();
    return json({ wishlist });
  }

  throw new HttpError(404, "Not found.");
}

function checkOrigin(request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, "Forbidden.");
}

export async function handleApi(request, env) {
  const { pathname } = new URL(request.url);
  try {
    if (pathname === "/api/health") return json({ ok: true });
    if (pathname === "/api/draws") {
      if (request.method !== "POST") throw new HttpError(405, "Method not allowed.");
      checkOrigin(request);
      return await createDraw(request, env);
    }
    let m = pathname.match(/^\/api\/organizer\/([^/]+)(\/.*)?$/);
    if (m) return await organizer(request, env, m[1], m[2] || "");
    m = pathname.match(/^\/api\/p\/([^/]+)(\/.*)?$/);
    if (m) return await participant(request, env, m[1], m[2] || "");
    throw new HttpError(404, "Not found.");
  } catch (err) {
    if (err instanceof HttpError) return fail(err.status, err.message, err.extra);
    console.error("api_error", pathname.replace(/[A-Za-z0-9_-]{16,}/g, ":token"), err && err.message);
    return fail(500, "Something went wrong on our side. Please try again.");
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env);
    const res = await env.ASSETS.fetch(request);
    const m = request.method === "GET" && url.pathname.match(/^\/(p|o)\//);
    if (!m || !(res.headers.get("content-type") || "").includes("text/html")) return res;
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.set("x-robots-tag", "noindex, nofollow");
    headers.set("cache-control", "no-store");
    return new Response(privateHead(await res.text(), m[1]), { status: res.status, headers });
  },
};
