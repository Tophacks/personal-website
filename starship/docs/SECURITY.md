# Security audit

Scope: the `starship/` sub-project and its build output `ship/`. The existing site was not modified.

| Area | Finding | Evidence |
|---|---|---|
| Injection / XSS | All dynamic text is escaped (`esc`); all `href`/`src` go through `safeUrl` (allows http(s), mailto, same-site relative only; blocks `javascript:`, `data:`, `//host`). The reader renders **only** data from `portfolio.ts` — there is no user input, query-string content or `innerHTML` from external sources. | `tests/systems.test.ts` “html safety”; classic output asserted free of `<script`/`on*=` |
| URL parameters / hash | `quality`, `mode`, `autostart`, `skip` are whitelisted; the `#/section/item` hash is matched against `/^#\/(\w+)(?:\/([\w-]+))?/` and the section id must exist; unknown items fall back to the section index. | `main.ts applyHash` |
| Third-party code at runtime | None. No CDN scripts, analytics, fonts or trackers. Only same-origin JS/CSS. Three.js is bundled. | `audit:assets` check 3 |
| External links | `target=_blank` links carry `rel="noopener noreferrer"`. | `html.ts` |
| Private data | Private repositories are never linked (unit-tested). CognitiveEngine is limited to text already public on the Kinora page. No analytics, cookies, storage or network calls are made. | `tests/data.test.ts` |
| Permissions | No camera, microphone, geolocation or storage use. Audio needs an explicit opt-in click; pointer lock is requested only on click. | code review |
| Test hook | `window.__ship` exposes state and teleport helpers for tests. It only drives the visitor’s own session. | `main.ts expose()` |
| Dependencies | One production dependency (`three`, MIT). `npm audit` clean — see below. | `npm audit` |
| CSP | `index.html` ships a strict `Content-Security-Policy` meta tag (`default-src 'self'`; images/fonts self; no `unsafe-eval`; inline scripts only for JSON-LD data block, which is not executable). See the file. | `index.html` |
| Denial of service | Client-side only. Heavy work is bounded (fixed counts, no unbounded loops on input); adaptive quality prevents runaway GPU load. | |
| Clickjacking | Cannot be set from a meta tag; set `X-Frame-Options`/`frame-ancestors` via Vercel headers if framing must be blocked. The existing site does not set it either. | |

## npm audit
`npm audit`: **0 vulnerabilities** in production and dev dependencies on 2026-11-29 (after upgrading vitest to clear advisories in its nested tooling). Output: `test-results/npm-audit-all.txt`. The strict CSP above was active during the final E2E run (no console errors).
