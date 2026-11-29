import * as THREE from 'three';
import { Batch } from './geo';
import { screenGeometry, type Mats } from './materials';
import { WALL_T, type WallLine, type Room, type DoorDef, type Aabb, doorCollider } from './layout';
import { mulberry32 } from '../core/rng';

/** ───── Reusable architectural components ───────────────────────────────── */

type V3 = [number, number, number];
/** map (along-wall a, height y, normal n) → world for a wall on plane 'x' or 'z' */
const toWorld = (plane: 'x' | 'z', at: number, a: number, y: number, n: number): V3 => plane === 'z' ? [a, y, at + n] : [at + n, y, a];

function wallBox(b: Batch, m: THREE.Material, w: WallLine, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, uv = 2) {
  const p0 = toWorld(w.plane, w.at, a0, y0, n0), p1 = toWorld(w.plane, w.at, a1, y1, n1);
  b.span(m, Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.min(p0[2], p1[2]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1]), Math.max(p0[2], p1[2]), uv);
}

/**
 * A wall run: slab + plinth + cornice + vertical ribs + inset light strips on
 * both faces, with openings (doors, shields) and an optional window band.
 */
export function wallRun(b: Batch, M: Mats, w: WallLine, opts: { ribEvery?: number; strips?: boolean } = {}) {
  const T = WALL_T / 2, H = w.height, rib = opts.ribEvery ?? 3.6;
  const solidSpans: { from: number; to: number }[] = [];
  let cursor = w.from;
  for (const h of w.holes) { if (h.from > cursor) solidSpans.push({ from: cursor, to: h.from }); cursor = h.to; }
  if (cursor < w.to) solidSpans.push({ from: cursor, to: w.to });
  const faces = [-1, 1];

  const slabSpan = (a0: number, a1: number, y0: number, y1: number) => wallBox(b, M.wall, w, a0, a1, y0, y1, -T, T, 2.5);

  for (const s of solidSpans) {
    const win = w.window && w.window.to > s.from && w.window.from < s.to ? w.window : null;
    if (!win) slabSpan(s.from, s.to, 0, H);
    else {
      slabSpan(s.from, s.to, 0, win.y0); slabSpan(s.from, s.to, win.y1, H);
      if (win.from > s.from) slabSpan(s.from, win.from, win.y0, win.y1);
      if (win.to < s.to) slabSpan(win.to, s.to, win.y0, win.y1);
      // mullions + sill/head frames
      for (const f of faces) {
        wallBox(b, M.trim, w, win.from, win.to, win.y0 - 0.25, win.y0, f * (T + 0.25) - 0.0, f * (T - 0.05));
        wallBox(b, M.trim, w, win.from, win.to, win.y1, win.y1 + 0.35, f * (T + 0.3), f * (T - 0.05));
      }
      for (let a = win.from; a <= win.to + 0.01; a += 6.5) wallBox(b, M.wallDark, w, a - 0.35, a + 0.35, win.y0, win.y1, -T - 0.15, T + 0.15);
    }
    for (const f of faces) {
      const nIn = f * T, nOut = f * (T + 0.12);
      // plinth
      wallBox(b, M.trim, w, s.from, s.to, 0, 0.7, Math.min(nIn, nOut) - (f < 0 ? 0.08 : 0), Math.max(nIn, nOut) + (f > 0 ? 0.08 : 0));
      // cornice
      wallBox(b, M.trim, w, s.from, s.to, H - 0.7, H, f < 0 ? -T - 0.3 : T - 0.05, f < 0 ? -T + 0.05 : T + 0.3);
      // lower inset strip
      if (opts.strips !== false) wallBox(b, M.strip, w, s.from + 0.2, s.to - 0.2, 0.86, 0.94, f < 0 ? -T - 0.02 : T - 0.02, f < 0 ? -T + 0.02 : T + 0.02);
      // ribs
      for (let a = Math.ceil((s.from + 1.2) / rib) * rib; a < s.to - 1; a += rib) {
        if (w.holes.some(h => Math.abs(a - (h.from + h.to) / 2) < (h.to - h.from) / 2 + 1.0)) continue;
        if (win && a > win.from - 0.5 && a < win.to + 0.5) continue;
        wallBox(b, M.wallDark, w, a - 0.28, a + 0.28, 0.7, H - 0.7, f < 0 ? -T - 0.18 : T - 0.02, f < 0 ? -T + 0.02 : T + 0.18);
      }
    }
  }
  // lintels above holes
  for (const h of w.holes) {
    if (h.height < H) {
      slabSpan(h.from, h.to, h.height, H);
      for (const f of faces) wallBox(b, M.trim, w, h.from, h.to, h.height - 0.35, h.height, f * (T + 0.15) - 0.0, f * (T - 0.05));
    }
    // jamb housings
    for (const side of [h.from - 0.45, h.to + 0.45]) for (const f of faces) wallBox(b, M.machine, w, side - 0.4, side + 0.4, 0, Math.min(h.height, H), f < 0 ? -T - 0.2 : T - 0.02, f < 0 ? -T + 0.02 : T + 0.2);
  }
}

/** Floor slab with texture + guide strips, and ceiling slab. */
export function floorAndCeiling(b: Batch, M: Mats, r: Room, opts: { guide?: boolean } = {}) {
  b.span(M.floor, r.x0 - 0.3, -0.5, r.z0 - 0.3, r.x1 + 0.3, 0, r.z1 + 0.3, 4);
  b.span(M.ceiling, r.x0 - 0.3, r.height, r.z0 - 0.3, r.x1 + 0.3, r.height + 0.6, r.z1 + 0.3, 3);
  // floor border inlay
  const w = 0.12, y = 0.012;
  b.span(M.stripDim, r.x0 + 0.5, 0, r.z0 + 0.5, r.x1 - 0.5, y, r.z0 + 0.5 + w);
  b.span(M.stripDim, r.x0 + 0.5, 0, r.z1 - 0.5 - w, r.x1 - 0.5, y, r.z1 - 0.5);
  b.span(M.stripDim, r.x0 + 0.5, 0, r.z0 + 0.5, r.x0 + 0.5 + w, y, r.z1 - 0.5);
  b.span(M.stripDim, r.x1 - 0.5 - w, 0, r.z0 + 0.5, r.x1 - 0.5, y, r.z1 - 0.5);
  void opts;
}

/** Ceiling beams (cross ribs) + recessed light panels. Light panels are returned as anchor positions. */
export function ceilingStructure(b: Batch, M: Mats, r: Room, o: { spacing?: number; depth?: number; panelRows?: number } = {}) {
  const sp = o.spacing ?? 5, depth = o.depth ?? 0.9, rows = o.panelRows ?? 2;
  const xs: number[] = [];
  for (let z = r.z0 + sp / 2; z < r.z1; z += sp) {
    b.span(M.wallDark, r.x0, r.height - depth, z - 0.3, r.x1, r.height, z + 0.3, 2);
    for (let k = 0; k < rows; k++) {
      const cx = r.x0 + ((k + 0.5) / rows) * (r.x1 - r.x0);
      const pw = Math.min(5, (r.x1 - r.x0) / rows * 0.5);
      b.span(M.panelLight, cx - pw / 2, r.height - depth - 0.02, z + 1.3, cx + pw / 2, r.height - depth + 0.03, z + sp / 2 - 1.3);
      xs.push(cx);
    }
  }
  // longitudinal girders
  for (let k = 1; k < rows; k++) { const cx = r.x0 + (k / rows) * (r.x1 - r.x0); b.span(M.trim, cx - 0.4, r.height - depth * 1.3, r.z0, cx + 0.4, r.height, r.z1); }
}

/** Console: sloped desk with merged screen + button clusters. */
export function addConsole(b: Batch, M: Mats, x: number, z: number, yaw: number, o: { w?: number; d?: number; seed?: number } = {}) {
  const w = o.w ?? 3.0, d = o.d ?? 1.0, rnd = mulberry32(o.seed ?? Math.floor(x * 31 + z * 17));
  // local → world helper: local +z is the operator side
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const L = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
  const p = L(0, 0.45, 0);
  b.add(M.console, new THREE.BoxGeometry(w, 0.9, d), p[0], p[1], p[2], 0, yaw, 0, 1.5);
  const t = L(0, 0.98, 0.04); // top plate
  b.add(M.trim, new THREE.BoxGeometry(w + 0.06, 0.1, d + 0.06), t[0], t[1], t[2], 0, yaw, 0, 1.5);
  // sloped screen deck at the back
  const sc = L(0, 1.35, -d * 0.22);
  b.add(M.trim, new THREE.BoxGeometry(w * 0.94, 0.8, 0.08), sc[0], sc[1], sc[2], -0.5, yaw, 0, 1.5);
  const sf = L(0, 1.35, -d * 0.22 + 0.05);
  const sg = screenGeometry(w * 0.88, 0.7);
  b.add(M.screen, sg, sf[0], sf[1], sf[2], -0.5, yaw + Math.PI, 0, 1, true);
  // buttons
  const n = Math.floor(w * 5);
  for (let i = 0; i < n; i++) {
    const lx = (i / (n - 1) - 0.5) * (w - 0.5), lz = 0.18 + (i % 3) * 0.1;
    const pb = L(lx, 1.045, lz);
    const mat = rnd() < 0.12 ? M.amber : rnd() < 0.05 ? M.red : M.stripDim;
    b.add(mat, new THREE.BoxGeometry(0.1, 0.03, 0.06), pb[0], pb[1], pb[2], 0, yaw, 0, 1, false);
  }
}

/** Floor-mounted pillar with ring details (used for ribs, reactor supports). */
export function pillar(b: Batch, M: Mats, x: number, z: number, h: number, r = 0.5) {
  b.cyl(M.machine, r, r * 1.15, h, x, h / 2, z, 12, 1.5);
  for (let y = 1; y < h; y += 2.4) b.cyl(M.trim, r * 1.12, r * 1.12, 0.16, x, y, z, 12, 1.5);
}

/** ───── Animated doors ───────────────────────────────────────────────────── */
export class Door {
  group = new THREE.Group();
  open = 0;          // 0 closed … 1 open
  target = 0;
  speed: number;
  collider: Aabb;
  private leaves: THREE.Group[] = [];
  private openDist: number;
  onMove?: (d: Door, moving: boolean) => void;
  moving = false;

  constructor(public def: DoorDef, M: Mats) {
    this.collider = doorCollider(def);
    this.speed = def.kind === 'blast' ? 0.42 : 1.1;
    const thick = def.kind === 'blast' ? 0.5 : 0.36, leafW = def.width / 2 + 0.06, h = def.height;
    this.openDist = def.width / 2 + 0.15;
    for (const side of [-1, 1]) {
      const lb = new Batch(1.5);
      const mat = def.kind === 'blast' ? M.blast : M.wallDark;
      lb.box(mat, leafW, h, thick, 0, h / 2, 0, 0, 2);
      // chevron-ridged armor: layered plates
      const plates = def.kind === 'blast' ? 5 : 2;
      for (let i = 0; i < plates; i++) {
        const py = (h / (plates + 1)) * (i + 1);
        lb.box(M.trim, leafW * 0.9, def.kind === 'blast' ? 0.5 : 0.25, thick + 0.12, 0, py, 0);
        lb.box(def.kind === 'blast' ? M.machine : M.wall, leafW * 0.84, (h / (plates + 1)) * 0.62, thick + 0.06, 0, py + (h / (plates + 1)) * 0.5 * 0, 0, 0, 2);
      }
      // leading-edge light strip
      lb.box(M.stripDim, 0.05, h * 0.86, thick + 0.1, -side * (leafW / 2 - 0.04), h / 2, 0);
      const g = lb.build('leaf', { castShadow: false });
      this.leaves.push(g); this.group.add(g);
    }
    // place group on its plane
    if (def.plane === 'z') this.group.position.set(def.center, 0, def.at);
    else { this.group.position.set(def.at, 0, def.center); this.group.rotation.y = Math.PI / 2; }
    this.apply();
  }
  private apply() {
    const e = this.open * this.open * (3 - 2 * this.open);
    const w = this.def.width;
    this.leaves[0].position.x = -w / 4 - e * this.openDist;
    this.leaves[1].position.x = w / 4 + e * this.openDist;
  }
  setTarget(t: 0 | 1) { this.target = t; }
  update(dt: number) {
    const was = this.open;
    if (this.open < this.target) this.open = Math.min(this.target, this.open + this.speed * dt);
    else if (this.open > this.target) this.open = Math.max(this.target, this.open - this.speed * dt);
    const nowMoving = this.open !== this.target;
    if (nowMoving !== this.moving) { this.moving = nowMoving; this.onMove?.(this, nowMoving); }
    if (was !== this.open) this.apply();
  }
  get passable() { return this.open > 0.72; }
}
