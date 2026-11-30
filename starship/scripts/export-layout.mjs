#!/usr/bin/env node
/** Exports the bridge layout (walls, window band, stations, light anchors, camera key-frames) to JSON for the Blender scripts. */
import { build } from 'esbuild';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..'); const dir = mkdtempSync(join(tmpdir(), 'layout-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from '${root}/src/world/layout'; export { INTRO_KEYS, GLASS_T } from '${root}/src/cinematic/path'; export { projects } from '${root}/src/data/portfolio';`);
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'out.mjs'), logLevel: 'silent' });
const m = await import(pathToFileURL(join(dir, 'out.mjs')).href);
const data = { bridge: m.bridge, window: m.WINDOW, walls: m.walls, stations: m.stations.map(s => ({ ...s, yaw: m.stationYaw(s) })), furniture: m.furniture, circles: m.circles, lightAnchors: m.lightAnchors, introKeys: m.INTRO_KEYS, glassT: m.GLASS_T, projects: m.projects.map(p => ({ id: p.id, name: p.name })), hull: { stern: -420, bow: 1180, half: 300 } };
writeFileSync(join(root, 'blender', 'layout.json'), JSON.stringify(data, null, 1)); rmSync(dir, { recursive: true, force: true });
console.log('wrote blender/layout.json');
