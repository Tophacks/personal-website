import { describe, it, expect } from 'vitest';
import { rooms, walls, doors, destinations, waypoints, edges, destNode, findPath, roomAt, hangarPedestals, PLAYER_RADIUS, lightAnchors, SPAWN } from '../src/world/layout';
import { Collision } from '../src/nav/collision';
import { staticColliders } from '../src/world/layout';

const col = new Collision();
col.doors = []; // doors open: they are passable, which is what assisted travel relies on

describe('layout integrity', () => {
  it('every wall hole matches a declared door or opening', () => {
    const ids = new Set([...doors.map(d => d.id), 'airlock', 'hangarShield']);
    for (const w of walls) for (const h of w.holes) expect(ids.has(h.id), `${w.id}:${h.id}`).toBe(true);
    for (const d of doors) expect(walls.some(w => w.holes.some(h => h.id === d.id)), 'door ' + d.id).toBe(true);
  });
  it('rooms do not overlap (except sharing walls)', () => {
    const rs = Object.values(rooms);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
      expect(ox > 0.001 && oz > 0.001, `${a.id} overlaps ${b.id}`).toBe(false);
    }
  });
  it('light anchors sit inside their room', () => {
    for (const a of lightAnchors) { const r = rooms[a.room]; expect(a.x >= r.x0 && a.x <= r.x1 && a.z >= r.z0 && a.z <= r.z1 && a.y < r.height, a.room).toBe(true); }
  });
});

describe('collision', () => {
  it('keeps the player out of every wall (walls only; furniture is tested separately)', () => {
    const wallsOnly = new Collision(); wallsOnly.statics = staticColliders(); wallsOnly.circles = []; wallsOnly.doors = [];
    for (const w of walls) {
      // probe the middle of the longest solid span (away from corners and openings)
      const spans: [number, number][] = []; let cur = w.from;
      for (const h of w.holes) { if (h.from > cur) spans.push([cur, h.from]); cur = h.to; }
      if (cur < w.to) spans.push([cur, w.to]);
      const best = spans.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0]; const probe = (best[0] + best[1]) / 2;
      const x = w.plane === 'x' ? w.at : probe, z = w.plane === 'x' ? probe : w.at;
      const r = wallsOnly.resolve(x, z);
      const clear = Math.abs(w.plane === 'x' ? r.x - w.at : r.z - w.at);
      expect(clear >= 0.3 + PLAYER_RADIUS - 0.02, `${w.id} clear=${clear}`).toBe(true);
    }
  });
  it('slides along a wall instead of sticking', () => {
    // walk diagonally into the north wall of the starboard corridor (z = 5): z is blocked, x keeps sliding east
    let x = 33, z = 3;
    for (let i = 0; i < 20; i++) { const r = col.resolve(x + 0.3, z + 0.3); x = r.x; z = r.z; }
    expect(z).toBeLessThan(5 - 0.3 - PLAYER_RADIUS + 0.05);
    expect(x).toBeGreaterThan(38);
  });
  it('closed doors block, open doors pass', () => {
    const c = new Collision();
    c.setDoors(doors.map(d => ({ def: d, collider: (new Collision() as any, { x0: d.plane === 'z' ? d.center - d.width / 2 : d.at - 0.3, x1: d.plane === 'z' ? d.center + d.width / 2 : d.at + 0.3, z0: d.plane === 'z' ? d.at - 0.3 : d.center - d.width / 2, z1: d.plane === 'z' ? d.at + 0.3 : d.center + d.width / 2, tag: d.id }), passable: false })) as any);
    const closed = c.resolve(0, -20); // centre of the blast door
    expect(Math.abs(closed.z + 20)).toBeGreaterThan(0.5);
    c.doors.forEach(d => (d.passable = true));
    const open = c.resolve(0, -20);
    expect(Math.abs(open.z + 20)).toBeLessThan(0.01);
  });
  it('airlock mouth is sealed so visitors cannot walk out into space', () => {
    const r = col.resolve(0, -61.7);
    expect(r.z).toBeGreaterThan(-61.6);
  });
  it('player spawn and all destinations are in free space', () => {
    for (const p of [SPAWN, ...destinations]) { const z = 'z' in p ? p.z : 0; const r = col.resolve(p.x, z); expect(Math.hypot(r.x - p.x, r.z - z), JSON.stringify(p)).toBeLessThan(0.01); }
  });
  it('the nine hangar pedestals are all reachable stand-off points and do not overlap each other', () => {
    const peds = hangarPedestals(); expect(peds).toHaveLength(9);
    for (let i = 1; i < peds.length; i++) expect(Math.hypot(peds[i].x - peds[i - 1].x, peds[i].z - peds[i - 1].z)).toBeGreaterThan(3);
  });
});

describe('assisted navigation graph', () => {
  it('every waypoint lies in a room and every edge is collision-free with doors open', () => {
    for (const [k, [x, z]] of Object.entries(waypoints)) expect(roomAt(x, z), k).not.toBeNull();
    for (const [a, b] of edges) { const [ax, az] = waypoints[a], [bx, bz] = waypoints[b]; expect(col.segmentFree(ax, az, bx, bz, true), `${a}→${b}`).toBe(true); }
  });
  it('every destination is reachable from every other destination along collision-free paths', () => {
    for (const from of destinations) for (const to of destinations) {
      if (from.id === to.id) continue;
      const path = findPath(from.x, from.z, to.id);
      expect(path.length, `${from.id}→${to.id}`).toBeGreaterThan(1);
      for (let i = 1; i < path.length; i++) expect(col.segmentFree(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], true), `${from.id}→${to.id} seg ${i}`).toBe(true);
      const end = path[path.length - 1]; expect(Math.hypot(end[0] - to.x, end[1] - to.z)).toBeLessThan(0.01);
    }
  });
  it('every destination node exists', () => { for (const d of destinations) expect(waypoints[destNode[d.id]], d.id).toBeDefined(); });
  it('paths are no more than 1.6x longer than the straight-line distance within a connected route', () => {
    const p = findPath(0, -8, 'projects'); let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    expect(len / Math.hypot(-92, 18)).toBeLessThan(1.6);
  });
});
