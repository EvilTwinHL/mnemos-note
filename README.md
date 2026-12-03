# Mnemos Note

**Offline-first notes that sync everywhere: Windows, Linux (soon), iPhone and any browser.**
Write in a fast Markdown editor, keep everything on your own device, and sync through a tiny server that you can run for free on Cloudflare.

🇺🇦 [Українська версія](README.uk.md)

> Status: pre-1.0, used daily by its author. Interface: Ukrainian and English. Free and non-profit: any money would go only to servers and domains.
>
> **Honest note:** the author is not a developer, and most of the code was written by an AI (Claude). It works, but it needs experienced engineers: see [How to help](#how-to-help).

## Features

- **Works offline.** Every device keeps a full local copy; sync happens in the background and merges changes (CRDT).
- **Rich Markdown editor** (Tiptap): headings, checklists, tables, images, links between notes `[[like this]]`, search and replace, version history, voice recordings, attached files, public share links.
- **AI connector (optional, off by default):** let Claude, ChatGPT or Gemini work with the folders you open to it, with a switch for each right. See [docs/AI-CONNECTOR.md](docs/AI-CONNECTOR.md).
- **Folders, tags, favorites, pinned notes**, global search with filters, graph of links.
- **Profiles with Google sign-in:** notes, settings, name and photo follow you across devices; data is isolated per profile.
- **Diary module:** a page per day, events and reminders, repeating events, public holidays by country, read-only import of Apple/Google/any iCalendar feeds; optional mood and habit trackers, week review, NBU exchange rates, weather forecast and a second city’s time.
- **Planner module:** tasks, menu, shopping, notes, events and a recipe book for every day; can be shared with someone close through a permanent link, without an account for them. Whoever has the link can change everything in that space (and nothing else).
- **Modules:** diary, board, templates and more; switch them on and off.
- **Private by design:** your server, your database. Optional per-note password encryption.
- **Installable:** PWA for iPhone/Android/desktop browsers, native app for Windows (Tauri, auto-update).
- **Windows download:** [Mnemos-Note-setup.exe](https://mnemos-note-app.mvoron.workers.dev/updates/Mnemos-Note-setup.exe). It has no paid developer certificate yet, so Windows SmartScreen may warn: click “More info” → “Run anyway”. The app updates itself.

## Quick start (development)

```bash
git clone https://github.com/EvilTwinHL/mnemos-note.git
cd mnemos-note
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

## Known limitations

Please read these before relying on the app:

- **Push reminders depend on the phone.** The server sends them on the exact second, but delivery through Google/Apple and power saving can add a delay.
- **The public server has no custom domain yet.** It runs on a `workers.dev` address, and Google's sign-in screen shows a warning because the app is not verified. A custom domain would fix both.
- **The public server is free but limited:** 50 MB per profile (notes 20, pictures 20, attached files 5, audio 5) and 5,000 notes. Your own server sets its own limits.
- **End-to-end encryption is optional and has not been independently audited.** It is irreversible once enabled, and if you lose both the passphrase and the recovery key, the data cannot be restored. Share links stay readable by the server.
- **The Windows installer is unsigned,** so SmartScreen warns on first run. The Linux build is not tested. There are no App Store / Google Play versions yet; on phones, install the PWA from the browser.
- **Attached files are small:** up to 1 MB each. A note password does not encrypt them (nor pictures), and the JSON backup holds no pictures, recordings or files (use the backup “with media” for those).
- **The AI connector is new:** it is tested against its own tests, not yet with every AI program, and what an AI reads leaves your server.
- **Pre-1.0:** keep exports/backups of important notes.

## Roadmap

The main goal is full native apps for every platform: Linux app · Google Play (Android) · App Store (iPhone) · custom domain · plugins. Optional Google Drive / folder storage is a lower priority.
Done: English interface, Web Push, end-to-end encrypted sync, public server, website.

## How to help

This is a free, non-profit project built to be a simple, modular notes app that suits anyone (Google Keep is not really a notebook, Apple Notes lives only in Apple's world, Notion is heavy, Obsidian can be too complex). Every user picks their own set of modules; plugins may follow.

**You do not have to write code.** We need code and architecture review, a look at the encryption, a Linux build, publishing to the stores, UX/design, testing on real devices, translations, documentation and help with a custom domain.

- Start with the issues labelled [`good first issue`](https://github.com/EvilTwinHL/mnemos-note/labels/good%20first%20issue) or [`help wanted`](https://github.com/EvilTwinHL/mnemos-note/labels/help%20wanted).
- Read [CONTRIBUTING.md](CONTRIBUTING.md): how to run the project, where things are, how to test.
- Not sure where to begin? Open an issue and tell us what you are good at.
- Security problems: see [SECURITY.md](SECURITY.md).

## License

[GNU AGPL-3.0](LICENSE). You may use, study, modify and self-host it freely. If you run a modified version as a network service, you must publish your changes under the same license.
