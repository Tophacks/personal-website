import { staticColliders, furniture, circles, PLAYER_RADIUS, type Aabb, type Circle } from '../world/layout';

/**
 * 2D (XZ) circle-vs-AABB / circle-vs-circle collision with sliding response.
 * Pure logic (no THREE dependency) so it is unit-tested in Node.
 */
export class Collision {
  statics: Aabb[] = [...staticColliders(), ...furniture];
  circles: Circle[] = [...circles];

  resolve(x: number, z: number, r = PLAYER_RADIUS): { x: number; z: number; hit: boolean } {
    let hit = false;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (const b of this.statics) {
        const cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1));
        const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) { const d = Math.sqrt(d2), push = r - d; x += (dx / d) * push; z += (dz / d) * push; }
        else { const l = x - b.x0, rr = b.x1 - x, t = z - b.z0, bt = b.z1 - z, m = Math.min(l, rr, t, bt); if (m === l) x = b.x0 - r; else if (m === rr) x = b.x1 + r; else if (m === t) z = b.z0 - r; else z = b.z1 + r; }
        moved = hit = true;
      }
      for (const c of this.circles) {
        const dx = x - c.x, dz = z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        if (d2 < 1e-10) { x = c.x + rr; moved = hit = true; continue; }   // exactly at the centre: push out along +x
        const d = Math.sqrt(d2); x = c.x + (dx / d) * rr; z = c.z + (dz / d) * rr; moved = hit = true;
      }
      if (!moved) break;
    }
    return { x, z, hit };
  }

  /** True if a straight segment is free of solid geometry. */
  segmentFree = (x0: number, z0: number, x1: number, z1: number, r = PLAYER_RADIUS, step = 0.25): boolean => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; const res = this.resolve(x, z, r - 0.02); if (Math.hypot(res.x - x, res.z - z) > 0.01) return false; }
    return true;
  };
}
