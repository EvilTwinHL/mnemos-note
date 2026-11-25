# Web Push reminders (iPhone PWA, Chrome)

Reminders fire on a device only while the app is open. With Web Push the **server** sends the reminder at the right time, even when the app is closed (on iPhone: iOS 16.4+, the app added to the Home Screen).

How it works: the server keeps a `reminders` row for every note with an unfired reminder and a `push_subs` row for every device that turned push on. A cron trigger runs every minute, picks up the reminders due before the next run and waits for the exact second before sending (server 0.11.2+); they are end-to-end encrypted for the device (RFC 8291) and signed with your VAPID key.

## Set up on your own server

1. Generate a key pair: `node scripts/vapid-keys.mjs`.
2. Apply the migration once (creates the tables and copies existing reminders):
   `npx wrangler d1 execute mynote --remote --file=worker/migrations/002-push.sql`
   (new installs already get the tables from `worker/schema.sql`).
3. Set the two secrets (paste the printed values when asked):
   `cd worker && npx wrangler secret put VAPID_PUBLIC` and `npx wrangler secret put VAPID_PRIVATE`.
4. Make sure `worker/wrangler.jsonc` has the cron (it is in `worker/wrangler.example.jsonc`): `"triggers": { "crons": ["* * * * *"] }`.
5. Deploy: `npm run deploy:sync`.

In the app: Settings → Notifications → "Turn push on for this device". On iPhone first install the PWA (Share → Add to Home Screen) and open it from there.

## Limits

- The server sends note reminders and the upcoming reminders of diary events (the app uploads them while it is open, so events added on another device appear after that device syncs).
- Delivery through Google/Apple and the phone's power saving can still add a delay.
- With end-to-end encryption the notification carries a generic text.
- The free Cloudflare plan allows cron triggers; one run per minute is far below the limits.