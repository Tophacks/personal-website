import * as THREE from 'three';
import { Collision } from './collision';
import { clamp, damp, angleDelta } from '../core/rng';
import { EYE_HEIGHT, PLAYER_RADIUS } from '../world/layout';

export interface PlayerSettings { walk: number; sprint: number; sensitivity: number; bob: boolean; invertY: boolean }

/**
 * First-person controller. Yaw convention: forward = (sin yaw, 0, cos yaw), so yaw 0 faces +z.
 * Movement is acceleration-smoothed; collision slides along walls (never snags on corners).
 */
export class Player {
  x = 0; z = -57; yaw = 0; pitch = 0;
  vx = 0; vz = 0; bobT = 0; fov = 72; moved = 0;
  settings: PlayerSettings = { walk: 3.4, sprint: 6.4, sensitivity: 0.0022, bob: true, invertY: false };
  private stepAcc = 0;
  onStep?: (sprint: boolean) => void;
  speed = 0;

  constructor(private col: Collision) {}

  teleport(x: number, z: number, yaw: number, pitch = 0) { this.x = x; this.z = z; this.yaw = yaw; this.pitch = pitch; this.vx = this.vz = 0; }

  update(dt: number, axes: { x: number; y: number; sprint: boolean }, look: { x: number; y: number }, canMove: boolean) {
    const s = this.settings;
    this.yaw += look.x * s.sensitivity;
    this.pitch = clamp(this.pitch - look.y * s.sensitivity * (s.invertY ? -1 : 1), -1.25, 1.25);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const sp = (axes.sprint ? s.sprint : s.walk) * (canMove ? 1 : 0);
    const tx = (fx * axes.y + rx * axes.x) * sp, tz = (fz * axes.y + rz * axes.x) * sp;
    const lam = Math.hypot(tx, tz) > 0.01 ? 11 : 14;
    this.vx = damp(this.vx, tx, lam, dt); this.vz = damp(this.vz, tz, lam, dt);
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    const r = this.col.resolve(nx, nz, PLAYER_RADIUS);
    // remove velocity pushing into walls so sliding stays smooth
    if (r.hit) { const px = r.x - nx, pz = r.z - nz, pl = Math.hypot(px, pz); if (pl > 1e-6) { const nxn = px / pl, nzn = pz / pl, vn = this.vx * nxn + this.vz * nzn; if (vn < 0) { this.vx -= vn * nxn; this.vz -= vn * nzn; } } }
    this.moved = Math.hypot(r.x - this.x, r.z - this.z); this.x = r.x; this.z = r.z; this.speed = this.moved / Math.max(dt, 1e-4);
    if (this.moved > 0.001) {
      this.bobT += this.moved * (axes.sprint ? 1.9 : 2.3);
      this.stepAcc += this.moved;
      const stride = axes.sprint ? 2.2 : 1.6;
      if (this.stepAcc > stride) { this.stepAcc = 0; this.onStep?.(axes.sprint); }
    } else this.stepAcc = 0;
  }

  /** Guided travel: face `yawTarget` smoothly (turn-rate limited) */
  turnToward(yawTarget: number, dt: number, rate = 2.2) { const d = angleDelta(this.yaw, yawTarget); this.yaw += clamp(d, -rate * dt, rate * dt) ; }

  applyTo(camera: THREE.PerspectiveCamera, t: number, extraFov = 0) {
    const bob = this.settings.bob ? Math.sin(this.bobT * Math.PI) * 0.018 * Math.min(1, this.speed / 3) : 0;
    camera.position.set(this.x, EYE_HEIGHT + bob, this.z);
    camera.rotation.order = 'YXZ'; camera.rotation.set(this.pitch, this.yaw + Math.PI, 0);
    const f = this.fov + extraFov + (this.speed > 4.5 ? 2 : 0);
    if (Math.abs(camera.fov - f) > 0.01) { camera.fov += (f - camera.fov) * 0.1; camera.updateProjectionMatrix(); }
    void t;
  }
}
