# Implementation plan — Imperial Star Destroyer portfolio

Status legend: ✅ done and verified · 🟡 done, verification limited (see note) · ⛔ not done

## 1. Audit of the existing site (done before any code)

| Finding | Consequence |
|---|---|
| Static HTML/CSS/JS, **no build step**, deployed from the repo root on Vercel (`personal-website-ten-lyart.vercel.app`) | The live site must not be touched. The new experience is an isolated sub-project (`starship/`) whose build output goes to `ship/`. |
| 8 case-study pages, 4 résumé PDFs, project media (`assets/project-media`), OFL fonts, node:test suite + Playwright smoke test in CI | All content is reused from these pages. Existing fonts, screenshots and PDFs are linked, not copied. |
| The site's own tests list **private repositories** that must never be linked (`MingleWorld`, `quadmates`, `MergerLab`, `CognitiveEngine`, `staff-management-app`) | Encoded as a unit test over the new data layer. |
| No LinkedIn link, no résumé text in HTML, CognitiveEngine has no page of its own | Contact shows only verified links. CognitiveEngine shows only what the public Kinora case study says. |
| Honest-reporting culture: negative results, limitations, “not claimed” notes everywhere | Preserved verbatim in the data model (`results.notes`, `limitations`), and tested. |

## 2. Technology decisions (evaluated, not assumed)

| Question | Decision | Why |
|---|---|---|
| Extend the existing no-build site, or migrate? | **Add an isolated Vite + TypeScript sub-project; leave the site as is.** | A 3D app needs modules, types and tree-shaking. A full migration would risk the live site for no user benefit. Output is committed to `ship/` so Vercel keeps deploying static files with zero config. |
| React Three Fiber? | **No — plain Three.js r170.** | The scene is one imperative real-time loop with almost no React-shaped state. R3F would add ~150 KB, a reconciler and per-frame overhead to code that wants direct control of the renderer, passes and light pool. The DOM UI is small and framework-free. |
| WebGL 2, GLSL, instancing, PBR, bloom | **Yes** | WebGL 2 required (capability-detected, falls back to HTML). Custom GLSL for hologram, screens, sky; `InstancedMesh` for 4 000+ hull details and turrets; `MeshStandardMaterial` PBR with PMREM environment; `UnrealBloomPass` on half-float targets. |
| glTF/GLB, Draco, KTX2 | **Evaluated, deliberately not used.** | Every mesh and texture is procedurally generated, so there is nothing to compress, nothing to download and no third-party licence. A GLB pipeline would add loaders and bytes without benefit. Documented in `ASSETS.md`. If hand-modelled assets are added later, `GLTFLoader` + meshopt + KTX2 slots into `world/` without changing the architecture. |
| LOD | `THREE.LOD` on the exterior (hull detail ↔ hull only), per-room visibility culling by distance, tiered instance counts. | |
| Collision | Custom 2D circle-vs-AABB/circle solver with sliding, derived from the same layout data as the walls and minimap. | The interior is axis-aligned; a physics engine would be heavier than the problem. |
| Lighting | Two scenes in one depth buffer (exterior sun-lit / interior point-lit) + a fixed pool of 6 point lights hopping between 18 authored anchors. | Prevents the sun lighting interiors; shaders never recompile while walking. |

## 3. Phases and acceptance criteria

| # | Phase | Acceptance criteria | Status |
|---|---|---|---|
| 0 | Audit + plan | This document; every claim sourced from existing pages | ✅ |
| 1 | Data layer | Nine projects, 5 roles, 9 skills, 4 PDFs, publications; fidelity tests against live HTML; no private links | ✅ 16 data tests (48 unit total) |
| 2 | Engine | Capability detection, adaptive quality governor, two-pass renderer, bloom, env map | ✅ |
| 3 | Ship exterior | Recognisable wedge Star Destroyer ~1 600 m, tower, domes, engines, turrets, instanced detail, LOD | ✅ screenshots |
| 4 | Interior kit + rooms | Reusable wall/floor/ceiling/door/console/light components; entry, chamber, annex, engineering, hangar | ✅ screenshots |
| 5 | Hologram system | Shader with scanlines, flicker, dissolve, beams, particles; table, tiles, terminals, skills graph, pedestals | ✅ |
| 6 | Cinematic | 41 s wall-clock shot list, hand-off at the table, skip (button / Esc / start screen) | ✅ full run in E2E |
| 7 | Navigation | WASD + mouse look + sprint + collision + proximity doors; assisted travel + minimap; touch | ✅ E2E + unit |
| 8 | Reader + sections | All seven sections, nine project modules, deep links, focus trap | ✅ E2E |
| 9 | Accessibility + fallback | Classic HTML (build-time), SEO/JSON-LD, reduced motion, keyboard, axe AA, no-WebGL path | ✅ E2E (axe: 0 violations); screen readers not run |
| 10 | Performance | Adaptive quality; measured draw calls / triangles / memory / load | 🟡 renderer-independent numbers measured; **frame rates only on a CPU rasteriser** — see `PERFORMANCE.md` |
| 11 | Security + provenance | npm audit, CSP, link policy, licence check | ✅ `SECURITY.md`, `ASSETS.md` |
| 12 | Docs + deployment | This folder | ✅ |

## 4. Out of scope / honest gaps
* **Real-GPU frame rates were not measured** (no GPU available in the build environment). Only software-rasterised numbers exist.
* **Cross-browser:** only Chromium was available. Firefox/Safari are untested; see `TESTING.md`.
* **Audio** is synthesised and verified to start without errors, but its *quality* was not auditioned by a human.
* Visual fidelity is procedural: it evokes the Imperial look (dark gunmetal, cool white light, blue holograms) but is not film-accurate and is not hand-modelled.
