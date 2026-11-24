# Mnemos Note

**Offline-first notes that sync everywhere: Windows, Linux (soon), iPhone and any browser.**
Write in a fast Markdown editor, keep everything on your own device, and sync through a tiny server that you can run for free on Cloudflare.

🇺🇦 [Українська версія](README.uk.md)

> Status: pre-1.0, used daily by its author. Interface language: Ukrainian (English is the next milestone, see the roadmap).

## Features

- **Works offline.** Every device keeps a full local copy; sync happens in the background and merges changes (CRDT).
- **Rich Markdown editor** (Tiptap): headings, checklists, tables, images, links between notes `[[like this]]`, search and replace, version history.
- **Folders, tags, favorites, pinned notes**, global search with filters, graph of links.
- **Profiles with Google sign-in:** notes, settings, name and photo follow you across devices; data is isolated per profile.
- **Diary module:** a page per day, events and reminders, repeating events, public holidays by country, read-only import of Apple/Google/any iCalendar feeds.
- **Modules:** diary, board, templates and more; switch them on and off.
- **Private by design:** your server, your database. Optional per-note password encryption.
- **Installable:** PWA for iPhone/Android/desktop browsers, native app for Windows (Tauri, auto-update).
- **Windows download:** [Mnemos-Note-setup.exe](https://mynote.mvoron.workers.dev/updates/Mnemos-Note-setup.exe). It has no paid developer certificate yet, so Windows SmartScreen may warn: click “More info” → “Run anyway”. The app updates itself.

## Quick start (development)

```bash
git clone https://github.com/EvilTwinHL/mynote.git
cd mynote
npm install
npm run dev          # http://localhost:5173
```

Without a server the app works fully offline on one device. To sync devices, run your own server:
**[Self-hosting guide](docs/SELF-HOSTING.md)** (Cloudflare free plan, about 15 minutes).

## Project layout

| Path | What |
|---|---|
| `src/` | The app (Svelte 5, TypeScript, Vite) |
| `src/core/` | Store, sync engine, editor, menus, profiles |
| `src/modules/` | Optional modules (diary, board, templates, …) |
| `src-tauri/` | Windows/Linux desktop shell (Tauri 2) |
| `worker/` | Sync server (Cloudflare Worker + D1) and its tests |
| `docs/` | Design notes, module API, release process |

## Roadmap

English interface · Linux builds · Web Push reminders for iPhone · end-to-end encrypted sync (default on for hosted servers) ·
optional Google Drive / folder storage · public demo server · website.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.
Security problems: see [SECURITY.md](SECURITY.md).

## License

[GNU AGPL-3.0](LICENSE). You may use, study, modify and self-host it freely. If you run a modified version as a network service, you must publish your changes under the same license.
