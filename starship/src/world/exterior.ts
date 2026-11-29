import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch, worldUV } from './geo';
import type { Mats } from './materials';
import { radialGlowTexture, beamTexture } from './textures';
import { mulberry32 } from '../core/rng';
import type { QualitySettings } from '../core/quality';

/**
 * Imperial-class Star Destroyer, built procedurally (original design inspired by
 * the iconic wedge silhouette). ~1600 m long. The command tower sits at the
 * world origin so the interior (command chamber) and exterior share one space,
 * which lets the intro fly straight through the docking portal into the ship.
 */
export const HULL = { stern: -420, bow: 1180, half: 300 };
export const hullTopY = (z: number) => -66 - 34 * ((z + 420) / 1600);

type P = [number, number, number];

/** Convex polyhedron from faces (arrays of vertices). Normals are auto-oriented outward. */
export function polyGeometry(faces: P[][], uvScale = 24): THREE.BufferGeometry {
  const all = faces.flat();
  const c = new THREE.Vector3();
  all.forEach(v => c.add(new THREE.Vector3(...v))); c.multiplyScalar(1 / all.length);
  const pos: number[] = [];
  for (const f of faces) {
    const v = f.map(p => new THREE.Vector3(...p));
    const fc = new THREE.Vector3(); v.forEach(p => fc.add(p)); fc.multiplyScalar(1 / v.length);
    const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    const flip = n.dot(fc.clone().sub(c)) < 0;
    const vv = flip ? v.slice().reverse() : v;
    for (let i = 1; i < vv.length - 1; i++) pos.push(...vv[0].toArray(), ...vv[i].toArray(), ...vv[i + 1].toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals(); worldUV(g, uvScale);
  return g;
}

export class Exterior {
  group = new THREE.Group();
  lod = new THREE.LOD();
  glows: THREE.Sprite[] = [];
  private detail = new THREE.Group();
  private low = new THREE.Group();
  private greeblesTopHull: THREE.InstancedMesh[] = [];
  private maxCounts: number[] = [];
  triangles = 0;

  constructor(private M: Mats, q: QualitySettings) {
    this.group.name = 'exterior';
    this.buildHull();
    this.buildTower();
    this.buildEngines();
    this.buildDetail(q);
    this.lod.position.set(0, -100, 380);
    // LOD children are authored in world space; offset them by the LOD origin
    this.detail.position.copy(this.lod.position).multiplyScalar(-1);
    this.low.position.copy(this.lod.position).multiplyScalar(-1);
    this.lod.addLevel(this.detail, 0);
    this.lod.addLevel(this.low, 1500);
    this.group.add(this.shared, this.tower, this.lod);
    this.lod.autoUpdate = true;
    this.triangles = 0;
    this.group.traverse(o => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g?.attributes?.position) this.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3; });
  }

  /** Hull, tower and engines are always drawn; fine surface detail (greebles, turrets, lights) lives in LOD level 0. */
  private shared = new THREE.Group();
  /** Bridge tower shell: solid boxes that overlap the interior, so it is hidden once the camera is inside the ship. */
  tower = new THREE.Group();

  private buildHull() {
    const { hull, hullDark } = this.M;
    const z0 = HULL.stern, zN = HULL.bow, W = HULL.half;
    const N: P = [0, -100, zN], STL: P = [-W, -66, z0], STR: P = [W, -66, z0], SL: P = [-W - 30, -120, z0], SR: P = [W + 30, -120, z0], SBL: P = [-200, -190, z0], SBR: P = [200, -190, z0], K: P = [0, -230, z0];
    const faces: P[][] = [[N, STR, STL], [N, STL, SL], [N, SR, STR], [N, SL, SBL], [N, SBL, K], [N, K, SBR], [N, SBR, SR], [STL, STR, SR, SBR, K, SBL, SL]];
    const main = new THREE.Mesh(polyGeometry(faces, 22), hull);
    this.shared.add(main);

    // stepped superstructure tiers
    const tier = (zb: number, zf: number, hw: number, lift: number, mat: THREE.Material) => {
      const y = (z: number, off: number) => hullTopY(z) + off;
      const B1: P = [-hw, y(zb, -3), zb], B2: P = [hw, y(zb, -3), zb], BN: P = [0, y(zf, -3), zf];
      const T1: P = [-hw + 10, y(zb, lift), zb], T2: P = [hw - 10, y(zb, lift), zb], TN: P = [0, y(zf, lift), zf];
      return new THREE.Mesh(polyGeometry([[T1, T2, TN], [B1, BN, B2], [B1, B2, T2, T1], [B2, BN, TN, T2], [BN, B1, T1, TN]], 20), mat);
    };
    this.shared.add(tier(-385, 780, 205, 24, hull));
    this.shared.add(tier(-340, 430, 100, 40, hullDark));
    this.shared.add(tier(-250, 120, 46, 54, hull));
  }

  private buildTower() {
    const M = this.M;
    const b = new Batch(14);
    // neck
    b.span(M.hullDark, -60, -82, -72, 60, -8, 22, 12);
    b.span(M.hull, -86, -40, -66, 86, -8, 16, 12);          // lower flare
    // central deck with a portal cut in the stern face (z = -62, x ±5, y 0..8)
    const zr = -62, zf = 28;
    b.span(M.hull, -38, -8, zr, 38, -0.6, zf, 10);
    b.span(M.hull, -38, 10.6, zr, 38, 20, zf, 10);
    b.span(M.hull, -38, -0.6, zr, -5.3, 10.6, zf, 10);
    b.span(M.hull, 5.3, -0.6, zr, 38, 10.6, zf, 10);
    // port wing (hangar, with its space-shield mouth at z = 50) and starboard wing (engineering)
    const px0 = -134, px1 = -30, pz0 = -34, pz1 = 50;
    b.span(M.hull, px0, -8, pz0, px1, 34, pz1 - 2, 10);
    b.span(M.hull, px0, -8, pz1 - 2, -120, 34, pz1, 10); b.span(M.hull, -70, -8, pz1 - 2, px1, 34, pz1, 10);
    b.span(M.hull, -120, -8, pz1 - 2, -70, 0, pz1, 10); b.span(M.hull, -120, 22, pz1 - 2, -70, 34, pz1, 10);
    b.span(M.hull, 30, -8, -24, 110, 20, 40, 10);
    // crown, bridge block + stepped superstructure on top
    b.span(M.hullDark, -16, 20, -36, 16, 31, 16, 8);
    b.span(M.hull, -10, 31, -26, 10, 38, 8, 8);
    b.span(M.hullDark, -52, 20, -48, -34, 26, 20, 8); b.span(M.hullDark, 34, 20, -48, 52, 26, 20, 8);
    // masts
    b.cyl(M.trim, 0.5, 0.9, 40, 0, 58, -10, 8, 3); b.cyl(M.trim, 0.3, 0.5, 22, -6, 49, -16, 8, 3); b.cyl(M.trim, 0.3, 0.5, 22, 6, 49, -16, 8, 3);
    // bridge slit lights on the front face (outside view of the windows)
    b.span(M.windowLight, -26, 2.4, zf + 0.05, 26, 2.9, zf + 0.12, 1);
    b.span(M.windowLight, -26, 12.6, zf + 0.05, 26, 13, zf + 0.12, 1);
    // docking portal frame + inner glow
    const t = M.strip;
    b.span(t, -5.6, -0.3, zr - 0.3, 5.6, 0, zr + 0.05, 1); b.span(t, -5.6, 10.3, zr - 0.3, 5.6, 10.6, zr + 0.05, 1);
    b.span(t, -5.6, 0, zr - 0.3, -5.3, 10.3, zr + 0.05, 1); b.span(t, 5.3, 0, zr - 0.3, 5.6, 10.3, zr + 0.05, 1);
    // portal approach guide lights on the stern face
    for (let i = 0; i < 6; i++) { b.span(M.amber, -30 + i * 4, 4, zr - 0.2, -29 + i * 4, 4.3, zr); b.span(M.amber, 29 - i * 4, 4, zr - 0.2, 30 - i * 4, 4.3, zr); }
    const g = b.build('tower', { receiveShadow: false });
    this.tower.add(g);
    // shield generator domes
    const dome = (x: number, y: number, z: number, r: number) => {
      const geo = new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
      const m = new THREE.Mesh(geo, M.hull); m.position.set(x, y, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.1, r * 1.2, r * 0.45, 32), M.hullDark); base.position.set(x, y + r * 0.1, z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, r * 0.05, 8, 48), M.strip); ring.rotation.x = Math.PI / 2; ring.position.set(x, y + r * 0.42, z);
      this.tower.add(m, base, ring);
    };
    dome(-120, 34, -12, 14); dome(100, 20, -8, 12);
  }

  private buildEngines() {
    const M = this.M, z0 = HULL.stern;
    const nozzles: { x: number; y: number; r: number }[] = [{ x: 0, y: -150, r: 46 }, { x: -118, y: -150, r: 38 }, { x: 118, y: -150, r: 38 }, { x: -218, y: -150, r: 26 }, { x: 218, y: -150, r: 26 }];
    const glowTex = radialGlowTexture(256, 'rgba(210,235,255,1)', 'rgba(60,120,255,0)');
    const plumeTex = beamTexture();
    for (const n of nozzles) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(n.r * 1.18, n.r * 1.3, 30, 40, 1, true), M.hullDark);
      housing.rotation.x = Math.PI / 2; housing.position.set(n.x, n.y, z0 - 14);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(n.r * 1.45, n.r * 1.18, 16, 40, 1, true), M.trim);
      bell.rotation.x = Math.PI / 2; bell.position.set(n.x, n.y, z0 - 37);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(n.r * 1.3, 1.6, 8, 48), M.strip); ring.position.set(n.x, n.y, z0 - 45);
      const core = new THREE.Mesh(new THREE.CircleGeometry(n.r * 1.05, 40), M.engineCore); core.rotation.y = Math.PI; core.position.set(n.x, n.y, z0 - 30);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xaed6ff, opacity: 0.9 }));
      sprite.scale.setScalar(n.r * 6.5); sprite.position.set(n.x, n.y, z0 - 50); this.glows.push(sprite);
      const plume = new THREE.Mesh(new THREE.CylinderGeometry(n.r * 0.85, n.r * 0.1, n.r * 5, 32, 1, true), new THREE.MeshBasicMaterial({ map: plumeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.22, toneMapped: false, color: new THREE.Color(0.5, 0.8, 1).multiplyScalar(1.2) }));
      plume.rotation.x = -Math.PI / 2; plume.position.set(n.x, n.y, z0 - 40 - n.r * 3);
      // uv: gradient runs along cylinder height (v). Cylinder v=0 at bottom (small radius end after rotation) — flip so bright at nozzle
      this.shared.add(housing, bell, ring, core, sprite, plume);
    }
    // stern-face detailing: horizontal vents and light bars
    const b = new Batch(10);
    for (let y = -90; y > -200; y -= 14) b.span(M.trim, -250, y, z0 - 0.4, 250, y - 3, z0 + 0.05, 4);
    b.span(M.windowLight, -280, -76, z0 - 0.3, 280, -74.5, z0, 1);
    this.shared.add(b.build('stern', { receiveShadow: false }));
  }

  private buildDetail(q: QualitySettings) {
    const M = this.M, rnd = mulberry32(1701);
    const scale = 1; void q;
    const box = new THREE.BoxGeometry(1, 1, 1); worldUV(box, 1);
    const place = (count: number, zMin: number, zMax: number, halfAt: (z: number) => number, lift: (z: number) => number, mat: THREE.Material, maxH: number, big = 0.02) => {
      const n = Math.floor(count * scale);
      const im = new THREE.InstancedMesh(box, mat, n);
      const m = new THREE.Matrix4(), s = new THREE.Vector3(), p = new THREE.Vector3(), qn = new THREE.Quaternion(), col = new THREE.Color();
      const slope = Math.atan(34 / 1600);
      const e = new THREE.Euler();
      for (let i = 0; i < n; i++) {
        const z = zMin + rnd() * (zMax - zMin);
        const hw = halfAt(z) - 6; if (hw < 4) { i--; continue; }
        const x = (rnd() * 2 - 1) * hw;
        const isBig = rnd() < big;
        const w = isBig ? 14 + rnd() * 22 : 2 + rnd() * 9, d = isBig ? 14 + rnd() * 26 : 2 + rnd() * 12, h = isBig ? 6 + rnd() * 10 : 0.8 + Math.pow(rnd(), 2.2) * maxH;
        s.set(w, h, d); p.set(x, lift(z) + h / 2 - 0.2, z);
        qn.setFromEuler(e.set(slope, 0, 0));
        m.compose(p, qn, s); im.setMatrixAt(i, m);
        const v = 0.55 + rnd() * 0.5; col.setRGB(v, v, v * 1.03); im.setColorAt(i, col);
      }
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false; this.detail.add(im); this.greeblesTopHull.push(im); this.maxCounts.push(n);
    };
    const mainHalf = (z: number) => HULL.half * (HULL.bow - z) / 1600;
    place(2600, -400, 1160, mainHalf, hullTopY, M.hull, 5);
    place(1100, -380, 770, z => 205 * (780 - z) / 1165 - 12, z => hullTopY(z) + 24, M.hullDark, 6);
    place(450, -335, 425, z => 100 * (430 - z) / 770 - 8, z => hullTopY(z) + 40, M.hull, 7, 0.03);
    place(150, -245, 115, z => 46 * (120 - z) / 370 - 4, z => hullTopY(z) + 54, M.hullDark, 6);

    // turrets: dome base + paired barrels, on the rim of each surface
    const tn = Math.floor(190 * scale);
    const tb = new THREE.CylinderGeometry(2.4, 3.2, 3.2, 10), td = new THREE.SphereGeometry(2.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), tbar = new THREE.BoxGeometry(0.5, 0.5, 6);
    const tgeo = mergeGeometries([tb.toNonIndexed(), td.toNonIndexed().translate(0, 1.6, 0), tbar.toNonIndexed().translate(-0.9, 2.3, 3.4), tbar.toNonIndexed().translate(0.9, 2.3, 3.4)].map(g => { g.deleteAttribute('uv'); return g; }))!;
    const tur = new THREE.InstancedMesh(tgeo, M.hullDark, tn);
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
    for (let i = 0; i < tn; i++) {
      const z = -380 + rnd() * 1520, side = rnd() < 0.5 ? -1 : 1, hw = mainHalf(z);
      const x = side * (hw - 14 - rnd() * 12);
      p.set(x, hullTopY(z) + 1.5, z); qn.setFromEuler(e.set(0, rnd() * 6.28, 0)); const k = 0.8 + rnd() * 1.4; sc.set(k, k, k);
      m.compose(p, qn, sc); tur.setMatrixAt(i, m);
    }
    tur.instanceMatrix.needsUpdate = true; tur.frustumCulled = false; this.detail.add(tur);

    // trench lines: long dark inset strips following the slope
    const tb2 = new Batch(8); const slope = Math.atan(34 / 1600);
    for (const dx of [-250, -170, -110, 110, 170, 250]) {
      const z0 = -300, z1 = 1000, hw = (z: number) => mainHalf(z);
      const len = Math.min(z1, HULL.bow - Math.abs(dx) * 1600 / HULL.half + 30) - z0; if (len < 100) continue;
      const zc = z0 + len / 2; if (Math.abs(dx) > hw(zc + len / 2) + 5) { /* fine */ }
      tb2.add(M.trim, new THREE.BoxGeometry(5, 0.5, len), dx * (1180 - zc) / 1180 * 1.0, hullTopY(zc) + 0.15, zc, slope, 0, 0, 8);
    }
    this.detail.add(tb2.build('trenches', { receiveShadow: false }));

    // window lights: GPU points (cheap, visible from far)
    const wn = Math.floor(6000 * scale), wpos = new Float32Array(wn * 3);
    let k = 0;
    while (k < wn) {
      const r = rnd();
      let x: number, y: number, z: number;
      if (r < 0.55) { z = -400 + rnd() * 1500; const hw = mainHalf(z); const side = rnd() < 0.5 ? -1 : 1; x = side * (hw - 3 - Math.floor(rnd() * 3) * 2.2); y = hullTopY(z) + 0.4; }
      else if (r < 0.85) { z = -60 + rnd() * 86; x = (rnd() * 2 - 1) * 36; y = -8 + rnd() * 70; if (rnd() < 0.5) continue; }
      else { x = (rnd() * 2 - 1) * 55; y = -76 + rnd() * 66; z = rnd() < 0.5 ? -68 - rnd() : 22 + rnd(); }
      wpos[k * 3] = x; wpos[k * 3 + 1] = y; wpos[k * 3 + 2] = z; k++;
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
    const wp = new THREE.Points(wg, new THREE.PointsMaterial({ color: new THREE.Color(1, 0.85, 0.55).multiplyScalar(2.2), size: 1.6, sizeAttenuation: false, toneMapped: false }));
    wp.frustumCulled = false; this.detail.add(wp);

  }

  /** true once the camera is inside: hide the overlapping tower shell */
  setInside(inside: boolean) { this.tower.visible = !inside; }

  /** Scale instanced surface detail at runtime (adaptive quality). */
  setDetail(mult: number) { this.greeblesTopHull.forEach((im, i) => { im.count = Math.max(1, Math.floor(this.maxCounts[i] * mult)); }); }

  update(t: number) {
    for (let i = 0; i < this.glows.length; i++) {
      const s = this.glows[i]; const base = (s.userData.base ??= s.scale.x);
      s.scale.setScalar(base * (1 + 0.04 * Math.sin(t * 3 + i * 1.7)));
    }
  }
  setVisible(v: boolean) { this.group.visible = v; }
}
