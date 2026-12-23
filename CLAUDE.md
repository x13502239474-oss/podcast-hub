# Project Rules

Run `bash scripts/check.sh` to verify changes. CI runs the exact same script on every PR.

## What you cannot see from the code

- This app is deployed to GitHub Pages under a repository subpath (`/<repo-name>/`), so keep asset and route references relative (`VITE_BASE=./` in `vite.config.ts`, `./data/*.json`, `./manifest.webmanifest`, `./sw.js`) because root-absolute `/assets/...` paths break in production.
- Public catalog and chart snapshots live in `public/data/*.json` and are refreshed by `node scripts/sync-podcasts.mjs` and `.github/workflows/sync-data.yml`; never fabricate play counts, engagement counts, or official rankings when an upstream platform does not expose them publicly (`null` only).
- Never commit API secrets (such as `XIMALAYA_APP_SECRET`) into source files or public config; credentials must stay in GitHub Actions Secrets or user-owned server proxies.
- Keep `IndexedDB` (`podcast-hub-db`) user library schemas backwards-compatible, because all personal subscriptions, favorites, playback progress, notes, and local audio files live only on the user's device.
- Do not modify `scripts/check.sh`, `.claude/hooks/`, `.claude/settings.json`, or `tests/acceptance/` to make a failing check pass; if a check appears wrong, stop and report why.
