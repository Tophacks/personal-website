import * as THREE from 'three';
import { Batch } from '../geo';
import { wallRun, floorAndCeiling, ceilingStructure, Door } from '../components';
import { rooms, walls, doors, hangarPedestals } from '../layout';
import type { BuildCtx, RoomModule } from '../types';
import { createTerminal } from '../../holo/terminal';
import { createHoloMaterial } from '../../holo/holoMaterial';
import { projects } from '../../data/portfolio';
import { mulberry32 } from '../../core/rng';

const EMBLEMS: THREE.BufferGeometry[] = [
  new THREE.IcosahedronGeometry(0.3, 1), new THREE.TorusKnotGeometry(0.2, 0.06, 64, 8), new THREE.OctahedronGeometry(0.32),
  new THREE.BoxGeometry(0.42, 0.42, 0.42, 2, 2, 2), new THREE.DodecahedronGeometry(0.3), new THREE.ConeGeometry(0.3, 0.55, 5, 3),
  new THREE.TorusGeometry(0.26, 0.09, 8, 16), new THREE.TetrahedronGeometry(0.36, 1), new THREE.CylinderGeometry(0.2, 0.3, 0.5, 8, 3),
];

/** Hangar Bay: nine project pedestals on an arc, a parked utility shuttle, gantry and a magnetic space-shield mouth. */
export function buildHangar(ctx: BuildCtx): RoomModule {
  const M = ctx.M, r = rooms.hangar, rnd = mulberry32(404), b = new Batch(3);
  for (const w of walls.filter(w => ['corrW-N', 'corrW-S', 'hangarE', 'hangarW', 'hangarS', 'hangarN'].includes(w.id))) wallRun(b, M, w, { ribEvery: 7, strips: true });
  floorAndCeiling(b, M, rooms.corrW); floorAndCeiling(b, M, r);
  ceilingStructure(b, M, rooms.corrW, { spacing: 4, depth: 0.7, panelRows: 1 });
  // hangar roof trusses + big light panels
  for (let x = r.x0 + 6; x < r.x1; x += 10) { b.span(M.wallDark, x - 0.5, r.height - 2.2, r.z0, x + 0.5, r.height, r.z1, 2); }
  for (let z = r.z0 + 8; z < r.z1; z += 16) { b.span(M.trim, r.x0, r.height - 1.4, z - 0.5, r.x1, r.height - 0.6, z + 0.5, 2); for (let x = r.x0 + 12; x < r.x1 - 6; x += 20) b.span(M.panelLight, x - 3, r.height - 2.3, z - 2.5, x + 3, r.height - 2.22, z + 2.5); }
  // floor markings: landing circles + safety edge on the shield side
  const ring = new THREE.TorusGeometry(9, 0.1, 4, 64); ring.rotateX(Math.PI / 2); b.add(M.stripDim, ring, -110, 0.02, 32, 0, 0, 0, 1, false);
  for (let x = -128; x < -62; x += 3) b.span(M.amber, x, 0, 46, x + 1.5, 0.014, 46.4);
  b.span(M.stripDim, -118, 0, -29, -62, 0.012, -28.9);
  // crates
  for (const [x, z] of [[-123, -20], [-123, 9]]) { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.box(M.machine, 2.4, 1.8, 2.4, x + (j ? 0.4 : 0), 0.9 + (i % 2) * 1.8, z + i * 2.6 - 3, (i * 0.13), 1.5); }
  // utility shuttle (original angular design)
  const sx = -110, sz = 32;
  b.box(M.hullDark, 5.4, 2.6, 13, sx, 3.4, sz, 0.0, 3);
  b.add(M.hull, new THREE.CylinderGeometry(1.6, 2.9, 5, 6), sx, 3.4, sz + 8.5, Math.PI / 2, 0, 0, 3);
  b.add(M.hull, new THREE.CylinderGeometry(2.9, 2.4, 5, 6), sx, 3.4, sz - 9, Math.PI / 2, 0, 0, 3);
  for (const s of [-1, 1]) { b.add(M.hull, new THREE.BoxGeometry(0.4, 7.5, 5.5), sx + s * 4.4, 4.1, sz - 1, 0, 0, s * -0.35, 3); b.box(M.trim, 0.3, 0.5, 5.8, sx + s * 6.2, 7.3, sz - 1, 0, 3); }
  b.box(M.hull, 0.3, 4.4, 3.6, sx, 7.2, sz - 8.2, 0, 3);
  b.box(M.windowLight, 2.6, 0.5, 0.1, sx, 4.2, sz + 11.1, 0, 1);
  for (const [dx, dz] of [[-2.3, 7], [2.3, 7], [0, -8]]) { b.cyl(M.trim, 0.18, 0.28, 2.1, sx + dx, 1.05, sz + dz, 8, 1.5); b.cyl(M.trim, 0.6, 0.6, 0.12, sx + dx, 0.06, sz + dz, 10, 1.5); }
  // gantry crane
  for (const x of [-126.6, -63.4]) b.span(M.machine, x - 0.6, 24, r.z0 + 1, x + 0.6, 26, r.z1 - 1, 2);
  b.span(M.machine, -127, 24.6, 6, -63, 26.2, 7.6, 2);
  b.span(M.trim, -98, 20, 6.4, -96, 24.6, 7.2); b.span(M.amber, -98.4, 19.6, 6.2, -95.6, 20, 7.4);
  const group = b.build('hangar');

  // space shield across the mouth
  const shield = createHoloMaterial({ color: 0x3f8cff, opacity: 0.22, flicker: 0.5 }); ctx.clock.register(shield);
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(50, 22), shield); sp.position.set(-95, 11, 49.8); sp.renderOrder = 3; group.add(sp);
  const sframe = new Batch(1);
  sframe.span(M.strip, -120.3, 0, 49.6, -119.9, 22, 50.0); sframe.span(M.strip, -70.1, 0, 49.6, -69.7, 22, 50.0); sframe.span(M.strip, -120.3, 22, 49.6, -69.7, 22.3, 50.0);
  group.add(sframe.build('shieldFrame'));
  const dw = new Door(doors.find(d => d.id === 'hangarW')!, M); group.add(dw.group);

  // project pedestals
  const its: RoomModule['interactables'] = []; const ups: ((dt: number, t: number, c: THREE.Camera) => void)[] = [];
  const peds = hangarPedestals();
  projects.forEach((p, i) => {
    const pos = peds[i];
    const t = createTerminal(ctx, { id: 'project:' + p.id, label: `${p.name} — project module`, x: pos.x, z: pos.z, yaw: pos.yaw, y: 2.2, panel: { code: `R&D MODULE ${String(i + 1).padStart(2, '0')}`, title: p.name, subtitle: p.category.split('·')[0].trim(), status: p.statusText.split('·')[0].trim().toUpperCase(), hint: 'OPEN MODULE ▸', width: 1024, height: 576 }, emblem: EMBLEMS[i % EMBLEMS.length], onActivate: () => ctx.open('projects', p.id), reach: 5.5, scale: 1.4 });
    group.add(t.group); its.push(t.interactable); ups.push(t.update);
  });
  void rnd;
  return { group, interactables: its, doors: [dw], update: (dt, t, c) => ups.forEach(u => u(dt, t, c)) };
}
