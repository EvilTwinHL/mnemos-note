-- Web Push: підписки пристроїв (iPhone PWA, Chrome...) і нагадування, які сервер розсилає за таймером
CREATE TABLE IF NOT EXISTS push_subs (
  owner TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (owner, endpoint)
);
CREATE TABLE IF NOT EXISTS reminders (
  owner TEXT NOT NULL,
  note_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (owner, note_id)
);
CREATE INDEX IF NOT EXISTS reminders_at ON reminders (at);
-- Перенесення вже наявних нагадувань (ще не спрацьовані) із нотаток
INSERT OR IGNORE INTO reminders (owner, note_id, at, title)
SELECT owner, id, json_extract(data, '$.meta.remind.at'), COALESCE(json_extract(data, '$.title'), '')
FROM notes
WHERE json_extract(data, '$.meta.remind.at') IS NOT NULL
  AND COALESCE(json_extract(data, '$.meta.remind.fired'), 0) = 0;