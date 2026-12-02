# 3D tooling integrations: what works where

Goal: raise 3D fidelity with professional modelling tools instead of procedural geometry alone, without
rebuilding the site. Verified in the remote (cloud, no GPU, no display) session that produced this change.

## Compatibility matrix

| Tool | Works in a remote/headless session? | What was done | Manual step needed |
|---|---|---|---|
| **Blender** (real engine, via the `bpy` Python module) | **Yes** | Hull modelled in code (`blender/build_ship.py`): bevelled plating, weighted normals, baked vertex AO, PBR textures; exported to GLB | none |
| **Blender MCP** (`ahujasid/blender-mcp`) | **No.** It is a socket bridge to the add-on running inside a *GUI* Blender on your computer | Not usable here. Equivalent result obtained headless with `bpy` | See "Blender MCP on your machine" |
| **Spline MCP** (`spline.design/mcp`) | **No.** It is a hosted OAuth connector; it needs your Spline account and has to be added by you in Claude settings | Not configured (the page could not be read from the sandbox, so no endpoint was guessed) | See "Spline MCP" |
| **Poly Haven** | **Yes** (public API and CDN, CC0) | Downloaded 1K plate textures and HDRIs, processed to the ship's gunmetal palette | none (hosts are allow-listed in the environment) |

Because Blender MCP and Spline MCP both need an interactive app/account on your side, the build uses
**Blender in headless mode**. It is the same modelling engine, the output is reproducible from committed scripts,
and anyone with Blender can re-run it.

## Pipeline

```
Poly Haven (CC0)  ->  blender/process_textures.py  ->  blender/textures/*.png
scripts/export-layout.mjs  ->  blender/layout.json   (bridge layout shared with the runtime)
blender/build_ship.py --lod hi|lo   ->  blender/out/ship_{hi,lo}.glb
blender/optimize.mjs               ->  public/models/ship_{hi,lo}.glb
blender/make_env.py                ->  public/models/env.hdr  (108 KB CC0 studio HDRI for PBR reflections)
        (dedupe, prune, weld, quantize, WebP textures, EXT_meshopt_compression)
src/assets/models.ts  (GLTFLoader + MeshoptDecoder)  ->  Exterior.attachModel()
```

Runtime behaviour:

* `ship_hi` on the High tier on non-touch devices, `ship_lo` everywhere else.
* The procedural ship stays in the code as the fallback: network failure, a missing `Tower` node or `?procedural`
  all keep it. The existing tests cover both paths.
* The model's `Tower` node is the shell hidden by `Exterior.setInside()` once the camera is inside the glass, exactly
  like the procedural tower.
* Content-Security-Policy now allows `'wasm-unsafe-eval'` (the meshopt decoder is WebAssembly) and `blob:` for
  images/fetch (glTF textures). Nothing is loaded from a third-party origin.

## Status of each requested improvement

| Area | Status |
|---|---|
| Spacecraft exterior geometry | **Done**: Blender hull GLB (hi/lo) |
| Physically based metallic materials | **Done**: ORM/normal/albedo maps from CC0 plates, baked AO, HDRI reflections |
| Realistic lighting and shadows | **Partly**: model receives/casts shadows from the existing sun light; HDRI environment on the exterior. Bridge lighting unchanged |
| Command bridge architecture | **Not done**: bridge is still procedural (`src/world/rooms/bridge.ts`); `blender/layout.json` is exported ready for a Blender bridge shell |
| Holographic project displays | **Not done**: still procedural (`src/holo/*`) |
| Cinematic camera movement | **Not done**: still the existing Hermite path; a Blender camera GLB is not yet exported |
| Environmental detail | **Partly**: hull greebles, trench and plating now in the model |

## Budgets (measured)

| Asset | Size | Triangles | Textures |
|---|---|---|---|
| `ship_hi.glb` | 5.55 MB | 292k | 6 x 1024 WebP |
| `ship_lo.glb` | 1.71 MB | 90k | 6 x 512 WebP |

Rendering here is CPU-only (SwiftShader), so frame times from this container are not representative of real GPUs.
The adaptive-quality governor still drops tiers if a device is slow.

## Licensing

* Poly Haven assets are **CC0** (public domain); credit is courtesy. Sources are listed in
  `blender/sources/polyhaven/MANIFEST.json` and `public/models/LICENSES.md`.
* All geometry is original work authored by the scripts in `blender/`.

## Manual steps for you

### Blender MCP on your machine (optional: only for interactive sculpting with Claude)

1. Install Blender 3.0 or later from <https://www.blender.org/download/>.
2. Install `uv`: <https://docs.astral.sh/uv/getting-started/installation/>.
3. Download `addon.py` from <https://github.com/ahujasid/blender-mcp>. In Blender: *Edit > Preferences > Add-ons >
   Install...*, pick `addon.py`, and enable "Interface: Blender MCP".
4. In the 3D viewport sidebar (N), open the **BlenderMCP** tab and click **Connect to Claude**.
5. Add the server to Claude. For Claude Code run:
   ```bash
   claude mcp add blender uvx blender-mcp
   ```
   For Claude Desktop add `{"mcpServers":{"blender":{"command":"uvx","args":["blender-mcp"]}}}` to
   `claude_desktop_config.json`.
6. The remote session cannot reach your computer's Blender. Run Claude Code **locally**, or attach your computer to a
   session with the computer-folder tools, to use it.

### Spline MCP (optional)

1. Open <https://spline.design/mcp> while signed in and follow the connector instructions shown there (they supply the
   exact server URL; it is not reproduced here because it could not be verified from the sandbox).
2. In Claude: *Settings > Connectors > Add custom connector*, paste that URL, and complete the Spline OAuth prompt.
3. Export from Spline as glTF/GLB and place the file in `starship/public/models/`; the runtime loader
   (`src/assets/models.ts`) loads any `.glb` by name. Run it through `node blender/optimize.mjs <in> <out> <texture size>`.

### Rebuilding the models yourself

```bash
python3 -m venv .venv-blender && .venv-blender/bin/pip install bpy==5.3.0   # needs Python 3.13
node scripts/export-layout.mjs
.venv-blender/bin/python blender/build_ship.py --lod lo
.venv-blender/bin/python blender/build_ship.py --lod hi
node blender/optimize.mjs blender/out/ship_lo.glb public/models/ship_lo.glb 512
node blender/optimize.mjs blender/out/ship_hi.glb public/models/ship_hi.glb 1024
```
