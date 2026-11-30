# Self-hosting on Cloudflare (free plan)

You will run two things in your own Cloudflare account:

1. **Sync server**: a Worker with a D1 database. It stores each profile's notes and handles Google sign-in.
2. **Web app**: the static PWA, served by another Worker. Install it on your phone or open it in any browser.

Everything fits the free plan for personal or small-team use (see [Limits](#limits)).

## Requirements

- A free [Cloudflare account](https://dash.cloudflare.com/sign-up)
- Node.js 20 or newer and git
- A Google account (to create a sign-in client id; no billing needed)

## 1. Get the code

```bash
git clone https://github.com/EvilTwinHL/mnemos-note.git
cd mnemos-note
npm install
npx wrangler login        # opens the browser to authorize wrangler
```

## 2. Create the database

```bash
npx wrangler d1 create mynote
```

Copy the printed `database_id`. Then create the server config from the example:

```bash
cp worker/wrangler.example.jsonc worker/wrangler.jsonc     # Windows: copy worker\wrangler.example.jsonc worker\wrangler.jsonc
```

Open `worker/wrangler.jsonc` and paste the id into `database_id`. Create the tables:

```bash
npx wrangler d1 execute mynote --remote --file=worker/schema.sql
```

## 3. Deploy the web app first (to learn its address)

```bash
npm run deploy:web
```

Wrangler prints the address, for example `https://mynote.<your-subdomain>.workers.dev`. Keep it.

## 4. Create a Google sign-in client id

1. Open <https://console.cloud.google.com/> and create (or pick) a project.
2. **APIs & Services → OAuth consent screen**: user type *External*, app name `Mnemos Note`, your e-mail as contact. "Testing" status is enough for personal use; add your e-mail under **Test users**.
3. **Credentials → Create credentials → OAuth client ID → Web application**.
   - **Authorized JavaScript origins**: the web address from step 3 (and `http://localhost:5173` if you develop).
   - Leave redirect URIs empty.
4. Copy the **Client ID** (looks like `1234…apps.googleusercontent.com`). It is public, not a secret; no client secret is needed.

Put it into `worker/wrangler.jsonc`:

```jsonc
"vars": { "GOOGLE_CLIENT_ID": "1234567890-abc.apps.googleusercontent.com" }
```

## 5. Say who is the administrator

```bash
cd worker
npx wrangler secret put ALLOWED_EMAILS     # type your Google e-mail; several: a@x.com,b@y.com
cd ..
```

Administrators can sign in, add more allowed e-mails and switch on open registration in **Settings → Administration**.

## 6. Deploy the server and point the app at it

```bash
npm run deploy:sync
```

It prints the server address, e.g. `https://mynote-sync.<your-subdomain>.workers.dev`.
Tell the app where it is: create a file `.env.production` in the project root:

```
VITE_SYNC_URL=https://mynote-sync.<your-subdomain>.workers.dev
```

Rebuild and redeploy the web app so it picks the address up:

```bash
npm run deploy:web
```

## 7. First sign-in

Open the web address, then **Settings → Profile → Sign in with Google**. Use the same Google account you put into `ALLOWED_EMAILS`.
Install the PWA: on iPhone, Share → *Add to Home Screen*; on desktop Chrome/Edge, the install icon in the address bar.

## Office / team use

- List several administrators in `ALLOWED_EMAILS`.
- Everyone else must be added by an administrator (Administration → allowed e-mails), or you can switch on **open registration** to let any Google account in.
- Every profile is isolated: users never see each other's notes.

## Windows (and Linux) desktop app

Pre-built installers are published in the repository's *Releases*. To build your own copy that talks to **your** server and updates from **your** host:

1. Generate an update-signing key: `npx tauri signer generate -w ~/.tauri/mynote.key` and put the public key into `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
2. Set `plugins.updater.endpoints` in the same file to `https://<your-web-address>/updates/latest.json`.
3. Build with `VITE_SYNC_URL` set as above: `npm run build:win`.

## Updating

```bash
git pull
npm install
npx wrangler d1 execute mynote --remote --file=worker/schema.sql   # safe to repeat: only creates missing tables
npm run deploy:sync
npm run deploy:web
```

Read the release notes before updating: some files in `worker/migrations/` must be applied once, in order (`001-profiles`, `002-push`, `003-e2e`, `004-share-files`, `005-ai`, `006-share-edit`), if your database was created before them.

## Storage limits
The `vars` in `worker/wrangler.jsonc` set the limits of each profile in MB (`LIMIT_NOTES_MB`, `LIMIT_IMAGES_MB`, `LIMIT_FILES_MB`, `LIMIT_AUDIO_MB`; remove a line or set 0 for no limit) and `DB_LIMIT_MB`, the size of the whole database that the administrator sees (500 on the free D1 plan). The administrator can change the profile limits in the app.

## Backup

```bash
npx wrangler d1 export mynote --remote --output backup.sql
```

Keep the file somewhere safe: it contains all notes in plain text, except those of profiles with [end-to-end encryption](ENCRYPTION.md).
Push reminders are optional, see [PUSH.md](PUSH.md).

## Limits

Free-plan Cloudflare limits (check current numbers on Cloudflare's pricing page): about 100,000 Worker requests per day, 5 GB of D1 storage, 100,000 D1 writes per day.
One open window polls every ~8 seconds, so a handful of devices and users fit comfortably. A note larger than ~1.8 MB is not synced. For a bigger team, the paid Workers plan (about $5/month) lifts these limits.

## Troubleshooting

- *Google button says the origin is not allowed*: the web address must be listed exactly under **Authorized JavaScript origins** (no trailing slash); changes can take a few minutes.
- *Sign-in works but access is denied*: your e-mail is not in `ALLOWED_EMAILS` and not in the allowed list.
- *App shows "not synced"*: check `VITE_SYNC_URL` was set before `npm run deploy:web`.
