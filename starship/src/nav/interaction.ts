import * as THREE from 'three';
import type { Interactable } from '../world/types';
import { INTERACT_LAYER } from '../world/types';

/** Raycast-based proximity interaction. Targets live on layer 1 so rays ignore decorative geometry. */
export class Interactions {
  private list: Interactable[] = [];
  private map = new Map<THREE.Object3D, Interactable>();
  private ray = new THREE.Raycaster();
  current: Interactable | null = null;
  nearest: Interactable | null = null;
  private scratch = new THREE.Vector3();

  constructor() { this.ray.layers.set(INTERACT_LAYER); this.ray.far = 30; }

  add(items: Interactable[]) { for (const it of items) { this.list.push(it); this.map.set(it.object, it); } }
  all() { return this.list; }

  /** `ndc` null → centre of screen (pointer-lock crosshair). */
  update(camera: THREE.Camera, ndc: { x: number; y: number } | null, player: { x: number; z: number }): Interactable | null {
    this.ray.setFromCamera(new THREE.Vector2(ndc?.x ?? 0, ndc?.y ?? 0), camera);
    const objs = this.list.map(i => i.object);
    const hits = this.ray.intersectObjects(objs, true);
    let found: Interactable | null = null;
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !this.map.has(o)) o = o.parent;
      if (!o) continue;
      const it = this.map.get(o)!;
      if (Math.hypot(h.point.x - player.x, h.point.z - player.z) <= it.reach) { found = it; break; }
    }
    // nearest in reach, in front of the player (keyboard-friendly fallback)
    let best: Interactable | null = null, bd = Infinity;
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    for (const it of this.list) {
      it.object.getWorldPosition(this.scratch);
      const dx = this.scratch.x - player.x, dz = this.scratch.z - player.z, d = Math.hypot(dx, dz);
      if (d > it.reach * 0.85) continue;
      const dot = (dx * fwd.x + dz * fwd.z) / (d * Math.hypot(fwd.x, fwd.z) + 1e-6);
      if (dot < 0.35) continue;
      if (d < bd) { bd = d; best = it; }
    }
    this.nearest = best;
    if (found !== this.current) { this.current?.setHover?.(false); this.current = found; found?.setHover?.(true); }
    return found;
  }
}
