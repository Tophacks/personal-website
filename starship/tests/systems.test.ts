import { describe, it, expect } from 'vitest';
import { CameraPath, INTRO_KEYS, GLASS_T } from '../src/cinematic/path';
import { AdaptiveQuality, TIERS } from '../src/core/quality';
import { mulberry32, angleDelta, damp, clamp } from '../src/core/rng';
import { esc, safeUrl } from '../src/ui/html';
import { polyGeometry, hullTopY, HULL } from '../src/world/exterior';

describe('camera path', () => {
  const path = new CameraPath(INTRO_KEYS);
  it('interpolates exactly through every keyframe', () => {
    for (const k of INTRO_KEYS) { const s = path.sample(k.t); k.p.forEach((v, i) => expect(s.p[i]).toBeCloseTo(v, 5)); }
  });
  it('is continuous: no frame-to-frame jumps at 60 fps', () => {
    let prev = path.sample(0).p; let worst = 0;
    for (let t = 1 / 60; t <= path.duration; t += 1 / 60) { const p = path.sample(t).p; worst = Math.max(worst, Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])); prev = p; }
    expect(worst).toBeLessThan(40);   // m per frame ≈ 2400 m/s upper bound on the opening flyover
  });
  it('has continuous velocity (no visible jerk) across every key', () => {
    const e = 1e-3;
    for (const k of INTRO_KEYS.slice(1, -1)) {
      const a = path.sample(k.t - e).p, b = path.sample(k.t).p, c = path.sample(k.t + e).p;
      for (let i = 0; i < 3; i++) expect(Math.abs((b[i] - a[i]) - (c[i] - b[i])) / e).toBeLessThan(5);
    }
  });
  it('slows to walking pace after passing the glass', () => {
    const inside = INTRO_KEYS.filter(k => k.t >= 30.5);
    for (let i = 1; i < inside.length; i++) { const a = inside[i - 1], b = inside[i]; const v = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) / (b.t - a.t); expect(v, `${a.t}-${b.t}`).toBeLessThan(9); }
  });
  it('passes through the window opening (x within the band, y between sill and head) when crossing the glass plane', () => {
    for (let t = 28; t <= 33; t += 0.02) { const [x, y, z] = path.sample(t).p; if (Math.abs(z - 26) < 0.5) { expect(Math.abs(x)).toBeLessThan(27); expect(y).toBeGreaterThan(1.1); expect(y).toBeLessThan(12.6); } }
    expect(path.sample(GLASS_T).p[2]).toBeGreaterThan(20); expect(path.sample(GLASS_T).p[2]).toBeLessThan(30);
  });
  it('stays clear of the tower shell and window frame until the glass', () => {
    for (let t = 24; t <= GLASS_T; t += 0.05) { const [x, y, z] = path.sample(t).p; if (z > 28 && z < 38) { expect(Math.abs(x), `t=${t}`).toBeLessThan(26.5); expect(y).toBeGreaterThan(1.0); expect(y).toBeLessThan(12.7); } }
  });
  it('rejects non-monotonic keys', () => { expect(() => new CameraPath([{ t: 1, p: [0, 0, 0], l: [0, 0, 1], fov: 50 }, { t: 1, p: [1, 0, 0], l: [0, 0, 1], fov: 50 }])).toThrow(); });
});

describe('adaptive quality governor', () => {
  it('drops a tier after sustained slow frames, but not on a single hitch', () => {
    const g = new AdaptiveQuality('high'); let changed: string | null = null;
    for (let i = 0; i < 89; i++) g.push(0.016); g.push(0.2);   // one hitch
    expect(changed).toBeNull();
    for (let i = 0; i < 200 && !changed; i++) changed = g.push(0.045);
    expect(changed).toBe('medium');
  });
  it('ignores tab-switch gaps (>250 ms)', () => { const g = new AdaptiveQuality('high'); for (let i = 0; i < 300; i++) expect(g.push(1.5)).toBeNull(); });
  it('never goes below low and honours the cooldown', () => {
    const g = new AdaptiveQuality('low'); for (let i = 0; i < 500; i++) expect(g.push(0.06)).toBeNull();
    const h = new AdaptiveQuality('high'); const seen: string[] = []; for (let i = 0; i < 1000; i++) { const t = h.push(0.05); if (t) seen.push(t); }
    expect(seen[0]).toBe('medium'); expect(seen.length).toBeLessThanOrEqual(2);
  });
  it('can upgrade after a long fast period when allowed, never when disabled', () => {
    const g = new AdaptiveQuality('low', { slowMs: 26, fastMs: 13, window: 90, cooldownS: 1, upgradeAfterS: 3, allowUpgrade: true }); let up: string | null = null;
    for (let i = 0; i < 1000 && !up; i++) up = g.push(0.008);
    expect(up).toBe('medium');
    const n = new AdaptiveQuality('low', { slowMs: 26, fastMs: 13, window: 90, cooldownS: 1, upgradeAfterS: 3, allowUpgrade: false });
    for (let i = 0; i < 2000; i++) expect(n.push(0.008)).toBeNull();
  });
  it('tiers are monotonic in cost', () => {
    expect(TIERS.high.maxPixelRatio).toBeGreaterThan(TIERS.medium.maxPixelRatio); expect(TIERS.medium.maxPixelRatio).toBeGreaterThanOrEqual(TIERS.low.maxPixelRatio);
    expect(TIERS.low.bloom).toBe(false); expect(TIERS.low.shadows).toBe(false);
  });
});

describe('math helpers', () => {
  it('rng is deterministic and uniform-ish', () => { const a = mulberry32(5), b = mulberry32(5); for (let i = 0; i < 50; i++) expect(a()).toBe(b()); const r = mulberry32(9); let s = 0; for (let i = 0; i < 5000; i++) s += r(); expect(s / 5000).toBeGreaterThan(0.47); expect(s / 5000).toBeLessThan(0.53); });
  it('angleDelta takes the short way round', () => { expect(angleDelta(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 6.2, 5); expect(angleDelta(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 5); });
  it('damp is frame-rate independent', () => { let a = 0, b = 0; for (let i = 0; i < 60; i++) a = damp(a, 1, 5, 1 / 60); for (let i = 0; i < 30; i++) b = damp(b, 1, 5, 1 / 30); expect(a).toBeCloseTo(b, 6); expect(clamp(5, 0, 1)).toBe(1); });
});

describe('html safety', () => {
  it('escapes markup', () => { expect(esc('<img src=x onerror=alert(1)>"\'&')).toBe('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;'); });
  it('blocks javascript: and data: URLs but allows http(s), mailto and relative links', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>', 'vbscript:x', '//evil.example', ' javascript:alert(1)']) expect(safeUrl(bad), bad).toBe('#');
    for (const ok of ['https://github.com/Tophacks', 'http://a.b', 'mailto:n2powell@uwaterloo.ca', '../projects/kinora.html', './x.pdf', '/ship/']) expect(safeUrl(ok), ok).toBe(ok);
  });
});

describe('procedural hull geometry', () => {
  it('builds a closed wedge with outward normals', () => {
    const g = polyGeometry([[[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 0, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 0], [0, 1, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]]]);
    expect(g.attributes.position.count).toBe(12);
    const pos = g.attributes.position, nor = g.attributes.normal; const c = [0.25, 0.25, 0.25];
    for (let i = 0; i < pos.count; i += 3) { const d = (pos.getX(i) - c[0]) * nor.getX(i) + (pos.getY(i) - c[1]) * nor.getY(i) + (pos.getZ(i) - c[2]) * nor.getZ(i); expect(d).toBeGreaterThan(0); }
  });
  it('hull top slopes down towards the bow and the ship is ~1600 m', () => { expect(HULL.bow - HULL.stern).toBe(1600); expect(hullTopY(HULL.bow)).toBeLessThan(hullTopY(HULL.stern)); });
});
