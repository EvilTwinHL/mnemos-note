-- Конектор ШІ: права профілю, підключені програми, одноразові коди, зареєстровані клієнти OAuth і журнал дій.
-- Ключів у відкритому вигляді в базі немає: лише їхні хеші.
CREATE TABLE IF NOT EXISTS ai_access (
  owner TEXT PRIMARY KEY,
  config TEXT NOT NULL,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_grants (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  client TEXT,
  access_hash TEXT NOT NULL UNIQUE,
  access_expires INTEGER,
  refresh_hash TEXT,
  refresh_expires INTEGER,
  created INTEGER NOT NULL,
  last_used INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_grants_owner ON ai_grants (owner);

CREATE TABLE IF NOT EXISTS ai_pending (
  hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  owner TEXT NOT NULL,
  data TEXT NOT NULL,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  redirects TEXT NOT NULL,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL,
  at INTEGER NOT NULL,
  tool TEXT NOT NULL,
  target TEXT NOT NULL,
  ok INTEGER NOT NULL,
  program TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ai_log_owner ON ai_log (owner, id);
