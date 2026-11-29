import { test, expect } from '@playwright/test';
import { boot, enterSkipped, ship, stats, shot, noErrors } from './helpers';

test.describe('3D experience — boot, rendering and intro', () => {
  test('boots without errors, shows the start screen, discloses fan-project status', async ({ page }, info) => {
    const errors = await boot(page);
    await expect(page.locator('#boot-title')).toHaveText('Nathaniel Powell');
    await expect(page.locator('.boot-card')).toContainText('Unofficial Star Wars-inspired fan project');
    await expect(page.locator('#notice')).toContainText('Not affiliated with, endorsed by or sponsored by Lucasfilm or Disney');
    await expect(page.locator('#opt-sound')).not.toBeChecked();                  // sound is opt-in
    await expect(page.locator('#btn-classic')).toBeVisible();
    await shot(page, info, 'boot'); noErrors(errors);
  });

  test('cinematic frames render real, non-blank, distinct images (space → hull → interior → hologram)', async ({ page }, info) => {
    const errors = await boot(page, '&autostart');
    await page.waitForFunction(() => (window as any).__ship?.state === 'intro');
    const seen: Record<string, ReturnType<typeof stats>> = {};
    for (const t of [3, 9, 17, 27, 37, 41.5]) {
      await page.evaluate(t => { const s = (window as any).__ship; s.app.director.running = false; s.seekIntro(t); }, t);
      await page.waitForTimeout(600);
      seen[t] = stats(await shot(page, info, `intro-${String(Math.round(t)).padStart(2, '0')}s`, false), { x: 0, y: 90, w: 1280, h: 540 });
      expect(seen[t].colors, `t=${t} distinct colours`).toBeGreaterThan(25); expect(seen[t].std, `t=${t} contrast`).toBeGreaterThan(6);
    }
    expect(seen[3].bright).toBeGreaterThan(0.002);               // engine glow is actually emitted
    expect(seen[3].mean).toBeLessThan(120);                        // it is space, not a white screen
    expect(await ship(page, s => s.holoPower())).toBeGreaterThan(0.999);
    noErrors(errors);
  });

  test('full real-time intro plays to the end, opens the blast doors and hands control to the visitor', async ({ page }, info) => {
    test.setTimeout(240_000);
    const errors = await boot(page);
    await page.click('#btn-enter');
    await expect(page.locator('#skip-intro')).toBeVisible();
    await page.waitForFunction(() => (window as any).__ship.introTime() > 8, null, { timeout: 60_000 });
    expect(await ship(page, s => s.doors().blast)).toBe(0);                         // still closed during the flyover
    await page.waitForFunction(() => (window as any).__ship.state === 'play', null, { timeout: 170_000 });
    expect(await ship(page, s => s.doors().blast)).toBeGreaterThan(0.9);          // doors opened by the sequence
    expect(await ship(page, s => s.holoPower())).toBe(1);
    await expect(page.locator('#hud')).toBeVisible(); await expect(page.locator('#skip-intro')).toBeHidden();
    const p = await ship(page, s => s.player()); expect(p.z).toBeGreaterThan(-9); expect(p.z).toBeLessThan(-7);   // hand-off at the command table
    await page.waitForTimeout(800); await shot(page, info, 'after-intro'); noErrors(errors);
  });

  test('skip intro works from the start screen, the button and Esc', async ({ page }) => {
    await enterSkipped(page); expect(await ship(page, s => s.introDone)).toBe(true);
    const p2 = await page.context().newPage(); await p2.goto('/ship/index.html?quality=low&autostart'); await p2.waitForFunction(() => (window as any).__ship?.state === 'intro', null, { timeout: 90_000 });
    await p2.click('#skip-intro'); await p2.waitForFunction(() => (window as any).__ship.state === 'play');
    const p3 = await page.context().newPage(); await p3.goto('/ship/index.html?quality=low&autostart'); await p3.waitForFunction(() => (window as any).__ship?.state === 'intro', null, { timeout: 90_000 });
    await p3.keyboard.press('Escape'); await p3.waitForFunction(() => (window as any).__ship.state === 'play');
  });

  test('command chamber shows the hologram, section ring, crosshair and minimap', async ({ page }, info) => {
    const errors = await enterSkipped(page); await page.waitForTimeout(1200);
    const buf = await shot(page, info, 'command-chamber');
    expect(stats(buf, { x: 340, y: 120, w: 600, h: 400 }).std).toBeGreaterThan(10);
    await expect(page.locator('#location')).toHaveText('Command Chamber');
    const mm = await page.locator('#minimap').boundingBox(); expect(mm!.width).toBeGreaterThan(150);
    const it = await ship(page, s => s.interactables().map((i: any) => i.id)); expect(it.filter((i: string) => i.startsWith('section:'))).toHaveLength(7);
    noErrors(errors);
  });

  test('all decks lazy-load as separate chunks and render', async ({ page }, info) => {
    const errors = await enterSkipped(page); await ship(page, s => s.whenLoaded());
    expect((await ship(page, s => s.loaded())).sort()).toEqual(['annex', 'chamber', 'corrE', 'corrW', 'engineering', 'entry', 'hangar']);
    for (const [n, x, z, yaw] of [['annex', 17, -35, 0], ['engineering', 68, 10, Math.PI / 2], ['hangar', -92, 10, Math.PI / 2]] as const) {
      await page.evaluate(([x, z, y]) => (window as any).__ship.teleport(x, z, y, 0), [x, z, yaw]); await page.waitForTimeout(1000);
      const s = stats(await shot(page, info, `deck-${n}`), { x: 0, y: 60, w: 1280, h: 560 }); expect(s.colors, n).toBeGreaterThan(20); expect(s.std, n).toBeGreaterThan(5);
    }
    noErrors(errors);
  });
});
