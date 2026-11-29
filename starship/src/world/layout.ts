/**
 * Ship layout — the single, renderer-independent description of the interior.
 * Everything that needs the plan (wall construction, collision, minimap,
 * assisted-navigation graph, light anchors, tests) derives from this file.
 *
 * Coordinates: metres. +x east, +z "forward" (towards the bow / the observation
 * windows), +y up. The command chamber floor is y = 0.
 */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Room extends Rect { id: RoomId; name: string; height: number }
export type RoomId = 'entry' | 'chamber' | 'annex' | 'corrW' | 'hangar' | 'corrE' | 'engineering';

export const WALL_T = 0.6;

export const rooms: Record<RoomId, Room> = {
  entry:       { id: 'entry',       name: 'Docking Approach',   x0: -5,   x1: 5,   z0: -62, z1: -20, height: 10 },
  chamber:     { id: 'chamber',     name: 'Command Chamber',    x0: -30,  x1: 30,  z0: -20, z1: 26,  height: 16 },
  annex:       { id: 'annex',       name: 'Records Annex',      x0: 5,    x1: 35,  z0: -58, z1: -30, height: 8 },
  corrW:       { id: 'corrW',       name: 'Port Corridor',      x0: -60,  x1: -30, z0: -1,  z1: 5,   height: 6 },
  hangar:      { id: 'hangar',      name: 'Hangar Bay',         x0: -130, x1: -60, z0: -30, z1: 50,  height: 30 },
  corrE:       { id: 'corrE',       name: 'Starboard Corridor', x0: 30,   x1: 56,  z0: -1,  z1: 5,   height: 6 },
  engineering: { id: 'engineering', name: 'Engineering Bay',    x0: 56,   x1: 106, z0: -20, z1: 40,  height: 18 },
};

export type DoorKind = 'blast' | 'sliding';
export interface DoorDef {
  id: string;
  kind: DoorKind;
  /** plane orientation: 'x' => the door lies in the plane x = at (slides along z); 'z' => plane z = at (slides along x) */
  plane: 'x' | 'z';
  at: number;       // plane coordinate
  center: number;   // position along the wall
  width: number;
  height: number;
  /** if true the door opens by proximity; blast doors are opened by the intro and then by proximity too */
  proximity: number;
}

export const doors: DoorDef[] = [
  { id: 'blast', kind: 'blast', plane: 'z', at: -20, center: 0, width: 10, height: 10, proximity: 9 },
  { id: 'annex', kind: 'sliding', plane: 'x', at: 5, center: -44, width: 4, height: 4.2, proximity: 4.5 },
  { id: 'chamberW', kind: 'sliding', plane: 'x', at: -30, center: 2, width: 6, height: 4.6, proximity: 5 },
  { id: 'hangarW', kind: 'sliding', plane: 'x', at: -60, center: 2, width: 6, height: 4.6, proximity: 5 },
  { id: 'chamberE', kind: 'sliding', plane: 'x', at: 30, center: 2, width: 6, height: 4.6, proximity: 5 },
  { id: 'engineeringE', kind: 'sliding', plane: 'x', at: 56, center: 2, width: 6, height: 4.6, proximity: 5 },
];

/** Openings that are never closed (airlock mouth, hangar space-shield). */
export interface OpeningDef { id: string; plane: 'x' | 'z'; at: number; center: number; width: number; height: number }
export const openings: OpeningDef[] = [
  { id: 'airlock', plane: 'z', at: -62, center: 0, width: 10, height: 8 },
  { id: 'hangarShield', plane: 'z', at: 50, center: -95, width: 50, height: 22 },
];

export interface WallLine {
  id: string; plane: 'x' | 'z'; at: number; from: number; to: number; height: number;
  /** holes in the wall (door/opening id + range along the line) */
  holes: { id: string; from: number; to: number; height: number }[];
  /** observation window band, if any */
  window?: { from: number; to: number; y0: number; y1: number };
}

function holesFor(plane: 'x' | 'z', at: number): { id: string; from: number; to: number; height: number }[] {
  const out: { id: string; from: number; to: number; height: number }[] = [];
  for (const d of doors) if (d.plane === plane && d.at === at) out.push({ id: d.id, from: d.center - d.width / 2, to: d.center + d.width / 2, height: d.height });
  for (const o of openings) if (o.plane === plane && o.at === at) out.push({ id: o.id, from: o.center - o.width / 2, to: o.center + o.width / 2, height: o.height });
  return out.sort((a, b) => a.from - b.from);
}

const wl = (id: string, plane: 'x' | 'z', at: number, from: number, to: number, height: number, window?: WallLine['window']): WallLine =>
  ({ id, plane, at, from, to, height, holes: holesFor(plane, at).filter(h => h.from >= from && h.to <= to), window });

export const walls: WallLine[] = [
  wl('entryW', 'x', -5, -62, -20, 10),
  wl('entryE-annexW', 'x', 5, -62, -20, 10),            // shared with the annex (annex door)
  wl('annexS', 'z', -58, 5, 35, 8),
  wl('annexE', 'x', 35, -58, -30, 8),
  wl('annexN', 'z', -30, 5, 35, 8),
  wl('chamberS', 'z', -20, -30, 30, 16),                // blast door
  wl('chamberN', 'z', 26, -30, 30, 16, { from: -26, to: 26, y0: 2.4, y1: 13 }),
  wl('chamberW', 'x', -30, -20, 26, 16),
  wl('chamberE', 'x', 30, -20, 26, 16),
  wl('corrW-N', 'z', 5, -60, -30, 6),
  wl('corrW-S', 'z', -1, -60, -30, 6),
  wl('corrE-N', 'z', 5, 30, 56, 6),
  wl('corrE-S', 'z', -1, 30, 56, 6),
  wl('hangarE', 'x', -60, -30, 50, 30),
  wl('hangarW', 'x', -130, -30, 50, 30),
  wl('hangarS', 'z', -30, -130, -60, 30),
  wl('hangarN', 'z', 50, -130, -60, 30),                // space shield opening
  wl('engW', 'x', 56, -20, 40, 18),
  wl('engE', 'x', 106, -20, 40, 18),
  wl('engS', 'z', -20, 56, 106, 18),
  wl('engN', 'z', 40, 56, 106, 18, { from: 62, to: 100, y0: 5, y1: 13 }),
];

export interface Aabb { x0: number; x1: number; z0: number; z1: number; tag: string; doorId?: string }
export interface Circle { x: number; z: number; r: number; tag: string }

/** Closed-wall segments (between holes) as AABBs. Door colliders are tagged so they can be toggled. */
export function wallSegments(w: WallLine): { from: number; to: number; y1: number }[] {
  const segs: { from: number; to: number; y1: number }[] = [];
  let cursor = w.from;
  for (const h of w.holes) {
    if (h.from > cursor) segs.push({ from: cursor, to: h.from, y1: w.height });
    segs.push({ from: h.from, to: h.to, y1: -1 }); // marker for lintel handled by builder
    cursor = h.to;
  }
  if (cursor < w.to) segs.push({ from: cursor, to: w.to, y1: w.height });
  return segs.filter(s => s.y1 > 0);
}

const aabbFor = (plane: 'x' | 'z', at: number, from: number, to: number, tag: string, doorId?: string): Aabb =>
  plane === 'x'
    ? { x0: at - WALL_T / 2, x1: at + WALL_T / 2, z0: from, z1: to, tag, doorId }
    : { x0: from, x1: to, z0: at - WALL_T / 2, z1: at + WALL_T / 2, tag, doorId };

export function staticColliders(): Aabb[] {
  const out: Aabb[] = [];
  for (const w of walls) {
    for (const s of wallSegments(w)) out.push(aabbFor(w.plane, w.at, s.from, s.to, w.id));
  }
  // Wall end caps: extend each line a half-thickness so corners are sealed.
  for (const w of walls) {
    out.push(aabbFor(w.plane, w.at, w.from - WALL_T / 2, w.from + WALL_T / 2, w.id + ':cap0'));
    out.push(aabbFor(w.plane, w.at, w.to - WALL_T / 2, w.to + WALL_T / 2, w.id + ':cap1'));
  }
  // Windows: a low solid sill is enough because the glass wall is a full wall line.
  return out;
}

export function doorCollider(d: DoorDef): Aabb {
  return aabbFor(d.plane, d.at, d.center - d.width / 2, d.center + d.width / 2, 'door:' + d.id, d.id);
}

/** Solid furniture (pillars, tables, large machinery): circles and boxes. */
/** Nine project pedestals on an arc facing the visitor at the arc centre. */
export const HANGAR_ARC = { cx: -92, cz: 10, r: 20 };
export function hangarPedestals(): { x: number; z: number; yaw: number }[] {
  const out: { x: number; z: number; yaw: number }[] = [];
  for (let k = 0; k < 9; k++) {
    const phi = ((-56 + 14 * k) * Math.PI) / 180;
    const x = HANGAR_ARC.cx + HANGAR_ARC.r * Math.cos(phi), z = HANGAR_ARC.cz + HANGAR_ARC.r * Math.sin(phi);
    out.push({ x, z, yaw: Math.atan2(HANGAR_ARC.cx - x, HANGAR_ARC.cz - z) });
  }
  return out;
}

export const circles: Circle[] = [
  { x: 0, z: 0, r: 3.0, tag: 'holotable' },
  { x: 92, z: 10, r: 4.2, tag: 'reactor' },
  { x: 78, z: 10, r: 1.3, tag: 'skillsProjector' },
  { x: 0, z: 22.4, r: 1.1, tag: 'commPedestal' },
  { x: -18, z: -14, r: 0.7, tag: 'pillar1' }, { x: 18, z: -14, r: 0.7, tag: 'pillar2' }, { x: -18, z: 16, r: 0.7, tag: 'pillar3' }, { x: 18, z: 16, r: 0.7, tag: 'pillar4' },
  ...hangarPedestals().map((p, i) => ({ x: p.x, z: p.z, r: 0.75, tag: 'pedestal' + i })),
];
export const furniture: Aabb[] = [
  // chamber crew consoles (two banks, aisle between)
  { x0: -29.7, x1: -27.2, z0: -17, z1: -2.6, tag: 'consolesW1' },
  { x0: -29.7, x1: -27.2, z0: 6.6, z1: 23, tag: 'consolesW2' },
  { x0: 27.2, x1: 29.7, z0: -17, z1: -2.6, tag: 'consolesE1' },
  { x0: 27.2, x1: 29.7, z0: 6.6, z1: 23, tag: 'consolesE2' },
  { x0: -26, x1: 26, z0: 24, z1: 26, tag: 'windowLedge' },
  // annex terminals + cabinets
  { x0: 8.4, x1: 32.6, z0: -32.4, z1: -30.2, tag: 'annexTerminals' },
  { x0: 5.4, x1: 6.8, z0: -57.7, z1: -47, tag: 'annexCabW' },
  { x0: 5.4, x1: 34.9, z0: -57.7, z1: -56.2, tag: 'annexCabS' },
  { x0: 33.6, x1: 34.9, z0: -57.7, z1: -32, tag: 'annexCabE' },
  { x0: -5.6, x1: 5.6, z0: -62.3, z1: -61.6, tag: 'airlockField' },
  // hangar: shuttle, crates, gantry legs
  { x0: -118, x1: -102, z0: 24, z1: 40, tag: 'shuttle' },
  { x0: -126, x1: -120, z0: -26, z1: -14, tag: 'crates1' },
  { x0: -126, x1: -120, z0: 4, z1: 14, tag: 'crates2' },
  // engineering: pipe banks along walls
  { x0: 56.8, x1: 59, z0: -18, z1: -3, tag: 'pipesW1' },
  { x0: 56.8, x1: 59, z0: 7, z1: 38, tag: 'pipesW2' },
  { x0: 103, x1: 105.2, z0: -18, z1: 38, tag: 'pipesE' },
];

export function roomAt(x: number, z: number): Room | null {
  for (const r of Object.values(rooms)) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
  return null;
}

/** ---------- Destinations & waypoint graph for assisted navigation ---------- */
export interface Destination {
  id: string; label: string; room: RoomId;
  /** where the visitor stands and which way they face (yaw 0 faces +z) */
  x: number; z: number; yaw: number;
  section?: string;
}

export const destinations: Destination[] = [
  { id: 'command',     label: 'Command Chamber',     room: 'chamber',     x: 0,    z: -8,  yaw: 0 },
  { id: 'about',       label: 'Personnel Records',   room: 'annex',       x: 10,   z: -35, yaw: 0, section: 'about' },
  { id: 'experience',  label: 'Service Records',     room: 'annex',       x: 17,   z: -35, yaw: 0, section: 'experience' },
  { id: 'publications',label: 'Research Archives',   room: 'annex',       x: 24,   z: -35, yaw: 0, section: 'publications' },
  { id: 'resume',      label: 'Personnel Archive',   room: 'annex',       x: 31,   z: -35, yaw: 0, section: 'resume' },
  { id: 'skills',      label: 'Engineering Systems', room: 'engineering', x: 68,   z: 10,  yaw: Math.PI / 2, section: 'skills' },
  { id: 'projects',    label: 'Research & Development (Hangar)', room: 'hangar', x: -92, z: 10, yaw: Math.PI / 2, section: 'projects' },
  { id: 'contact',     label: 'Communications',      room: 'chamber',     x: 0,    z: 19,  yaw: 0, section: 'contact' },
];

export const waypoints: Record<string, [number, number]> = {
  E0: [0, -58], E1: [0, -26], C0: [0, -14],
  CT: [0, -8], P1: [-9, -4], P2: [-9, 11], CC: [0, 19],
  CWd: [-27, 2], W1: [-45, 2], HD: [-63, 2], HM: [-70, 2], HC: [-92, 10],
  CEd: [27, 2], E2: [43, 2], EnD: [59, 2], EC: [68, 10],
  A0: [0, -44], A1: [9, -44], A2: [9, -35], A3: [17, -35], A4: [24, -35], A5: [31, -35],
  AR: [20, -44],
};
export const edges: [string, string][] = [
  ['E0', 'E1'], ['E1', 'C0'], ['C0', 'CT'],
  ['CT', 'P1'], ['P1', 'P2'], ['P2', 'CC'],
  ['P1', 'CWd'], ['CWd', 'W1'], ['W1', 'HD'], ['HD', 'HM'], ['HM', 'HC'],
  ['CT', 'CEd'], ['CEd', 'E2'], ['E2', 'EnD'], ['EnD', 'EC'],
  ['E0', 'A0'], ['A0', 'E1'], ['A0', 'A1'], ['A1', 'AR'], ['AR', 'A2'], ['A2', 'A3'], ['A3', 'A4'], ['A4', 'A5'],
];
// the destination standing points join the graph through the nearest node
export const destNode: Record<string, string> = {
  command: 'CT', about: 'A2', experience: 'A3', publications: 'A4', resume: 'A5', skills: 'EC', projects: 'HC', contact: 'CC',
};

/** Dijkstra over the waypoint graph. Returns world points [x,z][] including the start. */
export function findPath(fromX: number, fromZ: number, toId: string): [number, number][] {
  const dest = destinations.find(d => d.id === toId);
  if (!dest) return [];
  const target = destNode[toId];
  // snap start onto the closest node that is in the same room, else globally closest
  const startRoom = roomAt(fromX, fromZ)?.id;
  let start = '', best = Infinity;
  for (const [k, [x, z]] of Object.entries(waypoints)) {
    const d = Math.hypot(x - fromX, z - fromZ) + (roomAt(x, z)?.id === startRoom ? 0 : 6);
    if (d < best) { best = d; start = k; }
  }
  const adj: Record<string, [string, number][]> = {};
  for (const [a, b] of edges) {
    const w = Math.hypot(waypoints[a][0] - waypoints[b][0], waypoints[a][1] - waypoints[b][1]);
    (adj[a] ||= []).push([b, w]); (adj[b] ||= []).push([a, w]);
  }
  const dist: Record<string, number> = { [start]: 0 }; const prev: Record<string, string> = {};
  const open = new Set(Object.keys(waypoints));
  while (open.size) {
    let u = '', du = Infinity;
    for (const k of open) if ((dist[k] ?? Infinity) < du) { du = dist[k]; u = k; }
    if (!u) break;
    open.delete(u);
    if (u === target) break;
    for (const [v, w] of adj[u] || []) if (du + w < (dist[v] ?? Infinity)) { dist[v] = du + w; prev[v] = u; }
  }
  const chain: string[] = []; let cur: string | undefined = target;
  while (cur) { chain.unshift(cur); cur = prev[cur]; }
  const pts: [number, number][] = [[fromX, fromZ]];
  for (const k of chain) pts.push(waypoints[k]);
  pts.push([dest.x, dest.z]);
  // drop consecutive duplicates
  return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.05);
}

/** Light anchors for the light pool: [x, y, z, intensity, room] */
export const lightAnchors: { room: RoomId; x: number; y: number; z: number; i: number; d: number }[] = [
  { room: 'entry', x: 0, y: 8.5, z: -52, i: 89, d: 40 }, { room: 'entry', x: 0, y: 8.5, z: -38, i: 89, d: 40 }, { room: 'entry', x: 0, y: 8.5, z: -26, i: 103, d: 40 },
  { room: 'chamber', x: 0, y: 13, z: 0, i: 519, d: 60 }, { room: 'chamber', x: -16, y: 13, z: 10, i: 222, d: 50 }, { room: 'chamber', x: 16, y: 13, z: 10, i: 222, d: 50 },
  { room: 'chamber', x: -16, y: 13, z: -10, i: 222, d: 50 }, { room: 'chamber', x: 16, y: 13, z: -10, i: 222, d: 50 },
  { room: 'annex', x: 15, y: 6.5, z: -44, i: 308, d: 34 }, { room: 'annex', x: 26, y: 6.5, z: -38, i: 236, d: 30 },
  { room: 'corrW', x: -45, y: 5, z: 2, i: 66, d: 30 }, { room: 'corrE', x: 43, y: 5, z: 2, i: 66, d: 30 },
  { room: 'hangar', x: -95, y: 26, z: 10, i: 3088, d: 90 }, { room: 'hangar', x: -78, y: 22, z: 30, i: 1157, d: 60 }, { room: 'hangar', x: -78, y: 22, z: -15, i: 1157, d: 60 },
  { room: 'engineering', x: 81, y: 15, z: 10, i: 1469, d: 70 }, { room: 'engineering', x: 70, y: 14, z: -12, i: 653, d: 50 }, { room: 'engineering', x: 70, y: 14, z: 32, i: 653, d: 50 },
];

export const PLAYER_RADIUS = 0.42;
export const EYE_HEIGHT = 1.7;
export const SPAWN = { x: 0, z: -57, yaw: 0 };
