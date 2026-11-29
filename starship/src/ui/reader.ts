import { sections } from '../data/portfolio';
import { renderSection, sectionTitle, type SectionId, type ProjectTab } from './sections';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>';

/** Holographic reader dialog: focus-trapped, keyboard accessible, deep-linkable via location.hash (#/projects/kinora). */
export class Reader {
  private root = document.getElementById('reader')!;
  private body = document.getElementById('reader-body')!;
  private title = document.getElementById('reader-title')!;
  private code = document.getElementById('reader-code')!;
  private tabs = document.getElementById('reader-tabs')!;
  section: SectionId | null = null; item: string | undefined; tab: ProjectTab = 'overview';
  onOpen?: (s: SectionId, item?: string) => void; onClose?: () => void; onSound?: (k: 'select' | 'close' | 'hover') => void;
  reducedMotion = false;
  private returnFocus: HTMLElement | null = null;

  constructor() {
    this.tabs.innerHTML = sections.map(s => `<button data-open="${s.id}" aria-current="false">${s.hotkey} · ${s.label}</button>`).join('');
    document.getElementById('reader-close')!.addEventListener('click', () => this.close());
    this.root.addEventListener('click', e => this.onClick(e));
    this.root.addEventListener('keydown', e => this.onKey(e));
  }
  get isOpen() { return !this.root.hidden; }

  open(section: SectionId, item?: string, tab: ProjectTab = 'overview', updateHash = true) {
    const first = !this.isOpen;
    if (first) this.returnFocus = document.activeElement as HTMLElement | null;
    this.section = section; this.item = item; this.tab = tab;
    this.root.hidden = false;
    this.render();
    if (updateHash) { try { history.replaceState(null, '', `#/${section}${item ? '/' + item : ''}`); } catch { /* sandboxed */ } }
    if (first) { this.title.focus({ preventScroll: true }); this.onOpen?.(section, item); }
    this.onSound?.('select');
  }
  close() {
    if (!this.isOpen) return;
    this.root.hidden = true; this.section = null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch { /* */ }
    this.onSound?.('close'); this.onClose?.();
    this.returnFocus?.focus?.({ preventScroll: true });
  }

  private render() {
    const s = this.section!; const t = sectionTitle(s, this.item);
    this.code.textContent = t.code; this.decode(this.title, t.title);
    this.body.innerHTML = renderSection(s, this.item, this.tab); this.body.scrollTop = 0;
    this.tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', String(b.dataset.open === s)));
    if (s === 'skills') this.onOpen?.(s, this.item);
  }

  private decode(el: HTMLElement, final: string) {
    if (this.reducedMotion) { el.textContent = final; return; }
    const start = performance.now(), dur = 520;
    const step = () => {
      const p = Math.min(1, (performance.now() - start) / dur);
      el.textContent = final.split('').map((c, i) => (c === ' ' || i < final.length * p ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
      if (p < 1) requestAnimationFrame(step); else el.textContent = final;
    };
    step();
  }

  private onClick(e: MouseEvent) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-open],[data-project],[data-skill],[data-tab],[data-project-index],[data-copy]');
    if (!t) return;
    if (t.dataset.open) { e.preventDefault(); this.open(t.dataset.open as SectionId); }
    else if (t.dataset.project) { this.open('projects', t.dataset.project); }
    else if (t.dataset.skill) { this.item = t.dataset.skill; this.render(); this.onSound?.('hover'); }
    else if (t.dataset.tab) { this.tab = t.dataset.tab as ProjectTab; this.render(); const b = this.body.querySelector<HTMLElement>(`[data-tab="${this.tab}"]`); b?.focus({ preventScroll: true }); }
    else if (t.dataset.projectIndex) { this.open('projects'); }
    else if (t.dataset.copy) { navigator.clipboard?.writeText(t.dataset.copy).then(() => { t.textContent = 'Copied'; setTimeout(() => (t.textContent = 'Copy'), 1500); }).catch(() => {}); }
  }

  private onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); return; }
    if (e.key !== 'Tab') return;
    const f = Array.from(this.root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary, [tabindex="0"], input, select')).filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === this.title)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}
