import * as THREE from 'three';
import { CameraPath, INTRO_KEYS } from './path';
import type { Door } from '../world/components';
import type { CommandHologram } from '../holo/commandHologram';
import type { AudioEngine } from '../core/audio';
import { clamp, smooth } from '../core/rng';

export interface IntroHooks {
  camera: THREE.PerspectiveCamera;
  blast: Door; hologram: CommandHologram; audio: AudioEngine;
  setLightPower(v: number): void;
  setInside(v: boolean): void;
  caption(main: string | null, sub?: string): void;
  fade(v: number): void; flash(v: number): void; letterbox(v: number): void;
  onFinish(final: { x: number; z: number; yaw: number; pitch: number }): void;
}

const CAPTIONS: { t0: number; t1: number; main: string; sub: string }[] = [
  { t0: 1.5, t1: 6.5, main: 'DEEP SPACE', sub: 'An Imperial-class Star Destroyer, roughly 1,600 m long' },
  { t0: 8, t1: 12.5, main: 'AFT ENGINE ARRAY', sub: 'Original procedural model · unofficial fan project' },
  { t0: 14, t1: 19.5, main: 'APPROACH VECTOR', sub: 'Command tower · docking portal' },
  { t0: 23.2, t1: 27.5, main: 'DOCKING AUTHORISED', sub: 'Entering the ship' },
  { t0: 31.2, t1: 34.4, main: 'COMMAND CHAMBER', sub: 'Blast doors opening' },
  { t0: 35.4, t1: 40.2, main: 'HOLOGRAPHIC PROJECTOR', sub: 'Online' },
];

/** Scripted, real-time opening cinematic. Deterministic given elapsed time, so it can be skipped to any state. */
export class IntroDirector {
  readonly path = new CameraPath(INTRO_KEYS);
  readonly total = 41.5;
  t = 0; running = false; finished = false;
  private fired = new Set<string>();
  private look = new THREE.Vector3(); private pos = new THREE.Vector3();
  constructor(private h: IntroHooks, private reduced = false) {}

  start() { this.t = 0; this.running = true; this.finished = false; this.fired.clear(); }
  private once(k: string, fn: () => void) { if (!this.fired.has(k)) { this.fired.add(k); fn(); } }

  update(dt: number) {
    if (!this.running) return;
    this.t = Math.min(this.total, this.t + dt);
    this.apply(this.t, false);
    if (this.t >= this.total) this.finish();
  }

  private apply(t: number, instant: boolean) {
    const h = this.h, s = this.path.sample(Math.min(t, this.path.duration));
    this.pos.set(...s.p); this.look.set(...s.l);
    h.camera.position.copy(this.pos); h.camera.lookAt(this.look);
    if (Math.abs(h.camera.fov - s.fov) > 0.01) { h.camera.fov = s.fov; h.camera.updateProjectionMatrix(); }
    h.setInside(t >= 24.2);
    h.fade(1 - smooth(t / 1.8));
    h.letterbox(clamp(Math.min(t / 1.2, (this.total - t) / 1.0), 0, 1));
    h.flash(Math.exp(-Math.pow((t - 24.3) / 0.32, 2)) * 0.85);
    h.setLightPower(0.25 + 0.75 * smooth((t - 23.5) / 6));
    const cap = CAPTIONS.find(c => t >= c.t0 && t <= c.t1);
    h.caption(cap ? cap.main : null, cap?.sub);
    if (t >= 0.05) this.once('rumble', () => h.audio.engineRumble(24));
    if (t >= 24.1) this.once('portal', () => h.audio.portal());
    if (t >= 31) this.once('blast', () => { h.blast.setTarget(1); if (!instant) h.audio.doorMove(true, true); });
    if (t >= 34) this.once('holo', () => { if (!instant) h.audio.hologramOn(); });
    h.hologram.setPower(clamp((t - 34) / 6.5, 0, 1));
  }

  skip() {
    if (this.finished) return;
    this.t = this.total; this.running = false;
    this.h.blast.open = 1; this.h.blast.target = 1; (this.h.blast as any).apply?.();
    this.apply(this.total, true); this.finish();
  }

  private finish() {
    if (this.finished) return;
    this.finished = true; this.running = false;
    const h = this.h; h.caption(null); h.fade(0); h.flash(0); h.letterbox(0); h.setLightPower(1); h.hologram.setPower(1);
    h.blast.target = 1;
    const f = new THREE.Vector3(); h.camera.getWorldDirection(f);
    h.onFinish({ x: h.camera.position.x, z: h.camera.position.z, yaw: Math.atan2(f.x, f.z), pitch: Math.asin(clamp(f.y, -1, 1)) });
  }
}
