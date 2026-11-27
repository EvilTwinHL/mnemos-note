# Security policy

## Reporting a vulnerability

Please do **not** open a public issue for security problems.
Report privately through GitHub: *Security → Report a vulnerability* in this repository.
Include what you found, how to reproduce it and the impact. You will get an answer within a few days.

## Scope

- The sync server (`worker/`): authentication, profile isolation, rate limits, the AI connector.
- The app (`src/`, `src-tauri/`): handling of notes, passwords, tokens and shared links.

## Notes for people who self-host

- Keep `ALLOWED_EMAILS` and any other secrets in `wrangler secret`, never in files you commit.
- The Google client id is public; there is no client secret.
- Notes are stored on the server in readable form unless [end-to-end encryption](docs/ENCRYPTION.md) is turned on.
- Apply the migrations in `worker/migrations/` when updating; the web app sends its security headers from `public/_headers`.