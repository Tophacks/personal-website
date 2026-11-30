# Plan, audit and decisions

## Audit of what existed (before this redesign)
| Component | Verdict | Why |
|---|---|---|
| Content data layer (`data/portfolio.ts`), classic HTML generator, JSON-LD | **Retain** | Single source of truth transcribed from the live pages; fidelity-tested. |
| Collision, player, input, interaction ray, adaptive-quality governor, capability detection, audio synthesis | **Retain / refine** | Sound, unit-tested. Collision gained a centre-of-circle fix. |
| Hologram shader and panels | **Refine** | Scanlines, grid, frames and brightness cut right back; additive blow-out fixed. |
| Reader UI, HUD, menus, start screen | **Replace** | Heavy blue-bordered cards, a start menu, text captions and a minimap. Now: no start menu or captions, a discreet skip, a two-button chrome, and a restrained side/bottom sheet. |
| Exterior ship | **Replace** | Visibly built from boxes. Now bevelled extruded slabs with creased normals, rounded/wedge/tank instances, layered tower, lathe-profile engines. |
| Interior (corridor, blast doors, annex, engineering bay, hangar) | **Replace** | Portfolio was scattered across five decks. Now one command bridge where every system lives. |
| Cinematic | **Replace** | Portal + corridor + captions + flash. Now one continuous shot ending *through the bridge windows*. |

## Decisions
* **Plain Three.js**, no React Three Fiber (one imperative loop; see ARCHITECTURE).
* **No downloaded assets.** Procedural geometry/textures/sound, so there is nothing to compress or license. Bevels come from `ExtrudeGeometry`/`RoundedBoxGeometry`; smooth-but-crisp shading from `toCreasedNormals`.
* **Two scenes, one depth buffer** (exterior sun-lit with cascaded-free single shadow frustum over the tower; interior point-lit) so the camera flies through the window with no scene swap. The tower shell is hidden only after the glass is crossed.
* **Mobile gets the same film.** Portrait widens the vertical FOV and pulls the camera back during the exterior shots; tiers lower resolution/bloom/shadows, never the design.

## Acceptance criteria (all verified in `TESTING.md`)
1. Continuous cinematic with no text overlays, no loading panel, no start menu; discreet skip. 2. Window opening visible from outside, bridge lit through it. 3. All seven sections reachable inside the bridge (stations + table). 4. No franchise-related wording in HTML, metadata, rendered text, classic page or JS bundle. 5. Portrait phone: framing, safe areas, no overflow, minimal controls, readable type. 6. Content fidelity, accessibility (axe AA), fallback, keyboard.

## Known gaps
No real-GPU frame rates (CPU rasteriser only). Chromium only. No screen-reader run. Audio not auditioned. Visuals are procedural: detailed and cohesive, not hand-modelled film-grade assets.
