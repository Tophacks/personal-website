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

/**
 * Opening shot list (world space; the bridge is at the origin, its windows face +z, hull top ≈ y −75).
 * One continuous move: bow-side reveal → low pass along the port flank → rise over the wing → bridge windows → through the glass.
 */
export const INTRO_KEYS: Key[] = [
  { t: 0,    p: [-980, 420, -1500], l: [0, -60, 320],  fov: 34 },
  { t: 7,    p: [-760, 300, -800],  l: [0, -60, 300],  fov: 36 },
  { t: 13,   p: [-480, 160, -120],  l: [0, -20, 120],  fov: 42 },
  { t: 18,   p: [-330, 90, 340],    l: [0, 6, 20],     fov: 50 },
  { t: 22,   p: [-170, 52, 330],    l: [0, 6, 26],     fov: 56 },
  { t: 25.5, p: [-52, 24, 150],     l: [0, 5, 26],     fov: 62 },
  { t: 28.5, p: [0, 7, 62],         l: [0, 4, 24],     fov: 66 },
  { t: 30.8, p: [0, 3.4, 33],       l: [0, 3, 10],     fov: 70 },
  { t: 33,   p: [0, 2.2, 16],       l: [0, 3, -4],     fov: 72 },
  { t: 35,   p: [0, 1.75, 12],      l: [0, 2.4, -10],  fov: 72 },
];
/** Time at which the camera crosses the window glass (z = 26). */
export const GLASS_T = 31.4;
