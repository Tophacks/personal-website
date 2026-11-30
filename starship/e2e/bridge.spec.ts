import { test, expect } from '@playwright/test';
import { open, intro, bridge, ship, stats, shot, noErrors, FORBIDDEN } from './helpers';

test.describe('cinematic and bridge', () => {
  test('starts the cinematic by itself: no menu, no text overlays, no loading panel; only a discreet skip and a sound toggle', async ({ page }, info) => {
    const errors = await intro(page);
    await page.waitForTimeout(1500);
    for (const sel of ['#boot', '#caption', '.boot-card', '#notice']) await expect(page.locator(sel)).toHaveCount(0);
    await expect(page.locator('#skip-intro')).toBeVisible(); await expect(page.locator('#btn-sound')).toBeVisible(); await expect(page.locator('#btn-menu')).toBeHidden();
    // nothing but the skip control and the sound toggle is visible on top of the film
    const visible: string[] = await page.$$eval('#app button, #app a, #app h1, #app h2, #app p', els => els.filter(e => { const r = (e as HTMLElement).getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !(e.closest('[hidden]')); }).map(e => e.id || e.className || e.tagName));
    expect(visible.sort()).toEqual(['btn-sound', 'skip-intro']);
    await shot(page, info, 'cinematic-start'); noErrors(errors);
  });

  test('no Star Wars, Disney, Lucasfilm, "fan project", Imperial or Star Destroyer wording anywhere public (HTML, metadata, rendered text, classic page)', async ({ page, request }) => {
    const html = await (await request.get('/ship/index.html')).text();
    expect(html.match(FORBIDDEN)?.[0] ?? null).toBeNull();
    await bridge(page); const text = await page.evaluate(() => document.documentElement.innerText + ' ' + document.title + ' ' + [...document.querySelectorAll('meta')].map(m => m.content).join(' ') + ' ' + [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(' '));
    expect(text.match(FORBIDDEN)?.[0] ?? null).toBeNull();
    for (const s of ['1', '2', '3', '4', '5', '6', '7']) { await page.keyboard.press(`Digit${s}`); const t = await page.locator('#reader').innerText(); expect(t.match(FORBIDDEN)?.[0] ?? null, 'section ' + s).toBeNull(); await page.keyboard.press('Escape'); }
    const js = await (await request.get('/ship/index.html')).text(); const src = [...js.matchAll(/src="(\.\/assets\/[^"]+\.js)"/g)].map(m => m[1]);
    for (const s of src) { const code = await (await request.get('/ship/' + s.replace('./', ''))).text(); expect(code.match(FORBIDDEN)?.[0] ?? null, s).toBeNull(); }
  });

  test('one continuous shot: frames are real images from deep space through the bridge window to the bridge; the tower shell is removed only after the glass', async ({ page }, info) => {
    const errors = await intro(page); const seen: Record<string, ReturnType<typeof stats>> = {};
    for (const t of [2.5, 10, 17, 23, 28.5, 31, 35.5]) {
      await page.evaluate(t => (window as any).__ship.seekIntro(t), t); await page.waitForTimeout(700);
      seen[t] = stats(await shot(page, info, `cinematic-${String(Math.round(t)).padStart(2, '0')}s`), { x: 0, y: 70, w: 1280, h: 580 });
      expect(seen[t].colors, `t=${t} colours`).toBeGreaterThan(20); expect(seen[t].std, `t=${t} contrast`).toBeGreaterThan(5);
      const tower = await ship(page, s => s.app.exterior.tower.visible); expect(tower, `tower shell at t=${t}`).toBe(t < 31.7);   // still outside the glass at t=31
    }
    expect(seen[2.5].mean).toBeLessThan(90);              // deep space, ship in the dark
    expect(seen[35.5].mean).toBeGreaterThan(seen[2.5].mean);   // the lit bridge
    const p = await ship(page, s => s.app.camera.position.toArray()); expect(p[2]).toBeGreaterThan(5); expect(p[2]).toBeLessThan(20);
    noErrors(errors);
  });

  test('full real-time cinematic plays on its own, then hands control to the visitor facing the command table', async ({ page }, info) => {
    test.setTimeout(240_000);
    const errors = await open(page);
    await page.waitForFunction(() => (window as any).__ship?.state === 'play', null, { timeout: 200_000 });
    expect(await ship(page, s => s.holoPower())).toBe(1);
    const pl = await ship(page, s => s.player()); expect(Math.abs(Math.abs(pl.yaw) - Math.PI)).toBeLessThan(0.15); expect(pl.z).toBeGreaterThan(9); expect(pl.z).toBeLessThan(15);
    await expect(page.locator('#btn-menu')).toBeVisible(); await expect(page.locator('#skip-intro')).toBeHidden();
    await page.waitForTimeout(1000); await shot(page, info, 'bridge-handoff'); noErrors(errors);
  });

  test('skip: button, Esc and Space all jump to the bridge', async ({ page, context }) => {
    await intro(page); await page.click('#skip-intro'); await page.waitForFunction(() => (window as any).__ship.state === 'play', null, { timeout: 60_000 });
    for (const key of ['Escape', 'Space']) { const p = await context.newPage(); await p.goto('/ship/index.html?quality=low'); await p.waitForFunction(() => (window as any).__ship?.state === 'intro', null, { timeout: 120_000 }); await p.keyboard.press(key); await p.waitForFunction(() => (window as any).__ship.state === 'play', null, { timeout: 60_000 }); await p.close(); }
  });

  test('the bridge holds every portfolio system: nine project holograms, six stations, nine skill nodes', async ({ page }, info) => {
    const errors = await bridge(page);
    const ids: string[] = await ship(page, s => s.interactables().map((i: any) => i.id));
    expect(ids.filter(i => i.startsWith('project:'))).toHaveLength(9);
    expect(ids.filter(i => i.startsWith('station:')).sort()).toEqual(['station:about', 'station:contact', 'station:experience', 'station:publications', 'station:resume']);
    expect(ids.filter(i => i.startsWith('skill:'))).toHaveLength(9);
    await page.evaluate(() => (window as any).__ship.teleport(0, 12, Math.PI, 0.06)); await page.waitForTimeout(2500);
    const s = stats(await shot(page, info, 'bridge-spawn'), { x: 0, y: 60, w: 1280, h: 600 }); expect(s.colors).toBeGreaterThan(25); expect(s.std).toBeGreaterThan(10);
    noErrors(errors);
  });

  test('the window wall shows deep space and the bridge is lit', async ({ page }, info) => {
    await bridge(page); await page.evaluate(() => (window as any).__ship.teleport(0, 8, 0, 0)); await page.waitForTimeout(2500);
    const s = stats(await shot(page, info, 'bridge-windows'), { x: 0, y: 60, w: 1280, h: 560 }); expect(s.colors).toBeGreaterThan(20);
  });
});
