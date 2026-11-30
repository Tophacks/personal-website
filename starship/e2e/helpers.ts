import { expect, type Page, type TestInfo } from '@playwright/test';
import { PNG } from 'pngjs';

export const BASE = '/ship/index.html?quality=low';

/** Open the page and collect errors. `qs` e.g. '&skip' jumps straight to the bridge. */
export async function open(page: Page, qs = '') {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(BASE + qs);
  return errors;
}
export async function intro(page: Page, qs = '') { const e = await open(page, qs); await page.waitForFunction(() => (window as any).__ship?.state === 'intro', null, { timeout: 120_000 }); return e; }
export async function bridge(page: Page, qs = '') {
  const e = await open(page, '&skip&freeze' + qs);   // &freeze: no background redraw under an open reader (keeps CPU-rendered tests responsive)
  await page.waitForFunction(() => (window as any).__ship?.state === 'play', null, { timeout: 120_000 });
  await page.waitForTimeout(1200);
  return e;
}
/** Run `fn(window.__ship)` inside the page (returns its awaited result). */
export const ship = <T>(page: Page, fn: (s: any) => T | Promise<T>): Promise<T> => page.evaluate(`(${fn.toString()})(window.__ship)`) as Promise<T>;

/** Decode a screenshot and compute simple image statistics so tests assert that real pixels were drawn. */
export function stats(buf: Buffer, rect?: { x: number; y: number; w: number; h: number }) {
  const png = PNG.sync.read(buf); const { width, height, data } = png;
  const x0 = rect?.x ?? 0, y0 = rect?.y ?? 0, x1 = Math.min(width, x0 + (rect?.w ?? width)), y1 = Math.min(height, y0 + (rect?.h ?? height));
  let sum = 0, sum2 = 0, n = 0, bright = 0; const buckets = new Set<number>();
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
    const i = (y * width + x) * 4, l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    sum += l; sum2 += l * l; n++; if (l > 200) bright++; buckets.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
  }
  const mean = sum / n; return { mean, std: Math.sqrt(Math.max(0, sum2 / n - mean * mean)), bright: bright / n, colors: buckets.size };
}
export async function shot(page: Page, info: TestInfo, name: string) {
  const buf = await page.screenshot(); await info.attach(name, { body: buf, contentType: 'image/png' });
  if (process.env.SAVE_SHOTS) { const { writeFileSync, mkdirSync } = await import('node:fs'); mkdirSync('docs/screenshots', { recursive: true }); writeFileSync(`docs/screenshots/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 85 })); }
  return buf;
}
export function noErrors(errors: string[]) {
  const real = errors.filter(e => !/GPU stall|GL Driver Message|Failed to load resource.*(fonts|woff)/i.test(e));
  expect(real, real.join('\n')).toEqual([]);
}
export const FORBIDDEN = /star\s*wars|disney|lucasfilm|fan[\s-]*project|imperial|star\s*destroyer|unofficial/i;
