/** Unified keyboard / mouse / touch input. Exposes a poll-style API for the game loop. */
export class Input {
  keys = new Set<string>();
  look = { x: 0, y: 0 };
  move = { x: 0, y: 0 };       // touch joystick (x strafe, y forward)
  locked = false;
  dragging = false;
  pointer = { x: 0, y: 0, inside: false };
  enabled = false;
  private pressed: string[] = [];
  private stick = { id: -1, ox: 0, oy: 0 };
  private lookTouch = { id: -1, x: 0, y: 0, moved: 0 };
  onTap?: (x: number, y: number) => void;
  onClick?: () => void;
  sprintToggle = false;

  constructor(private canvas: HTMLElement, private touchRoot?: HTMLElement) {
    window.addEventListener('keydown', e => this.onKey(e, true));
    window.addEventListener('keyup', e => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    canvas.addEventListener('mousedown', e => { if (e.button === 0 && this.enabled) { this.dragging = true; this.onClick?.(); } });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('mousemove', e => {
      const r = canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1; this.pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      this.pointer.inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!this.enabled) return;
      if (this.locked || this.dragging) { this.look.x += e.movementX; this.look.y += e.movementY; }
    });
    // touch: left half = joystick, right half = look; short tap selects
    canvas.addEventListener('touchstart', e => this.touchStart(e), { passive: false });
    canvas.addEventListener('touchmove', e => this.touchMove(e), { passive: false });
    canvas.addEventListener('touchend', e => this.touchEnd(e), { passive: false });
    canvas.addEventListener('touchcancel', e => this.touchEnd(e), { passive: false });
  }

  private static BLOCK = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
  private onKey(e: KeyboardEvent, down: boolean) {
    const t = e.target as HTMLElement | null;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (typing) return;
    if (down) {
      if (!e.repeat) this.pressed.push(e.code);
      if (this.enabled && Input.BLOCK.has(e.code) && !e.ctrlKey && !e.metaKey) e.preventDefault();
    }
    if (down) this.keys.add(e.code); else this.keys.delete(e.code);
  }
  /** keys pressed since last call (edge-triggered) */
  consumePressed(): string[] { const p = this.pressed; this.pressed = []; return p; }

  /** movement intent in [-1,1]: x strafe right, y forward */
  axes(): { x: number; y: number; sprint: boolean } {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    x += this.move.x; y += this.move.y;
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    return { x, y, sprint: k.has('ShiftLeft') || k.has('ShiftRight') || this.sprintToggle };
  }
  consumeLook(): { x: number; y: number } { const l = { ...this.look }; this.look.x = this.look.y = 0; return l; }

  requestLock() { if (this.canvas.requestPointerLock && !('ontouchstart' in window && matchMedia('(pointer: coarse)').matches)) { try { (this.canvas.requestPointerLock() as unknown as Promise<void> | void)?.catch?.(() => {}); } catch { /* unsupported */ } } }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  private touchStart(e: TouchEvent) {
    if (!this.enabled) return; e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      const half = window.innerWidth / 2;
      if (t.clientX < half && this.stick.id < 0) { this.stick = { id: t.identifier, ox: t.clientX, oy: t.clientY }; this.touchRoot?.dispatchEvent(new CustomEvent('stick', { detail: { x: t.clientX, y: t.clientY, dx: 0, dy: 0, active: true } })); }
      else if (this.lookTouch.id < 0) this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY, moved: 0 };
    }
  }
  private touchMove(e: TouchEvent) {
    if (!this.enabled) return; e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.stick.id) {
        const dx = t.clientX - this.stick.ox, dy = t.clientY - this.stick.oy, R = 56, l = Math.min(1, Math.hypot(dx, dy) / R), a = Math.atan2(dy, dx);
        this.move.x = Math.cos(a) * l; this.move.y = -Math.sin(a) * l;
        this.touchRoot?.dispatchEvent(new CustomEvent('stick', { detail: { x: this.stick.ox, y: this.stick.oy, dx: Math.cos(a) * l * R, dy: Math.sin(a) * l * R, active: true } }));
      } else if (t.identifier === this.lookTouch.id) {
        const dx = t.clientX - this.lookTouch.x, dy = t.clientY - this.lookTouch.y;
        this.look.x += dx * 1.6; this.look.y += dy * 1.6; this.lookTouch.x = t.clientX; this.lookTouch.y = t.clientY; this.lookTouch.moved += Math.abs(dx) + Math.abs(dy);
      }
    }
  }
  private touchEnd(e: TouchEvent) {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.stick.id) { this.stick.id = -1; this.move.x = this.move.y = 0; this.touchRoot?.dispatchEvent(new CustomEvent('stick', { detail: { active: false } })); }
      else if (t.identifier === this.lookTouch.id) { if (this.lookTouch.moved < 10) this.onTap?.(t.clientX, t.clientY); this.lookTouch.id = -1; }
    }
  }
}
