import * as THREE from 'three';
import { lightAnchors, roomAt } from './layout';

/**
 * A fixed pool of point lights that hop between the nearest room-light anchors.
 * The number of lights never changes, so shaders never recompile while walking,
 * yet the whole ship can feel locally lit by 18 authored lights.
 */
export class LightPool {
  lights: THREE.PointLight[] = [];
  private assign: number[] = []; private k: number[] = [];
  constructor(scene: THREE.Scene, public count = 6) {
    for (let i = 0; i < count; i++) { const l = new THREE.PointLight(0xcfe3ff, 0, 40, 2); l.castShadow = false; scene.add(l); this.lights.push(l); this.assign.push(-1); this.k.push(0); }
  }
  update(dt: number, x: number, y: number, z: number, power: number) {
    const cur = roomAt(x, z)?.id;
    const scored = lightAnchors.map((a, i) => ({ i, d: Math.hypot(a.x - x, a.y - y, a.z - z) * 0.5 + Math.hypot(a.x - x, a.z - z) * 0.5 + (a.room === cur ? 0 : 14) }));
    scored.sort((a, b) => a.d - b.d);
    const top = new Set(scored.slice(0, this.count).map(s => s.i));
    const used = new Set(this.assign.filter(a => a >= 0));
    for (let n = 0; n < this.count; n++) {
      const keep = this.assign[n] >= 0 && top.has(this.assign[n]);
      this.k[n] += ((keep ? 1 : 0) - this.k[n]) * Math.min(1, dt * (keep ? 4 : 7));
      if (!keep && this.k[n] < 0.03) {
        const next = scored.slice(0, this.count).find(s => !used.has(s.i));
        if (next) { used.delete(this.assign[n]); this.assign[n] = next.i; used.add(next.i); }
      }
      const a = this.assign[n] >= 0 ? lightAnchors[this.assign[n]] : null;
      const l = this.lights[n];
      if (a) { l.position.set(a.x, a.y, a.z); l.distance = a.d; l.intensity = a.i * this.k[n] * power; } else l.intensity = 0;
    }
  }
  snap(x: number, y: number, z: number, power: number) { for (let n = 0; n < 3; n++) this.update(1, x, y, z, power); }
}
