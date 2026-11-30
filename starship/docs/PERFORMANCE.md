# Performance

> **Read this first.** The build environment has **no GPU**. Chromium ran on the **SwiftShader CPU rasteriser** (4 vCPUs). Frame rates below measure how fast a *CPU* rasterises the scene at 1280×720 — they say **nothing reliable about real GPUs**, and **no fps target is claimed as achieved on real hardware.** What *is* meaningful: draw calls, triangle counts, geometry/texture counts, JS memory, bundle size and load time. Re-run `node scripts/benchmark.mjs --gpu` on real hardware before making any frame-rate claim.

Raw data: [`benchmarks/benchmark-software.json`](benchmarks/benchmark-software.json) · Script: [`../scripts/benchmark.mjs`](../scripts/benchmark.mjs) · Chromium 158 · 1280×720 · 2026-11-30.

## Bundle and loading (measured)
| Item | Size |
|---|---|
| Main JS (three.js + app) | 666 KB raw / **184 KB gzip** — one request |
| CSS | 14 KB / 4 KB gzip |
| HTML (incl. the full accessible portfolio + JSON-LD) | ~43 KB / ~14 KB gzip |
| **Images / models / audio / textures downloaded** | **0 bytes** — everything is generated at load |
| Start → in the bridge (`?skip`, localhost, SwiftShader) | **low 1.9 s · medium 3.7 s · high 5.3 s** (includes procedural textures, scene construction and shader compilation) |
| JS heap | 19–29 MB |

## Scene cost (`renderer.info`; renderer-independent)
| Location | Draw calls (low) | Triangles (low) | Draw calls (high) | Triangles (high, incl. shadow + bloom passes) |
|---|---|---|---|---|
| Bridge spawn view | 235 | 277 k | 377 | 550 k |
| Window wall | 52 | 246 k | 194 | 519 k |
| Command table | 137 | 261 k | 279 | 534 k |
| West stations | 100 | 255 k | 242 | 529 k |
| Skills projector | 85 | 248 k | 227 | 522 k |
| Cinematic: reveal / flank / tower / window | 338 / 250 / 348 / 329 | 148 k / 279 k / 293 k / 289 k | 530 / 446 / 544 / 525 | 271 k / 562 k / 576 k / 571 k |

The exterior is much more detailed than the first version (bevelled slabs and ~4 000 rounded/wedge/tank instances), so triangle counts are higher. A first pass measured **1.7 M triangles at high**; the cause was 2-segment bevels on every instance and the greebles also being drawn into the sun shadow map. Single-segment bevels and no shadow casting for tiny details cut this to ~0.55 M — found by this benchmark, not by guessing.

## Frame times on the CPU rasteriser (NOT representative of GPUs)
low: 0.5–3.3 fps · medium: 0.3–1.1 fps · high: 0.2–0.8 fps. The scene is **fill-rate bound** (PBR fragment shader, bump/roughness maps, 8 point lights + spot, bloom, MSAA), which is cheap for a GPU and expensive for a CPU. Expectations for real hardware are **unverified**: integrated GPUs and phones should settle on the `medium`/`low` tiers via the adaptive governor.

## What protects performance
| Technique | Verified by |
|---|---|
| Adaptive quality tiers (pixel ratio, bloom, MSAA, shadows, instance counts, particles); sustained-slow step-down, hitch-immune | unit tests (governor), E2E (`low` chosen on the software renderer; mobile never `high`) |
| Capability detection (WebGL2, software renderer, touch, memory/cores) | E2E |
| Merged static geometry, instancing, point-sprite window lights, LOD on exterior detail | draw-call table |
| Single sun-shadow frustum over the tower only; greebles do not cast | triangle table |
| Texture size 512 on touch devices, 1024 otherwise | code |
| Redraw frozen under a full-height reader on phones | E2E |
| Wall-clock cinematic and sub-stepped movement (correct at any frame rate) | E2E at ~1 fps |

## Measure on real hardware
```bash
cd .. && python3 -m http.server 8124 &
cd starship && CHROMIUM_PATH=… node scripts/benchmark.mjs --gpu
```
Add `?quality=high` and press <kbd>`</kbd> for a live overlay (fps, ms, p95, draw calls, triangles, heap, tier).
