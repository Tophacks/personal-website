import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { bridge, ship, shot, noErrors } from './helpers';
import { person } from '../src/data/portfolio';

test.describe('portfolio inside the bridge', () => {
  test('keys 1–7 open every section; Esc closes it', async ({ page }) => {
    const errors = await bridge(page);
    const names = ['About', 'Technical skills', 'Experience', 'Projects', 'Publications', 'Résumé', 'Contact'];
    for (let i = 0; i < 7; i++) { await page.keyboard.press(`Digit${i + 1}`); await expect(page.locator('#reader')).toBeVisible(); await expect(page.locator('#reader-title')).toHaveText(names[i]); await page.keyboard.press('Escape'); await expect(page.locator('#reader')).toBeHidden(); }
    noErrors(errors);
  });

  test('a project hologram around the table opens its module when clicked (real ray)', async ({ page }) => {
    await bridge(page); await page.evaluate(() => (window as any).__ship.teleport(0, 12, Math.PI, 0.12)); await page.waitForTimeout(800);
    const hit = await page.evaluate(() => { const a = (window as any).__ship.app, w = innerWidth, h = innerHeight; for (let y = 0.1; y < 0.9; y += 0.04) for (let x = 0.15; x < 0.85; x += 0.02) { a.interactions.update(a.camera, { x: x * 2 - 1, y: -(y * 2 - 1) }, a.player); if (a.interactions.current?.id.startsWith('project:')) return { x: x * w, y: y * h, id: a.interactions.current.id }; } return null; });
    expect(hit?.id).toMatch(/^project:/);
    await page.mouse.move(hit!.x, hit!.y); await page.waitForTimeout(300); await page.mouse.click(hit!.x, hit!.y);
    await expect(page.locator('#reader')).toBeVisible(); await expect(page.locator('#reader-title')).not.toHaveText('Projects');
  });

  test('skills: nine systems with evidence; each opens its honest scope note', async ({ page }, info) => {
    await bridge(page); await page.keyboard.press('Digit2');
    await expect(page.locator('.skill-list button')).toHaveCount(9);
    await page.locator('[data-skill="security"]').click(); await expect(page.locator('#reader-body')).toContainText('No penetration-test or independent audit result is claimed');
    await page.locator('#reader-body [data-project="staffflow"]').click(); await expect(page.locator('#reader-title')).toHaveText('Staffflow'); await shot(page, info, 'reader-project');
  });

  test('experience: upcoming vs ongoing, exact dates, nothing labelled completed', async ({ page }) => {
    await bridge(page); await page.keyboard.press('Digit3');
    const items = page.locator('.timeline > li'); await expect(items).toHaveCount(5);
    await expect(items.first()).toContainText('JANUARY – APRIL 2027'); await expect(items.first()).toContainText('Upcoming — not yet started'); await expect(page.locator('.timeline .badge.upcoming')).toHaveCount(1);
    await expect(page.locator('.timeline')).toContainText(/2024 – present/i); await expect(page.locator('#reader-body')).not.toContainText(/completed (employment|position)/i);
  });

  test('projects: nine modules, every tab; TransitOps keeps its negative result; CognitiveEngine shows only public text', async ({ page }, info) => {
    test.setTimeout(240_000);
    await bridge(page); await page.keyboard.press('Digit4');
    const cards = page.locator('.grid .card'); await expect(cards).toHaveCount(9);
    for (const name of ['Kinora', 'CognitiveEngine', 'Quadmates', 'TransitOps', 'MergerLab', 'NeuroSim 2.0', 'Staffflow', 'TransitOps-M', 'Person Detection']) {
      await page.locator('#reader-body .card', { hasText: name }).first().click(); await expect(page.locator('#reader-title')).toHaveText(name);
      for (const tab of ['architecture', 'challenges', 'results', 'stack', 'media', 'links', 'overview']) { await page.evaluate(t => (document.querySelector(`[data-tab="${t}"]`) as HTMLElement).click(), tab); await expect(page.locator(`[data-tab="${tab}"]`)).toHaveAttribute('aria-selected', 'true'); }
      await page.locator('[data-project-index]').click(); await expect(cards).toHaveCount(9);
    }
    await page.locator('#reader-body .card', { hasText: 'TransitOps' }).first().click(); await page.evaluate(() => (document.querySelector('[data-tab="results"]') as HTMLElement).click());
    await expect(page.locator('#reader-body')).toContainText('9.92 min'); await expect(page.locator('#reader-body')).toContainText('adaptive case increased average wait');
    await page.locator('[data-project-index]').click(); await page.locator('#reader-body .card', { hasText: 'CognitiveEngine' }).click(); await page.evaluate(() => (document.querySelector('[data-tab="results"]') as HTMLElement).click());
    await expect(page.locator('#reader-body')).toContainText('No benchmarks, accuracy figures or user-study results are published'); await shot(page, info, 'reader-results');
    const links: string[] = await page.$$eval('#reader a', as => as.map(a => (a as HTMLAnchorElement).href));
    for (const l of links) expect(l).not.toMatch(/github\.com\/Tophacks\/(MingleWorld|quadmates|MergerLab|CognitiveEngine|staff-management-app)/i);
  });

  test('résumé: four PDFs served; contact: verified links only', async ({ page }) => {
    await bridge(page); await page.keyboard.press('Digit6');
    const all: string[] = await page.$$eval('#reader a.btn', as => as.map(a => (a as HTMLAnchorElement).getAttribute('href')!).filter(h => h.endsWith('.pdf')));
    const hrefs = [...new Set(all)]; expect(hrefs.length).toBe(4);
    for (const h of hrefs) { const r = await page.request.get(new URL(h, page.url()).toString()); expect(r.status(), h).toBe(200); expect(r.headers()['content-type']).toContain('pdf'); }
    await page.keyboard.press('Escape'); await page.keyboard.press('Digit7');
    await expect(page.locator(`#reader a[href="mailto:${person.email}"]`).first()).toBeVisible(); await expect(page.locator('#reader a[href="https://github.com/Tophacks"]')).toBeVisible();
  });

  test('deep links open sections and close cleanly', async ({ page }) => {
    await page.goto('/ship/index.html?quality=low&skip#/projects/mergerlab');
    await expect(page.locator('#reader-title')).toHaveText('MergerLab', { timeout: 120_000 }); expect(page.url()).toContain('#/projects/mergerlab');
    await page.keyboard.press('Escape'); expect(page.url()).not.toContain('#/projects');
  });

  test('reader is a labelled, focus-trapped dialog that passes axe (WCAG 2.1 AA)', async ({ page }, info) => {
    await bridge(page); await page.keyboard.press('Digit4');
    await expect(page.locator('#reader')).toHaveAttribute('aria-modal', 'true');
    for (let i = 0; i < 30; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement?.closest('#reader')), `tab ${i}`).toBe(true); }
    const res = await new AxeBuilder({ page }).include('#reader').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    await info.attach('axe-reader', { body: JSON.stringify(res.violations, null, 2), contentType: 'application/json' });
    expect(res.violations.map(v => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
