# Star Destroyer portfolio (`/ship/`)

An unofficial, Star Wars-inspired, fully real-time 3D version of the portfolio. You arrive in deep space, fly over an Imperial-class Star Destroyer, enter through its docking portal, wait for the blast doors, and use a holographic command table to explore the work. Everything is generated in the browser — no downloaded models, textures or sounds.

* **Try it:** `/ship/` (after merge) · **Accessible version:** `/ship/?mode=classic` · **Original site:** `/`
* **Docs:** [PLAN](docs/PLAN.md) · [ARCHITECTURE](docs/ARCHITECTURE.md) · [ASSETS / provenance](docs/ASSETS.md) · [PERFORMANCE](docs/PERFORMANCE.md) · [TESTING](docs/TESTING.md) · [SECURITY](docs/SECURITY.md) · [DEPLOYMENT](docs/DEPLOYMENT.md)

## Controls
`W A S D` move · `Shift` sprint · mouse look (click the view) · `E` / click use hologram · `1`–`7` open a section · `M` destinations (automatic travel) · `H` return to command · `Esc` close / skip intro · touch: left thumb moves, right thumb looks, tap to open.

## Develop
```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # unit tests (vitest)
npm run build        # → ../ship
npx playwright test  # E2E (set CHROMIUM_PATH to reuse an installed browser)
```
Unofficial fan project. Not affiliated with, endorsed by or sponsored by Lucasfilm or Disney.
