# Testing

Date: 2026-11-29 · Chromium 158 (Playwright 1.56 API) · Linux, 4 vCPU, **no GPU (SwiftShader software WebGL 2)** · 1280×720 unless stated.

## Results
| Suite | Result | Evidence |
|---|---|---|
| Unit (vitest) | **48 / 48 pass** — layout & collision (13), systems: camera path, quality governor, math, HTML safety, hull geometry (19), data fidelity vs. the live pages + rendering (16) | `npm test` |
| End-to-end (Playwright, real renderer, built bundle) | **35 / 35 pass** — final full run on the final build: 34 pass, 1 failed on a *test* geometry error (walked into a doorway), fixed and re-run green | [`test-results/e2e-final.txt`](test-results/e2e-final.txt) · screenshots in [`screenshots/`](screenshots/) |
| Existing site (`node --test tests/*.test.mjs tests/neurosim-full.test.cjs`) | **26 / 26 pass** — the live site is unchanged | run on the final build |
| Accessibility (axe-core, WCAG 2.0/2.1 A + AA) | **0 violations** on: classic portfolio (full page), 3D start screen, in-world HUD, and the holographic reader dialog | `e2e/accessibility.spec.ts`, `portfolio.spec.ts` |
| Dependency audit | `npm audit`: **0 vulnerabilities** (production and dev) | [`test-results/npm-audit-all.txt`](test-results/npm-audit-all.txt) |
| Asset provenance / licence audit | **all checks pass** | [`test-results/provenance-audit.txt`](test-results/provenance-audit.txt) |
| Performance profile | measured, with the software-renderer caveat | [`PERFORMANCE.md`](PERFORMANCE.md) |

## What the E2E tests assert (not just “it loads”)
* **Rendered pixels:** screenshots at 6 cinematic times (space, hull, flyover, interior, hologram) are decoded and checked for contrast, colour variety, an actual engine glow and “not a white screen”; each deck (annex, engineering, hangar) is rendered and checked.
* **Cinematic:** the full 41 s film plays in real time; the flyover has the blast doors closed; the sequence opens them; hologram power reaches 1; the visitor is handed control at the table. Skip works from the start screen, the on-screen button and <kbd>Esc</kbd>.
* **Manual navigation:** WASD relative to view; sprint; mouse-look; strafing; **sprinting into the north, west and east walls and the table for 6.5 s each never leaves the room or clips the camera**; doors open by proximity, the visitor walks through, and the door closes behind them.
* **Assisted navigation:** the destinations menu is keyboard operable; travel to Hangar, Engineering, Personnel Records, Personnel Archive, Communications and back to Command each **arrives within 0.6 m of the stand point**; manual input cancels travel; clicking a marker on the minimap travels.
* **Interaction:** the crosshair prompt appears at a terminal and <kbd>E</kbd> opens the right section; a real ray picks a hologram tile and a click opens its section.
* **Content fidelity:** nine project modules × seven tabs; the TransitOps negative result (9.92 vs 11.63 min, “adaptive increased wait”) is displayed; MergerLab shows “Indeterminate”; CognitiveEngine shows only public text and “No benchmarks … are published”; the experience timeline marks exactly one **Upcoming — not yet started** item and no “completed” employment; four résumé PDFs return HTTP 200 `application/pdf`; no private GitHub URL appears anywhere.
* **Accessibility:** focus is trapped in the reader; deep links (`#/projects/mergerlab`) open and close correctly; keyboard-only journey; reduced-motion skips the cinematic and removes flicker/rotation/bob/CSS animation; no-WebGL and renderer-failure fall back to the classic portfolio with an explanation; the server HTML contains the full content and JSON-LD without running JavaScript.
* **Mobile (touch emulation, 412×915, DPR 2):** no horizontal overflow, joystick visible and moves the visitor, crosshair hidden, quality tier is not `high`, reader fits the viewport.
* **Existing site:** `/index.html`, `/resumes.html`, `/projects/kinora.html`, `/engineering.html`, `/neurosim-mission.html` still return 200 with their content.

## Defects that testing found (all fixed)
| Found by | Defect | Fix |
|---|---|---|
| First screenshots | The bridge-tower exterior shell (solid boxes) overlapped the interior; its inward faces rendered as phantom corridor walls inside the chamber | Tower shell hidden once the camera crosses the docking portal (under the flash); documented in `ARCHITECTURE.md` |
| First screenshots | Hull saturated blue, oversized plating, over-bright ceiling panels and door edges, blown-out reactor | Lighting/material retune |
| First screenshots | `#include` inside two GLSL shaders was not at line start → program failed to compile | Fixed |
| First screenshots | `[hidden]` overridden by `display:inline-flex` (Skip button visible after intro) | Global `[hidden]{display:none!important}` |
| First screenshots | Minimap canvas sized while hidden → blurry | Resize when HUD is shown; test asserts width |
| Data review | I had written “satellite design team” for UW Orbital, and invented headline titles for two case studies and the tail of the Substack title — none in the source pages | Removed; fidelity tests now compare against the live HTML |
| E2E deep-link test | After the intro, focus was moved to *Navigate* even when a deep-linked reader had just opened, so <kbd>Esc</kbd> stopped working (focus outside the modal) | Focus only if no reader is open; <kbd>Esc</kbd> closes the reader regardless of focus |
| E2E (low fps) | Simulation clamped at 50 ms/frame → movement and travel ran in slow motion below 20 fps; the cinematic ran minutes long | Sub-stepped real-time movement (≤1/30 s steps, no wall tunnelling) and a wall-clock cinematic |
| E2E (R&D test) | The 3D scene kept rendering behind the full-screen reader and starved the UI thread | 3D redraw frozen after 0.5 s while a reader is open (also saves battery) |
| Review of test failures | Several tests were wrong: reading player and camera in two separate evaluations, fixed waits that ignored shader-compile hitches, a wall probe aimed into a doorway, `canvas` locator matching two canvases, 8 PDF links (open + download) counted as 4, and `test.use({reducedMotion})` not applying | Tests corrected to assert the intended behaviour (no assertion was weakened: each now measures the same property more precisely) |

## Not tested / limitations (be aware)
* **Real GPUs and real frame rates** — none available. See `PERFORMANCE.md`.
* **Browsers:** Chromium only (Firefox and WebKit were not installed). WebGL 2 + ES2022 are the baseline; Safari 15+/Firefox should work but this is **unverified**. Run `npx playwright install firefox webkit` and `npx playwright test --project=...` to extend.
* **Real mobile devices:** only viewport + touch emulation; no hardware, thermal or battery testing. Touch look/joystick use the same code path as the emulated events.
* **Screen readers (NVDA/VoiceOver/JAWS):** not run. axe-core automated checks pass and the classic portfolio is plain semantic HTML, but automated checks cover only part of WCAG.
* **Audio:** the synthesis graph starts and stops without errors; nobody has *listened* to it. Sound is muted by default.
* **Visual fidelity** was judged from screenshots by the author only; no user study.
* E2E runs on a CPU rasteriser are slow (~28 min). In CI, increase workers only if the runner has more cores.

## Run
```bash
cd starship && npm ci && npm test && npm run build
CHROMIUM_PATH=/path/to/chrome npx playwright test          # or: npx playwright install chromium
SAVE_SHOTS=1 npx playwright test                           # also writes docs/screenshots/*.png
```
