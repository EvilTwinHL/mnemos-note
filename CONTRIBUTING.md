# Contributing

🇺🇦 [Українська версія](CONTRIBUTING.uk.md)

Thanks for wanting to help! Mnemos Note is a small, free, non-profit project, and **you do not need to write code to contribute**: testing, translations, documentation, design, security review and publishing help are just as valuable.

> **Honest note.** The project's author is not a developer. Most of the code was written by an AI (Claude) under the author's direction. It works and is used daily, but it has not had experienced engineers' eyes on it yet. Review, criticism and refactoring suggestions are exactly what we are looking for.

## Ways to help

| You are good at | What you can do |
|---|---|
| Reading code | Review the architecture, `src/core/sync.svelte.ts`, `worker/src/index.ts`; point out what is fragile |
| Security / crypto | Review the end-to-end encryption ([docs/ENCRYPTION.md](docs/ENCRYPTION.md)). It has **not** been independently audited |
| Linux | Build and test the desktop app, fix packaging |
| Mobile | Publish the PWA to Google Play (TWA) and the App Store; test on real devices |
| Design / UX | Review the interface, accessibility, the website |
| Writing / languages | Translate the interface and docs, improve wording |
| Testing | Follow the [self-hosting guide](docs/SELF-HOSTING.md) and report what was unclear; test on your phone |
| Infrastructure | Help with a custom domain, CI, release automation |

Good places to start: issues labelled [`good first issue`](https://github.com/EvilTwinHL/mnemos-note/labels/good%20first%20issue) and [`help wanted`](https://github.com/EvilTwinHL/mnemos-note/labels/help%20wanted). If you are not sure where to begin, open an issue and say what you are good at.

## Setup

You need Node.js 20 or newer and git.

```bash
git clone https://github.com/EvilTwinHL/mnemos-note.git
cd mnemos-note
npm install
npm run dev            # app on http://localhost:5173
```

Without a server the app works fully offline on one device, so you can develop most features without any account.

Before a pull request:

```bash
npm run check          # type checks (svelte-check + tsc): must report 0 errors
npm test               # tests
npm run build          # production build (must pass)
```

### Tests

Tests are plain scripts in `worker/test/`. `npm test` runs all those that need no server (merge, CRDT, encryption, password lock, repeating events, iCalendar, search, Markdown, MD5, Web Push); CI runs the build, the type check and these tests on every pull request.

```bash
npm test
npx tsx worker/test/merge-test.ts   # a single one
```

Tests that talk to a local server (`sync-test.ts`, `profiles-test.mjs`, `auth-test.mjs`) need `wrangler dev --local`; `worker/test/run-profiles.ps1` shows how the profile tests are run on Windows. If you add behaviour, add a test next to the existing ones (and to the list in `scripts/test.mjs`).

### Running your own server

To try sync you need a Cloudflare account (free plan is enough). Follow [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md).

## Where things are

| Path | What |
|---|---|
| `src/core/` | Store (`store.svelte.ts`), sync engine (`sync.svelte.ts`), end-to-end encryption (`e2e*.ts`), CRDT (`crdt*.ts`), editor, search, i18n |
| `src/ui/` | Svelte components: `Desktop*`/`Phone*` are the two layouts, dialogs, menus |
| `src/modules/` | Optional modules (diary, board, templates, …). API in [docs/MODULES.md](docs/MODULES.md) |
| `src/i18n/en.json` | English strings; the Ukrainian text in the code is the key |
| `worker/src/` | Sync server (Cloudflare Worker + D1); `worker/migrations/` database migrations |
| `src-tauri/` | Windows/Linux desktop shell (Tauri 2) |
| `site/` | The website generator (`site/build.mjs`, Ukrainian and English) |
| `docs/` | Design notes, sync, encryption, push, versioning, changelogs |

Useful reading: [docs/CORE.md](docs/CORE.md) (core), [docs/SYNC.md](docs/SYNC.md) (sync), [docs/DESIGN.md](docs/DESIGN.md) (design principles).

## How we work

- Small, focused pull requests with a short description of the problem and the fix.
- **Interface text** is written in Ukrainian inside `tt('…')` and translated through `src/i18n/en.json`. When you add a string, add its English text to `scripts/i18n/en-extra.json` and run `node scripts/i18n/merge.mjs` (do not edit `en.json` by hand). Avoid building sentences by concatenation.
- Optional features belong in a **module** (`src/modules/`), not in the core.
- Design principles are in [docs/DESIGN.md](docs/DESIGN.md): compact, calm, native-feeling, the same on every platform.
- Add a line to `docs/CHANGELOG-web.md` (and `.en.md`) for anything users will notice. The server and Windows app have their own changelogs and versions ([docs/VERSIONING.md](docs/VERSIONING.md)).
- Never commit secrets (`.dev.vars`, tokens, keys). Security problems: see [SECURITY.md](SECURITY.md).

## Releases (maintainers)

Releases are made in batches by the maintainer, built and published locally (see [docs/VERSIONING.md](docs/VERSIONING.md)); GitHub releases are tagged `web-X.Y.Z`. A `vX.Y.Z` tag would start the installer workflow, which needs the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (not set up yet).

## License

By contributing you agree that your work is released under the [AGPL-3.0](LICENSE).
