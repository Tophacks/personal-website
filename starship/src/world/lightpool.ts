import * as THREE from 'three';
import { lightAnchors } from './layout';

/** The bridge is a single room, so its lights are static point lights at authored anchors (fixed count: no shader recompiles). */
export class LightPool {
  lights: THREE.PointLight[] = [];
  constructor(scene: THREE.Scene) {
    for (const a of lightAnchors) { const l = new THREE.PointLight(0xd5e6ff, a.i, a.d, 2); l.position.set(a.x, a.y, a.z); l.castShadow = false; scene.add(l); this.lights.push(l); }
  }
  setPower(p: number) { this.lights.forEach((l, i) => { l.intensity = lightAnchors[i].i * p; }); }
}
