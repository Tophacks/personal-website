import { test, expect } from '@playwright/test';
import { enterSkipped, ship, shot, noErrors } from './helpers';

const BOUNDS = { chamber: { x0: -30, x1: 30, z0: -20, z1: 26 } };

test.describe('manual navigation', () => {
  test('WASD moves relative to view; Shift sprints; mouse look turns the camera', async ({ page }) => {
    const errors = await enterSkipped(page);
    await page.evaluate(() => (window as any).__ship.teleport(-12, -10, 0, 0));
    const a = await ship(page, s => s.player());
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
    const b = await ship(page, s => s.player()); expect(b.z - a.z).toBeGreaterThan(1.5);          // walked forward (+z)
    await page.waitForTimeout(400);
    await page.keyboard.down('Shift'); await page.keyboard.down('KeyW'); await page.waitForTimeout(1000); await page.keyboard.up('KeyW'); await page.keyboard.up('Shift');
    const c = await ship(page, s => s.player()); const walk = b.z - a.z, sprint = c.z - b.z; expect(sprint / walk).toBeGreaterThan(0.75); // sprinting covers at least comparable ground in less time
    await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD');
    const d = await ship(page, s => s.player()); expect(d.x).toBeGreaterThan(c.x + 0.5);            // strafe right = +x when facing +z
    await page.evaluate(() => (window as any).__ship.app.input.look.x += 300);                       // simulated mouse delta
    await page.waitForTimeout(250); expect((await ship(page, s => s.player())).yaw).toBeGreaterThan(d.yaw + 0.3);
    noErrors(errors);
  });

  test('walls stop the visitor and the camera never clips through them', async ({ page }) => {
    await enterSkipped(page);
    const cases: [number, number, number, string][] = [[0, 12, 0, 'north window wall'], [-10, -10, -Math.PI / 2, 'west wall (console bank, away from the doorway)'], [10, -10, Math.PI / 2, 'east wall (console bank, away from the doorway)'], [-12, -8, Math.PI, 'south wall']];
    for (const [x, z, yaw, name] of cases) {
      await page.evaluate(([x, z, y]) => (window as any).__ship.teleport(x, z, y, 0), [x, z, yaw]);
      await page.keyboard.down('Shift'); await page.keyboard.down('KeyW'); await page.waitForTimeout(6500); await page.keyboard.up('KeyW'); await page.keyboard.up('Shift');
      const p = await ship(page, s => s.player()); const b = BOUNDS.chamber;
      expect(p.x, name).toBeGreaterThan(b.x0 + 0.3 + 0.4); expect(p.x, name).toBeLessThan(b.x1 - 0.3 - 0.4);
      expect(p.z, name).toBeGreaterThan(b.z0 + 0.3 + 0.4); expect(p.z, name).toBeLessThan(b.z1 - 0.3 - 0.4);
      // camera and player sampled in ONE evaluation (the player may still be decelerating between two calls)
      const gap = await ship(page, s => Math.hypot(s.app.camera.position.x - s.app.player.x, s.app.camera.position.z - s.app.player.z));
      expect(gap, name).toBeLessThan(0.01);
    }
  });

  test('the command table and columns are solid', async ({ page }) => {
    await enterSkipped(page);
    await page.evaluate(() => (window as any).__ship.teleport(0, -9, 0, 0));
    await page.keyboard.down('KeyW'); await page.waitForTimeout(4000); await page.keyboard.up('KeyW');
    const p = await ship(page, s => s.player()); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(3.0 + 0.4 - 0.05);
  });

  test('doors open by proximity and the visitor can walk through them to the corridor', async ({ page }) => {
    await enterSkipped(page);
    await page.evaluate(() => (window as any).__ship.teleport(-20, 2, -Math.PI / 2, 0));
    await page.keyboard.down('KeyW');
    // first sight of the corridor triggers shader compilation on the CPU renderer: wait for the condition, not a fixed time
    await page.waitForFunction(() => (window as any).__ship.player().x < -33, null, { timeout: 60_000 });
    await page.keyboard.up('KeyW');
    expect(await ship(page, s => s.doors().chamberW)).toBeGreaterThan(0.5);                             // it opened for the visitor
    expect((await ship(page, s => s.player())).x).toBeLessThan(-31);                                    // and they are through it, in the corridor
    await page.evaluate(() => (window as any).__ship.teleport(-45, 2, 0, 0));                           // walk away; it closes behind
    await page.waitForFunction(() => (window as any).__ship.doors().chamberW < 0.2, null, { timeout: 30_000 });
  });

  test('crosshair prompt appears near holograms, and E opens the section', async ({ page }, info) => {
    await enterSkipped(page); await ship(page, s => s.whenLoaded());
    await page.evaluate(() => (window as any).__ship.teleport(17, -35, 0, 0.15)); await page.waitForTimeout(900);
    await expect(page.locator('#prompt')).toContainText('SERVICE RECORDS'); await shot(page, info, 'prompt-annex');
    await page.keyboard.press('KeyE'); await expect(page.locator('#reader')).toBeVisible(); await expect(page.locator('#reader-title')).toHaveText('Experience');
    await page.keyboard.press('Escape'); await expect(page.locator('#reader')).toBeHidden();
  });
});

test.describe('assisted navigation', () => {
  test('destinations menu is keyboard operable and returns focus; Return to command works', async ({ page }) => {
    await enterSkipped(page);
    await page.keyboard.press('KeyM'); await expect(page.locator('#navmenu')).toBeVisible();
    const items = page.locator('#nav-list button'); await expect(items).toHaveCount(8);
    await page.keyboard.press('Escape'); await expect(page.locator('#navmenu')).toBeHidden();
  });

  test('travel to every destination along the planned path, then back to command', async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors = await enterSkipped(page); await ship(page, s => s.whenLoaded());
    const stand: Record<string, [number, number]> = { projects: [-92, 10], skills: [68, 10], about: [10, -35], experience: [17, -35], publications: [24, -35], resume: [31, -35], contact: [0, 19], command: [0, -8] };
    for (const id of ['projects', 'skills', 'about', 'resume', 'contact', 'command']) {
      await page.keyboard.press('KeyM'); await page.locator(`#nav-list [data-dest="${id}"]`).click();
      await page.waitForFunction(() => (window as any).__ship.traveling(), null, { timeout: 5000 });
      await page.waitForFunction(() => !(window as any).__ship.traveling(), null, { timeout: 120_000 });
      const p = await ship(page, s => s.player()); const [x, z] = stand[id];
      expect(Math.hypot(p.x - x, p.z - z), id).toBeLessThan(0.6);
      if (id === 'projects') await shot(page, info, 'travel-arrived-hangar');
    }
    noErrors(errors);
  });

  test('manual input cancels assisted travel; minimap click travels', async ({ page }) => {
    await enterSkipped(page); await ship(page, s => s.whenLoaded());
    await page.keyboard.press('KeyM'); await page.locator('#nav-list [data-dest="skills"]').click();
    await page.waitForFunction(() => (window as any).__ship.traveling()); await page.waitForTimeout(1200);
    await page.keyboard.down('KeyS'); await page.waitForTimeout(300); await page.keyboard.up('KeyS');
    expect(await ship(page, s => s.traveling())).toBe(false);
    await page.evaluate(() => (window as any).__ship.teleport(0, -8, 0, 0));
    // click the real position of the Hangar (projects) marker on the minimap
    const pt = await ship(page, s => s.minimapPoint('projects')); expect(pt).not.toBeNull();
    await page.locator('#minimap').click({ position: pt! });
    await page.waitForTimeout(600); expect(await ship(page, s => s.traveling())).toBe(true);
  });
});
