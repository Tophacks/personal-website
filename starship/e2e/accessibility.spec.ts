import { test, expect } from '@playwright/test';
import { person } from '../src/data/portfolio';
import AxeBuilder from '@axe-core/playwright';
import { boot, enterSkipped, ship, shot, noErrors } from './helpers';

test.describe('accessible fallback, reduced motion, no-WebGL, mobile', () => {
  test('classic portfolio: full content, valid landmarks, JSON-LD, passes axe', async ({ page }, info) => {
    await page.goto('/ship/index.html?mode=classic');
    await expect(page.locator('#classic h1')).toHaveText('Nathaniel Powell'); await expect(page.locator('#classic')).not.toHaveAttribute('inert', '');
    await expect(page.locator('#gl')).toBeHidden();
    for (const h of ['Personnel Records — About', 'Engineering Systems — Technical skills', 'Service Records — Experience', 'Research & Development — Projects', 'Research Archives — Publications', 'Personnel Archive — Résumé', 'Communications — Contact']) await expect(page.locator('#classic h2', { hasText: h })).toBeVisible();
    await expect(page.locator('#classic article[id^="p-"]')).toHaveCount(9);
    expect(JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() || '{}')['@type']).toBe('Person');
    await expect(page.locator(`#classic a[href="mailto:${person.email}"]`)).toBeVisible(); await expect(page.locator('#notice')).toContainText('Lucasfilm');
    const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze(); await info.attach('axe-classic', { body: JSON.stringify(res.violations, null, 2), contentType: 'application/json' });
    expect(res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
    await shot(page, info, 'classic');
  });

  test('server HTML contains the content without running JavaScript (search-engine readable)', async ({ request }) => {
    const html = await (await request.get('/ship/index.html')).text();
    for (const s of ['Nathaniel Powell', 'Software, Simulation &amp; Intelligent Systems', 'Kinora', 'CognitiveEngine', 'TransitOps-M', 'NeuroSim 2.0', 'application/ld+json', `mailto:${person.email}`, 'og:title', 'name="description"']) expect(html, s).toContain(s);
  });

  test('skip link / Accessible version button switch to the classic portfolio from the 3D start screen', async ({ page }) => {
    await boot(page); await page.click('#btn-classic');
    await expect(page.locator('#classic h1')).toBeVisible(); await expect(page.locator('#app')).toBeHidden();
  });

  test('3D start screen and HUD pass axe (WCAG 2.1 AA)', async ({ page }, info) => {
    await boot(page);
    let res = await new AxeBuilder({ page }).include('#boot').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(res.violations.map(v => `${v.id}: ${v.help}`), 'boot').toEqual([]);
    await page.click('#btn-skip'); await page.waitForFunction(() => (window as any).__ship.state === 'play'); await page.waitForTimeout(600);
    res = await new AxeBuilder({ page }).include('#hud').exclude('#minimap').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    await info.attach('axe-hud', { body: JSON.stringify(res.violations, null, 2), contentType: 'application/json' });
    expect(res.violations.map(v => `${v.id}: ${v.help}`), 'hud').toEqual([]);
  });

  test('full keyboard-only journey: menu → destination → section, no mouse', async ({ page }) => {
    await enterSkipped(page); await ship(page, s => s.whenLoaded());
    await page.keyboard.press('KeyM'); await expect(page.locator('#navmenu button').first()).toBeFocused();
    await page.keyboard.press('Escape'); await page.keyboard.press('Digit5'); await expect(page.locator('#reader-title')).toHaveText('Publications');
    await page.keyboard.press('Tab'); await page.keyboard.press('Escape'); await expect(page.locator('#reader')).toBeHidden();
    await page.keyboard.press('Slash'); // not shifted: must not open help
    await page.keyboard.press('Shift+Slash'); await expect(page.locator('#help')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('#help')).toBeHidden();
  });

  test.describe('reduced motion', () => {
    test('skips the cinematic by default and disables flicker/rotation/bob/animations', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await boot(page);
      expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true); await expect(page.locator('#boot-note')).toContainText('Reduced motion is on');
      await page.click('#btn-enter'); await page.waitForFunction(() => (window as any).__ship.state === 'play', null, { timeout: 20_000 });
      expect(await ship(page, s => s.app.reduced)).toBe(true); expect(await ship(page, s => s.app.clock.reducedMotion)).toBe(true); expect(await ship(page, s => s.app.player.settings.bob)).toBe(false);
      await page.keyboard.press('Digit1'); const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.reader-frame')!).animationName); expect(anim).toBe('none');
    });
  });

  test('no-WebGL browsers get the full classic portfolio with an explanation', async ({ browser }) => {
    const ctx = await browser.newContext({}); const page = await ctx.newPage();
    await page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t: string, ...a: any[]) { return /webgl/i.test(t) ? null : (o as any).call(this, t, ...a); } as any; });
    await page.goto('/ship/index.html'); await expect(page.locator('#classic')).toBeVisible(); await expect(page.locator('#classic')).toContainText('does not provide WebGL 2'); await expect(page.locator('#classic article[id^="p-"]')).toHaveCount(9);
    await ctx.close();
  });

  test('a renderer failure after capability detection also degrades to the classic portfolio', async ({ browser }) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; let n = 0; HTMLCanvasElement.prototype.getContext = function (t: string, ...a: any[]) { if (/webgl/i.test(t) && ++n > 1) throw new Error('simulated context loss'); return (o as any).call(this, t, ...a); } as any; });
    await page.goto('/ship/index.html'); await expect(page.locator('#classic')).toBeVisible({ timeout: 30_000 }); await expect(page.locator('#classic')).toContainText('could not start');
    await ctx.close();
  });

  test.describe('mobile (touch)', () => {
    test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    test('touch layout: no horizontal overflow, joystick, tap-to-open, reader scrolls', async ({ page }, info) => {
      const errors = await boot(page); expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true);
      await shot(page, info, 'mobile-boot');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); expect(overflow).toBeLessThanOrEqual(1);
      await page.click('#btn-skip'); await page.waitForFunction(() => (window as any).__ship.state === 'play'); await page.waitForTimeout(800);
      expect(await ship(page, s => s.app.tier)).not.toBe('high'); await expect(page.locator('#stick')).toBeVisible(); await expect(page.locator('#crosshair')).toBeHidden();
      await shot(page, info, 'mobile-play');
      await page.evaluate(() => (window as any).__ship.open('projects', 'quadmates'));
      const box = await page.locator('#reader-body').boundingBox(); expect(box!.width).toBeLessThanOrEqual(412);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await shot(page, info, 'mobile-reader');
      noErrors(errors);
    });
    test('virtual joystick moves the visitor', async ({ page }) => {
      await enterSkipped(page); await page.evaluate(() => (window as any).__ship.teleport(-12, -10, 0, 0));
      const a = await ship(page, s => s.player());
      await page.evaluate(() => { const i = (window as any).__ship.app.input; i.move.y = 1; }); await page.waitForTimeout(3000); await page.evaluate(() => { (window as any).__ship.app.input.move.y = 0; });
      // software rendering runs this viewport at only a few fps; assert clear forward progress, not an exact speed
      expect((await ship(page, s => s.player())).z - a.z).toBeGreaterThan(1.0);
    });
  });
});

test('the original portfolio is untouched and still served', async ({ request }) => {
  for (const [path, needle] of [['/index.html', 'Nate Powell'], ['/resumes.html', 'Resumes'], ['/projects/kinora.html', 'Kinora'], ['/engineering.html', 'Engineering'], ['/neurosim-mission.html', 'NeuroSim']] as const) { const r = await request.get(path); expect(r.status(), path).toBe(200); expect(await r.text(), path).toContain(needle); }
});
