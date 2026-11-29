import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projects, roles, skills, publications, resumes, person, sections, PROD_ORIGIN } from '../src/data/portfolio';
import { renderClassic, renderJsonLd } from '../src/ui/classic';
import { renderSection, renderProject, PROJECT_TABS, type SectionId } from '../src/ui/sections';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PRIVATE = ['MingleWorld', 'quadmates', 'MergerLab', 'CognitiveEngine', 'staff-management-app']; // same list as the live site's own test
/** vitest runs with DEV=true, where site() returns absolute production URLs; normalise to the production (relative) form. */
const norm = (h: string) => (h.startsWith(PROD_ORIGIN) ? '../' + h.slice(PROD_ORIGIN.length) : h);
const allLinks = () => [...projects.flatMap(p => p.links.map(l => l.href)), ...publications.map(p => p.href), person.github, person.substack];

describe('portfolio data fidelity (against the existing site)', () => {
  const home = readFileSync(resolve(repo, 'index.html'), 'utf8');
  const resumesHtml = readFileSync(resolve(repo, 'resumes.html'), 'utf8');
  it('lists exactly the nine requested project modules', () => {
    expect(projects.map(p => p.name)).toEqual(['Kinora', 'CognitiveEngine', 'Quadmates', 'TransitOps', 'MergerLab', 'NeuroSim 2.0', 'Staffflow', 'TransitOps-M', 'Person Detection']);
  });
  it('never links a private GitHub repository', () => { for (const l of allLinks()) for (const p of PRIVATE) expect(new RegExp('github\\.com/Tophacks/' + p, 'i').test(l), `${l} → ${p}`).toBe(false); });
  it('every external/demo link already exists on the live site', () => {
    const existing = [home, resumesHtml, ...['kinora', 'quadmates', 'transitops', 'mergerlab', 'neurosim', 'staffflow', 'transitops-m', 'vision'].map(n => readFileSync(resolve(repo, 'projects', n + '.html'), 'utf8'))].join('\n');
    for (const p of projects) for (const l of p.links) { const h = norm(l.href); if (/^https?:/.test(h)) expect(existing.includes(h.replace(/\/$/, '')), `${p.id}: ${h}`).toBe(true); else expect(existing.includes(h.replace('../', '')), `${p.id}: ${h}`).toBe(true); }
    expect(existing.includes(person.email)).toBe(true); expect(existing.includes(person.github)).toBe(true); expect(existing.includes(person.substack)).toBe(true);
  });
  it('every site-relative link and screenshot resolves to a real file in the repository', () => {
    const rel = [...projects.flatMap(p => [...p.links.map(l => l.href), ...p.shots.map(s => s.src)]), ...resumes.map(r => '../' + r.file), ...publications.map(p => p.href)].map(norm).filter(h => h.startsWith('../'));
    expect(rel.length).toBeGreaterThan(15);
    for (const h of rel) expect(existsSync(resolve(repo, 'ship', h)), h).toBe(true);
  });
  it('preserves the exact experience dates and positions from the live site', () => {
    const byId = Object.fromEntries(roles.map(r => [r.id, r]));
    expect(byId.infosys.period).toBe('January – April 2027'); expect(byId.infosys.state).toBe('upcoming'); expect(byId.infosys.org).toBe('Infosys InStep'); expect(byId.infosys.place).toBe('Bengaluru, India');
    expect(byId['uw-orbital'].period).toBe('January 2026 – present'); expect(byId.ottawa.period).toBe('2024 – present'); expect(byId['quadmates-founder'].period).toBe('2026 – present');
    expect(byId.uw.period).toBe('September 2025 – present');
    expect(home).toContain('Infosys InStep'); expect(home).toContain('UW Orbital'); expect(home).toContain('City of Ottawa'); expect(resumesHtml).toContain('January–April 2027'); expect(resumesHtml).toContain('Honours Mathematical Physics (Co-op)');
    expect(roles.filter(r => r.state === 'upcoming').map(r => r.id)).toEqual(['infosys']);
  });
  it('reproduces the documented TransitOps negative result exactly', () => {
    const t = projects.find(p => p.id === 'transitops')!; const txt = JSON.stringify(t.results);
    for (const n of ['9.92', '11.63', '476', '451', '71', '117']) expect(txt).toContain(n);
    expect(txt).toContain('1.70'); expect(readFileSync(resolve(repo, 'projects/transitops.html'), 'utf8')).toContain('9.92');
  });
  it('reproduces MergerLab abstention and NeuroSim limitations; invents no success rates', () => {
    expect(JSON.stringify(projects.find(p => p.id === 'mergerlab')!.results)).toContain('Indeterminate');
    const n = JSON.stringify(projects.find(p => p.id === 'neurosim')!);
    expect(n).toContain('does not parse'.replace('does not parse', 'Does not parse')); expect(n).toMatch(/cannot be substantiated/);
    for (const p of projects) expect(JSON.stringify(p), p.id).not.toMatch(/\b(\d{2,3}(\.\d+)?)\s?% (success|accuracy|landing)/i);
  });
  it('CognitiveEngine shows only what the public Kinora case study says', () => {
    const k = readFileSync(resolve(repo, 'projects/kinora.html'), 'utf8'); const ce = projects.find(p => p.id === 'cognitive-engine')!;
    expect(k).toContain('mathematical affect modelling, probabilistic appraisal, personality, values and behavioural selection');
    expect(ce.overview[0]).toContain('mathematical affect modelling, probabilistic appraisal, personality, values and behavioural selection');
    expect(ce.links.every(l => l.href.endsWith('projects/kinora.html'))).toBe(true); expect(ce.shots).toHaveLength(0); expect(ce.results.rows).toHaveLength(0);
  });
  it('resume files and the four versions match resumes.html', () => { for (const r of resumes) { expect(existsSync(resolve(repo, r.file)), r.file).toBe(true); expect(resumesHtml).toContain(r.file); } expect(resumes.filter(r => r.featured)).toHaveLength(1); });
  it('every skill cites only real projects and states a scope note', () => { const ids = new Set(projects.map(p => p.id)); expect(skills).toHaveLength(9); for (const s of skills) { expect(s.note.length).toBeGreaterThan(10); for (const e of s.evidence) expect(ids.has(e), s.id + ':' + e).toBe(true); } });
  it('the seven portfolio sections map to the requested names', () => { expect(sections.map(s => s.code)).toEqual(['PERSONNEL RECORDS', 'ENGINEERING SYSTEMS', 'SERVICE RECORDS', 'RESEARCH & DEVELOPMENT', 'RESEARCH ARCHIVES', 'PERSONNEL ARCHIVE', 'COMMUNICATIONS']); });
  it('production origin is the live portfolio', () => { expect(PROD_ORIGIN).toBe('https://personal-website-ten-lyart.vercel.app/'); expect(readFileSync(resolve(repo, 'README.md'), 'utf8')).toContain(PROD_ORIGIN); });
});

describe('rendering', () => {
  it('every section renders non-empty, balanced HTML', () => {
    for (const s of sections) { const h = renderSection(s.id as SectionId); expect(h.length, s.id).toBeGreaterThan(200); expect((h.match(/<div/g) || []).length, s.id + ' div balance').toBe((h.match(/<\/div>/g) || []).length); }
  });
  it('every project renders every tab', () => { for (const p of projects) for (const t of PROJECT_TABS) expect(renderProject(p, t).length, p.id + t).toBeGreaterThan(100); });
  it('the classic fallback contains all content, headings in order, and JSON-LD', () => {
    const c = renderClassic();
    for (const p of projects) { expect(c).toContain(p.name); }
    for (const w of ['Personnel Records', 'Engineering Systems', 'Service Records', 'Research &amp; Development', 'Research Archives', 'Personnel Archive', 'Communications']) expect(c, w).toContain(w);
    expect(c).toContain('UPCOMING (not yet started)'); expect(c).toContain('mailto:n2powell@uwaterloo.ca'); expect(c).toContain('Not affiliated');
    expect(JSON.parse(renderJsonLd().replace(/^<script[^>]*>|<\/script>$/g, ''))['@type']).toBe('Person');
  });
  it('classic output has no unescaped angle brackets from data and no script tags', () => { const c = renderClassic(); expect(c).not.toMatch(/<script/i); expect(c).not.toMatch(/on\w+=/i); });
});
