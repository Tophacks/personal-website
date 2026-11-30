import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { worldUV } from './geo';
import type { Mats } from './materials';
import { radialGlowTexture, beamTexture } from './textures';
import { mulberry32 } from '../core/rng';
import type { QualitySettings } from '../core/quality';
import { WINDOW } from './layout';

/**
 * Command ship, built procedurally (original design). ~1600 m long. The bridge tower sits at the world origin so the
 * interior bridge and the exterior share one space: the intro flies straight through the bridge windows.
 * Every body is a bevelled extrusion with creased normals — no hard-edged blocks.
 */
export const HULL = { stern: -420, bow: 1180, half: 300 };
export const hullTopY = (z: number) => -66 - 34 * ((z + 420) / 1600);

type P = [number, number, number];

/** Convex polyhedron from faces (normals auto-oriented outward). Kept for tests and simple shapes. */
export function polyGeometry(faces: P[][], uvScale = 24): THREE.BufferGeometry {
  const all = faces.flat(); const c = new THREE.Vector3(); all.forEach(v => c.add(new THREE.Vector3(...v))); c.multiplyScalar(1 / all.length);
  const pos: number[] = [];
  for (const f of faces) {
    const v = f.map(p => new THREE.Vector3(...p)); const fc = new THREE.Vector3(); v.forEach(p => fc.add(p)); fc.multiplyScalar(1 / v.length);
    const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    const vv = n.dot(fc.clone().sub(c)) < 0 ? v.slice().reverse() : v;
    for (let i = 1; i < vv.length - 1; i++) pos.push(...vv[0].toArray(), ...vv[i].toArray(), ...vv[i + 1].toArray());
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); worldUV(g, uvScale); return g;
}

/**
 * Bevelled slab: extrude a planform (x,z) between two height functions. Bevel radius `bv` rounds every edge;
 * `crease` keeps large faces flat while softening the bevel.
 */
export function slab(plan: [number, number][], yBot: (x: number, z: number) => number, yTop: (x: number, z: number) => number, bv = 2, uv = 18): THREE.BufferGeometry {
  const shape = new THREE.Shape(plan.map(([x, z]) => new THREE.Vector2(x, z)));
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2, curveSegments: 1, steps: 1 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getY(i), t = p.getZ(i), s = Math.min(1, Math.max(0, (t + bv) / (1 + 2 * bv)));
    const y0 = yBot(x, z), y1 = yTop(x, z); p.setXYZ(i, x, y0 + (y1 - y0) * s, z);
    if (i % 3 === 2) { // axes were swapped (Y↔Z): flip winding
      const a = i - 1, b = i; const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a); p.setXYZ(a, p.getX(b), p.getY(b), p.getZ(b)); p.setXYZ(b, ax, ay, az);
    }
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 0.01); g = toCreasedNormals(g, 0.75); worldUV(g, uv);
  return g;
}

export class Exterior {
  group = new THREE.Group();
  lod = new THREE.LOD();
  glows: THREE.Sprite[] = [];
  private detail = new THREE.Group();
  private low = new THREE.Group();
  private detailMeshes: THREE.InstancedMesh[] = [];
  private maxCounts: number[] = [];
  /** Always drawn: hull, tiers, engines. */
  private shared = new THREE.Group();
  /** Tower shell: overlaps the bridge volume, so it is hidden once the camera is inside. */
  tower: THREE.Object3D = new THREE.Group();
  triangles = 0;
  /** engine glow sprites + plumes: shared by the procedural ship and the Blender model */
  fx = new THREE.Group();
  model: THREE.Object3D | null = null;
  private proceduralTower: THREE.Object3D | null = null;

  constructor(private M: Mats, q: QualitySettings) {
    this.group.name = 'exterior';
    this.buildHull(); this.buildTower(); this.buildEngines(); this.buildDetail(q);
    this.lod.position.set(0, -100, 380);
    this.detail.position.copy(this.lod.position).multiplyScalar(-1); this.low.position.copy(this.detail.position);
    this.lod.addLevel(this.detail, 0); this.lod.addLevel(this.low, 1500);
    this.group.add(this.shared, this.tower, this.lod, this.fx);
    this.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
    this.detail.traverse(o => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).castShadow = false; });   // greebles are too small to read as shadows; halves shadow-pass cost
    this.triangles = 0; this.group.traverse(o => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g?.attributes?.position) this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3; });
  }

  private add(g: THREE.BufferGeometry, mat: THREE.Material, into: THREE.Object3D = this.shared) { const m = new THREE.Mesh(g, mat); into.add(m); return m; }

  private buildHull() {
    const { hull, hullDark } = this.M, W = HULL.half;
    // main wedge: planform triangle extruded between the sloping deck and a thinning underside
    const thick = (z: number) => 120 - ((z + 420) / 1600) * 100;
    this.add(slab([[0, HULL.bow], [W, HULL.stern], [-W, HULL.stern]], (_x, z) => hullTopY(z) - thick(z), (_x, z) => hullTopY(z), 6, 22), hull);
    // stepped superstructure: three bevelled terraces
    const tier = (zf: number, zb: number, hw: number, lo: number, hi: number, mat: THREE.Material, bv: number) =>
      this.add(slab([[0, zf], [hw, zb], [-hw, zb]], (_x, z) => hullTopY(z) + lo, (_x, z) => hullTopY(z) + hi, bv, 16), mat);
    tier(780, -385, 205, -3, 24, hull, 3); tier(430, -340, 100, 20, 42, hullDark, 2.5); tier(120, -250, 46, 38, 56, hull, 2);
    // horizontal belts along the flanks (layered plating, catches light and breaks up the side wall)
    for (const [off, h, zmax] of [[16, 4, 1000], [34, 7, 800], [58, 5, 420], [84, 6, 40]] as number[][]) {
      const hw = W * (HULL.bow - zmax) / 1600 + 5;
      this.add(slab([[-hw, zmax], [hw, zmax], [W + 5, HULL.stern + 2], [-W - 5, HULL.stern + 2]], (_x, z) => hullTopY(z) - off - h, (_x, z) => hullTopY(z) - off, 2, 18), hullDark);
    }
    // keel rib along the underside (seen from low angles)
    this.add(slab([[0, 1000], [90, -380], [-90, -380]], (_x, z) => hullTopY(z) - thick(z) - 26, (_x, z) => hullTopY(z) - thick(z) + 4, 3, 22), hullDark);
  }

  private buildTower() {
    const M = this.M, T = this.tower;
    const flat = (y: number) => () => y;
    // layered neck (terraces rise from the hull to the deck)
    const neck: [number[][], number, number, number][] = [
      [[[-78, -120], [78, -120], [78, 36], [-78, 36]], -82, -56, 3], [[[-64, -100], [64, -100], [64, 28], [-64, 28]], -56, -32, 3], [[[-52, -84], [52, -84], [52, 22], [-52, 22]], -32, -6, 3]];
    for (const [pl, y0, y1, bv] of neck) this.add(slab(pl as [number, number][], flat(y0), flat(y1), bv, 14), M.hullDark, T);
    // wide deck: two raked wings either side of the bridge body (the centre stays open for the window frame)
    for (const sx of [-1, 1]) {
      const wing: [number, number][] = [[46, -62], [130, -34], [130, 4], [70, 16], [46, 30]].map(([x, z]) => [sx * x, z] as [number, number]);
      this.add(slab(wing, flat(-8), flat(14), 3, 14), M.hull, T);
      this.add(slab([[sx * 52, -52], [sx * 112, -30], [sx * 112, -2], [sx * 52, -2]], flat(14), flat(22), 2.5, 12), M.hullDark, T);
    }
    // bridge body (encloses the interior) with the front opening framed around the window band
    this.add(slab([[-46, -62], [46, -62], [46, 28], [-46, 28]], flat(-8), flat(WINDOW.y0 - 0.2), 2, 12), M.hull, T);
    this.add(slab([[-46, -62], [46, -62], [46, 28], [-46, 28]], flat(WINDOW.y1 + 0.4), flat(26), 2, 12), M.hull, T);
    const fy0 = WINDOW.y0 - 0.2, fy1 = WINDOW.y1 + 0.4, wx = WINDOW.to + 0.5;
    this.add(slab([[-46, -62], [-wx, -62], [-wx, 32], [-46, 32]], flat(fy0), flat(fy1), 1.5, 10), M.hull, T);
    this.add(slab([[wx, -62], [46, -62], [46, 32], [wx, 32]], flat(fy0), flat(fy1), 1.5, 10), M.hull, T);
    // raked chin plate under the windows + brow above
    this.add(slab([[-wx, 28], [wx, 28], [wx - 3, 36], [-wx + 3, 36]], flat(WINDOW.y0 - 4), flat(WINDOW.y0 + 0.1), 0.8, 8), M.hullDark, T);
    this.add(slab([[-wx, 26], [wx, 26], [wx - 3, 38], [-wx + 3, 38]], flat(WINDOW.y1 + 0.2), flat(WINDOW.y1 + 2.2), 0.8, 8), M.hullDark, T);
    // upper tiers and crown
    this.add(slab([[-34, -56], [34, -56], [30, 20], [-30, 20]], flat(26), flat(36), 2, 10), M.hullDark, T);
    this.add(slab([[-18, -40], [18, -40], [14, 6], [-14, 6]], flat(36), flat(44), 1.5, 8), M.hull, T);
    // shield-generator domes on drums at both wing tips
    for (const sx of [-1, 1]) {
      const x = sx * 104, z = -14;
      const drum = new THREE.CylinderGeometry(15, 17, 12, 40); drum.translate(x, 28, z);
      const dome = new THREE.SphereGeometry(14, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2); dome.translate(x, 34, z);
      const ring = new THREE.TorusGeometry(14.2, 0.9, 10, 64); ring.rotateX(Math.PI / 2); ring.translate(x, 34.2, z);
      for (const g of [drum, dome]) { worldUV(g, 8); }
      this.add(drum, M.hullDark, T); this.add(dome, M.hull, T); this.add(ring, M.strip, T);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const rib = new THREE.BoxGeometry(0.6, 0.5, 14); rib.rotateX(-0.6); rib.rotateY(-a); rib.translate(x + Math.cos(a) * 7, 41, z + Math.sin(a) * 7); this.add(rib, M.trim, T); }
    }
    // masts and antennas
    for (const [x, z, h] of [[0, -20, 42], [-8, -26, 24], [8, -26, 24], [-22, -10, 18], [22, -10, 18]] as number[][]) { const c = new THREE.CylinderGeometry(0.3, 0.7, h, 10); c.translate(x, 44 + h / 2, z); this.add(c, M.trim, T); }
    const dish = new THREE.SphereGeometry(6, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2.6); dish.rotateX(-1.1); dish.translate(0, 52, -12); this.add(dish, M.hull, T);
    // illuminated bridge brow slit and docking approach guide lights
    const slit = new THREE.BoxGeometry(wx * 2 - 4, 0.28, 0.2); slit.translate(0, WINDOW.y1 + 1.4, 36.9); this.add(slit, M.windowLight, T);
    for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) { const l = new THREE.BoxGeometry(2.2, 0.3, 0.3); l.translate(sx * (56 + i * 8), 14.2, -30 + i * 2); this.add(l, M.amber, T); }
  }

  private buildEngines() {
    const M = this.M, z0 = HULL.stern;
    const nozzles = [{ x: 0, y: -150, r: 46 }, { x: -118, y: -150, r: 38 }, { x: 118, y: -150, r: 38 }, { x: -218, y: -150, r: 26 }, { x: 218, y: -150, r: 26 }];
    const glowTex = radialGlowTexture(256, 'rgba(210,235,255,1)', 'rgba(60,120,255,0)'), plumeTex = beamTexture();
    for (const n of nozzles) {
      const r = n.r;
      const prof = [[r * 1.28, 0], [r * 1.28, 7], [r * 1.16, 9], [r * 1.16, 21], [r * 1.38, 29], [r * 1.52, 33], [r * 1.5, 36], [r * 1.34, 36], [r * 1.12, 31], [r * 1.02, 20], [r * 0.98, 9], [r * 0.98, 0]].map(([x, y]) => new THREE.Vector2(x, y));
      const bell = new THREE.LatheGeometry(prof, 56); bell.rotateX(-Math.PI / 2); worldUV(bell, 10);
      const m = this.add(bell, M.hullDark); m.position.set(n.x, n.y, z0 - 1);
      const core = this.add(new THREE.CircleGeometry(r * 1.0, 48), M.engineCore); core.rotation.y = Math.PI; core.position.set(n.x, n.y, z0 - 24);
      const ring = this.add(new THREE.TorusGeometry(r * 1.4, 1.2, 8, 64), M.strip); ring.position.set(n.x, n.y, z0 - 36);
      const inner = this.add(new THREE.TorusGeometry(r * 1.02, 0.8, 8, 64), M.strip); inner.position.set(n.x, n.y, z0 - 22);
      // ring of auxiliary thrusters
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, tr = r * 1.7; const t = this.add(new THREE.CylinderGeometry(2.6, 3.2, 8, 14), M.trim); t.rotation.x = -Math.PI / 2; t.position.set(n.x + Math.cos(a) * tr, n.y + Math.sin(a) * tr, z0 - 4); const tg = this.add(new THREE.CircleGeometry(2.1, 14), M.engineCore); tg.rotation.y = Math.PI; tg.position.set(n.x + Math.cos(a) * tr, n.y + Math.sin(a) * tr, z0 - 8.2); }
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xaed6ff, opacity: 0.6 }));
      sprite.scale.setScalar(r * 4.4); sprite.position.set(n.x, n.y, z0 - 45); this.glows.push(sprite); this.fx.add(sprite);
      const plume = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.1, r * 5, 32, 1, true), new THREE.MeshBasicMaterial({ map: plumeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.2, toneMapped: false, color: new THREE.Color(0.5, 0.8, 1).multiplyScalar(1.2) }));
      plume.rotation.x = -Math.PI / 2; plume.position.set(n.x, n.y, z0 - 40 - r * 2.5); this.fx.add(plume);
    }
    // stern-face detail: lit trim bar and louvres
    const bars = new THREE.Group();
    for (let y = -92; y > -200; y -= 14) { const g = new THREE.BoxGeometry(500, 3, 0.8); g.translate(0, y, z0 - 0.3); worldUV(g, 10); this.add(g, M.trim, bars); }
    const lit = new THREE.BoxGeometry(560, 1.4, 0.4); lit.translate(0, -76, z0 - 0.4); this.add(lit, M.windowLight, bars);
    this.shared.add(bars);
  }

  private buildDetail(q: QualitySettings) {
    void q;
    const M = this.M, rnd = mulberry32(1701), slope = Math.atan(34 / 1600), e = new THREE.Euler(), qn = new THREE.Quaternion(), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    const rbox = new RoundedBoxGeometry(1, 1, 1, 1, 0.1); worldUV(rbox, 1);
    const tank = new THREE.CylinderGeometry(0.5, 0.55, 1, 10); worldUV(tank, 1);
    const wedge = (() => { const sh = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0.5, 0.35), new THREE.Vector2(-0.5, 1)]); const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 1 }); g.translate(0, -0.5, -0.5); g.computeVertexNormals(); worldUV(g, 1); return g; })();
    const kinds: [THREE.BufferGeometry, THREE.Material, number][] = [[rbox, M.hull, 0.58], [rbox, M.hullDark, 0.1], [tank, M.hull, 0.1], [wedge, M.hull, 0.22]];
    const surfaces: { z0: number; z1: number; half: (z: number) => number; lift: (z: number) => number; n: number; maxH: number }[] = [
      { z0: -400, z1: 1160, half: z => HULL.half * (HULL.bow - z) / 1600 - 8, lift: () => 0, n: 2200, maxH: 4 },
      { z0: -380, z1: 770, half: z => 205 * (780 - z) / 1165 - 10, lift: () => 24, n: 1100, maxH: 5 },
      { z0: -335, z1: 425, half: z => 100 * (430 - z) / 770 - 6, lift: () => 42, n: 520, maxH: 6 },
      { z0: -245, z1: 115, half: z => 46 * (120 - z) / 370 - 4, lift: () => 56, n: 200, maxH: 5 },
    ];
    const buckets = kinds.map(() => [] as THREE.Matrix4[]); const colors = kinds.map(() => [] as number[]);
    const total = surfaces.reduce((a, s) => a + s.n, 0);
    for (const sf of surfaces) for (let i = 0; i < sf.n; i++) {
      const z = sf.z0 + rnd() * (sf.z1 - sf.z0), hw = sf.half(z); if (hw < 6) continue;
      const x = (rnd() * 2 - 1) * hw; if (Math.abs(x) < 140 && z > -135 && z < 55) continue; // keep the tower footprint clean
      const r = rnd(); let k = 0, acc = 0; for (let j = 0; j < kinds.length; j++) { acc += kinds[j][2]; if (r <= acc) { k = j; break; } }
      const big = rnd() < 0.015; let w = 2 + rnd() * 9, d = 2 + rnd() * 12, h = 0.8 + Math.pow(rnd(), 2.2) * sf.maxH;
      if (big) { w = 14 + rnd() * 22; d = 14 + rnd() * 26; h = 6 + rnd() * 10; }
      if (k === 2) { w = d = 2 + rnd() * 5; }
      s.set(w, h, d); p.set(x, hullTopY(z) + sf.lift(z) + h / 2 - 0.2, z);
      qn.setFromEuler(e.set(slope, k === 3 ? Math.floor(rnd() * 4) * Math.PI / 2 : 0, 0)); m.compose(p, qn, s);
      buckets[k].push(m.clone()); const v = 0.6 + rnd() * 0.5; colors[k].push(v, v, v * 1.03);
    }
    kinds.forEach(([geo, mat], k) => {
      const list = buckets[k]; if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((mm, i) => { im.setMatrixAt(i, mm); col.setRGB(colors[k][i * 3], colors[k][i * 3 + 1], colors[k][i * 3 + 2]); im.setColorAt(i, col); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false;
      this.detail.add(im); this.detailMeshes.push(im); this.maxCounts.push(list.length);
    });
    void total;
    // turret batteries on the tier shoulders
    const tn = 120, tb = new THREE.CylinderGeometry(2.4, 3.2, 3.2, 14), td = new THREE.SphereGeometry(2.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), tbar = new THREE.CylinderGeometry(0.28, 0.3, 6.5, 8);
    tbar.rotateX(Math.PI / 2);
    const tgeo = mergeGeometries([tb.toNonIndexed(), td.toNonIndexed().translate(0, 1.6, 0), tbar.toNonIndexed().translate(-0.9, 2.3, 3.5), tbar.toNonIndexed().translate(0.9, 2.3, 3.5)].map(g => { g.deleteAttribute('uv'); return g; }))!;
    const tur = new THREE.InstancedMesh(tgeo, M.hull, tn); let ti = 0;
    for (let i = 0; i < tn * 3 && ti < tn; i++) {
      const z = -380 + rnd() * 1520, side = rnd() < 0.5 ? -1 : 1, band = rnd() < 0.5 ? 0 : 1, hw = band ? 205 * (780 - z) / 1165 : HULL.half * (HULL.bow - z) / 1600;
      if (hw < 30 || (band && z > 770) || (Math.abs(z) < 140 && z > -135)) continue;
      const x = side * (hw - 12 - rnd() * 10); p.set(x, hullTopY(z) + (band ? 24 : 0) + 1.5, z); qn.setFromEuler(e.set(0, rnd() * 6.28, 0)); const k = 0.8 + rnd() * 1.3; s.set(k, k, k); m.compose(p, qn, s); tur.setMatrixAt(ti++, m);
    }
    tur.count = ti; tur.instanceMatrix.needsUpdate = true; tur.frustumCulled = false; this.detail.add(tur);
    // long dark trench lines following the deck slope
    for (const dx of [-250, -170, -110, 110, 170, 250]) {
      const len = Math.min(1000, HULL.bow - Math.abs(dx) * 1600 / HULL.half + 30) + 300; if (len < 200) continue;
      const g = new THREE.BoxGeometry(4, 0.5, len); const zc = -300 + len / 2; const sc = (1180 - zc) / 1180; g.rotateX(slope); g.translate(dx * sc, hullTopY(zc) + 0.2, zc); worldUV(g, 8); const mesh = new THREE.Mesh(g, M.trim); mesh.receiveShadow = true; this.detail.add(mesh);
    }
    // window lights: GPU points on real surfaces (tower faces in rows, hull flank edges)
    const pts: number[] = [];
    for (let i = 0; i < 2600; i++) { const z = -400 + rnd() * 1500, hw = HULL.half * (HULL.bow - z) / 1600; pts.push((rnd() < 0.5 ? -1 : 1) * (hw - 4 - Math.floor(rnd() * 3) * 2.4), hullTopY(z) + 0.5, z); }
    const row = (xs: number[], ys: number[], zf: (x: number) => number) => { for (const y of ys) for (const x of xs) if (rnd() < 0.62) pts.push(x, y, zf(x)); };
    const xr = (a: number, b: number, st: number) => { const r: number[] = []; for (let x = a; x <= b; x += st) r.push(x); return r; };
    row(xr(-44, 44, 2.6).filter(x => Math.abs(x) > WINDOW.to + 0.6), xr(-6, 24, 3), () => 32.4);                 // bridge front, beside the glass
    row(xr(-26, 26, 2.6), [WINDOW.y1 + 4, WINDOW.y1 + 7, WINDOW.y1 + 10], () => 37.4);                              // brow
    row(xr(-44, 44, 2.6), xr(-6, 24, 3), () => -62.4);                                                              // rear face
    for (const sx of [-1, 1]) for (const y of xr(-6, 24, 3)) for (let z = -58; z < 28; z += 3) if (rnd() < 0.5) pts.push(sx * 46.4, y, z);
    row(xr(-110, 110, 3.4).filter(x => Math.abs(x) > 52), [-1, 3, 7], x => (Math.abs(x) > 70 ? -34 + (130 - Math.abs(x)) * 0.0 : 12) + 0.4);
    for (const y of xr(-78, -10, 4)) for (let x = -76; x <= 76; x += 3.4) if (rnd() < 0.4) pts.push(x, y, 36.4 + 0);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const wp = new THREE.Points(wg, new THREE.PointsMaterial({ color: new THREE.Color(1, 0.84, 0.55).multiplyScalar(0.95), size: 1.2, sizeAttenuation: false, toneMapped: false })); wp.frustumCulled = false; this.detail.add(wp);
  }

  /**
   * Swap the procedural ship for the Blender-authored glTF model. The model must contain a node named "Tower"
   * (the shell that overlaps the bridge and is hidden once the camera is inside). Returns false if it does not.
   */
  attachModel(root: THREE.Object3D): boolean {
    const tower = root.getObjectByName('Tower'); if (!tower) return false;
    this.shared.visible = false; this.lod.visible = false; this.proceduralTower = this.tower; this.tower.visible = false; this.tower = tower;
    this.group.add(root); this.model = root; this.triangles = 0;
    root.traverse(o => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g?.attributes?.position) this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3; });
    return true;
  }

  /** true once the camera is inside: hide the overlapping tower shell */
  setInside(inside: boolean) { this.tower.visible = !inside; }
  /** Scale instanced surface detail at runtime (adaptive quality). */
  setDetail(mult: number) { this.detailMeshes.forEach((im, i) => { im.count = Math.max(1, Math.floor(this.maxCounts[i] * mult)); }); }
  update(t: number) { for (let i = 0; i < this.glows.length; i++) { const s = this.glows[i]; const base = (s.userData.base ??= s.scale.x); s.scale.setScalar(base * (1 + 0.04 * Math.sin(t * 3 + i * 1.7))); } }
  setVisible(v: boolean) { this.group.visible = v; }
}
