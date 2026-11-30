import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { open, bridge, intro, ship, shot, noErrors, stats } from './helpers';
import { person } from '../src/data/portfolio';

test.describe('accessible fallback, reduced motion, no-WebGL', () => {
  test('classic portfolio: full content, JSON-LD, passes axe', async ({ page }, info) => {
    await page.goto('/ship/index.html?mode=classic');
    await expect(page.locator('#classic h1')).toHaveText('Nathaniel Powell'); await expect(page.locator('#classic')).not.toHaveAttribute('inert', ''); await expect(page.locator('#gl')).toBeHidden();
    for (const h of ['Personnel Records — About', 'Engineering Systems — Technical skills', 'Service Records — Experience', 'Research & Development — Projects', 'Research Archives — Publications', 'Personnel Archive — Résumé', 'Communications — Contact']) await expect(page.locator('#classic h2', { hasText: h })).toBeVisible();
    await expect(page.locator('#classic article[id^="p-"]')).toHaveCount(9);
    expect(JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() || '{}')['@type']).toBe('Person');
    await expect(page.locator(`#classic a[href="mailto:${person.email}"]`)).toBeVisible();
    const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze(); await info.attach('axe-classic', { body: JSON.stringify(res.violations, null, 2), contentType: 'application/json' });
    expect(res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]); await shot(page, info, 'classic');
  });

  test('server HTML contains the content and metadata without running JavaScript', async ({ request }) => {
    const html = await (await request.get('/ship/index.html')).text();
    for (const s of ['Nathaniel Powell', 'Software, Simulation &amp; Intelligent Systems', 'Kinora', 'CognitiveEngine', 'TransitOps-M', 'NeuroSim 2.0', 'application/ld+json', `mailto:${person.email}`, 'og:title', 'name="description"']) expect(html, s).toContain(s);
  });

  test('the text-version link and the skip link both reach the classic portfolio', async ({ page }) => {
    await bridge(page); await page.keyboard.press('KeyM'); await page.click('#btn-classic2');
    await expect(page.locator('#classic h1')).toBeVisible(); await expect(page.locator('#app')).toBeHidden();
  });

  test('intro screen, HUD and menu pass axe (WCAG 2.1 AA)', async ({ page }) => {
    await intro(page); await page.waitForTimeout(800);
    let res = await new AxeBuilder({ page }).include('#app').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze(); expect(res.violations.map(v => `${v.id}: ${v.help}`), 'intro').toEqual([]);
    await page.click('#skip-intro'); await page.waitForFunction(() => (window as any).__ship.state === 'play'); await page.waitForTimeout(600); await page.keyboard.press('KeyM');
    res = await new AxeBuilder({ page }).include('#app').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze(); expect(res.violations.map(v => `${v.id}: ${v.help}`), 'menu').toEqual([]);
  });

  test('keyboard-only: menu → section → close, without a mouse', async ({ page }) => {
    await bridge(page); await page.keyboard.press('KeyM'); await expect(page.locator('#nav-list button').first()).toBeFocused();
    await page.keyboard.press('Escape'); await page.keyboard.press('Digit5'); await expect(page.locator('#reader-title')).toHaveText('Publications');
    await page.keyboard.press('Escape'); await expect(page.locator('#reader')).toBeHidden();
    await page.keyboard.press('Shift+Slash'); await expect(page.locator('#help')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('#help')).toBeHidden();
  });

  test('reduced motion: no cinematic, no animation, no flicker/bob', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page);
    await page.waitForFunction(() => (window as any).__ship?.state === 'play', null, { timeout: 120_000 });
    expect(await ship(page, s => s.app.reduced)).toBe(true); expect(await ship(page, s => s.app.clock.reducedMotion)).toBe(true); expect(await ship(page, s => s.app.player.settings.bob)).toBe(false);
    await page.keyboard.press('Digit1'); expect(await page.evaluate(() => getComputedStyle(document.querySelector('.reader-frame')!).animationName)).toBe('none');
  });

  test('no-WebGL and renderer-failure both degrade to the classic portfolio with an explanation', async ({ browser }) => {
    for (const [mode, expected] of [['none', 'does not provide WebGL 2'], ['fail', 'could not start']] as const) {
      const ctx = await browser.newContext(); const page = await ctx.newPage();
      await page.addInitScript(m => { const o = HTMLCanvasElement.prototype.getContext; let n = 0; HTMLCanvasElement.prototype.getContext = function (t: string, ...a: any[]) { if (/webgl/i.test(t)) { if (m === 'none') return null; if (++n > 1) throw new Error('simulated context loss'); } return (o as any).call(this, t, ...a); } as any; }, mode);
      await page.goto('/ship/index.html'); await expect(page.locator('#classic')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#classic')).toContainText(expected); await expect(page.locator('#classic article[id^="p-"]')).toHaveCount(9); await ctx.close();
    }
  });
});

test.describe('mobile portrait (touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test('the cinematic frames the ship in portrait; no horizontal overflow; no stray strip at the top', async ({ page }, info) => {
    const errors = await intro(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.querySelector('.skip-link')!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);   // skip link fully off-screen
    expect(await ship(page, s => s.app.camera.fov)).toBeGreaterThan(36);                                                              // portrait widens the vertical FOV
    for (const t of [3, 14, 27, 35.5]) { await page.evaluate(t => (window as any).__ship.seekIntro(t), t); await page.waitForTimeout(900); const buf = await shot(page, info, `mobile-cinematic-${Math.round(t)}s`); const st = stats(buf, { x: 0, y: 0, w: 780, h: 80 }); expect(st.bright, `top strip at t=${t}`).toBeLessThan(0.9); const all = stats(buf); expect(all.colors).toBeGreaterThan(12); }
    noErrors(errors);
  });

  test('touch controls: joystick moves, tap opens a hologram, controls are minimal', async ({ page }, info) => {
    await bridge(page);
    expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true); await expect(page.locator('#stick')).toBeVisible(); await expect(page.locator('#crosshair')).toBeHidden();
    const visibleControls: string[] = await page.$$eval('#app button, #app a', els => els.filter(e => { const r = (e as HTMLElement).getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[hidden]') && !e.closest('#reader') && !e.closest('.panel'); }).map(e => e.id));
    expect(visibleControls.sort()).toEqual(['btn-menu', 'btn-sound']);
    await page.evaluate(() => (window as any).__ship.teleport(-6, 8, Math.PI, 0)); const a = await ship(page, s => s.player());
    await page.evaluate(() => { (window as any).__ship.app.input.move.y = 1; }); await page.waitForTimeout(3000); await page.evaluate(() => { (window as any).__ship.app.input.move.y = 0; });
    expect(a.z - (await ship(page, s => s.player())).z).toBeGreaterThan(0.8);
    // tap a hologram through the real touch path
    await page.evaluate(() => (window as any).__ship.teleport(-11.2, -6, -Math.PI / 2 - 0.05, 0.28)); await page.waitForTimeout(800);
    const pt = await page.evaluate(() => { const a = (window as any).__ship.app, w = innerWidth, h = innerHeight; for (let y = 0.1; y < 0.9; y += 0.03) for (let x = 0.1; x < 0.9; x += 0.03) { a.interactions.update(a.camera, { x: x * 2 - 1, y: -(y * 2 - 1) }, a.player); if (a.interactions.current) return { x: x * w, y: y * h, id: a.interactions.current.id }; } return null; });
    expect(pt).not.toBeNull(); await page.touchscreen.tap(pt!.x, pt!.y); await expect(page.locator('#reader')).toBeVisible(); await shot(page, info, 'mobile-reader');
  });

  test('reader is a bottom sheet: readable type, no overflow, content respects the safe area', async ({ page }) => {
    await bridge(page); await page.keyboard.press('Digit4'); await page.locator('#reader-body .card', { hasText: 'Quadmates' }).first().click();
    const m = await page.evaluate(() => { const b = document.getElementById('reader-body')!, f = document.querySelector('.reader-frame')!.getBoundingClientRect(); const css = [...document.styleSheets].flatMap(s => [...s.cssRules]).map(r => r.cssText).join(' '); return { fs: parseFloat(getComputedStyle(b).fontSize), over: b.scrollWidth - b.clientWidth, frameW: f.width, bottom: f.bottom, vh: innerHeight, safe: /safe-area-inset-bottom/.test(css) && /safe-area-inset-top/.test(css) && /safe-area-inset-left/.test(css) && /safe-area-inset-right/.test(css), h2: parseFloat(getComputedStyle(document.getElementById('reader-title')!).fontSize), orphan: getComputedStyle(document.querySelector('.reader-body p')!).textWrap }; });
    expect(m.fs).toBeGreaterThanOrEqual(16); expect(m.over).toBeLessThanOrEqual(1); expect(m.frameW).toBeLessThanOrEqual(390); expect(m.bottom).toBeLessThanOrEqual(m.vh + 1); expect(m.safe).toBe(true); expect(m.orphan).toMatch(/pretty|balance/);
    const wide = await page.$$eval('#reader-body *', els => els.filter(e => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1 && getComputedStyle(e).overflowX === 'visible').length); expect(wide).toBe(0);
  });

  test('the menu is a bottom sheet with 48 px rows', async ({ page }) => {
    await bridge(page); await page.click('#btn-menu'); const h = await page.$$eval('#nav-list button', b => b.map(x => x.getBoundingClientRect().height)); expect(Math.min(...h)).toBeGreaterThanOrEqual(46);
    expect((await page.locator('#navmenu').boundingBox())!.width).toBeLessThanOrEqual(390);
  });
});

test('the original portfolio pages are still served', async ({ request }) => {
  for (const [path, needle] of [['/index.html', 'Nate Powell'], ['/resumes.html', 'Resumes'], ['/projects/kinora.html', 'Kinora'], ['/engineering.html', 'Engineering']] as const) { const r = await request.get(path); expect(r.status(), path).toBe(200); expect(await r.text(), path).toContain(needle); }
});
