-- Secret Santa draws. The organizer holds a private admin link (only its SHA-256 is stored);
-- each participant holds a private link token that shows them, and only them, who they drew.
CREATE TABLE draws (
  id TEXT PRIMARY KEY,
  admin_hash TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  budget TEXT NOT NULL DEFAULT '',
  exchange_date TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  drawn_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX draws_ip_created ON draws (ip_hash, created_at);

CREATE TABLE people (
  id TEXT PRIMARY KEY,
  draw_id TEXT NOT NULL REFERENCES draws(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  recipient_id TEXT,
  wishlist TEXT NOT NULL DEFAULT '',
  revealed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX people_draw ON people (draw_id, position);

CREATE TABLE keep_apart (
  draw_id TEXT NOT NULL REFERENCES draws(id) ON DELETE CASCADE,
  a_id TEXT NOT NULL,
  b_id TEXT NOT NULL,
  PRIMARY KEY (draw_id, a_id, b_id)
);
