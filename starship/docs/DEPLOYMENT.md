# Deployment

The live site is static (`/index.html`, `/projects/…`) on Vercel with no build command. The new experience is built to **`/ship/`** and committed, so it deploys the same way — **no Vercel settings change is required.**

## Build
```bash
cd starship
npm ci
npm run typecheck && npm test        # 48 unit tests
npm run build                        # writes ../ship/ (index.html + assets/*.js|css)
npm run audit:assets                 # provenance / licence / network-origin checks
```
Commit the regenerated `ship/` together with source changes. CI fails if `ship/` is stale (see `.github/workflows/portfolio-checks.yml`).

## Preview locally exactly like production
```bash
cd ..                                 # repository root
python3 -m http.server 8124           # then open http://localhost:8124/ship/index.html
```
Do **not** use `vite preview` for QA: it serves only `ship/`, but project media, fonts and PDFs are linked from the site root (`../assets`, `../*.pdf`), as in production.

## Dev server
`npm run dev` (http://localhost:5173). Site links resolve to the production origin in dev, since the source folder is not nested under the site root.

## Go-live checklist
1. Merge the branch; Vercel deploys `ship/` at `https://personal-website-ten-lyart.vercel.app/ship/`.
2. Open `/ship/` on a real GPU laptop and a phone; confirm the start screen shows the detected GPU and tier.
3. Run `CHROMIUM_PATH=… node scripts/benchmark.mjs --gpu` on a GPU machine and replace the software numbers in `PERFORMANCE.md`.
4. **Only then** add an entry point from the existing site (e.g. a small “Explore aboard a Star Destroyer” link in `index.html`). It is intentionally not added on this branch, because the brief says to preserve the live site until the experience is validated. The existing `tests/portfolio.test.mjs` expectations stay green either way.
5. Optional: set `Cache-Control: public, max-age=31536000, immutable` for `/ship/assets/*` (filenames are content-hashed) — a `vercel.json` header rule.

## Rollback
Delete `ship/` (or revert the commit). Nothing else in the repository references it.

## Configuration
Query parameters: `?quality=low|medium|high` (disable auto-adjust), `?mode=classic` (accessible page), `?autostart&skip` (jump into the ship), `#/projects/kinora` (deep link; any `#/<section>[/<item>]`).
