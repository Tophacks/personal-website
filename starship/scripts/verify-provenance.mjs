#!/usr/bin/env node
/**
 * Asset provenance & licensing check. Fails if the shipped bundle contains anything that is not
 * (a) original generated code, or (b) an explicitly allow-listed, licensed dependency/asset.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..'); const ship = resolve(root, '..', 'ship');
let failed = 0; const ok = (c, m) => { console[c ? 'log' : 'error']((c ? '  ✓ ' : '  ✗ ') + m); if (!c) failed++; };
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

console.log('1. Shipped bundle contains only HTML/JS/CSS plus the licensed models in ship/models (original geometry, CC0 textures)');
const files = walk(ship).map(f => f.slice(ship.length + 1));
const isModel = f => /^models\/(ship_(hi|lo)|[a-z0-9_]+)\.glb$/.test(f) || f === 'models/LICENSES.md' || f === 'models/env.hdr';
const bad = files.filter(f => !['.html', '.js', '.css'].includes(extname(f)) && !isModel(f));
const models = files.filter(f => f.endsWith('.glb'));
ok(bad.length === 0, `ship/: ${files.length} files (${models.length} glb)${bad.length ? ' — unexpected: ' + bad.join(', ') : ''}`);
ok(models.length === 0 || (existsSync(join(ship, 'models', 'LICENSES.md')) && /CC0/.test(readFileSync(join(ship, 'models', 'LICENSES.md'), 'utf8'))), 'models/LICENSES.md documents CC0 sources');

console.log('2. No binary assets or 3D/audio files in the source tree');
const srcFiles = walk(join(root, 'src')); const forbidden = srcFiles.filter(f => /\.(png|jpe?g|webp|gif|glb|gltf|obj|fbx|mp3|wav|ogg|m4a|ktx2|hdr|exr|woff2?|ttf)$/i.test(f));
ok(forbidden.length === 0, `src/: ${srcFiles.length} files, ${forbidden.length} binary assets`);

console.log('3. No third-party network origins in code (all assets are generated locally)');
const code = srcFiles.filter(f => /\.(ts|css)$/.test(f)).map(f => [f, readFileSync(f, 'utf8')]);
const allowedHosts = new Set(['github.com', 'n23224.substack.com', 'quadmates.ca', 'transitops-phi.vercel.app', 'staff-management-app-da8r.vercel.app', 'personal-website-ten-lyart.vercel.app', 'schema.org', 'www.w3.org']);
const hosts = new Set(); for (const [f, t] of code) for (const m of t.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(m[1].toLowerCase());
const unknown = [...hosts].filter(h => !allowedHosts.has(h)); ok(unknown.length === 0, `hosts referenced: ${[...hosts].join(', ')}${unknown.length ? ' — NOT ALLOWED: ' + unknown.join(', ') : ''}`);

console.log('4. Fonts are reused from the existing site (SIL OFL) and exist');
const fonts = ['space-grotesk-latin-500-normal.woff2', 'space-grotesk-latin-700-normal.woff2', 'ibm-plex-mono-latin-500-normal.woff2', 'dm-sans-latin-400-normal.woff2', 'dm-sans-latin-500-normal.woff2'];
for (const f of fonts) ok(existsSync(resolve(root, '..', 'assets', 'fonts', f)), f);

console.log('5. Production dependency licences');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')); const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const allowed = /^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|0BSD)$/;
for (const name of Object.keys(pkg.dependencies || {})) { const p = JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')); ok(allowed.test(p.license), `${name}@${p.version} — ${p.license}`); }
const devLic = {}; for (const [k, v] of Object.entries(lock.packages)) if (k && v.dev) { let l = 'not-installed (optional platform binary)'; try { l = (JSON.parse(readFileSync(join(root, k, 'package.json'), 'utf8')).license) || 'UNKNOWN'; } catch { /* optional dependency for another OS */ } devLic[l] = (devLic[l] || 0) + 1; }
console.log('   dev-only licences (not shipped):', JSON.stringify(devLic));

console.log('6. Bundle does not embed names of commercial game assets');
const bundle = files.filter(f => f.endsWith('.js')).map(f => readFileSync(join(ship, f), 'utf8')).join('\n');
ok(!/\.(gltf|fbx)['"`]/i.test(bundle) && !/(?<!models\/\$\{[a-z]+\})\.glb['"`]/i.test(bundle.replace(/models\/\$\{\w+\}\.glb/g, '')), 'no external model references (only the bundled models/<name>.glb loader)'); ok(!/(Battlefront|Squadrons|Jedi: Fallen Order|Knights of the Old Republic)/i.test(code.map(c => c[1]).join('\n')), 'no commercial-game asset names in source');

console.log(failed ? `\nFAILED: ${failed} check(s)` : '\nAll provenance checks passed.'); process.exit(failed ? 1 : 0);
