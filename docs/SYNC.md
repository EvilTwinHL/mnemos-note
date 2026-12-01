# Mnemos Note sync

🇺🇦 [Українська версія](SYNC.uk.md)

The server is a Cloudflare Worker with a D1 database (your own or the public one). Every device keeps a full local copy and works offline.

## Addresses
| What | For everyone | The author's server |
|---|---|---|
| Web app (PWA) | https://mnemos-note-app.mvoron.workers.dev | https://mynote.mvoron.workers.dev |
| Sync server | https://mnemos-note-sync.mvoron.workers.dev | https://mynote-sync.mvoron.workers.dev |

Your own server: [SELF-HOSTING.md](SELF-HOSTING.md).

## Profiles and devices
- Google sign-in ([GOOGLE-SETUP.md](GOOGLE-SETUP.md)). Each profile's data is separate; an administrator keeps the list of allowed e-mails or opens registration.
- Every device has its own key (the server stores only a hash) and can be disconnected. A device can be added with a code or QR: [CONNECT-DEVICE.md](CONNECT-DEVICE.md).
- Each profile can be limited by kind: `LIMIT_NOTES_MB`, `LIMIT_IMAGES_MB`, `LIMIT_FILES_MB`, `LIMIT_AUDIO_MB`, `QUOTA_NOTES` (and `QUOTA_MB` for everything together); the administrator can change them in the app. A full kind does not stop the others; rejected notes and files stay queued on the device and are retried every few minutes. `DB_LIMIT_MB` lets the administrator see the size of the whole database.

## When it syncs
- At start, when you return to the window, and when the internet comes back.
- 1.5 s after a change.
- Every 8 seconds in an open window, once a minute in the background. Request timeout 20 s.

## How it works
- `POST /sync`: the device sends changed notes, folders and deletion records and receives everything that changed.
- Note texts are merged with a CRDT (Yjs): edits from two devices are both kept. Other fields come from the newer version. The “updated” time is checked against the server clock.
- Diary pages merge item by item (events, habits, mood, attached notes; `src/core/daymerge.ts`), so a change on one device does not erase another’s.
- Deletions reach all devices.
- Pictures and recordings travel separately (`/files/put`, `/files/get`). Profile settings: `/profile/sync`.
- A “Share” link is either a read-only snapshot of a note or a task list (`/share/…`). In a task list, whoever has the link ticks, adds and edits the tasks of the live note: the server applies each action to the text and merges it with the owner's edits. Not available with end-to-end encryption.
- The page behind links (`shared.html`) is built separately (`vite.shared.config.ts`) and has its own version (`src/modules/joint/news.json`): it does not depend on the notebook code and offers an update only when it changes itself.
- The 
- With end-to-end encryption the server sees only ciphertext and does not merge: [ENCRYPTION.md](ENCRYPTION.md).
- Reminders while the app is closed: [PUSH.md](PUSH.md).
- Storage use: `GET /usage`. The optional [AI connector](AI-CONNECTOR.md): `/mcp`, `/oauth/…`, `/ai/…`.

## Files
`worker/src/index.ts` (server), `worker/schema.sql` and `worker/migrations/` (database), `src/core/sync.svelte.ts` (client), `src/ui/SyncDialog.svelte` (window).

## Limits
- A note over about 1.8 MB is not synced (D1 row limit). Files: a picture up to about 1 MB, a recording up to 5 minutes.
- Cloudflare free plan: about 100,000 requests a day; one open window is about 10,000.
