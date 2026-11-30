/** Thin DOM controller for overlays and modal panels. No business logic. */
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Hud {
  hud = $('hud'); fade = $('fade'); prompt = $('prompt'); toastEl = $('toast'); crosshair = $('crosshair'); stats = $('stats');
  skipIntro = $<HTMLButtonElement>('skip-intro'); menuBtn = $('btn-menu'); loadbar = $('loadbar');
  private toastTimer = 0; private panelReturn: HTMLElement | null = null;
  openPanel: HTMLElement | null = null; onPanelClose?: () => void;

  setFade(v: number) { this.fade.style.opacity = String(v); this.fade.style.display = v <= 0.001 ? 'none' : 'block'; }
  setPrompt(text: string | null) { if (text) { this.prompt.hidden = false; if (this.prompt.textContent !== text) this.prompt.textContent = text; } else this.prompt.hidden = true; this.crosshair.classList.toggle('hot', !!text); }
  toast(text: string, ms = 2400) { this.toastEl.textContent = text; this.toastEl.hidden = false; clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => (this.toastEl.hidden = true), ms); }
  showHud(on: boolean) { this.hud.hidden = !on; this.menuBtn.hidden = !on; }
  progress(p: number) { $('progress-bar').style.width = p + '%'; this.loadbar.setAttribute('aria-valuenow', String(Math.round(p))); if (p >= 100) this.loadbar.classList.add('done'); }

  showPanel(id: string) {
    this.closePanel(false);
    const el = $(id); this.panelReturn = document.activeElement as HTMLElement | null; el.hidden = false; this.openPanel = el;
    (el.querySelector<HTMLElement>('button, select, input, a') ?? el).focus({ preventScroll: true });
  }
  closePanel(restore = true) {
    if (!this.openPanel) return; this.openPanel.hidden = true; this.openPanel = null;
    if (restore) { this.panelReturn?.focus?.({ preventScroll: true }); this.onPanelClose?.(); }
  }
  trapKey(e: KeyboardEvent): boolean {
    const p = this.openPanel; if (!p) return false;
    if (e.key === 'Escape') { e.preventDefault(); this.closePanel(); return true; }
    if (e.key === 'Tab') {
      const f = Array.from(p.querySelectorAll<HTMLElement>('button, select, input, a[href]')).filter(x => !x.hasAttribute('disabled')); if (!f.length) return true;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    return false;
  }
}
