#!/usr/bin/env node
/**
 * glTF post-processing: attach the neutral PBR texture sets, then optimise for the web.
 *   node blender/optimize.mjs <in.glb> <out.glb> <textureSize 512|1024> [maxTextures]
 * Output uses EXT_meshopt_compression + KHR_mesh_quantization + EXT_texture_webp (decoded by GLTFLoader + MeshoptDecoder).
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, meshopt, textureCompress, join, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';

const [, , inp, outp, size = '1024'] = process.argv; const here = import.meta.dirname; const tex = resolve(here, 'textures');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp); const root = doc.getRoot(); const cache = new Map();
const image = (file, name, mime = 'image/png') => { if (!cache.has(file)) cache.set(file, doc.createTexture(name).setImage(new Uint8Array(readFileSync(file))).setMimeType(mime)); return cache.get(file); };

const SETS = { hull_light: 'hull', hull_dark: 'hull_dark', wall: 'wall', floor: 'floor', ceiling: 'wall', trim: null };
for (const m of root.listMaterials()) {
  const set = SETS[m.getName()]; if (!set) continue;
  const f = (k) => resolve(tex, `${set}_${size}_${k}.png`); if (!existsSync(f('albedo'))) continue;
  m.setBaseColorTexture(image(f('albedo'), `${set}_albedo`)).setBaseColorFactor([1, 1, 1, 1]);
  const orm = image(f('orm'), `${set}_orm`); m.setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setOcclusionStrength(1).setMetallicFactor(1).setRoughnessFactor(1);
  m.setNormalTexture(image(f('normal'), `${set}_normal`)).setNormalScale(1.0);
}
const before = statSync(inp).size;
await doc.transform(
  dedup(), prune(), weld({ tolerance: 1e-4 }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 84, resize: [+size, +size] }), meshopt({ encoder: MeshoptEncoder, level: 'high' }),
);
await io.write(outp, doc);
const after = statSync(outp).size; const tris = root.listMeshes().flatMap(m => m.listPrimitives()).reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
console.log(`${basename(outp)}: ${(before / 1048576).toFixed(1)} MB → ${(after / 1048576).toFixed(2)} MB · ${Math.round(tris / 1000)}k triangles · ${root.listMaterials().length} materials · ${root.listTextures().length} textures`);
