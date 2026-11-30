import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createHoloMaterial } from './holoMaterial';
import { createBeam, createParticles, panelTexture } from './parts';
import { Batch } from '../world/geo';
import { addConsole } from '../world/components';
import type { BuildCtx, Interactable } from '../world/types';
import { markInteractive } from '../world/types';
import { stationYaw, type Station } from '../world/layout';

/**
 * A holographic station: a freestanding console (or comms pedestal) with a projected panel above it.
 * Terminal / workstation = angled console; comms = slim emitter column.
 */
export function createStation(ctx: BuildCtx, st: Station, subtitle: string) {
  const g = new THREE.Group(); g.position.set(st.x, 0, st.z); const yaw = stationYaw(st); g.rotation.y = yaw;
  const M = ctx.M, b = new Batch(1.5);
  if (st.kind === 'comms') {
    b.add(M.holoBase, new THREE.CylinderGeometry(0.5, 0.62, 0.95, 28), 0, 0.475, 0, 0, 0, 0, 1);
    b.add(M.machine, new THREE.CylinderGeometry(0.58, 0.5, 0.1, 28), 0, 1.0, 0, 0, 0, 0, 1);
    const r = new THREE.TorusGeometry(0.46, 0.018, 8, 40); r.rotateX(Math.PI / 2); b.add(M.strip, r, 0, 1.06, 0, 0, 0, 0, 1, true);
  } else {
    addConsole(b, M, 0, 0, 0, { w: 2.4, d: 1.0, seed: st.x * 7 + st.z });
    // emitter strip on the desk
    b.add(M.stripDim, new RoundedBoxGeometry(1.2, 0.02, 0.05, 1, 0.01), 0, 1.0, 0.5, 0, 0, 0, 1);
  }
  g.add(b.build('station'));

  const py = st.kind === 'comms' ? 2.3 : 2.5;
  const TITLES: Record<string, string> = { about: 'About', experience: 'Experience', publications: 'Research', skills: 'Skills', resume: 'Résumé', contact: 'Contact' };
  const tex = panelTexture({ code: st.label.toUpperCase(), title: TITLES[st.id] ?? st.label, subtitle, width: 1024, height: 512 });
  const mat = ctx.clock.register(createHoloMaterial({ map: tex, color: 0x8fc6ff, opacity: 0.8, flicker: 0.3 }));
  const w = 2.0, h = 1.0;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); panel.position.set(0, py, 0); panel.renderOrder = 5; g.add(panel);
  const beam = createBeam(0.45, 0.14, py - 1.0, ctx.clock, 0.6); beam.position.y = 1.0; g.add(beam);
  const parts = createParticles(Math.max(8, Math.floor(30 * ctx.q.particles)), 0.45, py - 0.9, Math.floor(st.x * 13 + st.z * 7), 4); parts.position.y = 1.0; g.add(parts);
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, py + h / 2, 1.2), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.set(0, (py + h / 2) / 2, 0); g.add(proxy); markInteractive(proxy);

  let hover = 0, target = 0;
  const it: Interactable = { id: 'station:' + st.id, label: st.label, verb: 'Open', object: proxy, reach: 7, activate: () => ctx.open(st.section), setHover: on => { target = on ? 1 : 0; } };
  const tmp = new THREE.Vector3();
  const update = (dt: number, t: number, cam: THREE.Camera) => {
    hover += (target - hover) * Math.min(1, dt * 10); mat.uniforms.uHover.value = hover;
    panel.position.y = py + (ctx.reducedMotion() ? 0 : Math.sin(t * 1.2 + st.x) * 0.02);
    g.getWorldPosition(tmp); panel.rotation.y = Math.atan2(cam.position.x - tmp.x, cam.position.z - tmp.z) - g.rotation.y;
    (parts.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
  };
  return { group: g, interactable: it, update };
}
