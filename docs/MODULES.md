# Mnemos Note modules

🇺🇦 [Українська версія](MODULES.uk.md)

## How a module works
A file or folder in `src/modules/` that exports a `ModuleDef` and is registered in `src/modules/index.ts`. The module receives `ctx` and keeps note data in `note.meta[id]`. A disabled module leaves nothing in the interface; its data stays.

Extension points (`src/core/modules.svelte.ts`): tool (`addTool`), palette command, editor toolbar button, menu items for a note, a selection and a folder, source of a new note, panel above the text, property chip, status item, section of the details panel, overlay window, highlighting in the text. Events: `app:ready`, `note:created|updated|opened|trashed|restored|deleted`. Module settings: the `settings` property (a component) and `onUserEnable`.

## Built in
| Module | What it does |
|---|---|
| **Clean paste** (`paste-clean`, always on) | Pastes from the clipboard without invisible characters and extra spaces; “Clean up the note text”. |
| **Word count** (`word-count`, always on) | Words, characters, reading time. |
| **Sync** (`sync`, always on) | Sync commands and the profile window. |
| **Diary** (`diary`) | A page per day, repeating events and reminders, groups, iCalendar feeds and holidays (read only). Optional: mood and habit trackers, week review, NBU exchange rates, weather (Open-Meteo), a second city with its time. |
| **Board** (`board`) | Notes as cards in columns. |
| **Templates** (`templates`) | A new note or folder from a template. |

## Ideas (not promises)
Translation side by side with the original, an inbox (Telegram, e-mail, web clipper), a triage mode, batch actions, duplicate finder, AI (tags, summaries, semantic search), OCR and transcription, community plugins.

## Principles
- Every module is separate and can be switched off without losing data.
- Data stays in Markdown and JSON: you can always take it out.
- A feature is added when it is really missed.
- Calls to third-party services are switched on by the person, and it is clear what is sent.
