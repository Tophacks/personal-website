export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Only http(s), mailto and same-site relative URLs may reach an href/src. */
export function safeUrl(u: string): string {
  if (/^(https?:|mailto:)/i.test(u)) return u;
  if (/^(\.\.?\/|\/(?!\/)|[a-z0-9_-]+(\/|\.|$))/i.test(u) && !/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
  return '#';
}
export const a = (href: string, text: string, cls = '', external = !/^(\.|\/|#)/.test(href)) =>
  `<a${cls ? ` class="${cls}"` : ''} href="${esc(safeUrl(href))}"${external && /^https?:/.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(text)}${external && /^https?:/.test(href) ? ' <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span>' : ''}</a>`;
