import { rooms, walls, doors, destinations, type Destination } from '../world/layout';

/** 2D ship plan. Draws from layout.ts, marks destinations and the visitor; click or Enter to travel. */
export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private scale = 1.9; private ox = 0; private oy = 0; private dpr = 1;
  private bounds = { x0: -134, x1: 110, z0: -66, z1: 54 };
  hover: Destination | null = null;
  onTravel?: (d: Destination) => void;
  doorOpen: (id: string) => number = () => 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    canvas.addEventListener('click', e => { const d = this.pick(e); if (d) this.onTravel?.(d); });
    canvas.addEventListener('mousemove', e => { this.hover = this.pick(e); canvas.style.cursor = this.hover ? 'pointer' : 'default'; canvas.title = this.hover ? 'Travel to ' + this.hover.label : ''; });
    canvas.addEventListener('mouseleave', () => { this.hover = null; });
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(); this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(10, Math.floor(r.width * this.dpr)); this.canvas.height = Math.max(10, Math.floor(r.height * this.dpr));
    const b = this.bounds; this.scale = Math.min(this.canvas.width / (b.x1 - b.x0 + 10), this.canvas.height / (b.z1 - b.z0 + 10));
    this.ox = this.canvas.width / 2 - ((b.x0 + b.x1) / 2) * this.scale; this.oy = this.canvas.height / 2 + ((b.z0 + b.z1) / 2) * this.scale;
  }
  private px(x: number) { return this.ox + x * this.scale; }
  private py(z: number) { return this.oy - z * this.scale; }
  /** CSS-pixel position of a destination marker inside the canvas (used by tests and keyboard focus rings). */
  pointFor(id: string): { x: number; y: number } | null { const d = destinations.find(x => x.id === id); return d ? { x: this.px(d.x) / this.dpr, y: this.py(d.z) / this.dpr } : null; }
  private pick(e: MouseEvent): Destination | null {
    const r = this.canvas.getBoundingClientRect(), mx = (e.clientX - r.left) * this.dpr, my = (e.clientY - r.top) * this.dpr;
    let best: Destination | null = null, bd = 16 * this.dpr;
    for (const d of destinations) { const dd = Math.hypot(this.px(d.x) - mx, this.py(d.z) - my); if (dd < bd) { bd = dd; best = d; } }
    return best;
  }

  draw(player: { x: number; z: number; yaw: number }, activeDest: string | null, loaded: Set<string>) {
    const g = this.ctx, W = this.canvas.width, H = this.canvas.height;
    g.clearRect(0, 0, W, H);
    // rooms
    for (const r of Object.values(rooms)) {
      const ready = loaded.has(r.id) || ['entry', 'chamber'].includes(r.id);
      g.fillStyle = ready ? 'rgba(70,140,220,0.16)' : 'rgba(70,140,220,0.05)';
      g.fillRect(this.px(r.x0), this.py(r.z1), (r.x1 - r.x0) * this.scale, (r.z1 - r.z0) * this.scale);
    }
    g.strokeStyle = 'rgba(150,210,255,0.9)'; g.lineWidth = 1.5 * this.dpr; g.lineCap = 'square';
    for (const w of walls) {
      let cur = w.from;
      const seg = (a: number, b: number) => { g.beginPath(); if (w.plane === 'z') { g.moveTo(this.px(a), this.py(w.at)); g.lineTo(this.px(b), this.py(w.at)); } else { g.moveTo(this.px(w.at), this.py(a)); g.lineTo(this.px(w.at), this.py(b)); } g.stroke(); };
      for (const h of w.holes) { if (h.from > cur) seg(cur, h.from); cur = h.to; }
      if (cur < w.to) seg(cur, w.to);
    }
    // doors
    for (const d of doors) {
      const o = this.doorOpen(d.id); g.strokeStyle = o > 0.5 ? 'rgba(120,255,200,0.9)' : 'rgba(255,190,110,0.95)'; g.lineWidth = 2.5 * this.dpr;
      g.beginPath(); if (d.plane === 'z') { g.moveTo(this.px(d.center - d.width / 2), this.py(d.at)); g.lineTo(this.px(d.center + d.width / 2), this.py(d.at)); } else { g.moveTo(this.px(d.at), this.py(d.center - d.width / 2)); g.lineTo(this.px(d.at), this.py(d.center + d.width / 2)); } g.stroke();
    }
    // destinations
    for (const d of destinations) {
      const active = d.id === activeDest, hov = this.hover?.id === d.id;
      g.fillStyle = active ? '#ffd27a' : hov ? '#ffffff' : 'rgba(120,200,255,0.95)';
      g.beginPath(); g.arc(this.px(d.x), this.py(d.z), (active || hov ? 4.5 : 3) * this.dpr, 0, 7); g.fill();
    }
    // player
    g.save(); g.translate(this.px(player.x), this.py(player.z)); g.rotate(player.yaw);
    g.fillStyle = '#ffffff'; g.shadowColor = '#66bbff'; g.shadowBlur = 8 * this.dpr; g.beginPath(); g.moveTo(0, -7 * this.dpr); g.lineTo(5 * this.dpr, 6 * this.dpr); g.lineTo(0, 3 * this.dpr); g.lineTo(-5 * this.dpr, 6 * this.dpr); g.closePath(); g.fill(); g.restore();
  }
}
