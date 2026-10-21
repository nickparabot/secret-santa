// Secret Santa assignment: every person gives to exactly one other person and receives from exactly one.
// Nobody draws themselves, and "keep apart" pairs (couples, housemates) never draw each other.
//
// Strategy: first try a single random loop (A -> B -> C -> ... -> A), which also guarantees nobody is
// simply swapping gifts with their own Santa. If exclusions make that impossible, fall back to a
// randomised backtracking search over any valid assignment. Returns null when no valid draw exists.

export const MIN_PEOPLE = 3;
export const MAX_PEOPLE = 200;

export function cryptoRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

export function shuffle(list, rand = cryptoRandom) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const key = (a, b) => `${a}\u0000${b}`;

export function makeAssignment(ids, keepApart = [], rand = cryptoRandom) {
  const n = ids.length;
  if (n < MIN_PEOPLE || new Set(ids).size !== n) return null;
  const banned = new Set();
  for (const [a, b] of keepApart) {
    banned.add(key(a, b));
    banned.add(key(b, a));
  }
  const ok = (giver, recipient) => giver !== recipient && !banned.has(key(giver, recipient));

  // 1) a single loop through everyone
  for (let attempt = 0; attempt < 400; attempt++) {
    const order = shuffle(ids, rand);
    if (order.every((g, i) => ok(g, order[(i + 1) % n]))) {
      return new Map(order.map((g, i) => [g, order[(i + 1) % n]]));
    }
  }

  // 2) any valid assignment; most-constrained givers first keeps the search short
  const options = new Map(ids.map((g) => [g, ids.filter((r) => ok(g, r))]));
  const givers = shuffle(ids, rand).sort((a, b) => options.get(a).length - options.get(b).length);
  const taken = new Set();
  const result = new Map();
  let steps = 0;
  const search = (i) => {
    if (i === n) return true;
    if (++steps > 200_000) return false;
    const giver = givers[i];
    for (const r of shuffle(options.get(giver), rand)) {
      if (taken.has(r)) continue;
      taken.add(r);
      result.set(giver, r);
      if (search(i + 1)) return true;
      taken.delete(r);
      result.delete(giver);
    }
    return false;
  };
  return search(0) ? result : null;
}

// Sanity check used by tests and by the worker before saving anything.
export function isValidAssignment(ids, assignment, keepApart = []) {
  if (!assignment || assignment.size !== ids.length) return false;
  const recipients = new Set(assignment.values());
  if (recipients.size !== ids.length) return false;
  const banned = new Set(keepApart.flatMap(([a, b]) => [key(a, b), key(b, a)]));
  return ids.every((g) => {
    const r = assignment.get(g);
    return r !== undefined && r !== g && recipients.has(r) && ids.includes(r) && !banned.has(key(g, r));
  });
}
