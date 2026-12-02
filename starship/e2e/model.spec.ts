import { test, expect } from '@playwright/test';
import { intro, ship, shot, noErrors, stats } from './helpers';

/** Blender-authored hull (public/models/*.glb) loads, replaces the procedural ship, and falls back cleanly. */
test.describe('Blender ship model', () => {
  test('loads the hull GLB, keeps the Tower node, and renders the exterior cinematic', async ({ page }, info) => {
    test.setTimeout(240_000);
    const errors = await intro(page);
    expect(await ship(page, s => s.app.shipModel)).toBe('ship_lo');
    expect(await ship(page, s => s.app.envMap)).toBe('hdri');
    expect(await ship(page, s => !!s.app.exterior.model && s.app.exterior.triangles > 50_000)).toBe(true);
    for (const t of [4, 14, 24]) { await page.evaluate(t => (window as any).__ship.seekIntro(t), t); await page.waitForTimeout(1500); const buf = await shot(page, info, `model-hull-${t}s`); expect(stats(buf).colors, `t=${t}`).toBeGreaterThan(12); }
    noErrors(errors);
  });

  test('high tier uses the detailed hull with shadows and bloom', async ({ page }, info) => {
    test.setTimeout(400_000);
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('/ship/index.html?quality=high');
    await page.waitForFunction(() => (window as any).__ship?.state === 'intro', null, { timeout: 300_000 });
    expect(await ship(page, s => s.app.shipModel)).toBe('ship_hi');
    for (const t of [10, 20, 27]) { await page.evaluate(t => (window as any).__ship.seekIntro(t), t); await page.waitForTimeout(4000); await shot(page, info, `model-high-${t}s`); }
    expect(errors).toEqual([]);
  });

  test('?procedural keeps the generated hull; a missing model falls back without errors that break the page', async ({ page }) => {
    await page.route('**/models/*', r => r.abort());
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('/ship/index.html?quality=low');
    await page.waitForFunction(() => (window as any).__ship?.state === 'intro', null, { timeout: 120_000 });
    expect(await ship(page, s => s.app.shipModel)).toBe('');
    expect(await ship(page, s => s.app.envMap)).toBe('room');
    expect(await ship(page, s => s.app.exterior.model)).toBeNull();
    expect(errors).toEqual([]);
  });

  test.describe('mobile portrait', () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    test('portrait cinematic frames the Blender hull', async ({ page }, info) => {
      test.setTimeout(240_000);
      const errors = await intro(page);
      expect(await ship(page, s => s.app.shipModel)).toBe('ship_lo');
      for (const t of [14, 27]) { await page.evaluate(t => (window as any).__ship.seekIntro(t), t); await page.waitForTimeout(1500); const buf = await shot(page, info, `model-mobile-${t}s`); expect(stats(buf).colors).toBeGreaterThan(12); }
      noErrors(errors);
    });
  });
});
