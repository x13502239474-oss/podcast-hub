# Review instructions

Failure in this repo means a broken GitHub Pages subpath (`/repo/` assets 404 or blank page), fabricated podcast/ranking metrics, leaked API credentials in frontend code, lost local user data (IndexedDB schema regression), broken PWA offline caching (or unauthorized auto-downloading of external audio), or weakened verification checks. Those are always Important.

- Every claim about behavior must cite a file and line number as evidence.
- If a bug is part of a repeated pattern, call out the pattern so every instance gets fixed.
- When `vite.config.ts`, `manifest.webmanifest`, `sw.js`, or `./data/*.json` fetch paths change, verify that subpath hosting (`/<repo>/`) still resolves all assets and routes.
- Skip lockfiles, generated `public/data/*.json` snapshots, and anything `scripts/check.sh` / CI already verifies.
- Style and naming suggestions are a Nit. Report at most 5 Nits per review.
