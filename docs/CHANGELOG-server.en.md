# Sync server changelog

The server version is in `worker/src/index.ts` (`SERVER_VERSION`) and available at `/version`.
The server is versioned separately from the web version and the Windows app. Significant releases have a codename (see [VERSIONING.md](VERSIONING.md)).
Entries before 0.6.0 were restored retrospectively from the development history, so no dates are given.

## 0.15.0 «Odyssey» · 07.12.2026
### Changed
- Removed the shared-space addresses (/joint/…) and the AI tools get_shared, add_shared, update_shared. Links to notes and task lists are unchanged. No database migration needed.

## 0.14.0 «Perseus» · 03.12.2026
The whole Perseus release (0.13.0–0.14.0).
### Added
- Planner: weight and goal entries and the link between expenses and shopping are saved from the person behind the link too. The AI connector does not read weight. No database migration needed.
- A shared space behind a permanent link: /joint/get, /joint/put, /joint/file/put, /joint/file/get. A guest sees and changes only the space’s service notes and its photos; entry dates, the number of days and the rate of changes and photos are limited. No database migration needed (after 006-share-edit).
- Notifications for the person behind the link: /joint/push/key, /joint/push/subscribe, /joint/push/unsubscribe, /joint/push/events. The guest’s subscriptions and reminders live under the key “g:owner” (up to 6 devices, up to 300 reminders), never mix with the owner’s, and disappear with the link or the profile. No database migration needed.
- The person behind the link can save finance and loan settings in the space’s book (service entries); such settings cannot live in days. No database migration needed.
- AI connector: get_shared, add_shared, update_shared for the shared space behind a separate right.

## 0.12.5 «Hyperion» · 30.11.2026
The whole Hyperion release (0.12.0–0.12.5).
### Security
- Limits count folders and share links; version history, the number of links and push subscriptions are bounded; other people’s attempts no longer block sign-in for everyone.
- A stricter AI connector: sign-in returns only to known sign-in pages, external pictures in AI text become links, a removed user loses access, the diary stays closed in subfolders, attempts are limited per address.
- AI connector: a stricter check of text written by AI.
### Added
- AI connector: MCP at /mcp and OAuth sign-in, an icon for AI programs and an activity log. Before updating your own server apply the migration worker/migrations/005-ai.sql.
- Per-profile limits by kind (notes, pictures, files, audio): LIMIT_*_MB variables, administrator overrides (/admin/limits); /usage reports use, limits and database size (DB_LIMIT_MB).
- Task list links: new address /share/task. Before updating your own server apply the migration worker/migrations/006-share-edit.sql.
### Fixed
- Diary pages from two devices are merged item by item: events, habits, mood, attached notes.

## 0.11.4 «Logos» · 26.11.2026
The whole Logos release (0.11.0–0.11.4).
### Added
- Attached files of any type (as plain bytes, up to about 1 MB); share links do not serve them.
- The server accepts audio recordings (webm, ogg, mp4) along with images.
### Fixed
- Push reminders arrive on time instead of up to a minute late.
- Links from an encrypted profile return images, not ciphertext. New address /share/file and table share_files: before updating your own server apply the migration worker/migrations/004-share-files.sql.
- A blank duplicate of a diary page from a new device does not overwrite the real one.

## 0.10.0 «Delos» · 24.11.2026
### Added
- End-to-end encryption (optional, see docs/ENCRYPTION.md): the server stores only ciphertext of notes, folders and images. New addresses `/e2e/keybag`, `/e2e/enable`, `/e2e/purge`; tables `keybag` and `note_log` (migration `worker/migrations/003-e2e.sql`). Concurrent edits are merged on devices, not on the server.
- Variable `E2E_DEFAULT=1` (public server): the app itself suggests encryption to new profiles.
- Diary event reminders: `/push/events`, the server sends push from a list the app uploads.
### Changed
- Server messages are translated in the app.
- For an encrypted profile server-side versions are off and reminders arrive with a generic text.

## 0.9.0 · 24.11.2026
### Added
- Profile deletion: `/profile/delete` erases notes, folders, images, versions, links, devices, push subscriptions and the profile itself on the server.

## 0.8.1 «Hermes» · 24.11.2026
### Fixed
- A public server without a master key (`SYNC_TOKEN`) answered “The server is not set up yet” to every request after Google sign-in. The key is now optional when Google sign-in is configured.

## 0.8.0 «Hermes» · 24.11.2026
### Added
- Web Push: the server sends note reminders on a timer (cron every minute) to devices that turned push on, even when the app is closed. New addresses `/push/key`, `/push/subscribe`, `/push/unsubscribe`; tables `push_subs` and `reminders` (migration `worker/migrations/002-push.sql`); secrets `VAPID_PUBLIC` and `VAPID_PRIVATE`. See docs/PUSH.md.

## 0.7.0 «Agora» · 24.11.2026
### Added
- Per-profile limits for a public server: the variables `QUOTA_MB` (size of notes and files) and `QUOTA_NOTES` (number of notes). Not set: no limits (your own server). After the limit new and changed notes are not accepted, reading and deleting work; the app shows a message.
- A separate public deployment (`mnemos-note-sync` and `mnemos-note-app`) with open Google sign-in.

## 0.6.0 «Mnemosyne» · 24.11.2026
### Added
- The `/version` address returns the server name and version; the root page is stamped with the version.
- The server version is visible in the app: “About” and the “Server changelog” tab.
### Changed
- New project name: Mnemos Note (in responses and headers; Cloudflare service addresses and names did not change).

## 0.5.0
### Added
- Reading external iCalendar calendars for the diary (Apple, Google, public holidays): the server fetches the file by link and hands it to the app (`/ics/fetch`).

## 0.4.0
### Added
- Profiles: every user has isolated notes, folders, files, links and version history (composite owner key).
- Administration: a list of allowed addresses, roles, open registration.
- Syncing profile settings (theme, font, modules, name, photo) with conflict resolution by the newer change of each item.
- Data that existed before profiles moves to the first administrator.

## 0.3.0
### Added
- Google sign-in: token verification with Google's public keys, an allowed-address list `ALLOWED_EMAILS`.
- Device keys that can be disconnected.

## 0.2.0
### Added
- Attachments (images and files), note version history (up to 50 snapshots, no older than 90 days), public read-only “share” links for a note.
- Connecting a new device with a one-time code, protection of the code from brute force.

## 0.1.0
### Added
- The first sync of notes and folders between devices through a Cloudflare Worker and a D1 database; merging changes by time.
