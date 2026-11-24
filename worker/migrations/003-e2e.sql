-- Наскрізне шифрування: в'язка ключів профілю та зашифрований журнал нотаток.
-- Сервер не бачить текст, назви й теги: лише ідентифікатор, час зміни та шифртекст.
CREATE TABLE IF NOT EXISTS keybag (
  owner TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  created INTEGER NOT NULL
);
-- Кожен пристрій дописує свій стан нотатки; злиття (CRDT) відбувається на пристроях після розшифрування.
-- Запис, який пристрій уже злив у свій новий стан, видаляється (поле supersedes при надсиланні).
CREATE TABLE IF NOT EXISTS note_log (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  eid TEXT NOT NULL,
  blob TEXT NOT NULL,
  updated INTEGER NOT NULL,
  server_ts INTEGER NOT NULL,
  PRIMARY KEY (owner, id, eid)
);
CREATE INDEX IF NOT EXISTS note_log_ts ON note_log (owner, server_ts);
