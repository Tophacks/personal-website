import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Lazy glTF/GLB loading for the Blender-authored models in /models (see blender/ and docs/INTEGRATIONS.md).
 * Files use EXT_meshopt_compression + KHR_mesh_quantization + EXT_texture_webp; every consumer has a procedural fallback.
 */
export const modelUrl = (name: string) => new URL(`models/${name}.glb`, document.baseURI).toString();

let loader: GLTFLoader | null = null;
function get() { if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); } return loader; }

export function loadModel(name: string, onProgress?: (frac: number) => void, timeoutMs = 20000): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`model ${name} timed out`)), timeoutMs);
    get().load(modelUrl(name), g => { clearTimeout(timer); resolve(g); }, e => { if (e.total) onProgress?.(e.loaded / e.total); }, e => { clearTimeout(timer); reject(e instanceof Error ? e : new Error(String(e))); });
  });
}

/** Common post-load pass: shadows, anisotropy, env reflections, no frustum culling of huge merged meshes. */
export function prepare(root: THREE.Object3D, o: { anisotropy: number; castShadow?: (m: THREE.Mesh) => boolean; envIntensity?: number }) {
  const seen = new Set<THREE.Texture>();
  root.traverse(obj => {
    const m = obj as THREE.Mesh; if (!m.isMesh) return;
    m.castShadow = o.castShadow ? o.castShadow(m) : true; m.receiveShadow = true;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats as THREE.MeshStandardMaterial[]) {
      if (o.envIntensity !== undefined && 'envMapIntensity' in mat) mat.envMapIntensity = o.envIntensity;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const) { const t = mat[k] as THREE.Texture | null; if (t && !seen.has(t)) { seen.add(t); t.anisotropy = o.anisotropy; t.needsUpdate = true; } }
    }
  });
}

/** Count triangles / unique materials for reporting. */
export function stats(root: THREE.Object3D) { let tris = 0; const mats = new Set<THREE.Material>(); root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => mats.add(x)); } }); return { tris, materials: mats.size }; }

/** Small CC0 Poly Haven studio HDRI (public/models/env.hdr) used for physically based reflections. Resolves null on failure. */
export function loadEnvironment(timeoutMs = 10000): Promise<THREE.DataTexture | null> {
  return new Promise(res => {
    const timer = setTimeout(() => res(null), timeoutMs);
    new RGBELoader().load(new URL('models/env.hdr', document.baseURI).toString(), t => { clearTimeout(timer); t.mapping = THREE.EquirectangularReflectionMapping; res(t); }, undefined, () => { clearTimeout(timer); res(null); });
  });
}
