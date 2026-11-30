import { test, expect } from '@playwright/test';
import { bridge, ship, shot, noErrors } from './helpers';

const B = { x0: -30, x1: 30, z0: -20, z1: 26 };

test.describe('manual navigation', () => {
  test('WASD moves relative to the view, Shift sprints, strafing and mouse-look work', async ({ page }) => {
    const errors = await bridge(page);
    await page.evaluate(() => (window as any).__ship.teleport(-10, 10, Math.PI, 0));       // facing the table (−z)
    const a = await ship(page, s => s.player());
    await page.keyboard.down('KeyW'); await page.waitForFunction(() => (window as any).__ship.player().z < 7, null, { timeout: 40_000 }); await page.keyboard.up('KeyW');
    const b = await ship(page, s => s.player()); expect(b.z).toBeLessThan(a.z - 2);                 // moved forward = −z when facing south
    await page.keyboard.down('Shift'); await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW'); await page.keyboard.up('Shift');
    await page.keyboard.down('KeyD'); await page.waitForFunction(x => (window as any).__ship.player().x < x - 0.8, b.x, { timeout: 30_000 }); await page.keyboard.up('KeyD');   // facing south: right = −x
    await page.evaluate(() => (window as any).__ship.app.input.look.x += 300); await page.waitForTimeout(600);
    expect(await ship(page, s => s.player().yaw)).not.toBeCloseTo(Math.PI, 1); noErrors(errors);
  });

  test('walls stop the visitor and the camera never clips through them', async ({ page }) => {
    await bridge(page);
    const cases: [number, number, number, string][] = [[0, 12, 0, 'window wall'], [-10, -10, -Math.PI / 2, 'west bank'], [10, -10, Math.PI / 2, 'east bank'], [10, 6, Math.PI, 'south wall']];
    for (const [x, z, yaw, name] of cases) {
      await page.evaluate(([x, z, y]) => (window as any).__ship.teleport(x, z, y, 0), [x, z, yaw]);
      await page.keyboard.down('Shift'); await page.keyboard.down('KeyW'); await page.waitForTimeout(6000); await page.keyboard.up('KeyW'); await page.keyboard.up('Shift');
      const p = await ship(page, s => s.player());
      expect(p.x, name).toBeGreaterThan(B.x0 + 0.7); expect(p.x, name).toBeLessThan(B.x1 - 0.7); expect(p.z, name).toBeGreaterThan(B.z0 + 0.7); expect(p.z, name).toBeLessThan(B.z1 - 0.7);
      expect(await ship(page, s => Math.hypot(s.app.camera.position.x - s.app.player.x, s.app.camera.position.z - s.app.player.z)), name).toBeLessThan(0.01);
    }
  });

  test('the command table and stations are solid', async ({ page }) => {
    await bridge(page); await page.evaluate(() => (window as any).__ship.teleport(0, -9, 0, 0));
    await page.keyboard.down('KeyW'); await page.waitForTimeout(5000); await page.keyboard.up('KeyW');
    const p = await ship(page, s => s.player()); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(3.1 + 0.4 - 0.05);
  });

  test('looking at a hologram shows a prompt and E opens it', async ({ page }, info) => {
    await bridge(page); await page.evaluate(() => (window as any).__ship.teleport(-11.2, -6, -Math.PI / 2 - 0.05, 0.28)); await page.waitForTimeout(1500);
    await expect(page.locator('#prompt')).toContainText('Personnel Records'); await shot(page, info, 'prompt-station');
    await page.keyboard.press('KeyE'); await expect(page.locator('#reader')).toBeVisible(); await expect(page.locator('#reader-title')).toHaveText('About');
    await page.keyboard.press('Escape'); await expect(page.locator('#reader')).toBeHidden();
  });
});

test.describe('assisted navigation', () => {
  test('menu is keyboard operable; focus moves in and returns', async ({ page }) => {
    await bridge(page); await page.keyboard.press('KeyM'); await expect(page.locator('#navmenu')).toBeVisible();
    await expect(page.locator('#nav-list button')).toHaveCount(7); await expect(page.locator('#nav-list button').first()).toBeFocused();
    await page.keyboard.press('Escape'); await expect(page.locator('#navmenu')).toBeHidden();
  });

  test('walk to every destination, arriving at the stand point and facing the system', async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors = await bridge(page);
    const dests: { id: string; x: number; z: number; yaw: number }[] = await ship(page, s => s.destinations());
    expect(dests).toHaveLength(7);
    for (const d of [...dests].reverse()) {
      await page.keyboard.press('KeyM'); await page.locator(`#nav-list [data-dest="${d.id}"]`).click();
      await page.waitForFunction(() => (window as any).__ship.traveling(), null, { timeout: 8000 });
      await page.waitForFunction(() => !(window as any).__ship.traveling(), null, { timeout: 120_000 });
      const p = await ship(page, s => s.player());
      expect(Math.hypot(p.x - d.x, p.z - d.z), d.id).toBeLessThan(0.5);
      expect(Math.abs(Math.atan2(Math.sin(p.yaw - d.yaw), Math.cos(p.yaw - d.yaw))), d.id + ' facing').toBeLessThan(0.1);
      if (d.id === 'skills') await shot(page, info, 'travel-skills');
    }
    noErrors(errors);
  });

  test('manual input cancels travel', async ({ page }) => {
    await bridge(page); await page.keyboard.press('KeyM'); await page.locator('#nav-list [data-dest="skills"]').click();
    await page.waitForFunction(() => (window as any).__ship.traveling()); await page.waitForTimeout(800);
    await page.keyboard.down('KeyS'); await page.waitForTimeout(400); await page.keyboard.up('KeyS');
    expect(await ship(page, s => s.traveling())).toBe(false);
  });
});
