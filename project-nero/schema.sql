-- Project Nero database. Run once:
--   npx wrangler d1 execute nero --remote --file=project-nero/schema.sql
-- Safe to run again: it never deletes anything.

-- small values: the visitor count, the world reading, and the feed's own state
CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- threads that visitors mended and that are still holding
CREATE TABLE IF NOT EXISTS held (
  layer TEXT NOT NULL,
  edge INTEGER NOT NULL,
  region INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (layer, edge)
);
CREATE INDEX IF NOT EXISTS held_region ON held (region, at);

-- parts of the network someone has found
CREATE TABLE IF NOT EXISTS found (
  layer TEXT NOT NULL,
  cluster INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (layer, cluster)
);

-- rate limits; keys are daily one-way hashes, never addresses
CREATE TABLE IF NOT EXISTS hits (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  exp INTEGER NOT NULL
);

-- actions already known to open nothing (hashed)
CREATE TABLE IF NOT EXISTS tried (
  h TEXT PRIMARY KEY
);

-- the sealed messages; loaded separately from a file that never goes in GitHub
CREATE TABLE IF NOT EXISTS seals (
  i INTEGER PRIMARY KEY,
  blob TEXT NOT NULL
);

INSERT OR IGNORE INTO meta (k, v) VALUES ('visitors', '0');
