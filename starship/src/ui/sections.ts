import { person, projects, roles, skills, publications, researchInterests, resumes, sections, site, type Project } from '../data/portfolio';
import { esc, a } from './html';

/** HTML renderers for each portfolio section. Output is trusted: all dynamic text is escaped and comes from data/portfolio.ts. */

const statusBadge = (p: Project) => `<span class="badge ${p.status}">${esc(p.statusText.split('·')[0].trim())}</span>`;
const chips = (items: string[]) => `<ul class="chips">${items.map(i => `<li class="chip">${esc(i)}</li>`).join('')}</ul>`;

export function renderAbout(): string {
  const upcoming = roles.filter(r => r.kind !== 'education');
  return `
  <p class="lead">${esc(person.intro[0])}</p>
  <p>${esc(person.intro[1])}</p>
  <h3>Education</h3>
  <div class="card"><span class="badge ongoing">In progress</span><h4>${esc(roles.find(r => r.kind === 'education')!.title)}</h4><p>${esc(person.org)} · September 2025 – present</p></div>
  <h3>Engineering interests</h3>${chips(person.interests)}
  <h3>Currently</h3>
  <ul>${upcoming.map(r => `<li><strong>${esc(r.org)}</strong> — ${esc(r.title)} <span class="muted">(${esc(r.period)}${r.state === 'upcoming' ? ', upcoming' : ''})</span></li>`).join('')}</ul>
  <p class="muted">${esc(person.outside)}</p>
  <div class="links">${a(person.substack, 'Read my article on social intelligence', 'btn')}<button class="btn" data-open="experience">View service records</button><button class="btn" data-open="projects">Open R&amp;D modules</button></div>`;
}

export function renderSkills(selected?: string): string {
  const sel = skills.find(s => s.id === selected) ?? skills[0];
  const ev = sel.evidence.map(id => projects.find(p => p.id === id)!).filter(Boolean);
  const matrix = `<table class="matrix"><caption class="sr-only">Which projects provide documented evidence for each skill</caption><thead><tr><th scope="col"><span class="sr-only">Skill</span></th>${projects.map(p => `<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${skills.map(s => `<tr class="${s.id === sel.id ? 'sel' : ''}"><th scope="row">${esc(s.name)}</th>${projects.map(p => `<td class="${s.evidence.includes(p.id) ? 'on' : ''}" aria-label="${s.evidence.includes(p.id) ? 'evidence' : 'none'}">${s.evidence.includes(p.id) ? '●' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return `
  <div class="callout info">This is an <strong>evidence graph</strong>, not a proficiency chart. Each link is a skill that an existing case study actually demonstrates. No scores are invented. The same graph floats above the projector in the Engineering Bay.</div>
  <div class="skill-layout">
    <div class="skill-list" role="group" aria-label="Skills">${skills.map(s => `<button class="btn" data-skill="${s.id}" aria-pressed="${s.id === sel.id}">${esc(s.name)}</button>`).join('')}</div>
    <div>
      <h3>${esc(sel.name)}</h3><p class="lead">${esc(sel.blurb)}</p>
      <h3>Evidence</h3>${ev.length ? `<ul class="chips">${ev.map(p => `<li><button class="chip" data-project="${p.id}">${esc(p.name)}</button></li>`).join('')}</ul>` : '<p class="muted">None documented.</p>'}
      <div class="callout">${esc(sel.note)}</div>
    </div>
  </div>
  <h3>Evidence matrix</h3>${matrix}`;
}

export function renderExperience(): string {
  return `
  <p class="muted">Newest and upcoming first. <span class="badge upcoming">Upcoming</span> positions have not started; <span class="badge ongoing">Ongoing</span> positions are current. No role below has finished, so nothing is labelled as completed.</p>
  <ol class="timeline">${roles.map(r => `
    <li class="${r.state === 'upcoming' ? 'upcoming' : r.kind === 'education' ? 'edu' : ''}">
      <div class="when">${esc(r.period.toUpperCase())}</div>
      <h4>${esc(r.title)}</h4><div class="org">${esc(r.org)}${r.place ? ' · ' + esc(r.place) : ''}</div>
      <span class="badge ${r.state}">${r.state === 'upcoming' ? 'Upcoming — not yet started' : 'Ongoing'}</span>
      <p>${esc(r.summary)}</p>
      ${r.points.length ? `<details><summary>Details</summary><ul>${r.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}
    </li>`).join('')}</ol>
  <div class="links">${a(site('resumes.html'), 'Full résumé page', 'btn')}</div>`;
}

export function renderProjectIndex(): string {
  return `<p class="muted">Nine holographic modules. Each keeps documented limitations and negative results.</p>
  <div class="grid">${projects.map(p => `<button class="card" data-project="${p.id}">${statusBadge(p)}<h4>${esc(p.name)}</h4><p>${esc(p.tagline)}</p><p class="muted small">${esc(p.category)}</p></button>`).join('')}</div>`;
}

export const PROJECT_TABS = ['overview', 'architecture', 'challenges', 'results', 'stack', 'media', 'links'] as const;
export type ProjectTab = typeof PROJECT_TABS[number];

export function renderProject(p: Project, tab: ProjectTab = 'overview'): string {
  const tabs = `<div class="links" role="tablist" aria-label="Module sections" style="margin-top:0">${PROJECT_TABS.map(t => `<button class="btn" role="tab" data-tab="${t}" aria-selected="${t === tab}" ${t === tab ? 'aria-current="true"' : ''}>${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`;
  let body = '';
  switch (tab) {
    case 'overview':
      body = `${p.overview.map((t, i) => `<p${i === 0 ? ' class="lead"' : ''}>${esc(t)}</p>`).join('')}
        <dl class="kv"><div><dt>Status</dt><dd>${esc(p.statusText)}</dd></div><div><dt>Category</dt><dd>${esc(p.category)}</dd></div><div><dt>Evidence</dt><dd>${esc(p.evidence)}</dd></div><div><dt>Source</dt><dd>${esc(p.sourceNote)}</dd></div></dl>`; break;
    case 'architecture':
      body = `<ol class="steps">${p.architecture.steps.map(s => `<li><strong>${esc(s.name)}</strong><br>${esc(s.detail)}</li>`).join('')}</ol>${p.architecture.notes.map(n => `<p>${esc(n)}</p>`).join('')}`; break;
    case 'challenges':
      body = `<h3>Engineering challenges</h3><ul>${p.challenges.map(c => `<li>${esc(c)}</li>`).join('')}</ul><h3>Documented limitations</h3><ul>${p.limitations.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`; break;
    case 'results':
      body = `<h3>${esc(p.results.title)}</h3>${p.results.rows.length ? `<dl class="kv">${p.results.rows.map(r => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd></div>`).join('')}</dl>` : '<p class="muted">No measured results are published for this project.</p>'}${p.results.notes.map(n => `<div class="callout">${esc(n)}</div>`).join('')}`; break;
    case 'stack':
      body = `<h3>Technology stack</h3>${chips(p.stack)}`; break;
    case 'media':
      body = p.shots.length ? `<div class="shots">${p.shots.map(s => `<figure><img src="${esc(s.src)}" alt="${esc(s.alt)}" loading="lazy" decoding="async"><figcaption>${esc(s.caption)}</figcaption></figure>`).join('')}</div>` : '<p class="muted">No public screenshots or diagrams exist for this module.</p>'; break;
    case 'links':
      body = `<div class="links">${p.links.map(l => a(l.href, l.label, 'btn')).join('')}</div><p class="muted small">${esc(p.sourceNote)}</p>`; break;
  }
  return `<button class="btn back" data-project-index="1">← All modules</button>
    <div>${statusBadge(p)}<p class="lead" style="margin-top:0">${esc(p.tagline)}</p></div>${tabs}<div>${body}</div>`;
}

export function renderPublications(): string {
  return `<h3>Publications &amp; case studies</h3><div class="grid">${publications.map(p => `<a class="card" href="${esc(p.href)}"${p.external ? ' target="_blank" rel="noopener noreferrer"' : ''}><span class="badge">${esc(p.kind)}</span><h4>${esc(p.title)}</h4><p>${esc(p.summary)}</p></a>`).join('')}</div>
  <h3>Research interests</h3>${chips(researchInterests)}`;
}

export function renderResume(): string {
  return `<p class="lead">Four tailored versions, refreshed November 2026. Each lists Infosys InStep as an <em>upcoming</em> January–April 2027 internship; no completed internship work is claimed.</p>
  <div class="grid">${resumes.map(r => `<div class="card ${r.featured ? 'feature' : ''}">${r.featured ? '<span class="badge">Featured</span>' : ''}<h4>${esc(r.name)}</h4><p>${esc(r.blurb)}</p><div class="links">${a(site(r.file), 'Open PDF', 'btn')}<a class="btn" href="${esc(site(r.file))}" download>Download</a></div></div>`).join('')}</div>
  <div class="links">${a(site('resumes.html'), 'Résumé profiles page', 'btn')}${a('mailto:' + person.email, 'Email ' + person.email, 'btn')}</div>`;
}

export function renderContact(): string {
  return `<p class="lead">Interested in collaboration, software, simulation or a good engineering question? I’m happy to connect.</p>
  <dl class="kv">
    <div><dt>Email</dt><dd>${a('mailto:' + person.email, person.email)} <button class="btn icon" data-copy="${esc(person.email)}">Copy</button></dd></div>
    <div><dt>GitHub</dt><dd>${a(person.github, 'github.com/Tophacks')}</dd></div>
    <div><dt>Writing</dt><dd>${a(person.substack, 'Article on social intelligence (Substack)')}</dd></div>
    <div><dt>Quadmates</dt><dd>${a(person.quadmates, 'quadmates.ca')}</dd></div>
    <div><dt>Location</dt><dd>${esc(person.location)}</dd></div>
  </dl>
  <div class="links">${a(site('index.html'), 'Original portfolio website', 'btn')}${a(site('engineering.html'), 'Engineering notebook', 'btn')}</div>
  <p class="muted small">Only verified links from the existing portfolio are shown.</p>`;
}

export type SectionId = 'about' | 'skills' | 'experience' | 'projects' | 'publications' | 'resume' | 'contact';
export function renderSection(id: SectionId, item?: string, tab?: ProjectTab): string {
  switch (id) {
    case 'about': return renderAbout();
    case 'skills': return renderSkills(item);
    case 'experience': return renderExperience();
    case 'projects': { const p = projects.find(x => x.id === item); return p ? renderProject(p, tab) : renderProjectIndex(); }
    case 'publications': return renderPublications();
    case 'resume': return renderResume();
    case 'contact': return renderContact();
  }
}
export const sectionTitle = (id: string, item?: string) => {
  const s = sections.find(x => x.id === id)!;
  if (id === 'projects' && item) { const p = projects.find(x => x.id === item); if (p) return { code: s.code, title: p.name }; }
  return { code: s.code, title: s.label };
};
