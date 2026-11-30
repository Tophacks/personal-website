import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Batch } from './geo';
import { screenGeometry, type Mats } from './materials';
import { WALL_T, type WallLine, type Room } from './layout';
import { mulberry32 } from '../core/rng';

/** Reusable architectural components for the bridge. Everything is bevelled: no hard-edged blocks. */

type V3 = [number, number, number];
const toWorld = (plane: 'x' | 'z', at: number, a: number, y: number, n: number): V3 => plane === 'z' ? [a, y, at + n] : [at + n, y, a];

/** Bevelled box centred at (x,y,z). `r` is the edge radius. */
export function bev(b: Batch, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.04, ry = 0, uv = 2) {
  const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  b.add(m, new RoundedBoxGeometry(w, h, d, 2, rr), x, y, z, 0, ry, 0, uv);
}
function wallBev(b: Batch, m: THREE.Material, w: WallLine, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, r = 0.04, uv = 2) {
  const p0 = toWorld(w.plane, w.at, a0, y0, n0), p1 = toWorld(w.plane, w.at, a1, y1, n1);
  bev(b, m, Math.abs(p1[0] - p0[0]) || 0.02, Math.abs(p1[1] - p0[1]), Math.abs(p1[2] - p0[2]) || 0.02, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, r, 0, uv);
}

/** A wall: slab, plinth, cornice, ribs, inset light strip; with an optional panoramic window band and slender frames. */
export function wallRun(b: Batch, M: Mats, w: WallLine, opts: { ribEvery?: number } = {}) {
  const T = WALL_T / 2, H = w.height, rib = opts.ribEvery ?? 5;
  const slab = (a0: number, a1: number, y0: number, y1: number) => wallBev(b, M.wall, w, a0, a1, y0, y1, -T, T, 0.02, 2.5);
  const win = w.window;
  if (!win) slab(w.from, w.to, 0, H);
  else {
    slab(w.from, w.to, 0, win.y0); slab(w.from, w.to, win.y1, H);
    slab(w.from, win.from, win.y0, win.y1); slab(win.to, w.to, win.y0, win.y1);
  }
  for (const f of [-1, 1]) {
    wallBev(b, M.trim, w, w.from, w.to, 0, 0.7, f < 0 ? -T - 0.08 : T - 0.02, f < 0 ? -T + 0.02 : T + 0.08, 0.03);
    wallBev(b, M.trim, w, w.from, w.to, H - 0.8, H, f < 0 ? -T - 0.3 : T - 0.05, f < 0 ? -T + 0.05 : T + 0.3, 0.06);
    wallBev(b, M.strip, w, w.from + 0.3, w.to - 0.3, 0.9, 0.96, f < 0 ? -T - 0.02 : T - 0.02, f < 0 ? -T + 0.02 : T + 0.02, 0.01);
    for (let a = Math.ceil((w.from + 2) / rib) * rib; a < w.to - 1; a += rib) {
      if (win && a > win.from - 1 && a < win.to + 1) continue;
      wallBev(b, M.wallDark, w, a - 0.3, a + 0.3, 0.7, H - 0.8, f < 0 ? -T - 0.2 : T - 0.02, f < 0 ? -T + 0.02 : T + 0.2, 0.05);
    }
  }
  if (win) {
    // slender raked mullions, thick sill and head
    for (const f of [-1, 1]) {
      wallBev(b, M.trim, w, win.from, win.to, win.y0 - 0.5, win.y0 + 0.02, f * (T + 0.25) - (f > 0 ? 0.2 : -0.2) * 0, f * (T - 0.05), 0.08);
      wallBev(b, M.trim, w, win.from, win.to, win.y1 - 0.02, win.y1 + 0.7, f < 0 ? -T - 0.45 : T - 0.05, f < 0 ? -T + 0.05 : T + 0.45, 0.08);
    }
    for (let a = win.from; a <= win.to + 0.01; a += 4.5) wallBev(b, M.wallDark, w, a - 0.13, a + 0.13, win.y0, win.y1, -T - 0.08, T + 0.08, 0.04);
    wallBev(b, M.strip, w, win.from, win.to, win.y0 + 0.05, win.y0 + 0.11, T - 0.02, T + 0.02, 0.01);   // sill light line
  }
}

/** Floor with dais and inlay, ceiling slab. */
export function floorAndCeiling(b: Batch, M: Mats, r: Room) {
  b.span(M.floor, r.x0 - 0.3, -0.5, r.z0 - 0.3, r.x1 + 0.3, 0, r.z1 + 0.3, 4);
  b.span(M.ceiling, r.x0 - 0.3, r.height, r.z0 - 0.3, r.x1 + 0.3, r.height + 0.6, r.z1 + 0.3, 3);
  const w = 0.1, y = 0.012;
  b.span(M.stripDim, r.x0 + 0.6, 0, r.z0 + 0.6, r.x1 - 0.6, y, r.z0 + 0.6 + w); b.span(M.stripDim, r.x0 + 0.6, 0, r.z1 - 0.6 - w, r.x1 - 0.6, y, r.z1 - 0.6);
  b.span(M.stripDim, r.x0 + 0.6, 0, r.z0 + 0.6, r.x0 + 0.6 + w, y, r.z1 - 0.6); b.span(M.stripDim, r.x1 - 0.6 - w, 0, r.z0 + 0.6, r.x1 - 0.6, y, r.z1 - 0.6);
}

/** Ceiling ribs (bevelled) + recessed light panels. */
export function ceilingStructure(b: Batch, M: Mats, r: Room, o: { spacing?: number; depth?: number; rows?: number } = {}) {
  const sp = o.spacing ?? 5.75, depth = o.depth ?? 1.1, rows = o.rows ?? 3;
  for (let z = r.z0 + sp / 2; z < r.z1; z += sp) {
    bev(b, M.wallDark, r.x1 - r.x0, depth, 0.7, (r.x0 + r.x1) / 2, r.height - depth / 2, z, 0.12);
    for (let k = 0; k < rows; k++) {
      const cx = r.x0 + ((k + 0.5) / rows) * (r.x1 - r.x0), pw = Math.min(4.2, (r.x1 - r.x0) / rows * 0.4);
      if (z + sp / 2 < r.z1) bev(b, M.panelLight, pw, 0.05, sp - 2.4, cx, r.height - depth * 0.9, z + sp / 2, 0.02);
    }
  }
  for (let k = 1; k < rows; k++) { const cx = r.x0 + (k / rows) * (r.x1 - r.x0); bev(b, M.trim, 0.8, depth * 1.3, r.z1 - r.z0, cx, r.height - depth * 0.65, (r.z0 + r.z1) / 2, 0.12); }
}

/** Sleek extruded control console: raked screen hood, desk, bevelled edges. Local +z is the operator side. */
function consoleBody(w: number, d: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(d / 2, 0.86); s.lineTo(0.16, 1.0); s.lineTo(-0.22, 1.46); s.lineTo(-d / 2, 1.58); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 1 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), t = p.getZ(i); p.setXYZ(i, t - (w - 0.1) / 2, v, u); }
  g.computeVertexNormals(); return g;
}

export function addConsole(b: Batch, M: Mats, x: number, z: number, yaw: number, o: { w?: number; d?: number; seed?: number } = {}) {
  const w = o.w ?? 3.0, d = o.d ?? 1.1, rnd = mulberry32(o.seed ?? Math.floor(x * 31 + z * 17));
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const L = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
  b.add(M.console, consoleBody(w, d), x, 0, z, 0, yaw, 0, 1.5);
  const sc = L(0, 1.255, -0.045), al = Math.atan2(0.38, 0.46);
  b.add(M.screen, screenGeometry(w * 0.86, 0.6), sc[0], sc[1], sc[2], -al, yaw, 0, 1, true);
  const bezel = L(0, 1.255, -0.052);
  b.add(M.trim, new RoundedBoxGeometry(w * 0.9, 0.64, 0.03, 1, 0.012), bezel[0], bezel[1], bezel[2], -al, yaw, 0, 1.5);
  const n = Math.floor(w * 4);
  for (let i = 0; i < n; i++) {
    const lx = (i / (n - 1) - 0.5) * (w - 0.7), lz = 0.28 + (i % 3) * 0.09, pb = L(lx, 0.99 - lz * 0.07, lz);
    b.add(rnd() < 0.1 ? M.amber : M.stripDim, new RoundedBoxGeometry(0.1, 0.025, 0.055, 1, 0.01), pb[0], pb[1], pb[2], 0, yaw, 0, 1);
  }
}

export function pillar(b: Batch, M: Mats, x: number, z: number, h: number, r = 0.5) {
  b.cyl(M.machine, r, r * 1.2, h, x, h / 2, z, 20, 1.5);
  for (const y of [0.3, h - 0.3]) b.cyl(M.trim, r * 1.3, r * 1.3, 0.26, x, y, z, 20, 1.5);
  for (let y = 2; y < h - 1; y += 3) b.cyl(M.trim, r * 1.08, r * 1.08, 0.1, x, y, z, 20, 1.5);
}
