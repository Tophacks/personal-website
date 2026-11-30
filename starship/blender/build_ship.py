"""
Command ship hero model (Blender → GLB). Original design. Units: metres, Three.js frame (see common.B).
  --lod hi   full detail (desktop)      --lod lo   reduced detail (phones / medium tier)
Nodes in the GLB:  Hull, HullDark, Trim, Lights (always visible) · Tower/{TowerHull, TowerDark, TowerTrim, TowerLights} (hidden once the camera is inside).
"""
import sys, time; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from common import *

LOD = sys.argv[sys.argv.index('--lod') + 1] if '--lod' in sys.argv else 'hi'
HI = LOD == 'hi'; K = 1.0 if HI else 0.38          # detail multiplier
W, ZS, ZB = 300.0, -420.0, 1180.0
WIN = L['window']; rnd = random.Random(1701); t0 = time.time()
top = lambda z: -66 - 34 * (z + 420) / 1600
thick = lambda z: 120 - (z + 420) / 1600 * 100

reset()
M = {
  'hull': material('hull_light', (0.62, 0.64, 0.68), 0.7, 0.55), 'dark': material('hull_dark', (0.30, 0.32, 0.37), 0.78, 0.5), 'trim': material('trim', (0.08, 0.09, 0.11), 0.85, 0.4),
  'win': material('window_light', (0.0, 0.0, 0.0), 0.0, 0.5, emit=(1.0, 0.82, 0.55), strength=2.4), 'eng': material('engine_core', (0.0, 0.0, 0.0), 0.0, 0.5, emit=(0.55, 0.78, 1.0), strength=7.0),
  'strip': material('strip_light', (0.0, 0.0, 0.0), 0.0, 0.5, emit=(0.62, 0.8, 1.0), strength=3.0),
}
bv = lambda name, key, bevel, seg=2, angle=35, uv=14: Builder(name, M[key], bevel, seg if HI else max(1, seg - 1), angle, uv)
hull, dark, trim = bv('Hull', 'hull', 3.0, 3, uv=22), bv('HullDark', 'dark', 2.0, 2, uv=18), bv('Trim', 'trim', 0.15, 1, uv=6)
details, ddetails = bv('HullDetail', 'hull', 0.12, 1, 40, 6), bv('HullDetailDark', 'dark', 0.12, 1, 40, 6)
lights, strips, engines = bv('Lights', 'win', 0, uv=4), bv('Strips', 'strip', 0, uv=4), bv('EngineCore', 'eng', 0, uv=4)
t_hull, t_dark, t_trim, t_lights, t_strips = bv('TowerHull', 'hull', 1.6, 2, uv=14), bv('TowerDark', 'dark', 1.6, 2, uv=14), bv('TowerTrim', 'trim', 0.1, 1, uv=6), bv('TowerLights', 'win', 0, uv=4), bv('TowerStrips', 'strip', 0, uv=4)

# ── hull body, terraces, belts, keel ────────────────────────────────────────────────
hull.slab([(0, ZB), (W, ZS), (-W, ZS)], lambda x, z: top(z) - thick(z), lambda x, z: top(z))
for zf, zb, hw, lo, hi, tgt in [(780, -385, 205, -3, 24, hull), (430, -340, 100, 20, 42, dark), (120, -250, 46, 38, 56, hull)]:
    tgt.slab([(0, zf), (hw, zb), (-hw, zb)], lambda x, z, lo=lo: top(z) + lo, lambda x, z, hi=hi: top(z) + hi)
for off, h, zmax in [(16, 4, 1000), (34, 7, 800), (58, 5, 420), (84, 6, 40)]:
    hw = W * (ZB - zmax) / 1600 + 5
    dark.slab([(-hw, zmax), (hw, zmax), (W + 5, ZS + 2), (-W - 5, ZS + 2)], lambda x, z, o=off, h=h: top(z) - o - h, lambda x, z, o=off: top(z) - o)
dark.slab([(0, 1000), (90, ZS + 40), (-90, ZS + 40)], lambda x, z: top(z) - thick(z) - 26, lambda x, z: top(z) - thick(z) + 4)

# ── surface plating + greebles (real geometry, not textures) ────────────────────────
surfaces = [  # z0, z1, half-width fn, lift, plate grid (dz, dx), greebles, max height
  (-400, 1160, lambda z: W * (ZB - z) / 1600 - 8, 0, (26, 30), 2200, 4.0), (-380, 770, lambda z: 205 * (780 - z) / 1165 - 10, 24, (22, 26), 1100, 5.0),
  (-335, 425, lambda z: 100 * (430 - z) / 770 - 6, 42, (18, 22), 520, 6.0), (-245, 115, lambda z: 46 * (120 - z) / 370 - 4, 56, (14, 16), 200, 5.0)]
clear = lambda x, z: abs(x) < 140 and -135 < z < 55            # keep the tower footprint clean
n_plate = n_gree = 0
for z0, z1, half, lift, (dz, dx), ng, mh in surfaces:
    if HI:
        z = z0
        while z < z1:
            hw = half(z)
            if hw > 8:
                x = -hw + dx / 2
                while x < hw - dx / 2:
                    if not clear(x, z) and rnd.random() < 0.8:
                        h = 0.25 + rnd.random() * 0.7; w, d = dx * (0.78 + rnd.random() * 0.2), dz * (0.74 + rnd.random() * 0.22)
                        (details if rnd.random() < 0.75 else ddetails).box(x, top(z) + lift + h / 2 - 0.1, z, w, h, d); n_plate += 1
                    x += dx
            z += dz
    for i in range(int(ng * K)):
        z = z0 + rnd.random() * (z1 - z0); hw = half(z)
        if hw < 6: continue
        x = (rnd.random() * 2 - 1) * hw
        if clear(x, z): continue
        kind = rnd.random(); big = rnd.random() < 0.015; w, d, h = 2 + rnd.random() * 9, 2 + rnd.random() * 12, 0.8 + rnd.random() ** 2.2 * mh
        if big: w, d, h = 14 + rnd.random() * 22, 14 + rnd.random() * 26, 6 + rnd.random() * 10
        y = top(z) + lift
        tgt = ddetails if kind > 0.78 else details
        if kind < 0.62: tgt.box(x, y + h / 2 - 0.1, z, w, h, d, ry=rnd.random() * 0.5)
        elif kind < 0.78: tgt.cyl(x, y + h / 2 - 0.1, z, min(w, d) * 0.5, min(w, d) * 0.45, h, 10)
        else: tgt.box(x, y + h * 0.3, z, w, h * 0.6, d, rx=0.22)
        n_gree += 1
# turret batteries (dome + paired barrels)
for i in range(int(130 * K)):
    z = -380 + rnd.random() * 1520; side = rnd.choice((-1, 1)); band = rnd.random() < 0.5; hw = 205 * (780 - z) / 1165 if band else W * (ZB - z) / 1600
    if hw < 30 or (band and z > 770) or -135 < z < 55: continue
    x = side * (hw - 12 - rnd.random() * 10); y = top(z) + (24 if band else 0) + 1.5; k = 0.8 + rnd.random() * 1.3; a = rnd.random() * 6.28
    details.cyl(x, y, z, 3.2 * k, 2.4 * k, 3.2 * k, 12); details.sphere(x, y + 1.4 * k, z, 2.4 * k, 12, 6, half=True)
    for s in (-0.9, 0.9): details.box(x + s * k * math.cos(a), y + 2.3 * k, z - s * k * math.sin(a), 0.5 * k, 0.5 * k, 6.5 * k, ry=a)
# long trench lines
for dx in (-250, -170, -110, 110, 170, 250):
    zc = 380.0; hwz = W * (ZB - zc) / 1600
    x = dx * (ZB - zc) / ZB
    if abs(x) < hwz - 8: ddetails.box(x, top(zc) + 0.15, zc, 4, 0.45, 700, rx=0.0)

# ── command tower ───────────────────────────────────────────────────────────────────
flat = lambda y: (lambda x, z: y)
for pl, y0, y1 in [([(-78, -120), (78, -120), (78, 36), (-78, 36)], -82, -56), ([(-64, -100), (64, -100), (64, 28), (-64, 28)], -56, -32), ([(-52, -84), (52, -84), (52, 22), (-52, 22)], -32, -6)]:
    t_dark.slab(pl, flat(y0), flat(y1))
for sx in (-1, 1):
    wing = [(sx * 46, -62), (sx * 130, -34), (sx * 130, 4), (sx * 70, 16), (sx * 46, 30)]
    t_hull.slab(wing, flat(-8), flat(14)); t_dark.slab([(sx * 52, -52), (sx * 112, -30), (sx * 112, -2), (sx * 52, -2)], flat(14), flat(22))
fy0, fy1, wx = WIN['y0'] - 0.2, WIN['y1'] + 0.4, WIN['to'] + 0.5
body = [(-46, -62), (46, -62), (46, 28), (-46, 28)]
t_hull.slab(body, flat(-8), flat(fy0)); t_hull.slab(body, flat(fy1), flat(26))
t_hull.slab([(-46, -62), (-wx, -62), (-wx, 32), (-46, 32)], flat(fy0), flat(fy1)); t_hull.slab([(wx, -62), (46, -62), (46, 32), (wx, 32)], flat(fy0), flat(fy1))
t_dark.slab([(-wx, 28), (wx, 28), (wx - 3, 36), (-wx + 3, 36)], flat(WIN['y0'] - 4), flat(WIN['y0'] + 0.1)); t_dark.slab([(-wx, 26), (wx, 26), (wx - 3, 38), (-wx + 3, 38)], flat(fy1 - 0.2), flat(fy1 + 1.8))
t_dark.slab([(-34, -56), (34, -56), (30, 20), (-30, 20)], flat(26), flat(36)); t_hull.slab([(-18, -40), (18, -40), (14, 6), (-14, 6)], flat(36), flat(44))
# vertical ribs on the neck and bridge body (architectural rhythm), horizontal deck-edge strips
for sx in (-1, 1):
    for z in range(-110, 30, 14): t_trim.box(sx * 78.4, -69, z, 1.2, 26, 2.0); t_trim.box(sx * 64.4, -44, z + 4, 1.2, 24, 1.8)
    for z in range(-56, 28, 7): t_trim.box(sx * 46.5, 9, z, 1.0, 34, 1.6)
for x in range(-42, 43, 7):
    if abs(x) > WIN['to'] + 1: t_trim.box(x, 9, 32.6, 1.6, 34, 1.0)
    t_trim.box(x, 9, -62.6, 1.6, 34, 1.0)
for sx in (-1, 1):                                   # shield-generator domes on drums with panelled shells
    x, z = sx * 104, -14
    t_dark.cyl(x, 28, z, 17, 15, 12, 40); t_hull.sphere(x, 34, z, 14, 36 if HI else 20, 18 if HI else 10, half=True, inset=0.35 if HI else 0.0); t_strips.cyl(x, 34.2, z, 14.35, 14.35, 0.9, 44, cap=False)
    for i in range(6):
        a = i / 6 * math.tau; t_trim.box(x + math.cos(a) * 7, 41, z + math.sin(a) * 7, 0.6, 0.5, 14, ry=-a, rx=0.6)
for x, z, h in [(0, -20, 42), (-8, -26, 24), (8, -26, 24), (-22, -10, 18), (22, -10, 18)]: t_trim.cyl(x, 44 + h / 2, z, 0.3, 0.7, h, 8)
t_hull.sphere(0, 52, -12, 6, 24, 10, half=True)
t_strips.box(0, WIN['y1'] + 1.4, 36.9, wx * 2 - 4, 0.28, 0.2)
# window light rows on real surfaces
def rows(xs, ys, zf, normal, w=1.1, h=0.62, p=0.62):
    for y in ys:
        for x in xs:
            if rnd.random() < p: t_lights.quad((x, y, zf(x)), normal, w, h)
frange = lambda a, b, s: [a + i * s for i in range(int((b - a) / s) + 1)]
rows([x for x in frange(-44, 44, 2.6) if abs(x) > WIN['to'] + 0.6], frange(-6, 24, 3), lambda x: 32.15, (0, 0, 1)); rows(frange(-26, 26, 2.6), [WIN['y1'] + 4, WIN['y1'] + 7, WIN['y1'] + 10], lambda x: 37.15, (0, 0, 1), p=0.5)
rows(frange(-44, 44, 2.6), frange(-6, 24, 3), lambda x: -62.15, (0, 0, -1))
for sx in (-1, 1):
    for y in frange(-6, 24, 3):
        for z in frange(-58, 26, 3):
            if rnd.random() < 0.5: t_lights.quad((sx * 46.15, y, z), (sx, 0, 0), 1.1, 0.62, up=(0, 1, 0))
    for y in frange(-76, -36, 4):
        for z in frange(-110, 30, 4):
            if rnd.random() < 0.45: t_lights.quad((sx * 78.15, y, z), (sx, 0, 0), 1.1, 0.62)
# hull flank light rows (follow the belts)
for off in (22, 44, 70):
    zs = [z for z in frange(-380, 760, 5) if thick(z) > off + 8]
    for z in zs:
        if rnd.random() < (0.55 if HI else 0.3):
            hwz = W * (ZB - z) / 1600; nx = 1 / math.sqrt(1 + (W / 1600) ** 2)
            for sx in (-1, 1): lights.quad((sx * (hwz + 0.5), top(z) - off, z), (sx * 0.98, 0, 0.18), 1.4, 0.7)

# ── engines ─────────────────────────────────────────────────────────────────────────
for nx, r in [(0, 46), (-118, 38), (118, 38), (-218, 26), (218, 26)]:
    prof = [(r * 1.28, 0), (r * 1.28, -7), (r * 1.16, -9), (r * 1.16, -21), (r * 1.38, -29), (r * 1.52, -33), (r * 1.5, -36), (r * 1.34, -36), (r * 1.12, -31), (r * 1.02, -20), (r * 0.98, -9), (r * 0.98, 0)]
    dark.lathe(nx, -150, ZS - 1, prof, 56 if HI else 28, 'z'); engines.cyl(nx, -150, ZS - 24, r, r, 0.5, 48 if HI else 24, 'z')
    strips.lathe(nx, -150, ZS - 36, [(r * 1.4, 0), (r * 1.4 + 1.2, 0), (r * 1.4 + 1.2, -1.2), (r * 1.4, -1.2), (r * 1.4, 0)], 48 if HI else 24, 'z')
    for i in range(10 if HI else 6):
        a = i / (10 if HI else 6) * math.tau; tx, ty = nx + math.cos(a) * r * 1.7, -150 + math.sin(a) * r * 1.7
        trim.cyl(tx, ty, ZS - 4, 3.2, 2.6, 8, 12, 'z'); engines.cyl(tx, ty, ZS - 8.2, 2.1, 2.1, 0.3, 12, 'z')
for y in range(-92, -200, -14): trim.box(0, y, ZS - 0.3, 500, 3, 0.8)
strips.box(0, -76, ZS - 0.4, 560, 1.4, 0.4)

# ── build, bake modifiers, ambient occlusion, export ───────────────────────────────
parent = bpy.data.objects.new('Tower', None); bpy.context.collection.objects.link(parent)
objs = [b.build() for b in (hull, dark, trim, details, ddetails, lights, strips, engines)]
tobjs = [b.build(parent) for b in (t_hull, t_dark, t_trim, t_lights, t_strips)]
objs = [o for o in objs if o]; tobjs = [o for o in tobjs if o]
print(f'[{LOD}] built in {time.time() - t0:.1f}s; plates {n_plate}, greebles {n_gree}')
bake_modifiers(objs + tobjs); allm = [o for o in objs + tobjs if o.data.polygons]
print(f'[{LOD}] triangles: {tri_count(allm)}'); t1 = time.time()
n = bake_vertex_ao([o for o in allm if o.name not in ('Lights', 'Strips', 'EngineCore', 'TowerLights', 'TowerStrips')], samples=6 if HI else 4)
print(f'[{LOD}] AO on {n} verts in {time.time() - t1:.1f}s')
export_glb(os.path.join(OUT, f'ship_{LOD}.glb'), allm + [parent])
