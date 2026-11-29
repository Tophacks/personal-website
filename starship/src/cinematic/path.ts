export type V3 = [number, number, number];
export interface Key { t: number; p: V3; l: V3; fov: number }

/**
 * Cubic Hermite camera path through time-stamped keyframes. Tangents are
 * finite-difference (Catmull-Rom style) *in time*, so velocity is continuous
 * across keys even though segment durations differ. Pure maths → unit-tested.
 */
export class CameraPath {
  private times: number[];
  constructor(public keys: Key[]) {
    if (keys.length < 2) throw new Error('need ≥ 2 keys');
    for (let i = 1; i < keys.length; i++) if (keys[i].t <= keys[i - 1].t) throw new Error('keys must be strictly increasing in time');
    this.times = keys.map(k => k.t);
  }
  get duration() { return this.keys[this.keys.length - 1].t; }

  private tangent(arr: number[][], times: number[], i: number): number[] {
    const n = arr.length, a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dt = times[b] - times[a];
    return arr[a].map((_, k) => (arr[b][k] - arr[a][k]) / dt);
  }
  private hermite(arr: number[][], times: number[], t: number): number[] {
    const n = times.length;
    if (t <= times[0]) return arr[0].slice();
    if (t >= times[n - 1]) return arr[n - 1].slice();
    let i = 0; while (i < n - 2 && t > times[i + 1]) i++;
    const h = times[i + 1] - times[i], s = (t - times[i]) / h, s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    const m0 = this.tangent(arr, times, i), m1 = this.tangent(arr, times, i + 1);
    return arr[i].map((_, k) => h00 * arr[i][k] + h10 * h * m0[k] + h01 * arr[i + 1][k] + h11 * h * m1[k]);
  }
  sample(t: number): { p: V3; l: V3; fov: number } {
    const p = this.hermite(this.keys.map(k => k.p), this.times, t) as V3;
    const l = this.hermite(this.keys.map(k => k.l), this.times, t) as V3;
    const f = this.hermite(this.keys.map(k => [k.fov]), this.times, t)[0];
    return { p, l, fov: f };
  }
}

/** Opening shot list. World space; the tower/command chamber is at the origin, hull top ≈ y −75. */
export const INTRO_KEYS: Key[] = [
  { t: 0,    p: [860, 190, -1260],  l: [0, -120, 120],  fov: 38 },
  { t: 4.5,  p: [610, 130, -1000],  l: [0, -130, -150],  fov: 38 },
  { t: 8,    p: [300, -40, -760],   l: [0, -150, -440],  fov: 44 },
  { t: 11,   p: [190, -50, -500],   l: [0, -60, -120],   fov: 52 },
  { t: 14,   p: [225, -52, -300],   l: [60, -40, -40],   fov: 62 },
  { t: 17,   p: [130, -8, -190],    l: [0, 6, -62],      fov: 62 },
  { t: 20,   p: [40, 9, -110],      l: [0, 5, -62],      fov: 62 },
  { t: 22.5, p: [0, 5.2, -70],      l: [0, 4, -40],      fov: 66 },
  { t: 24,   p: [0, 4.2, -60],      l: [0, 2.6, -30],    fov: 70 },
  { t: 26,   p: [0, 1.75, -51],     l: [0, 2.0, -20],    fov: 72 },
  { t: 29,   p: [0, 1.7, -40],      l: [0, 3.0, -20],    fov: 72 },
  { t: 31.5, p: [0, 1.7, -31],      l: [0, 3.4, -20],    fov: 72 },
  { t: 34,   p: [0, 1.7, -21],      l: [0, 3.0, 0],      fov: 72 },
  { t: 36.5, p: [0, 1.7, -13],      l: [0, 2.9, 0],      fov: 72 },
  { t: 40,   p: [0, 1.7, -8],       l: [0, 2.5, 3],      fov: 72 },
];
