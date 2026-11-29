#!/usr/bin/env node
/**
 * Measures load time, frame time, draw calls, triangles and memory on the BUILT bundle, per quality tier and per location.
 *   CHROMIUM_PATH=/path/to/chrome node scripts/benchmark.mjs [--gpu]   (serve the repo root on :8124 first)
 * Without --gpu the browser is forced onto the SwiftShader CPU rasteriser, which is what containers/CI have.
 * Those frame rates are NOT representative of real GPUs; draw calls / triangles / memory / load time are renderer-independent.
 */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, statSync, readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const gpu = process.argv.includes('--gpu');
const base = process.env.BASE || 'http://localhost:8124';
const args = ['--no-sandbox', '--ignore-gpu-blocklist', ...(gpu ? ['--enable-gpu-rasterization'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args });
const version = browser.version();

const spots = [
  { id: 'command-chamber', x: 0, z: -8, yaw: 0, pitch: 0.05 },
  { id: 'window-wall', x: 0, z: 14, yaw: 0, pitch: 0 },
  { id: 'entry-corridor', x: 0, z: -40, yaw: 0, pitch: 0 },
  { id: 'records-annex', x: 17, z: -35, yaw: 0, pitch: 0.1 },
  { id: 'engineering-bay', x: 68, z: 10, yaw: Math.PI / 2, pitch: 0 },
  { id: 'hangar-bay', x: -92, z: 10, yaw: Math.PI / 2, pitch: 0 },
];
const out = { generated: new Date().toISOString(), browser: version, renderer: null, software: !gpu, viewport: '1280x720', tiers: {} };

async function measure(page, ms) {
  await page.evaluate(() => window.__ship.clearFrames());
  await page.waitForTimeout(ms);
  return page.evaluate(() => window.__ship.stats());
}

for (const tier of ['low', 'medium', 'high']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const t0 = Date.now(); const res = { loadMs: 0, bytes: 0 };
  let bytes = 0; page.on('response', async r => { try { const h = r.headers(); bytes += Number(h['content-length'] || 0); } catch { /* */ } });
  await page.goto(`${base}/ship/index.html?quality=${tier}`);
  await page.waitForFunction(() => !document.getElementById('btn-enter').disabled, null, { timeout: 120000 });
  res.loadMs = Date.now() - t0; res.bytes = bytes;
  res.timing = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), responseEnd: Math.round(n.responseEnd) }; });
  await page.evaluate(() => document.getElementById('btn-skip').click()); await page.waitForFunction(() => window.__ship.state === 'play', null, { timeout: 180000 });
  await page.evaluate(() => window.__ship.whenLoaded()); await page.waitForTimeout(3000);
  res.heapAfterLoadMB = (await page.evaluate(() => window.__ship.stats())).heapMB;
  res.spots = {};
  for (const s of spots) {
    await page.evaluate(s => window.__ship.teleport(s.x, s.z, s.yaw, s.pitch), s);
    await page.waitForTimeout(500);
    const st = await measure(page, 5000); out.renderer = st.gpu; res.spots[s.id] = pick(st);
  }
  // exterior (cinematic) view
  await page.evaluate(() => { const a = window.__ship.app; a.state = 'intro'; a.director.running = false; });
  for (const [label, t] of [['intro-reveal', 3], ['intro-flyover', 14], ['intro-approach', 21]]) {
    await page.evaluate(t => window.__ship.seekIntro(t), t); await page.waitForTimeout(400);
    res.spots[label] = pick(await measure(page, 4000));
  }
  const keep = await page.evaluate(() => window.__ship.stats()); res.finalTexturesGeometries = { textures: keep.textures, geometries: keep.geometries };
  out.tiers[tier] = res; await ctx.close();
  console.log(tier, 'done');
}
function pick(s) { return { fps: +s.fpsAvg.toFixed(1), msAvg: +s.msAvg.toFixed(1), msP95: +s.msP95.toFixed(1), msMax: +s.msMax.toFixed(1), calls: s.calls, trianglesK: +(s.triangles / 1000).toFixed(1), geometries: s.geometries, textures: s.textures, heapMB: +s.heapMB.toFixed(1), frames: s.frames }; }

// bundle sizes (transfer-relevant)
const dist = join(import.meta.dirname, '..', '..', 'ship', 'assets');
out.bundle = readdirSync(dist).map(f => { const b = readFileSync(join(dist, f)); return { file: f, bytes: b.length, gzip: gzipSync(b).length }; });
mkdirSync('docs/benchmarks', { recursive: true });
const name = `docs/benchmarks/benchmark-${gpu ? 'gpu' : 'software'}.json`;
writeFileSync(name, JSON.stringify(out, null, 2)); console.log('wrote', name);
await browser.close();
