-- Міграція існуючої бази на профілі (один раз!). Виконується ПІСЛЯ резервної копії:
--   npx wrangler d1 export mynote --remote --output backup.sql --config worker/wrangler.jsonc
--   npx wrangler d1 execute mynote --remote --file worker/migrations/001-profiles.sql --config worker/wrangler.jsonc
-- Усі наявні дані отримують owner = 'legacy' і переходять до першого адміністратора, який увійде через Google.

CREATE TABLE notes_new (
  owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, server_ts INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
INSERT INTO notes_new (owner, id, data, updated, server_ts) SELECT 'legacy', id, data, updated, server_ts FROM notes;
DROP TABLE notes;
ALTER TABLE notes_new RENAME TO notes;
CREATE INDEX notes_ts ON notes (owner, server_ts);

CREATE TABLE collections_new (
  owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, server_ts INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
INSERT INTO collections_new (owner, id, data, updated, server_ts) SELECT 'legacy', id, data, updated, server_ts FROM collections;
DROP TABLE collections;
ALTER TABLE collections_new RENAME TO collections;
CREATE INDEX collections_ts ON collections (owner, server_ts);

CREATE TABLE tombstones_new (
  owner TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, server_ts INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
INSERT INTO tombstones_new (owner, id, kind, at, server_ts) SELECT 'legacy', id, kind, at, server_ts FROM tombstones;
DROP TABLE tombstones;
ALTER TABLE tombstones_new RENAME TO tombstones;
CREATE INDEX tombstones_ts ON tombstones (owner, server_ts);

CREATE TABLE files_new (
  owner TEXT NOT NULL, id TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
INSERT INTO files_new (owner, id, mime, size, data, created) SELECT 'legacy', id, mime, size, data, created FROM files;
DROP TABLE files;
ALTER TABLE files_new RENAME TO files;

ALTER TABLE devices ADD COLUMN owner TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE pair_codes ADD COLUMN owner TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE note_versions ADD COLUMN owner TEXT NOT NULL DEFAULT 'legacy';
DROP INDEX IF EXISTS note_versions_note;
CREATE INDEX note_versions_note ON note_versions (owner, note_id, saved);
ALTER TABLE shares ADD COLUMN owner TEXT NOT NULL DEFAULT 'legacy';
DROP INDEX IF EXISTS shares_note;
CREATE INDEX shares_note ON shares (owner, note_id);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, gname TEXT NOT NULL DEFAULT '', gphoto TEXT NOT NULL DEFAULT '',
  prefs TEXT NOT NULL DEFAULT '{}', is_admin INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, last_login INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS allowed (email TEXT PRIMARY KEY, added INTEGER NOT NULL, added_by TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
