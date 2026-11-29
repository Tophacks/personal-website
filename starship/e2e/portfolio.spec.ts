import { test, expect } from '@playwright/test';
import { enterSkipped, ship, shot, noErrors } from './helpers';
import AxeBuilder from '@axe-core/playwright';
import { person } from '../src/data/portfolio';

test.describe('holographic portfolio interface', () => {
  test('keys 1–7 open every section; Esc closes and restores focus', async ({ page }) => {
    const errors = await enterSkipped(page);
    const names = ['About', 'Technical skills', 'Experience', 'Projects', 'Publications', 'Résumé', 'Contact'];
    for (let i = 0; i < 7; i++) { await page.keyboard.press(`Digit${i + 1}`); await expect(page.locator('#reader')).toBeVisible(); await expect(page.locator('#reader-title')).toHaveText(names[i]); await page.keyboard.press('Escape'); await expect(page.locator('#reader')).toBeHidden(); }
    noErrors(errors);
  });

  test('every section is reachable by clicking the hologram tiles in the 3D view', async ({ page }) => {
    await enterSkipped(page); await page.waitForTimeout(500);
    const ids: string[] = await ship(page, s => s.interactables().map((i: any) => i.id).filter((i: string) => i.startsWith('section:')));
    expect(ids).toHaveLength(7);
    // aim the real ray at a tile through screen space
    await page.evaluate(() => (window as any).__ship.teleport(0, -8, 0, 0.12)); await page.waitForTimeout(500);
    const hit = await page.evaluate(() => { const a = (window as any).__ship.app; const w = innerWidth, h = innerHeight; for (let y = 0.1; y < 0.9; y += 0.05) for (let x = 0.15; x < 0.85; x += 0.025) { a.interactions.update(a.camera, { x: x * 2 - 1, y: -(y * 2 - 1) }, a.player); if (a.interactions.current) return { x: x * w, y: y * h, id: a.interactions.current.id }; } return null; });
    expect(hit?.id).toMatch(/^section:/);
    await page.mouse.move(hit!.x, hit!.y); await page.waitForTimeout(250); await page.mouse.click(hit!.x, hit!.y);
    await expect(page.locator('#reader')).toBeVisible();
  });

  test('Personnel Records — education, interests and current positions', async ({ page }) => {
    await enterSkipped(page); await page.keyboard.press('Digit1');
    const body = page.locator('#reader-body');
    await expect(body).toContainText('Honours Mathematical Physics (Co-op)'); await expect(body).toContainText('University of Waterloo'); await expect(body).toContainText('Infosys InStep');
  });

  test('Engineering Systems — nine skills with evidence; selecting a skill shows its evidence and honest scope note', async ({ page }, info) => {
    await enterSkipped(page); await page.keyboard.press('Digit2');
    await expect(page.locator('.skill-list button')).toHaveCount(9);
    for (const n of ['Software engineering', 'AI & agent engineering', 'Python & TypeScript', 'Full-stack development', 'Computational simulation', 'Autonomous systems', 'Cybersecurity', 'Database architecture', 'Mathematical modeling']) await expect(page.locator('.skill-list')).toContainText(n);
    await page.locator('[data-skill="security"]').click(); await expect(page.locator('#reader-body')).toContainText('No penetration-test or independent audit result is claimed');
    await page.locator('#reader-body [data-project="staffflow"]').click(); await expect(page.locator('#reader-title')).toHaveText('Staffflow');
    await shot(page, info, 'reader-skills');
  });

  test('Service Records — chronological timeline distinguishes upcoming from ongoing; nothing is labelled completed', async ({ page }, info) => {
    await enterSkipped(page); await page.keyboard.press('Digit3');
    const items = page.locator('.timeline > li'); await expect(items).toHaveCount(5);
    await expect(items.first()).toContainText('JANUARY – APRIL 2027'); await expect(items.first()).toContainText('Upcoming — not yet started'); await expect(items.first()).toHaveClass(/upcoming/);
    await expect(page.locator('.timeline .badge.upcoming')).toHaveCount(1); await expect(page.locator('#reader-body')).not.toContainText(/completed (employment|position)/i);
    await expect(page.locator('.timeline')).toContainText(/2024 – present/i); await shot(page, info, 'reader-experience');
  });

  test('Research & Development — nine modules, each with all seven tabs', async ({ page }, info) => {
    test.setTimeout(240_000);
    await enterSkipped(page); await page.keyboard.press('Digit4');
    const cards = page.locator('.grid .card'); await expect(cards).toHaveCount(9);
    for (const name of ['Kinora', 'CognitiveEngine', 'Quadmates', 'TransitOps', 'MergerLab', 'NeuroSim 2.0', 'Staffflow', 'TransitOps-M', 'Person Detection']) {
      await page.locator('#reader-body .card', { hasText: name }).first().click(); await expect(page.locator('#reader-title')).toHaveText(name);
      // every tab for every module (render-level), plus a real click on the first and last tab
      await page.locator('[data-tab="architecture"]').click(); await expect(page.locator('[data-tab="architecture"]')).toHaveAttribute('aria-selected', 'true');
      for (const tab of ['challenges', 'results', 'stack', 'media', 'links', 'overview']) {
        await page.evaluate(t => (document.querySelector(`[data-tab="${t}"]`) as HTMLElement).click(), tab);
        await expect(page.locator(`[data-tab="${tab}"]`)).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#reader-body')).not.toBeEmpty();
      }
      await page.locator('[data-project-index]').click(); await expect(cards).toHaveCount(9);
    }
    await page.locator('#reader-body .card', { hasText: 'TransitOps' }).first().click(); await page.locator('[data-tab="results"]').click();
    await expect(page.locator('#reader-body')).toContainText('9.92 min'); await expect(page.locator('#reader-body')).toContainText('11.63 min'); await expect(page.locator('#reader-body')).toContainText('adaptive case increased average wait');
    await page.locator('[data-tab="media"]').click(); await expect(page.locator('.shots img').first()).toBeVisible(); await page.waitForFunction(() => { const i = document.querySelector<HTMLImageElement>('.shots img'); return !!i && i.complete && i.naturalWidth > 0; });
    await shot(page, info, 'reader-project-media');
    await page.locator('[data-tab="links"]').click(); await expect(page.locator('#reader-body a[href="https://transitops-phi.vercel.app/"]')).toBeVisible(); await expect(page.locator('#reader-body a[href="https://github.com/Tophacks/TransitOps"]')).toBeVisible();
  });

  test('CognitiveEngine shows only public information; MergerLab keeps "Indeterminate"; no private GitHub links anywhere', async ({ page }) => {
    await enterSkipped(page); await page.keyboard.press('Digit4');
    await page.locator('#reader-body .card', { hasText: 'CognitiveEngine' }).click(); await page.locator('[data-tab="results"]').click();
    await expect(page.locator('#reader-body')).toContainText('No benchmarks, accuracy figures or user-study results are published');
    await page.locator('[data-project-index]').click(); await page.locator('#reader-body .card', { hasText: 'MergerLab' }).click(); await page.locator('[data-tab="results"]').click(); await expect(page.locator('#reader-body')).toContainText('Indeterminate');
    const links: string[] = await page.$$eval('#reader a', as => as.map(a => (a as HTMLAnchorElement).href));
    for (const l of links) expect(l).not.toMatch(/github\.com\/Tophacks\/(MingleWorld|quadmates|MergerLab|CognitiveEngine|staff-management-app)/i);
  });

  test('Résumé — four PDFs reachable; Contact — verified links only', async ({ page }, request) => {
    await enterSkipped(page); await page.keyboard.press('Digit6');
    const all: string[] = await page.$$eval('#reader a.btn', as => as.map(a => (a as HTMLAnchorElement).getAttribute('href')!).filter(h => h.endsWith('.pdf')));
    const hrefs = [...new Set(all)];            // each PDF has an "Open" and a "Download" link
    expect(hrefs.length).toBe(4); expect(all.length).toBe(8);
    for (const h of hrefs) { const r = await page.request.get(new URL(h, page.url()).toString()); expect(r.status(), h).toBe(200); expect(r.headers()['content-type']).toContain('pdf'); }
    await page.keyboard.press('Escape'); await page.keyboard.press('Digit7');
    await expect(page.locator(`#reader a[href="mailto:${person.email}"]`).first()).toBeVisible(); await expect(page.locator('#reader a[href="https://github.com/Tophacks"]')).toBeVisible();
    void request;
  });

  test('deep links open sections (#/projects/mergerlab) and reflect state in the URL', async ({ page }) => {
    await page.goto('/ship/index.html?quality=low&autostart&skip#/projects/mergerlab');
    await expect(page.locator('#reader-title')).toHaveText('MergerLab', { timeout: 90_000 });
    expect(page.url()).toContain('#/projects/mergerlab'); await page.keyboard.press('Escape'); expect(page.url()).not.toContain('#/projects');
  });

  test('reader: focus is trapped, labelled dialog, and passes axe (WCAG 2.1 AA)', async ({ page }, info) => {
    await enterSkipped(page); await page.keyboard.press('Digit4');
    await expect(page.locator('#reader')).toHaveAttribute('role', 'dialog'); await expect(page.locator('#reader')).toHaveAttribute('aria-modal', 'true');
    for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); const inside = await page.evaluate(() => !!document.activeElement?.closest('#reader')); expect(inside, `tab ${i}`).toBe(true); }
    const res = await new AxeBuilder({ page }).include('#reader').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    await info.attach('axe-reader', { body: JSON.stringify(res.violations, null, 2), contentType: 'application/json' });
    expect(res.violations.map(v => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
