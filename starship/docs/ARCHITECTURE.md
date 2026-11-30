# Architecture

```
starship/                 source (Vite + TypeScript, Three.js)        ship/   built output (committed, served statically)
  index.html              shell + all UI containers + <!--CLASSIC--> marker
  vite.config.ts          build; post-pass injects classic HTML, JSON-LD, CSP
  src/
    main.ts               App: boot → cinematic → play; frame loop; test hook (window.__ship)
    data/portfolio.ts     SINGLE source of truth for content (3D, reader, classic HTML, JSON-LD, tests)
    core/                 capabilities, quality tiers + adaptive governor, two-pass renderer, input, audio, math
    world/
      layout.ts           bridge plan: walls, window band, colliders, stations, destinations, ring waypoints, light anchors
      exterior.ts         the ship: bevelled slabs (hull, tiers, belts, tower), instanced detail, engines, LOD
      components.ts       bevelled wall/ceiling/console/pillar kit      geo.ts  Batch merging + world-space UVs
      materials.ts        PBR materials + screen shader                  textures.ts  procedural PBR texture sets
      rooms/bridge.ts     the command bridge: banks, dais, glass, command hologram, stations, skills projector
    holo/                 holoMaterial (GLSL), parts (panels, beams, particles), station, commandHologram, skillsGraph
    nav/                  collision, player, interaction (ray)
    cinematic/            path (Hermite camera spline + shot list), director (wall-clock timeline, skip)
    ui/                   hud, reader (dialog), sections (HTML renderers), classic (build-time HTML), html (escape/safeUrl)
  tests/                  vitest   e2e/ Playwright   scripts/ benchmark, provenance
```

## Key decisions
* **One data model → four outputs**: hologram panels and graph, the DOM reader, the crawlable classic page and JSON-LD all read `portfolio.ts`; fidelity tests compare it with the live HTML.
* **Layout is data.** Walls, collision, station placement, travel paths and lights derive from `layout.ts`; unit tests prove every walking path is collision-free.
* **Portfolio *is* the bridge.** Projects = holograms around the command table (click/tap one → module). Service records, personnel records, research archives = terminals/workstations; skills = a 3D evidence graph projector; résumé and contact = comms columns at the windows.
* **Fidelity without assets.** `slab()` extrudes a planform between two height functions with bevelled edges and `toCreasedNormals`; instancing uses rounded boxes, wedges and tanks; engines are lathe profiles with glow sprites; a single directional shadow frustum covers the tower and nearby hull.
* **Seamless transition.** Exterior and interior share one world and one depth buffer. The tower front is built as a frame around the window opening, so the lit bridge is visible from outside; the overlapping shell is hidden only after the camera crosses the glass (z < 25.5).
* **Two scenes, one depth buffer.** Sun and point lights are in separate scenes so the sun never lights the interior.
* **Timing model.** Simulation steps ≤ 0.5 s split into ≤ 1/30 s sub-steps; the cinematic is wall-clock; the governor reads unclamped frame times; the redraw is frozen under a full-height reader on phones.
* **Mobile.** `fitFov()` widens vertical FOV in portrait; `framing()` pulls the camera back in the exterior shots; safe-area insets, `dvh`, 44–48 px targets; touch joystick + look + tap.
* **Accessibility is structural.** Semantic page with a canvas on top; the conventional portfolio is real DOM (`inert` while 3D runs); every 3D interaction has a keyboard path; modals are labelled and focus-trapped.
