-- Схема бази Mnemos Note. Кожна нотатка й колекція лежить як JSON у полі data,
-- а поля updated і server_ts потрібні для синхронізації (хто новіший, що змінилось з останнього разу).
-- Усі дані належать профілю (owner = ідентифікатор акаунта Google). Старі дані до появи профілів мають owner = 'legacy'
-- і переходять до адміністратора, який першим увійде через Google.

CREATE TABLE IF NOT EXISTS notes (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL,
  server_ts INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
CREATE INDEX IF NOT EXISTS notes_ts ON notes (owner, server_ts);

CREATE TABLE IF NOT EXISTS collections (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL,
  server_ts INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
CREATE INDEX IF NOT EXISTS collections_ts ON collections (owner, server_ts);

-- Записи про остаточне видалення, щоб видалення дійшло до всіх пристроїв
CREATE TABLE IF NOT EXISTS tombstones (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  server_ts INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);
CREATE INDEX IF NOT EXISTS tombstones_ts ON tombstones (owner, server_ts);

-- Підключені пристрої: у базі лишається лише хеш ключа пристрою, самого ключа немає
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  owner TEXT NOT NULL DEFAULT 'legacy'
);

-- Одноразові коди для підключення нового пристрою без введення ключа (діють 10 хвилин)
CREATE TABLE IF NOT EXISTS pair_codes (
  code TEXT PRIMARY KEY,
  expires INTEGER NOT NULL,
  owner TEXT NOT NULL DEFAULT 'legacy'
);

-- Входи Windows-застосунку через браузер: застосунок чекає, поки ви підтвердите вхід через Google.
-- Рядок живе 10 хвилин і стирається, щойно застосунок забрав ключ.
CREATE TABLE IF NOT EXISTS device_requests (
  code_hash TEXT PRIMARY KEY,
  user_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  expires INTEGER NOT NULL,
  status TEXT NOT NULL,
  token TEXT
);

-- Лічильник невдалих спроб ввести код (захист від підбору)
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  reset INTEGER NOT NULL
);

-- Історія версій тексту нотаток: знімок попереднього стану перед зміною (не частіше за раз на 5 хвилин),
-- до 50 останніх на нотатку й не старші за 90 днів
CREATE TABLE IF NOT EXISTS note_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL DEFAULT 'legacy',
  note_id TEXT NOT NULL,
  saved INTEGER NOT NULL,
  title TEXT NOT NULL,
  len INTEGER NOT NULL,
  preview TEXT NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS note_versions_note ON note_versions (owner, note_id, saved);

-- Картинки з нотаток (стиснуті на пристрої до ~1 МБ). Зберігаються як base64, щоб поміститись у рядок бази.
CREATE TABLE IF NOT EXISTS files (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (owner, id)
);

-- Посилання для читання: знімок нотатки за випадковим кодом, з терміном дії. Одна нотатка має одне посилання.
CREATE TABLE IF NOT EXISTS shares (
  token TEXT PRIMARY KEY,
  owner TEXT NOT NULL DEFAULT 'legacy',
  note_id TEXT NOT NULL,
  title TEXT NOT NULL,
  text TEXT NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER,
  -- 1: людина за посиланням редагує список завдань живої нотатки (text тоді порожній)
  edit INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS shares_note ON shares (owner, note_id);

-- Профілі: id = ідентифікатор акаунта Google. У prefs лежать ім'я, фото й налаштування профілю
-- у вигляді { ключ: { v: значення, t: час зміни } }: кожен пункт зливається окремо (новіша зміна перемагає).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  gname TEXT NOT NULL DEFAULT '',
  gphoto TEXT NOT NULL DEFAULT '',
  prefs TEXT NOT NULL DEFAULT '{}',
  is_admin INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  last_login INTEGER NOT NULL
);

-- Адреси, яким адміністратор дозволив вхід (адміністратори з ALLOWED_EMAILS мають доступ завжди)
CREATE TABLE IF NOT EXISTS allowed (
  email TEXT PRIMARY KEY,
  added INTEGER NOT NULL,
  added_by TEXT NOT NULL DEFAULT ''
);

-- Налаштування сервера: open_registration = '1' дозволяє вхід будь-якому акаунту Google;
-- legacy_owner = id профілю, до якого перейшли старі дані
CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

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

-- Відкриті копії картинок і записів для посилань «Поділитися» із зашифрованого профілю
CREATE TABLE IF NOT EXISTS share_files (
  token TEXT NOT NULL,
  id TEXT NOT NULL,
  owner TEXT NOT NULL,
  mime TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (token, id)
);
CREATE INDEX IF NOT EXISTS share_files_owner ON share_files (owner);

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
