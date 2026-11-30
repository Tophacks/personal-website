import * as THREE from 'three';
import { CameraPath, INTRO_KEYS, GLASS_T } from './path';
import type { CommandHologram } from '../holo/commandHologram';
import type { AudioEngine } from '../core/audio';
import { clamp, smooth, lerp } from '../core/rng';

export interface IntroHooks {
  camera: THREE.PerspectiveCamera; hologram: CommandHologram; audio: AudioEngine;
  setInside(v: boolean): void; fade(v: number): void;
  /** converts the shot's vertical FOV for the current aspect ratio (portrait phones) */
  fitFov(v: number): number;
  /** ≥ 1: pull the camera back from the subject in narrow viewports so the ship still fits the frame */
  framing(): number;
  onFinish(final: { x: number; z: number; yaw: number; pitch: number }): void;
}

/** Scripted, real-time opening shot on wall-clock time. Deterministic given elapsed time, so it can be skipped or seeked. */
export class IntroDirector {
  readonly path = new CameraPath(INTRO_KEYS);
  readonly total = this.path.duration + 1.5;
  t = 0; running = false; finished = false;
  private fired = new Set<string>();
  private look = new THREE.Vector3(); private pos = new THREE.Vector3();
  constructor(private h: IntroHooks) {}

  start() { this.t = 0; this.running = true; this.finished = false; this.fired.clear(); }
  private once(k: string, fn: () => void) { if (!this.fired.has(k)) { this.fired.add(k); fn(); } }

  update(dt: number) { if (!this.running) return; this.t = Math.min(this.total, this.t + dt); this.apply(this.t, false); if (this.t >= this.total) this.finish(); }

  apply(t: number, instant: boolean) {
    const h = this.h, s = this.path.sample(Math.min(t, this.path.duration));
    this.pos.set(...s.p); this.look.set(...s.l);
    const k = lerp(h.framing(), 1, smooth((t - 22) / 6));       // portrait: start further back, settle to the normal framing at the windows
    if (k > 1.001) this.pos.sub(this.look).multiplyScalar(k).add(this.look);
    h.camera.position.copy(this.pos); h.camera.lookAt(this.look);
    const f = h.fitFov(s.fov); if (Math.abs(h.camera.fov - f) > 0.01) { h.camera.fov = f; h.camera.updateProjectionMatrix(); }
    h.setInside(this.pos.z < 25.5 && t > 28);
    h.fade(1 - smooth(t / 1.6));
    if (!instant) {
      if (t >= 0.05) this.once('rumble', () => h.audio.engineRumble(26));
      if (t >= GLASS_T - 0.3) this.once('glass', () => h.audio.portal());
      if (t >= GLASS_T + 0.6) this.once('holo', () => h.audio.hologramOn());
    }
    h.hologram.setPower(clamp((t - (GLASS_T + 0.2)) / 4.5, 0, 1));
  }

  skip() { if (this.finished) return; this.t = this.total; this.running = false; this.apply(this.total, true); this.finish(); }

  private finish() {
    if (this.finished) return; this.finished = true; this.running = false;
    const h = this.h; h.fade(0); h.hologram.setPower(1); h.setInside(true);
    const f = new THREE.Vector3(); h.camera.getWorldDirection(f);
    h.onFinish({ x: h.camera.position.x, z: h.camera.position.z, yaw: Math.atan2(f.x, f.z), pitch: Math.asin(clamp(f.y, -1, 1)) });
  }
}
