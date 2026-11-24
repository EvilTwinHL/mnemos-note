# Contributing

Thanks for wanting to help! Mnemos Note is a small project; every issue, idea and pull request matters.

## Setup

```bash
npm install
npm run dev            # app on http://localhost:5173
npm run build          # production build (must pass before a pull request)
```

The sync server lives in `worker/`. To try it locally see `worker/test/` (tests run against a local Worker) and
[docs/SELF-HOSTING.md](docs/SELF-HOSTING.md) for a real deployment.

## How we work

- Small, focused pull requests with a short description of the problem and the fix.
- The UI is Ukrainian today; user-visible text is being prepared for translation, so keep strings in one place and avoid building sentences by concatenation.
- Optional features belong in a **module** (`src/modules/`, API in [docs/MODULES.md](docs/MODULES.md)), not in the core.
- Design principles are in [docs/DESIGN.md](docs/DESIGN.md): compact, calm, native-feeling, the same on every platform.
- Add a line to `docs/CHANGELOG-web.md` for anything users will notice.

## Good first issues

Look for the `good first issue` label: translations, documentation, small UI fixes.

## Releases (maintainers)

Tag `vX.Y.Z` to build Windows and Linux installers in GitHub Actions. Required repository secrets:
`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (update-signing key from `npx tauri signer generate`).

## License

By contributing you agree that your work is released under the [AGPL-3.0](LICENSE).