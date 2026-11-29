# Architecture

```
starship/                 source (Vite + TypeScript, Three.js)        ship/   built output (committed, served statically)
  index.html              shell, all UI containers, <!--CLASSIC--> marker       index.html, assets/*.js|css
  vite.config.ts          build; post-processes HTML to inject classic content + JSON-LD
  src/
    main.ts               App orchestrator: boot → intro → play; frame loop; test hook (window.__ship)
    data/portfolio.ts     SINGLE source of truth for all content (3D, reader, classic HTML, JSON-LD, tests)
    core/                 capabilities, quality tiers + adaptive governor, renderer pipeline, input, audio, rng/math
    world/
      layout.ts           ship plan: rooms, walls, doors, colliders, waypoints, destinations, light anchors (pure data)
      geo.ts              Batch: merge transformed boxes per material → few draw calls; world-space UVs
      textures.ts         procedural PBR texture sets (canvas)         materials.ts   shared materials + screen shader
      components.ts       wallRun, floorAndCeiling, ceilingStructure, addConsole, pillar, Door (animated)
      exterior.ts         the Star Destroyer: convex polyhedra, tower, engines, instanced greebles, LOD
      sky.ts              star points + haze dome        lightpool.ts   6-light pool over 18 anchors
      rooms/              entry, chamber (eager) · annex, engineering, hangar (lazy chunks)
    holo/                 holoMaterial (GLSL), parts (panel textures, beams, particles), terminal, commandHologram, skillsGraph
    nav/                  collision, player, interaction (raycast), minimap
    cinematic/            path (Hermite camera spline + shot list), director (timeline, events, skip)
    ui/                   hud, reader (dialog), sections (HTML renderers), classic (build-time HTML), html (escape/safeUrl)
  tests/                  vitest unit tests            e2e/   Playwright specs        scripts/   benchmark, provenance
```

## Key design decisions

**One data model → four outputs.** `data/portfolio.ts` feeds (1) hologram panels and the skills graph, (2) the DOM reader, (3) the crawlable classic HTML generated at build time, (4) JSON-LD. Fidelity tests compare it to the live pages, so content cannot drift between views.

**Layout is data, not geometry.** `world/layout.ts` is renderer-independent. Walls, collision boxes, doors, the minimap, the waypoint graph and light anchors all derive from it, and unit tests prove every assisted-navigation path is collision-free.

**Two scenes, one depth buffer.** Exterior (sun, stars, hull) renders first; interior renders into the same depth buffer without clearing. Lights live in separate scenes so the sun never illuminates interiors, and the camera can fly from open space through the docking portal into the ship with no scene swap.
The bridge-tower *shell* (solid boxes that overlap the interior volume) is hidden at the portal crossing, under the flash; hull, tiers and engines stay visible for the observation windows.

**Draw-call budget.** `Batch` merges every static piece of a room per material (a room is ~5–10 draw calls). Repeated detail (greebles, turrets) uses `InstancedMesh`; window lights are one `Points` object; a room is hidden when the visitor is > 75 m away.

**Lighting without recompiles.** Three.js recompiles shaders when the light count changes. A fixed pool of 6 point lights fades between the nearest of 18 authored anchors, so the ship feels lit by many lights at constant cost. One shadow-casting spot (high/medium tiers only) sits above the command table.

**Progressive loading.** Boot builds only what the cinematic needs (materials → exterior → entry → chamber). Annex, engineering and hangar are dynamic `import()` chunks fetched while the intro plays and built after hand-off; assisted travel awaits them if the visitor is faster.

**Adaptive quality.** `AdaptiveQuality` (pure, unit-tested) watches a 90-frame window, ignores >250 ms hitches (tab switches), steps down on sustained >26 ms and optionally back up after 12–15 s under 13 ms, with a 5 s cool-down. Tiers change pixel-ratio cap, bloom, MSAA samples, shadows, instance counts and particle counts.

**Accessibility is structural, not bolted on.** The page is semantic HTML with a canvas on top. The conventional portfolio is real DOM in the page (`inert` while the 3D view runs so it cannot trap focus, still readable by crawlers). Every 3D interaction has a keyboard path (M menu, 1–7, E, H) and every modal is a labelled, focus-trapped dialog.

**Test hook.** `window.__ship` exposes read-only stats, teleport/travel/open helpers and a debug camera. It exists so Playwright and the benchmark can drive the real renderer; it grants nothing a visitor could not already do.

## Timing model
Simulation uses a clamped step (≤ 0.5 s) split into ≤ 1/30 s sub-steps, so movement and assisted travel run at real speed at any frame rate without tunnelling through walls. The cinematic advances on **wall-clock** time (frames skip, the film keeps its length). The adaptive-quality governor reads the *unclamped* frame time. While a full-screen reader is open for > 0.5 s the 3D scene is not redrawn.

## Frame loop
`frame()` → clocks/uniforms → (intro director | player+travel+doors+interaction) → near-plane policy → sky/exterior/light pool → room update + visibility → `RenderPipeline.render` (composer: ext pass, int pass, bloom, output; or direct on `low`) → governor → stats.
