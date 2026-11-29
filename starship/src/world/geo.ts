import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Re-project UVs from world position so one tiling texture stays at a constant
 * physical scale on every face regardless of the face size (triplanar-lite).
 * `scale` is metres per texture repeat.
 */
export function worldUV(geo: THREE.BufferGeometry, scale: number) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u: number, v: number;
    if (ny >= nx && ny >= nz) { u = x; v = z; } else if (nx >= nz) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();

/** Collects transformed geometry per material and merges it into as few draw calls as possible. */
export class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  constructor(private uvScale = 2) {}

  add(mat: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, uvScale = this.uvScale, keepUV = false) {
    const g = geo.clone();
    if (g.index) { const ng = g.toNonIndexed(); g.dispose(); return this.push(mat, ng, x, y, z, rx, ry, rz, uvScale, keepUV); }
    return this.push(mat, g, x, y, z, rx, ry, rz, uvScale, keepUV);
  }
  private push(mat: THREE.Material, g: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number, uvScale: number, keepUV: boolean) {
    _e.order = 'YXZ'; _q.setFromEuler(_e.set(rx, ry, rz)); _p.set(x, y, z);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    if (!keepUV) worldUV(g, uvScale);
    // keep attributes uniform for merging
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    let list = this.parts.get(mat); if (!list) this.parts.set(mat, list = []);
    list.push(g);
  }
  /** box centred at (x,y,z) */
  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, uvScale = this.uvScale) {
    this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0, uvScale);
  }
  /** box from min corner to max corner */
  span(mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, uvScale = this.uvScale) {
    this.box(mat, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, uvScale);
  }
  cyl(mat: THREE.Material, rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 16, uvScale = this.uvScale) {
    this.add(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, 0, 0, 0, uvScale);
  }
  get triangles(): number { let t = 0; for (const l of this.parts.values()) for (const g of l) t += g.attributes.position.count / 3; return t; }

  build(name: string, opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Group {
    const group = new THREE.Group(); group.name = name;
    for (const [mat, list] of this.parts) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      list.forEach(g => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = !!opts.castShadow; mesh.receiveShadow = opts.receiveShadow ?? true;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}
