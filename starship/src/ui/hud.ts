/** Thin DOM controller for HUD, overlays and modal panels. No business logic. */
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Hud {
  hud = $('hud'); fade = $('fade'); flash = $('flash'); lbTop = $('lb-top'); lbBot = $('lb-bot');
  caption = $('caption'); prompt = $('prompt'); toastEl = $('toast'); location = $('location'); crosshair = $('crosshair'); stats = $('stats');
  skipIntro = $<HTMLButtonElement>('skip-intro');
  private toastTimer = 0;
  private panelReturn: HTMLElement | null = null;
  openPanel: HTMLElement | null = null;
  onPanelClose?: () => void;

  setFade(v: number) { this.fade.style.opacity = String(v); this.fade.style.display = v <= 0.001 ? 'none' : 'block'; }
  setFlash(v: number) { this.flash.style.opacity = String(Math.min(1, v)); }
  setLetterbox(v: number) { const t = `scaleY(${v})`; this.lbTop.style.transform = t; this.lbBot.style.transform = t; }
  setCaption(main: string | null, sub = '') {
    const m = this.caption.querySelector('.cap-main')!, s = this.caption.querySelector('.cap-sub')!;
    if (main) { if (m.textContent !== main) { m.textContent = main; s.textContent = sub; } this.caption.classList.add('on'); } else this.caption.classList.remove('on');
  }
  setPrompt(text: string | null) { if (text) { this.prompt.hidden = false; if (this.prompt.textContent !== text) this.prompt.textContent = text; } else this.prompt.hidden = true; this.crosshair.classList.toggle('hot', !!text); }
  setLocation(t: string) { if (this.location.textContent !== t) this.location.textContent = t; }
  toast(text: string, ms = 2400) { this.toastEl.textContent = text; this.toastEl.hidden = false; clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => (this.toastEl.hidden = true), ms); }
  showHud(on: boolean) { this.hud.hidden = !on; }

  /** open a modal panel with focus trap + Esc */
  showPanel(id: string) {
    this.closePanel(false);
    const el = $(id); this.panelReturn = document.activeElement as HTMLElement | null; el.hidden = false; this.openPanel = el;
    (el.querySelector<HTMLElement>('button, select, input, a') ?? el).focus({ preventScroll: true });
  }
  closePanel(restore = true) {
    if (!this.openPanel) return;
    this.openPanel.hidden = true; this.openPanel = null;
    if (restore) { this.panelReturn?.focus?.({ preventScroll: true }); this.onPanelClose?.(); }
  }
  trapKey(e: KeyboardEvent): boolean {
    const p = this.openPanel; if (!p) return false;
    if (e.key === 'Escape') { e.preventDefault(); this.closePanel(); return true; }
    if (e.key === 'Tab') {
      const f = Array.from(p.querySelectorAll<HTMLElement>('button, select, input, a[href]')).filter(x => !x.hasAttribute('disabled'));
      if (!f.length) return true;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    return false;
  }
}
