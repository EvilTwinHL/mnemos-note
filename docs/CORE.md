# Mnemos Note core

🇺🇦 [Українська версія](CORE.uk.md)

What goes into the core: things that (1) change the data format or sync, (2) are needed in every note every day, (3) are a foundation for modules. Everything else is a module (see [MODULES.md](MODULES.md)).

## Note
- Fields: id, title (optional), text (one Markdown string), created, updated, source, tags, folder (one), language, icon, pinned, favorite, archived, deleted (trash), **meta**.
- `meta[moduleId]` is a module's own space: the data lives inside the note and syncs with it.
- Actions: create, edit (autosave), duplicate, move to trash, restore, delete for good, protect with a password, share by link.

## Quick capture
- Button, Alt+N (new note), Alt+Shift+N (quick note), paste from clipboard. On a phone: long press on “+”.

## Organization
- Folders of any depth with colors and icons, drag and drop. Deleting a non-empty folder asks: the folder only (contents move up) or the folder with its contents (notes go to the trash).
- Tags (also nested), pinned, favorites, archive. Sorting by modification, creation or title.

## Editor
- Markdown formatted as you type (Tiptap): headings, lists, checklists, tables, quotes, code, links.
- Internal links `[[Note title]]`, find and replace in a note (Ctrl+F), version history.
- Pictures (compressed to about 1 MB) and voice recordings (up to 5 minutes): the text holds a link `![…](mn:ID)`, the files are stored separately.
- Any other file up to 1 MB can be attached (`![📎 name](mn:ID)`). It is saved or shared, never opened inside the app, and is not part of share links, PDF, TXT or Word (`attach.ts`).

## Search and navigation
- Several notes can be selected (Ctrl/Shift+click) and moved, tagged, archived or trashed together. A search can be saved as a smart folder.
- Local search over title, text, tags and source with filters (`#tag`, `тека:…` folder, `є:чекліст` has checklist, `змінено:7д` changed in 7 days).
- Command palette Ctrl+K: jump to a note and run any command, grouped into sections, including module commands.
- Keyboard shortcuts are listed in the app (`src/core/shortcuts.ts`); Ctrl+S saves and syncs.

## Storage, sync, protection
- Automatic daily copies in a separate database (`backup.ts`): 7 days plus 4 weeks, restore chosen notes.
- IndexedDB (`storage.ts`, schema version 2), works offline. Deletions are recorded as tombstones for sync.
- Profiles with Google sign-in, CRDT merging, optional end-to-end encryption: [SYNC.md](SYNC.md), [ENCRYPTION.md](ENCRYPTION.md).

## Import and export
- The trash can empty itself after 7, 30 or 90 days (off by default).
- Export one note (.md, .txt, .docx, PDF: through the print window on a computer, as a file on a phone), all notes as ZIP (folder tree), a backup of notes only (JSON) or with media (ZIP). Server storage use is shown in the settings.
- An optional [AI connector](AI-CONNECTOR.md) module, off by default.
- Import: .md, .txt, .html, .docx, JSON backup; Obsidian folders; Google Keep, Evernote, Notion and Apple Notes exports.

## Settings
- Theme, fonts, language (Ukrainian, English), notifications, data, modules. Profile settings sync.

## Not there yet
- Files larger than 1 MB.
