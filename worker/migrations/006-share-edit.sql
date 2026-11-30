-- Посилання «Список завдань»: людина за посиланням може відмічати й додавати завдання в живій нотатці
ALTER TABLE shares ADD COLUMN edit INTEGER NOT NULL DEFAULT 0;
