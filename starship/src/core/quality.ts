import type { QualityTier } from './capabilities';

export interface QualitySettings {
  tier: QualityTier;
  maxPixelRatio: number;
  bloom: boolean;
  bloomScale: number;
  msaa: number;
  shadows: boolean;
  shadowMap: number;
  greebles: number;      // multiplier on instanced exterior detail
  particles: number;     // multiplier on hologram particles
  starCount: number;
}

export const TIERS: Record<QualityTier, QualitySettings> = {
  high:   { tier: 'high',   maxPixelRatio: 2,   bloom: true,  bloomScale: 0.5,  msaa: 4, shadows: true,  shadowMap: 2048, greebles: 1,    particles: 1,   starCount: 7000 },
  medium: { tier: 'medium', maxPixelRatio: 1.5, bloom: true,  bloomScale: 0.35, msaa: 2, shadows: true,  shadowMap: 1024, greebles: 0.7,  particles: 0.6, starCount: 4500 },
  low:    { tier: 'low',    maxPixelRatio: 1,   bloom: false, bloomScale: 0.25, msaa: 0, shadows: false, shadowMap: 512,  greebles: 0.4,  particles: 0.3, starCount: 2500 },
};

const ORDER: QualityTier[] = ['high', 'medium', 'low'];
export const lowerTier = (t: QualityTier): QualityTier => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(t) + 1)];
export const higherTier = (t: QualityTier): QualityTier => ORDER[Math.max(0, ORDER.indexOf(t) - 1)];

/**
 * Frame-time governor. Feed it every frame's delta; it returns a tier change
 * when sustained performance is clearly too slow (or comfortably fast).
 * Pure logic (no DOM) so it is unit-tested.
 */
export class AdaptiveQuality {
  private samples: number[] = [];
  private since = 0;
  private cooldown = 0;
  private fastFor = 0;
  constructor(public tier: QualityTier, private opts = { slowMs: 26, fastMs: 13, window: 90, cooldownS: 5, upgradeAfterS: 12, allowUpgrade: true }) {}

  push(dt: number): QualityTier | null {
    const ms = dt * 1000;
    if (ms > 250) return null; // tab switch / load hitch; ignore
    this.samples.push(ms);
    if (this.samples.length > this.opts.window) this.samples.shift();
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.samples.length < this.opts.window || this.cooldown > 0) return null;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    if (avg > this.opts.slowMs && this.tier !== 'low') {
      this.tier = lowerTier(this.tier); this.reset(); return this.tier;
    }
    if (this.opts.allowUpgrade && avg < this.opts.fastMs && this.tier !== 'high') {
      this.fastFor += dt * this.opts.window; // approximate
      this.since += dt;
      if (this.since > this.opts.upgradeAfterS) { this.tier = higherTier(this.tier); this.reset(); return this.tier; }
    } else { this.since = 0; }
    return null;
  }
  private reset() { this.samples = []; this.since = 0; this.cooldown = this.opts.cooldownS; this.fastFor = 0; }
}
