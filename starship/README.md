# 3D bridge portfolio (`/ship/`)

A cinematic, fully real-time 3D portfolio. One continuous camera move flies from deep space along a capital ship's hull to its command tower, through the bridge windows and into the command bridge, then hands control to the visitor. Every portfolio section is a holographic system inside the bridge. Everything (geometry, textures, sound) is generated in the browser.

* **Open:** `/ship/` (the site root redirects here) · **Accessible text version:** `/ship/?mode=classic`
* **Docs:** [PLAN](docs/PLAN.md) · [ARCHITECTURE](docs/ARCHITECTURE.md) · [ASSETS](docs/ASSETS.md) · [PERFORMANCE](docs/PERFORMANCE.md) · [TESTING](docs/TESTING.md) · [SECURITY](docs/SECURITY.md) · [DEPLOYMENT](docs/DEPLOYMENT.md)

## Controls
`W A S D` move · `Shift` sprint · click to look · `E` / click use a hologram · `1`–`7` open a section · `M` menu (walk to a destination) · `H` back to the command table · `Esc` close / skip. Touch: left thumb moves, right thumb looks, tap to use.

## Develop
```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # unit tests (vitest)
npm run build        # → ../ship
npx playwright test  # E2E (set CHROMIUM_PATH to reuse an installed browser)
```
