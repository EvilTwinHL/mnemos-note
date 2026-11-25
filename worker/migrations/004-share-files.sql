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
