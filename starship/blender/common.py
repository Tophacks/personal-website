"""
Shared Blender (bpy) helpers. All geometry is authored in the *Three.js world frame* used by the site
(x east, y up, z forward) and converted to Blender's Z-up frame on insertion with B(); the glTF exporter
converts back, so positions line up exactly with src/world/layout.ts (exported to layout.json).
Run any build script with:  .venv-blender/bin/python blender/build_ship.py [--lod hi|lo]
"""
import bpy, bmesh, json, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
L = json.load(open(os.path.join(HERE, 'layout.json')))

def B(x, y, z): return Vector((x, -z, y))          # Three (x, y, z) → Blender (x, -z, y): a proper rotation, no winding flip

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='io_scene_gltf2')

def material(name, rgb=(0.6, 0.6, 0.62), metal=0.7, rough=0.5, emit=None, strength=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb, 1); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    if emit is not None: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = strength
    return m

class Builder:
    """Accumulates geometry for ONE material in a single bmesh, then becomes one bevelled, smooth-shaded object."""
    def __init__(self, name, mat, bevel=0.0, segments=2, angle=35, uv_scale=8.0):
        self.name, self.mat, self.bevel, self.segments, self.angle, self.uv_scale = name, mat, bevel, segments, angle, uv_scale
        self.bm = bmesh.new()

    def _xf(self, verts, f):
        for v in verts: v.co = B(*f(v.co.x, v.co.y, v.co.z))

    def box(self, cx, cy, cz, w, h, d, ry=0.0, rx=0.0):
        r = bmesh.ops.create_cube(self.bm, size=1.0); cr, sr, cx_, sx_ = math.cos(ry), math.sin(ry), math.cos(rx), math.sin(rx)
        def f(x, y, z):                                  # cube lives in Blender coords: reinterpret as local Three coords
            lx, ly, lz = x * w, z * h, -y * d            # blender (x,y,z) → three-local (x, z, -y)
            ly, lz = ly * cx_ - lz * sx_, ly * sx_ + lz * cx_
            return cx + lx * cr + lz * sr, cy + ly, cz - lx * sr + lz * cr
        self._xf(r['verts'], f); return self

    def prism(self, plan, y0, y1): return self.slab(plan, lambda x, z: y0, lambda x, z: y1)

    def slab(self, plan, yb, yt):
        top = [self.bm.verts.new(B(x, yt(x, z), z)) for x, z in plan]; bot = [self.bm.verts.new(B(x, yb(x, z), z)) for x, z in plan]
        n = len(plan); faces = [self.bm.faces.new(top), self.bm.faces.new(bot[::-1])]
        for i in range(n): faces.append(self.bm.faces.new([top[i], bot[i], bot[(i + 1) % n], top[(i + 1) % n]]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces); return self

    def cyl(self, cx, cy, cz, r0, r1, h, seg=14, axis='y', cap=True):
        r = bmesh.ops.create_cone(self.bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r0, radius2=r1, depth=h)
        for v in r['verts']:
            x, y, z = v.co.x, v.co.y, v.co.z       # blender-local, cone axis = blender Z (= three Y)
            if axis == 'y': p = (x, z, -y)
            elif axis == 'z': p = (x, y, z)         # three z = blender z-axis value → axis along three z
            else: p = (z, y, -x)
            v.co = B(cx + p[0], cy + p[1], cz + p[2])
        return self

    def lathe(self, cx, cy, cz, profile, seg=40, axis='z'):
        """profile = [(radius, height-along-axis), …]; revolved about the axis."""
        bm2 = bmesh.new(); vs = [bm2.verts.new((r, 0, h)) for r, h in profile]
        for a, b in zip(vs, vs[1:]): bm2.edges.new((a, b))
        bmesh.ops.spin(bm2, geom=bm2.verts[:] + bm2.edges[:], axis=(0, 0, 1), cent=(0, 0, 0), angle=math.tau, steps=seg, use_merge=True)
        bmesh.ops.remove_doubles(bm2, verts=bm2.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
        vmap = {}
        for v in bm2.verts:
            x, y, z = v.co.x, v.co.y, v.co.z
            p = (x, y, z) if axis == 'z' else (x, z, -y)
            vmap[v] = self.bm.verts.new(B(cx + p[0], cy + p[1], cz + p[2]))
        for f in bm2.faces:
            try: self.bm.faces.new([vmap[v] for v in f.verts])
            except ValueError: pass
        bm2.free(); return self

    def sphere(self, cx, cy, cz, r, seg=32, rings=16, half=False, inset=0.0):
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=rings, radius=r)
        verts = res['verts']
        for v in verts: v.co = B(cx + v.co.x, cy + v.co.z, cz - v.co.y)
        if half:
            kill = [v for v in verts if v.co.z < B(cx, cy, cz).z - 1e-4]
            bmesh.ops.delete(self.bm, geom=kill, context='VERTS')
        if inset > 0:
            faces = [f for f in self.bm.faces if all(abs((v.co - B(cx, cy, cz)).length - r) < 1e-3 for v in f.verts)]
            bmesh.ops.inset_individual(self.bm, faces=faces, thickness=inset, depth=-inset * 0.5)
        return self

    def quad(self, c, n, w, h, up=(0, 1, 0)):
        """Flat quad centred at c (Three coords) facing normal n — used for window lights and light strips."""
        n = Vector(n).normalized(); u = Vector(up); r = n.cross(u)
        if r.length < 1e-4: r = Vector((1, 0, 0))
        r.normalize(); u2 = r.cross(n).normalized(); C = Vector(c)
        pts = [C - r * w / 2 - u2 * h / 2, C + r * w / 2 - u2 * h / 2, C + r * w / 2 + u2 * h / 2, C - r * w / 2 + u2 * h / 2]
        f = self.bm.faces.new([self.bm.verts.new(B(*p)) for p in pts])
        nb = B(*(Vector(c) + n)) - B(*c)
        if f.normal.dot(nb) < 0: f.normal_flip()
        return self

    def _world_uv(self):
        uv = self.bm.loops.layers.uv.verify(); s = self.uv_scale
        for f in self.bm.faces:
            n = f.normal; tn = (abs(n.x), abs(n.z), abs(n.y))   # three-space |normal| = (x, y=blender z, z=-blender y)
            for l in f.loops:
                p = l.vert.co; X, Y, Z = p.x, p.z, -p.y
                if tn[1] >= tn[0] and tn[1] >= tn[2]: l[uv].uv = (X / s, Z / s)
                elif tn[0] >= tn[2]: l[uv].uv = (Z / s, Y / s)
                else: l[uv].uv = (X / s, Y / s)

    def build(self, parent=None):
        if not self.bm.verts: self.bm.free(); return None
        self._world_uv(); me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me); self.bm.free()
        for p in me.polygons: p.use_smooth = True
        o = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(o); o.data.materials.append(self.mat)
        if self.bevel > 0:
            m = o.modifiers.new('bevel', 'BEVEL'); m.width = self.bevel; m.segments = self.segments; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(self.angle); m.harden_normals = True
            w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.mode = 'FACE_AREA'; w.weight = 60
        if parent: o.parent = parent
        return o

def bake_modifiers(objs):
    """Apply every modifier (so AO is computed on the final bevelled geometry)."""
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if not o.modifiers: continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old)

def bake_vertex_ao(objs, samples=8, maxd=14.0, seed=7, name='AO'):
    """Cheap ray-cast ambient occlusion into a vertex colour (glTF COLOR_0): hull plating, trenches and greebles get contact shading."""
    verts, polys, off = [], [], 0
    for o in objs:
        me = o.data; verts += [tuple(v.co) for v in me.vertices]; polys += [tuple(p + off for p in poly.vertices) for poly in me.polygons]; off += len(me.vertices)
    bvh = BVHTree.FromPolygons(verts, polys, epsilon=0.0); rng = np.random.default_rng(seed)
    dirs = rng.normal(size=(samples, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    total = 0
    for o in objs:
        me = o.data; col = []
        if not me.vertices: continue
        for v in me.vertices:
            n = v.normal; vn = np.array((n.x, n.y, n.z)); hit = 0.0
            for d in dirs:
                dd = d if np.dot(d, vn) >= 0 else -d
                loc, _, _, dist = bvh.ray_cast(v.co + n * 0.03, Vector(dd), maxd)
                if loc is not None: hit += 1.0 - dist / maxd
            ao = 1.0 - 0.85 * hit / samples; col += [ao, ao, ao, 1.0]
        if name in me.color_attributes: me.color_attributes.remove(me.color_attributes[name])
        a = me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', col); total += len(me.vertices)
    return total

def tri_count(objs):
    dg = bpy.context.evaluated_depsgraph_get(); n = 0
    for o in objs:
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); n += len(me.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
    return n

def export_glb(path, objs, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    opts = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=False, export_yup=True, export_normals=True, export_texcoords=True,
                export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='EXPORT', export_cameras=False, export_lights=False, export_animations=False, export_extras=False)
    opts.update(kw); bpy.ops.export_scene.gltf(**opts); print('wrote', path, os.path.getsize(path) // 1024, 'KB')
