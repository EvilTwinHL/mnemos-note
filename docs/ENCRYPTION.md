# End-to-end encryption

Mnemos Note can encrypt your notes on your device so that the sync server stores only ciphertext. It is optional on your own server and suggested by default on the public one (`E2E_DEFAULT=1`).

## What is protected

| Encrypted (the server cannot read it) | Visible to the server |
| --- | --- |
| Note text, titles, tags, icons, per-note settings | Note and folder ids |
| Folder names and structure | When a note was last changed |
| Images and their type | Sizes of the encrypted records |
| Diary events, because they live inside notes | The time of a note reminder (not its text) |

Profile settings (theme, font, name, photo) are synced separately and are **not** encrypted. A “Share” link is a public copy you create on purpose, so it is readable by anyone who has the link. That includes the note’s images and voice recordings: unencrypted copies are stored for the link until you turn it off, update it or it expires.

## How it works

- A random 256-bit **master key** is created on the first device. It never leaves your devices unencrypted.
- Your **passphrase** goes through PBKDF2-SHA256 (600 000 rounds) and wraps the master key. The wrapped key (the “key bag”) is stored on the server so a new device can unlock with the passphrase alone.
- The **recovery key** is the master key written as 52 characters. It works without the passphrase. Save it somewhere safe: without the passphrase and the key, nobody can recover your notes, including us.
- Every record is encrypted with AES-GCM and a fresh random nonce. The record id is bound into the ciphertext, so the server cannot swap one note for another.
- Notes keep their CRDT (Yjs) state, but the server can no longer merge it. Instead every device appends its encrypted state to a per-note **log**; devices decrypt the entries, merge them locally and upload the merged result, which replaces the entries it absorbed. Two people editing at once lose nothing.

## Turning it on

Settings → Profile → Encryption. The app uploads everything again in encrypted form, then asks the server to delete the plaintext copies of notes, folders, images and server-side versions. Open the app on your other devices first so they upload their latest changes.

Other devices ask for the passphrase (or the recovery key) at their next sync.

## Limits

- Encryption cannot be turned off afterwards.
- Server-side version history is off for an encrypted profile, and push reminders carry a generic text.
- The master key lives in this browser's local storage, as your notes do, so anyone with access to your unlocked device can read them.
- A weak passphrase can be guessed offline by whoever runs the server. Use a long one.

## Self-hosting

On a database created earlier apply `worker/migrations/003-e2e.sql` and `004-share-files.sql` once (`npx wrangler d1 execute <db> --remote --file=worker/migrations/003-e2e.sql`) (then the same for `004-share-files.sql`). To suggest encryption to new profiles set the variable `E2E_DEFAULT` to `1`.
