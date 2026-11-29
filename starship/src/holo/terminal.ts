import * as THREE from 'three';
import { createHoloMaterial } from './holoMaterial';
import { createBeam, createParticles, panelTexture, type PanelSpec } from './parts';
import type { BuildCtx, Interactable } from '../world/types';
import { markInteractive } from '../world/types';

export interface TerminalOpts {
  id: string; label: string; x: number; z: number; yaw: number; y?: number; panel: PanelSpec; onActivate: () => void; reach?: number; scale?: number;
  emblem?: 'none' | THREE.BufferGeometry;
}

/** Floor pedestal that projects a holographic panel. Used for records terminals, pedestals and the comms node. */
export function createTerminal(ctx: BuildCtx, o: TerminalOpts) {
  const g = new THREE.Group(); g.position.set(o.x, 0, o.z); g.rotation.y = o.yaw + Math.PI * 0; // yaw: forward = (sin,cos) → rotate +z axis
  g.rotation.y = o.yaw;
  const k = o.scale ?? 1;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.9, 20), ctx.M.holoBase); base.position.y = 0.45;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.62, 0.12, 20), ctx.M.machine); cap.position.y = 0.96;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.025, 8, 40), ctx.M.strip); ring.rotation.x = Math.PI / 2; ring.position.y = 1.03;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.38, 28), ctx.M.engineCore); lens.rotation.x = -Math.PI / 2; lens.position.y = 1.025;
  g.add(base, cap, ring, lens);

  const py = o.y ?? 2.05;
  const tex = panelTexture(o.panel);
  const mat = ctx.clock.register(createHoloMaterial({ map: tex, color: 0x6cc0ff, opacity: 1 }));
  const w = 1.7 * k, h = (o.panel.height ?? 576) / (o.panel.width ?? 1024) * w;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); panel.position.set(0, py, 0); panel.renderOrder = 5;
  g.add(panel);
  const beam = createBeam(0.5, 0.18, py - 1.05, ctx.clock, 0.8); beam.position.y = 1.05; g.add(beam);
  const count = Math.max(8, Math.floor(40 * ctx.q.particles));
  const parts = createParticles(count, 0.5, py - 0.9, Math.floor(o.x * 13 + o.z * 7), 5); parts.position.y = 1.05; g.add(parts);
  let emblem: THREE.Object3D | null = null;
  if (o.emblem && o.emblem !== 'none') {
    const em = new THREE.LineSegments(new THREE.WireframeGeometry(o.emblem), new THREE.LineBasicMaterial({ color: new THREE.Color(0.35, 0.7, 1).multiplyScalar(1.8), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    em.position.set(0, py + h / 2 + 0.38, 0); g.add(em); emblem = em;
  }
  // hit proxy: slightly generous
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, py + h / 2 + 0.1, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
  proxy.position.set(0, (py + h / 2) / 2, 0); g.add(proxy);
  markInteractive(proxy);

  let hover = 0, target = 0;
  const it: Interactable = {
    id: o.id, label: o.label, object: proxy, reach: o.reach ?? 4.2, activate: o.onActivate,
    setHover: on => { target = on ? 1 : 0; },
  };
  const update = (dt: number, t: number, cam: THREE.Camera) => {
    hover += (target - hover) * Math.min(1, dt * 10);
    mat.uniforms.uHover.value = hover;
    const bob = ctx.reducedMotion() ? 0 : Math.sin(t * 1.3 + o.x) * 0.025;
    panel.position.y = py + bob;
    if (emblem && !ctx.reducedMotion()) { emblem.rotation.y += dt * 0.6; emblem.rotation.x += dt * 0.2; }
    // panel turns toward the viewer around Y so it always reads from the visitor's side
    const wp = new THREE.Vector3(); g.getWorldPosition(wp);
    const dx = cam.position.x - wp.x, dz = cam.position.z - wp.z;
    panel.rotation.y = Math.atan2(dx, dz) - g.rotation.y;
    (parts.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
  };
  return { group: g, interactable: it, update, panel, mat };
}
