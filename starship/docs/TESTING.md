# Testing

2026-11-30 · Chromium 158 · Linux 4 vCPU · **no GPU (SwiftShader software WebGL 2)** · desktop 1280×720 and mobile portrait 390×844 @2x (touch emulation).

## Results
| Suite | Result |
|---|---|
| Unit (vitest) | **48 / 48** — bridge layout & collision, assisted-navigation graph, camera path, quality governor, math, HTML safety, hull geometry, data fidelity vs the live pages |
| End-to-end (Playwright, real renderer, built bundle) | **34 / 34 pass.** Full run on the build before the final geometry trim: 32 pass, 2 failed on *test* errors (a missing import; a CPU-rendered scene starving the UI thread behind an open reader) — fixed and re-run green. The cinematic, mobile and wording tests were re-run on the final build. Logs: [`test-results/e2e-final.txt`](test-results/e2e-final.txt), [`rerun.txt`](test-results/rerun.txt), [`final-subset.txt`](test-results/final-subset.txt) |
| Existing site (`node --test tests/*.test.mjs tests/neurosim-full.test.cjs`) | **26 / 26** — the original pages are unchanged |
| axe-core (WCAG 2.0/2.1 A + AA) | **0 violations**: classic page, intro screen, HUD + menu, holographic reader |
| `npm audit` | **0 vulnerabilities** |
| Provenance / licence audit | all checks pass ([`test-results/provenance-audit.txt`](test-results/provenance-audit.txt)) |
| Performance | [`PERFORMANCE.md`](PERFORMANCE.md) (software renderer only) |

Screenshots taken during the runs are in [`screenshots/`](screenshots/): the cinematic (`high-cinematic-*`), the bridge (`high-bridge-*`), and low-tier E2E captures for desktop and mobile.

## Brief → evidence
| Requirement | Test |
|---|---|
| Continuous cinematic: deep space → hull → command tower → bridge windows → inside → control handed over | *one continuous shot* (frames at 2.5, 10, 17, 23, 28.5, 31, 35.5 s are decoded: contrast, colour variety, dark space first, lit bridge last; camera ends inside the bridge); *full real-time cinematic* (autostarts, no click, ends facing the table with the hologram at full power); path unit tests (never inside the hull, passes through the window opening, slows to walking pace after the glass) |
| Transition is continuous, not a scene swap | The tower shell is visible until the camera is past the glass (z < 25.5) and hidden after; the lit bridge is seen *through* the window from outside (screenshots) |
| No text overlays, loading panels, technical explanations or intro menus; discreet skip | *starts the cinematic by itself*: no `#boot`, no `#caption`, and the only visible controls over the film are **Skip** and the sound toggle; skip via button, <kbd>Esc</kbd>, <kbd>Space</kbd> |
| No Star Wars / Disney / Lucasfilm / fan-project wording | *no … wording anywhere public*: scans served HTML, `<title>`, all `<meta>`, every `aria-label`, the rendered text, all seven reader sections and **every shipped JS file** (this found nothing; the earlier branding on `main` had already been removed) |
| Portfolio is the ship: projects as holograms, experience/research as terminals, skills as an interactive system, résumé and contact as comms terminals | *the bridge holds every portfolio system*: 9 `project:` holograms, 5 `station:` terminals, 9 `skill:` nodes; each section opens from its station (keys 1–7 and by ray/tap) |
| Mobile: same film and interactions | portrait tests: wider FOV and camera pull-back, no horizontal overflow, skip link off-screen (a bug found here: it poked 12 px into view on phones), joystick moves, a real tap opens a hologram, reader is a bottom sheet (≥16 px type, no overflow, `text-wrap: pretty`, safe-area insets on all four sides), 48 px menu rows, **only two controls** (menu, sound) on screen |
| Preserve content and accessibility | content-fidelity unit tests; nine modules × seven tabs; TransitOps negative result, CognitiveEngine public-only, no private links; focus-trapped reader; keyboard-only; reduced motion; no-WebGL and renderer-failure fallback; classic page + JSON-LD |
| Collision / camera | sprinting into the window wall, both console banks and the south wall for 6 s each never leaves the room or clips; the table is solid; unit test found and fixed a collision hole (standing exactly at the centre of a solid circle) |
| Assisted navigation | all 7 destinations: arrives within 0.5 m and facing the system (±0.1 rad); paths unit-tested collision-free for all 49 pairs plus from the spawn point; manual input cancels travel |

## Defects found by testing (all fixed)
* Exterior built from hard-edged boxes, window opening covered by the deck slab, noisy "tile mosaic" texture, floating window-light "snow", hull flank a blank wall, over-bright holograms and engine glow — found by inspecting rendered frames and fixed iteratively.
* Skip-to-content link visible as a 12 px white band on narrow phones (also present on the previously deployed page).
* Collision: no push-out at the exact centre of a circular obstacle.
* Triangle count 1.7 M at high quality (benchmark) → 0.55 M.
* Earlier-version fixes retained: focus escaping a deep-linked reader; slow-motion at low frame rates; the cinematic running long (now wall-clock).

## Limits
Real-GPU frame rates, Firefox/Safari, real phones (only viewport + touch emulation), screen readers, and listening to the audio were **not** tested. Safe-area handling is verified by CSS inspection (`env(safe-area-inset-*)` on all four sides) because the emulator reports zero insets.

## Run
```bash
cd starship && npm ci && npm test && npm run build
CHROMIUM_PATH=/path/to/chrome npx playwright test     # ~25 min on a CPU rasteriser
```
