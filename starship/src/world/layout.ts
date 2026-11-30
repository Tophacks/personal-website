/**
 * Command bridge layout — the single, renderer-independent description of the interior.
 * Walls, collision, station placement, assisted navigation and light anchors all derive from here.
 *
 * Coordinates: metres. +x east, +z forward (towards the bow / the panoramic windows), +y up.
 * Yaw convention: forward = (sin yaw, 0, cos yaw), so yaw 0 faces +z (the windows) and yaw π faces the command table's back wall.
 */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Room extends Rect { id: 'bridge'; name: string; height: number }
export const WALL_T = 0.6;
export const PLAYER_RADIUS = 0.42;
export const EYE_HEIGHT = 1.7;

export const bridge: Room = { id: 'bridge', name: 'Command Bridge', x0: -30, x1: 30, z0: -20, z1: 26, height: 15 };
export const rooms = { bridge };
export const WINDOW = { from: -27, to: 27, y0: 1.1, y1: 12.6 };

export interface WallLine { id: string; plane: 'x' | 'z'; at: number; from: number; to: number; height: number; window?: { from: number; to: number; y0: number; y1: number } }
export const walls: WallLine[] = [
  { id: 'north', plane: 'z', at: 26, from: -30, to: 30, height: 15, window: WINDOW },
  { id: 'south', plane: 'z', at: -20, from: -30, to: 30, height: 15 },
  { id: 'west', plane: 'x', at: -30, from: -20, to: 26, height: 15 },
  { id: 'east', plane: 'x', at: 30, from: -20, to: 26, height: 15 },
];

export interface Aabb { x0: number; x1: number; z0: number; z1: number; tag: string }
export interface Circle { x: number; z: number; r: number; tag: string }

const box = (plane: 'x' | 'z', at: number, from: number, to: number, tag: string): Aabb =>
  plane === 'x' ? { x0: at - WALL_T / 2, x1: at + WALL_T / 2, z0: from, z1: to, tag } : { x0: from, x1: to, z0: at - WALL_T / 2, z1: at + WALL_T / 2, tag };
export function staticColliders(): Aabb[] {
  return walls.flatMap(w => [box(w.plane, w.at, w.from - WALL_T / 2, w.to + WALL_T / 2, w.id)]);
}

/** Holographic stations around the table. `facing` is computed so every station turns towards the command table. */
export interface Station { id: string; section: string; label: string; x: number; z: number; kind: 'terminal' | 'workstation' | 'comms' | 'projector'; hotkey: string }
export const stations: Station[] = [
  { id: 'about',        section: 'about',        label: 'Personnel Records',   x: -15, z: -7, kind: 'terminal',    hotkey: '1' },
  { id: 'experience',   section: 'experience',   label: 'Service Records',     x: -15, z: 7,  kind: 'terminal',    hotkey: '3' },
  { id: 'publications', section: 'publications', label: 'Research Archives',   x: 15,  z: -7, kind: 'workstation', hotkey: '5' },
  { id: 'skills',       section: 'skills',       label: 'Engineering Systems', x: 15,  z: 7,  kind: 'projector',   hotkey: '2' },
  { id: 'resume',       section: 'resume',       label: 'Personnel Archive',   x: -5.5, z: 18, kind: 'comms',       hotkey: '6' },
  { id: 'contact',      section: 'contact',      label: 'Communications',      x: 5.5, z: 18, kind: 'comms',       hotkey: '7' },
];
export const stationYaw = (s: { x: number; z: number }) => Math.atan2(-s.x, -s.z);

export const furniture: Aabb[] = [
  { x0: -29.7, x1: -27.2, z0: -17.5, z1: 23.5, tag: 'consolesW' },
  { x0: 27.2, x1: 29.7, z0: -17.5, z1: 23.5, tag: 'consolesE' },
  { x0: -26, x1: 26, z0: 24, z1: 26, tag: 'windowLedge' },
];
export const circles: Circle[] = [
  { x: 0, z: 0, r: 3.1, tag: 'commandTable' },
  { x: -18, z: -14, r: 0.7, tag: 'pillar1' }, { x: 18, z: -14, r: 0.7, tag: 'pillar2' },
  { x: -18, z: 16, r: 0.7, tag: 'pillar3' }, { x: 18, z: 16, r: 0.7, tag: 'pillar4' },
  ...stations.map(s => ({ x: s.x, z: s.z, r: s.kind === 'projector' ? 1.4 : s.kind === 'comms' ? 0.9 : 1.1, tag: 'station:' + s.id })),
];

export function roomAt(x: number, z: number): Room | null { return x >= bridge.x0 && x <= bridge.x1 && z >= bridge.z0 && z <= bridge.z1 ? bridge : null; }

/** Where the visitor stands to use something, and which way they face. */
export interface Destination { id: string; label: string; section?: string; x: number; z: number; yaw: number; hotkey: string }
const standAt = (s: { x: number; z: number }, dist: number) => { const l = Math.hypot(s.x, s.z) || 1; return { x: s.x - (s.x / l) * dist, z: s.z - (s.z / l) * dist }; };
export const destinations: Destination[] = [
  { id: 'projects', label: 'Command table — Projects', section: 'projects', x: 0, z: -8.5, yaw: 0, hotkey: '4' },
  ...stations.map(s => { const p = standAt(s, s.kind === 'projector' ? 5.6 : 3.8); return { id: s.id, label: s.label, section: s.section, x: p.x, z: p.z, yaw: Math.atan2(s.x - p.x, s.z - p.z), hotkey: s.hotkey }; }),
];
export const SPAWN = { x: 0, z: 12, yaw: Math.PI };

/** Ring of waypoints around the command table used when a straight walk is blocked. */
export const RING_R = 8; const RING_N = 20;
export const ring: [number, number][] = Array.from({ length: RING_N }, (_, i) => [Math.sin((i / RING_N) * Math.PI * 2) * RING_R, Math.cos((i / RING_N) * Math.PI * 2) * RING_R]);

/**
 * Walkable path: straight line when free, otherwise around the table ring.
 * `free` is injected so this module stays dependency-free (the game passes Collision.segmentFree).
 */
export function findPath(fromX: number, fromZ: number, toId: string, free: (x0: number, z0: number, x1: number, z1: number) => boolean): [number, number][] {
  const d = destinations.find(x => x.id === toId); if (!d) return [];
  if (free(fromX, fromZ, d.x, d.z)) return [[fromX, fromZ], [d.x, d.z]];
  const near = (x: number, z: number) => { let best = -1, bd = Infinity; ring.forEach(([rx, rz], i) => { const dd = Math.hypot(rx - x, rz - z); if (dd < bd && free(x, z, rx, rz)) { bd = dd; best = i; } }); return best; };
  const a = near(fromX, fromZ), b = near(d.x, d.z);
  if (a < 0 || b < 0) return [[fromX, fromZ], [d.x, d.z]];
  const fwd = (b - a + RING_N) % RING_N, back = (a - b + RING_N) % RING_N, step = fwd <= back ? 1 : -1, n = Math.min(fwd, back);
  const pts: [number, number][] = [[fromX, fromZ]];
  for (let k = 0; k <= n; k++) pts.push(ring[(a + step * k + RING_N * 2) % RING_N]);
  pts.push([d.x, d.z]);
  return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.05);
}

/** Light anchors for the light pool: [x, y, z, intensity, distance] */
export const lightAnchors = [
  { x: 0, y: 12, z: 0, i: 560, d: 60 }, { x: -18, y: 12, z: 10, i: 430, d: 50 }, { x: 18, y: 12, z: 10, i: 430, d: 50 },
  { x: -18, y: 12, z: -10, i: 430, d: 50 }, { x: 18, y: 12, z: -10, i: 430, d: 50 }, { x: 0, y: 12, z: 19, i: 340, d: 40 }, { x: -26, y: 8, z: 0, i: 200, d: 30 }, { x: 26, y: 8, z: 0, i: 200, d: 30 },
];
