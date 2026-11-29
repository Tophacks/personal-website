# Performance

> **Read this first.** The build environment has **no GPU**. Chromium ran on the **SwiftShader CPU rasteriser** (4 vCPUs). Frame rates below measure how fast a *CPU* can rasterise the scene at 1280×720 — they say **nothing reliable about real GPUs**, and **no 60 fps (or any fps) target is claimed as achieved on real hardware.** What *is* meaningful here are the renderer-independent numbers: draw calls, triangles, geometry/texture counts, JS memory, bundle size and load time. Re-run `node scripts/benchmark.mjs --gpu` on real hardware before making any frame-rate claim (see `DEPLOYMENT.md`).

Raw data: [`benchmarks/benchmark-software.json`](benchmarks/benchmark-software.json) · Script: [`../scripts/benchmark.mjs`](../scripts/benchmark.mjs) · Browser: Chromium 158 · Viewport 1280×720 · Date: 2026-11-29.

## Bundle and loading (measured)
| Item | Size | Notes |
|---|---|---|
| Main JS (three.js + app) | 648 KB raw / **179 KB gzip** | single request |
| Lazy deck chunks | annex 1 KB · engineering 6 KB · hangar 3 KB (gzip 1–3 KB) | fetched while the intro plays |
| CSS | 16 KB / 5 KB gzip | |
| HTML (incl. full accessible portfolio + JSON-LD) | ~43 KB / ~14 KB gzip | crawlable without JS |
| **Images / models / audio / textures downloaded** | **0 bytes** | everything is generated at load |
| Boot → “Enter the ship” enabled (localhost, SwiftShader) | **low 1.0 s · medium 2.5 s · high 3.4 s** | includes procedural texture generation, exterior + entry + chamber construction and shader compilation; real GPUs compile faster |
| JS heap after all decks loaded | 16–22 MB | `performance.memory` |

## Scene cost (measured with `renderer.info`; renderer-independent)
| Location | Draw calls (low) | Triangles (low) | Draw calls (high, incl. bloom/output passes) | Triangles (high) |
|---|---|---|---|---|
| Command chamber | 107 | 110 k | 134 | 154 k |
| Window wall | 65 | 98 k | 92 | 142 k |
| Entry corridor | 191 | 126 k | 218 | 171 k |
| Records annex | 179 | 124 k | 205 | 169 k |
| Engineering bay | 83 | 94 k | 110 | 139 k |
| Hangar bay | 171 | 86 k | 198 | 131 k |
| Exterior: reveal / flyover / approach | 364 / 336 / 270 | 99 k / 147 k / 136 k | 391 / 363 / 297 | 113 k / 192 k / 181 k |

* Geometries 363 · textures 67–81 (all procedural canvas textures) · programs compile once; the fixed 6-light pool prevents recompiles while walking.
* Estimated GPU texture memory ≈ 60–90 MB (24 PBR maps at 512² + ~14 canvas panels with mipmaps) — **estimate, not measured**; WebGL exposes no allocation counter.

## Frame times on the CPU rasteriser (NOT representative of GPUs)
| Tier | Interior (range of spots) | Exterior flyover |
|---|---|---|
| low (no bloom, DPR 1) | 0.6 – 1.4 fps (0.7 – 1.8 s/frame) | 0.6 – 5.9 fps |
| medium / high (bloom + MSAA + shadow map) | 0.4 – 0.7 fps | 0.4 – 1.3 fps |

Interpretation: the scene is **fill-rate-bound** (PBR fragment shader with bump/roughness maps, 6 point lights + spot + hemisphere, ~1 M pixels), which is the cheapest thing for a GPU and the most expensive for a CPU. Plausible but **unverified** expectations: integrated GPUs should land on the `medium`/`low` tiers via the adaptive governor; discrete GPUs on `high`.

## What is implemented to protect performance
| Technique | Where | Verified by |
|---|---|---|
| Adaptive quality (4 knobs per tier; step down on sustained >26 ms, up after 12–15 s <13 ms, hitch-immune, cool-down) | `core/quality.ts` | 5 unit tests; E2E shows `low` selected on software renderer, `?quality=` override |
| GPU capability detection (WebGL2, software renderer, touch, memory/cores, texture limit) | `core/capabilities.ts` | E2E mobile → non-high tier |
| Progressive/lazy loading (3 deck chunks) | `main.ts kickLazy` | E2E: all seven decks loaded; travel awaits loading |
| Merged static geometry (rooms ≈ 5–10 draw calls) + instancing (4 000+ hull details, turrets) + point-sprite lights | `world/geo.ts`, `exterior.ts` | draw-call table above |
| LOD (exterior detail ↔ hull) + room visibility culling (>75 m hidden) | `exterior.ts`, `main.ts updateRooms` | code; draw-call deltas between rooms |
| Fixed light pool, one shadow-casting light, no per-frame allocation in hot paths | `world/lightpool.ts` | code review |
| 3D redraw frozen while the full-screen reader is open | `main.ts frame` | E2E: R&D module test 240 s timeout → 51 s |
| Sub-stepped, frame-rate-independent movement; wall-clock cinematic | `main.ts` | E2E full-intro + travel tests at 1–2 fps |
| Reduced-motion / low-power fallbacks; classic HTML | | E2E |

## How to measure on real hardware
```bash
cd .. && python3 -m http.server 8124 &           # repo root
cd starship && CHROMIUM_PATH=… node scripts/benchmark.mjs --gpu   # writes docs/benchmarks/benchmark-gpu.json
```
Append `?quality=high` and press <kbd>`</kbd> in the page for a live overlay (fps, ms, p95, draw calls, triangles, heap, tier, resolution).
