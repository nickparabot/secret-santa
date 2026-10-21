// Input cleaning for the Secret Santa API. Pure functions so tests run in plain node.
import { MIN_PEOPLE, MAX_PEOPLE } from "./draw.js";

export const LIMITS = { name: 40, title: 60, budget: 40, note: 500, wishlist: 1000, exclusions: 100 };

const clean = (v, max) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";

export const cleanMultiline = (v, max) =>
  typeof v === "string"
    ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max)
    : "";

export function cleanDate(v) {
  if (typeof v !== "string" || !v) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
}

export const cleanPersonName = (v) => clean(v, LIMITS.name);

export function validateDetails(body) {
  const errors = {};
  const title = clean(body.title, LIMITS.title);
  if (!title) errors.title = "Give your draw a name, like “Family Christmas 2026”.";
  const date = cleanDate(body.date);
  if (date === null) errors.date = "That date doesn't look right.";
  return {
    errors,
    data: { title, budget: clean(body.budget, LIMITS.budget), date: date || "", note: cleanMultiline(body.note, LIMITS.note) },
  };
}

export function validateDraw(body) {
  if (!body || typeof body !== "object") return { ok: false, errors: { form: "Something went wrong. Please try again." } };
  const { errors, data } = validateDetails(body);

  const raw = Array.isArray(body.people) ? body.people : [];
  const people = raw.map(cleanPersonName).filter(Boolean);
  const seen = new Set();
  const dupes = new Set();
  for (const p of people) {
    const k = p.toLocaleLowerCase();
    if (seen.has(k)) dupes.add(p);
    seen.add(k);
  }
  if (people.length < MIN_PEOPLE) errors.people = `Add at least ${MIN_PEOPLE} people.`;
  else if (people.length > MAX_PEOPLE) errors.people = `That's more than ${MAX_PEOPLE} people. Split into smaller draws.`;
  else if (dupes.size) errors.people = `Two people share a name: ${[...dupes].join(", ")}. Add a surname or initial so everyone knows which link is theirs.`;

  const pairs = Array.isArray(body.keepApart) ? body.keepApart.slice(0, LIMITS.exclusions) : [];
  const keepApart = [];
  for (const pair of pairs) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const [a, b] = pair.map((x) => Number(x));
    if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) continue;
    if (a < 0 || b < 0 || a >= people.length || b >= people.length) continue;
    keepApart.push([a, b]);
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { ...data, people, keepApart } };
}
