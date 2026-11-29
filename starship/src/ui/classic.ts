import { person, projects, roles, skills, publications, researchInterests, resumes, site, DISCLAIMER } from '../data/portfolio';
import { esc, a } from './html';

/** Server-style rendering of the same data for the crawlable, accessible, no-WebGL portfolio. Runs at build time and in tests. */
export function renderClassic(): string {
  return `
<header>
  <p class="meta">Unofficial Star Wars-inspired fan project — <a href="#" data-return-3d>return to the 3D experience</a></p>
  <h1>${esc(person.name)}</h1>
  <p class="lead">${esc(person.title)} · ${esc(person.org)}</p>
  <nav aria-label="Sections"><ul>
    <li><a href="#c-about">About</a></li><li><a href="#c-skills">Skills</a></li><li><a href="#c-experience">Experience</a></li><li><a href="#c-projects">Projects</a></li><li><a href="#c-publications">Publications</a></li><li><a href="#c-resume">Résumé</a></li><li><a href="#c-contact">Contact</a></li>
  </ul></nav>
</header>
<section aria-labelledby="c-about"><h2 id="c-about">Personnel Records — About</h2>
  ${person.intro.map(t => `<p>${esc(t)}</p>`).join('')}
  <p>${esc(person.outside)}</p>
  <p><strong>Interests:</strong> ${person.interests.map(esc).join(' · ')}</p>
</section>
<section aria-labelledby="c-skills"><h2 id="c-skills">Engineering Systems — Technical skills</h2>
  <p>Evidence-based: each skill lists the projects whose case studies demonstrate it. No proficiency scores are claimed.</p>
  ${skills.map(s => `<h3>${esc(s.name)}</h3><p>${esc(s.blurb)}</p><p class="meta">Evidence: ${s.evidence.map(id => esc(projects.find(p => p.id === id)!.name)).join(', ')}. ${esc(s.note)}</p>`).join('')}
</section>
<section aria-labelledby="c-experience"><h2 id="c-experience">Service Records — Experience</h2>
  ${roles.map(r => `<article><h3>${esc(r.title)} — ${esc(r.org)}</h3><p class="meta">${esc(r.period)}${r.place ? ' · ' + esc(r.place) : ''} · ${r.state === 'upcoming' ? 'UPCOMING (not yet started)' : 'Ongoing'}</p><p>${esc(r.summary)}</p>${r.points.length ? `<ul>${r.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</article>`).join('')}
</section>
<section aria-labelledby="c-projects"><h2 id="c-projects">Research &amp; Development — Projects</h2>
  ${projects.map(p => `<article id="p-${p.id}"><h3>${esc(p.name)}</h3><p class="meta">${esc(p.category)} · ${esc(p.statusText)}</p><p><em>${esc(p.tagline)}</em></p>
    ${p.overview.map(t => `<p>${esc(t)}</p>`).join('')}
    <h4>Architecture</h4><ol>${p.architecture.steps.map(s => `<li><strong>${esc(s.name)}:</strong> ${esc(s.detail)}</li>`).join('')}</ol>${p.architecture.notes.map(n => `<p>${esc(n)}</p>`).join('')}
    <h4>Engineering challenges</h4><ul>${p.challenges.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <h4>${esc(p.results.title)}</h4>${p.results.rows.length ? `<dl>${p.results.rows.map(r => `<dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd>`).join('')}</dl>` : ''}${p.results.notes.map(n => `<p>${esc(n)}</p>`).join('')}
    <h4>Limitations</h4><ul>${p.limitations.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <p class="stack">${p.stack.map(esc).join(' · ')}</p>
    ${p.shots.map(s => `<figure><img src="${esc(s.src)}" alt="${esc(s.alt)}" loading="lazy" width="640"><figcaption class="meta">${esc(s.caption)}</figcaption></figure>`).join('')}
    <p>${p.links.map(l => a(l.href, l.label)).join(' · ')}</p></article>`).join('')}
</section>
<section aria-labelledby="c-publications"><h2 id="c-publications">Research Archives — Publications</h2>
  <ul>${publications.map(p => `<li>${a(p.href, p.title)} — <span class="meta">${esc(p.kind)}.</span> ${esc(p.summary)}</li>`).join('')}</ul>
  <p><strong>Research interests:</strong> ${researchInterests.map(esc).join('; ')}.</p>
</section>
<section aria-labelledby="c-resume"><h2 id="c-resume">Personnel Archive — Résumé</h2>
  <ul>${resumes.map(r => `<li>${a(site(r.file), r.name + ' (PDF)')} — ${esc(r.blurb)}</li>`).join('')}</ul>
</section>
<section aria-labelledby="c-contact"><h2 id="c-contact">Communications — Contact</h2>
  <ul><li>Email: ${a('mailto:' + person.email, person.email)}</li><li>GitHub: ${a(person.github, 'github.com/Tophacks')}</li><li>Article: ${a(person.substack, 'Social intelligence (Substack)')}</li><li>Quadmates: ${a(person.quadmates, 'quadmates.ca')}</li><li>${a(site('index.html'), 'Original portfolio website')}</li></ul>
</section>
<p class="meta">${esc(DISCLAIMER)}</p>`;
}

export function renderJsonLd(): string {
  const ld = { '@context': 'https://schema.org', '@type': 'Person', name: person.name, jobTitle: person.title, affiliation: { '@type': 'CollegeOrUniversity', name: person.org }, email: 'mailto:' + person.email, url: 'https://personal-website-ten-lyart.vercel.app/ship/', sameAs: [person.github, person.substack] };
  return `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}
