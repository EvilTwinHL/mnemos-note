# Versions, changelogs and releases

🇺🇦 [Українська версія](VERSIONING.uk.md)

The web app, the Windows app and the sync server have **separate version numbers and changelogs**, because a change does not always touch all three.

| What | Where the version is | Changelog |
|---|---|---|
| Web part (browser, PWA, phone) | `package.json` → `version` | `docs/CHANGELOG-web.md` (`.en.md`) |
| Windows app (Tauri shell) | `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml` → `version` | `docs/CHANGELOG-windows.md` (`.en.md`) |
| Sync server (Worker) | `worker/src/index.ts` → `SERVER_VERSION` | `docs/CHANGELOG-server.md` (`.en.md`) |

The Windows app contains the web part, so every entry of its changelog says which web version is inside.

## Numbering (X.Y.Z)
- **Z:** fixes and small additions: 0.46.0 → 0.46.1.
- **Y:** a major release, something new or noticeably changed: 0.46.1 → 0.47.0.
- **X:** when the data format changes so that old versions are incompatible.
- Only the web part changed: raise the web version and deploy the web. The Windows app is left alone until a new installer is built.
- A new installer always gets a new Windows version, otherwise installed apps will not see it.

## Codenames of major releases
A **major** release changes the second number. It takes a name from the list below, and **the name stays for all its fixes** (0.46.1 and 0.46.3 are also Chronos). The name is always written in **Latin script** and appears in the heading of **every** changelog entry:

```
## 0.46.3 «Chronos» · 25.11.2026
```

- Web, Windows and server may have different names; a shared release has one name.
- Names given before this list: **Agora** (web, public server), **Delos** (web 0.44 · server 0.10, encryption).

| # | Name | Used for |
|---|---|---|
| 1 | Athena | Windows 0.21, English interface |
| 2 | Apollo |  |
| 3 | Hermes | reminders (Web Push) |
| 4 | Mnemosyne | web 0.40, new name |
| 5 | Prometheus |  |
| 6 | Hephaestus |  |
| 7 | Artemis |  |
| 8 | Hecate |  |
| 9 | Atlas |  |
| 10 | Chronos | web 0.46 · Windows 0.23: diary (trackers, week review, weather) |
| 11 | Hyperion | web 0.47 · server 0.12 · Windows 0.24: AI connector, backup with media |
| 12 | Perseus | web 0.48 · server 0.13 · Windows 0.25: shared space |
| 13 | Odyssey |  |
| 14 | Pegasus |  |
| 15 | Phoenix |  |
| 16 | Cerberus |  |
| 17 | Logos | web 0.45 · server 0.11 · Windows 0.22, voice recordings |
| 18 | Sophia |  |
| 19 | Aletheia |  |
| 20 | Ennoia |  |
| 21 | Noesis |  |
| 22 | Kairos |  |
| 23 | Arete |  |
| 24 | Eureka |  |
| 25 | Eidos |  |
| 26 | Phronesis |  |
| 27 | Metanoia |  |
| 28 | Harmonia |  |
| 29 | Alexandria |  |
| 30 | Athens |  |
| 31 | Delphi |  |
| 32 | Pergamon |  |
| 33 | Papyrus |  |
| 34 | Tabula |  |
| 35 | Amphora |  |
| 36 | Labyrinth |  |
| 37 | Minerva |  |
| 38 | Jupiter |  |
| 39 | Mercury |  |
| 40 | Vesta |  |

## Release order
1. Changes on a separate branch, pushed to GitHub with a draft pull request.
2. Update the author's own server, web app and own installer; the author checks.
3. After approval: merge, public server (if it changed), public web app and installer, GitHub release tagged `web-X.Y.Z` (or `server-X.Y.Z`).

Not every fix goes straight to the public.

## Condensing the changelog
Small entries are not piled up: once a series with one name is public, its entries are merged into a single one under the latest version (“The whole … release”, then Added, Changed, Fixed). Bugs that appeared and were fixed inside the series are not listed. Details stay in the git history.

## Entry format
```
## 0.9.0 · 18.11.2026
### Додано   (Added)
- …
### Змінено  (Changed)
- …
### Виправлено  (Fixed)
- …
```
New versions go **on top**. Changelogs are built into the app: “About” in the settings.

## Publishing
- **Web:** raise the version, add the changelog entry, `npm run check`, `npm test`, `npm run deploy:web`. Users get it when they reload.
- **Windows:** raise the version in both files, add the entry, `npm run release:win` (builds the signed installer, puts it and `latest.json` into `public/updates/`, deploys). `npm run build:win` builds without publishing.
- **Server:** raise `SERVER_VERSION`, add the entry, apply any migration, `npm run deploy:sync`. The version is shown at `/version`.

The Windows app reads fresh changelogs from its web host (`/changelog/`), so after deploying only the server also deploy the web (`deploy:web` or `deploy:public`), otherwise the new server entry will not be visible.

## Two Windows installers
| Build | Command | Server and sign-in | Updates |
|---|---|---|---|
| for the author's own server | `npm run build:win`, release `npm run release:win` | `mynote-sync`, `mynote` | `mynote…/updates/` (from `public/updates/`) |
| for everyone | `npm run build:win:public`, release `npm run release:win:public` | `mnemos-note-sync`, `mnemos-note-app` | `mnemos-note-app…/updates/` (from `public-updates/`) |

Public addresses are in `scripts/public-config.mjs` and `src-tauri/tauri.public.conf.json`. Both builds use one signing key and one identifier, so one replaces the other.

## How auto-update works
- The app reads `…/updates/latest.json` from its host: newest version, installer address and signature. It checks about 5 s after start and every 4 hours.
- If newer, a banner appears; after “Update” the app downloads the installer, **verifies the signature with the public key built into the app**, closes, installs over itself and restarts. Notes are not touched.
- The installer is always complete, so an old app (from 0.5.0) jumps straight to the latest version.

## Signing key (important)
- The key pair is kept **outside the project**: `%USERPROFILE%\.tauri\mynote.key` (private), `.pub` and `.pass`.
- **Do not lose or share the private key and password.** Without them no update can be released that installed apps will accept. Keep a backup.
- Files in `public/updates/` are public and contain no secrets.
