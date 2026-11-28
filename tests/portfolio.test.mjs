import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const css = readFileSync(join(root, 'home.css'), 'utf8');

test('homepage opens with the greeting and features Kinora before the range of work', () => {
  assert.match(html, /<h1[^>]*>[\s\S]*Hey,[\s\S]*I’m[\s\S]*Nate Powell\.[\s\S]*<\/h1>/);
  const order = ['id="projects"', 'id="range"'].map(s => html.indexOf(s));
  assert.ok(order[0] > 0 && order[0] < order[1], 'Kinora feature must precede the range section');
  const range = html.slice(html.indexOf('id="range"'), html.indexOf('class="more"'));
  assert.ok(range.indexOf('Quadmates') < range.indexOf('TransitOps') && range.indexOf('TransitOps') < range.indexOf('MergerLab'));
  assert.ok(html.includes('class="strip"'), 'black skills strip');
  assert.ok(html.includes('href="#projects"'), 'clear path to projects');
});

test('every project and its case study stays linked, with existing live links preserved', () => {
  for (const project of ['kinora', 'quadmates', 'transitops', 'mergerlab', 'transitops-m', 'neurosim', 'vision', 'staffflow']) {
    assert.ok(html.includes('projects/' + project + '.html'), project + ' case study must be linked');
    assert.ok(existsSync(join(root, 'projects', project + '.html')), project + ' page exists');
  }
  for (const link of ['https://quadmates.ca', 'https://transitops-phi.vercel.app/', 'https://staff-management-app-da8r.vercel.app/', 'neurosim-mission.html', 'full/transitops-m.html', 'vision-app.html', 'engineering.html', 'resumes.html', 'mailto:n2powell@uwaterloo.ca', 'https://github.com/Tophacks']) {
    assert.ok(html.includes('href="' + link + '"'), 'missing link ' + link);
  }
});

test('private repositories are never linked from the homepage', () => {
  for (const repo of ['MingleWorld', 'quadmates', 'MergerLab', 'CognitiveEngine', 'staff-management-app']) {
    assert.ok(!new RegExp('github\\.com/Tophacks/' + repo, 'i').test(html), repo + ' is private and must not be linked');
  }
});

test('local resources and anchor targets resolve', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id on homepage');
  const targets = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  for (const target of targets) {
    if (target.startsWith('#')) { assert.ok(ids.includes(target.slice(1)), 'unknown anchor: ' + target); continue; }
    if (/^(https?:|mailto:|data:)/.test(target)) continue;
    assert.ok(existsSync(join(root, target.split(/[?#]/)[0])), 'missing relative resource: ' + target);
  }
  for (const m of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(existsSync(join(root, m[1])), 'missing css asset ' + m[1]);
});

test('accessibility and mobile basics are present', () => {
  assert.ok(html.includes('class="skip-link"'));
  assert.ok(css.includes('prefers-reduced-motion'));
  assert.ok(css.includes('@media (max-width:600px)'));
  assert.ok(html.includes('name="viewport"'));
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  for (const img of html.match(/<img\b[^>]*>/g) || []) assert.match(img, /\balt="[^"]+"/);
  const outbound = html.match(/<a\b[^>]*target="_blank"[^>]*>/g) || [];
  assert.ok(outbound.length > 0);
  outbound.forEach(tag => assert.match(tag, /rel="[^"]*noopener noreferrer/));
});
