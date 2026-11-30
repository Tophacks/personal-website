import { describe, it, expect } from 'vitest';
import { bridge, walls, stations, destinations, findPath, ring, PLAYER_RADIUS, lightAnchors, SPAWN, staticColliders, stationYaw, WINDOW } from '../src/world/layout';
import { Collision } from '../src/nav/collision';

const col = new Collision();

describe('bridge layout', () => {
  it('has seven interactive systems reachable by destination (six stations + the command table)', () => {
    expect(stations).toHaveLength(6); expect(destinations).toHaveLength(7);
    for (const s of stations) expect(destinations.some(d => d.id === s.id), s.id).toBe(true);
    expect(destinations.some(d => d.section === 'projects')).toBe(true);
  });
  it('maps every portfolio section to a place in the bridge', () => {
    const covered = new Set([...stations.map(s => s.section), 'projects']);
    for (const sec of ['about', 'skills', 'experience', 'projects', 'publications', 'resume', 'contact']) expect(covered.has(sec), sec).toBe(true);
  });
  it('light anchors, spawn and stations sit inside the bridge', () => {
    for (const a of lightAnchors) expect(a.x > bridge.x0 && a.x < bridge.x1 && a.z > bridge.z0 && a.z < bridge.z1 && a.y < bridge.height).toBe(true);
    for (const p of [SPAWN, ...stations]) expect(p.x > bridge.x0 + 2 && p.x < bridge.x1 - 2 && p.z > bridge.z0 + 2 && p.z < bridge.z1 - 2).toBe(true);
  });
  it('stations face the command table', () => {
    for (const s of stations) { const y = stationYaw(s); const fx = Math.sin(y), fz = Math.cos(y), dot = fx * (-s.x) + fz * (-s.z); expect(dot / Math.hypot(s.x, s.z)).toBeGreaterThan(0.99); }
  });
  it('the window band lies inside the north wall', () => { const w = walls.find(x => x.id === 'north')!; expect(w.window).toEqual(WINDOW); expect(WINDOW.from).toBeGreaterThanOrEqual(w.from); expect(WINDOW.to).toBeLessThanOrEqual(w.to); });
});

describe('collision', () => {
  it('keeps the visitor out of every wall', () => {
    const wallsOnly = new Collision(); wallsOnly.statics = staticColliders(); wallsOnly.circles = [];
    for (const w of walls) {
      const mid = (w.from + w.to) / 2, x = w.plane === 'x' ? w.at : mid, z = w.plane === 'x' ? mid : w.at, r = wallsOnly.resolve(x, z);
      expect(Math.abs(w.plane === 'x' ? r.x - w.at : r.z - w.at), w.id).toBeGreaterThanOrEqual(0.3 + PLAYER_RADIUS - 0.02);
    }
  });
  it('slides along a wall instead of sticking', () => {
    let x = 0, z = 10; for (let i = 0; i < 20; i++) { const r = col.resolve(x + 0.3, z + 0.2); x = r.x; z = r.z; }
    expect(z).toBeLessThan(24 - 0.4 + 0.05); expect(x).toBeGreaterThan(5);
  });
  it('the command table, pillars and stations are solid', () => {
    for (const [x, z] of [[0, 0], [0.5, 0.5], [-18, -14], [18, 16], ...stations.map(s => [s.x, s.z])] as number[][]) { const r = col.resolve(x, z); expect(Math.hypot(r.x - x, r.z - z), `${x},${z}`).toBeGreaterThan(0.3); }
  });
  it('spawn and every destination stand point are in free space', () => {
    for (const p of [SPAWN, ...destinations]) { const r = col.resolve(p.x, p.z); expect(Math.hypot(r.x - p.x, r.z - p.z), JSON.stringify(p)).toBeLessThan(0.01); }
  });
});

describe('assisted navigation', () => {
  const free = col.segmentFree;
  it('every destination is reachable from every other along collision-free paths', () => {
    for (const from of destinations) for (const to of destinations) {
      if (from.id === to.id) continue;
      const path = findPath(from.x, from.z, to.id, free); expect(path.length, `${from.id}→${to.id}`).toBeGreaterThan(1);
      for (let i = 1; i < path.length; i++) expect(free(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]), `${from.id}→${to.id} seg ${i}`).toBe(true);
      const end = path[path.length - 1]; expect(Math.hypot(end[0] - to.x, end[1] - to.z)).toBeLessThan(0.01);
    }
  });
  it('paths are reachable from the spawn point too, and detour around the table when blocked', () => {
    for (const d of destinations) { const p = findPath(SPAWN.x, SPAWN.z, d.id, free); for (let i = 1; i < p.length; i++) expect(free(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]), d.id).toBe(true); }
    const across = findPath(0, 14, 'projects', free); expect(across.length).toBeGreaterThan(2);   // table in the way
  });
  it('ring waypoints are all in free space', () => { for (const [x, z] of ring) { const r = col.resolve(x, z); expect(Math.hypot(r.x - x, r.z - z)).toBeLessThan(0.01); } });
  it('no path is more than 1.8x the straight-line distance', () => {
    for (const from of destinations) for (const to of destinations) { if (from.id === to.id) continue; const p = findPath(from.x, from.z, to.id, free); let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); expect(len / Math.hypot(from.x - to.x, from.z - to.z), `${from.id}→${to.id}`).toBeLessThan(1.8); }
  });
});
