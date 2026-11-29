import * as THREE from 'three';
import { Batch } from '../geo';
import { wallRun, floorAndCeiling, ceilingStructure } from '../components';
import { rooms, walls, destinations } from '../layout';
import type { BuildCtx, RoomModule } from '../types';
import { createTerminal } from '../../holo/terminal';
import { sections } from '../../data/portfolio';
import { mulberry32 } from '../../core/rng';

/** Records Annex: archive cabinets and four record terminals (about, service records, publications, résumé). */
export function buildAnnex(ctx: BuildCtx): RoomModule {
  const M = ctx.M, r = rooms.annex, b = new Batch(2.5), rnd = mulberry32(77);
  for (const w of walls.filter(w => ['annexS', 'annexE', 'annexN'].includes(w.id))) wallRun(b, M, w, { ribEvery: 4 });
  floorAndCeiling(b, M, r);
  ceilingStructure(b, M, r, { spacing: 4, depth: 0.8, panelRows: 2 });
  const cab = (x: number, z: number, yaw: number) => {
    b.box(M.machine, 1.2, 2.7, 1.3, x, 1.35, z, yaw, 1.5);
    const s = Math.sin(yaw), c = Math.cos(yaw);
    for (let i = 0; i < 6; i++) {
      const y = 0.35 + i * 0.42, fx = x + s * 0.66, fz = z + c * 0.66;
      b.box(M.trim, 1.0, 0.36, 0.05, fx, y, fz, yaw);
      b.box(rnd() < 0.15 ? M.amber : M.stripDim, 0.14, 0.04, 0.03, fx + c * 0.3, y + 0.1, fz - s * 0.3, yaw);
    }
  };
  for (let x = 6.1; x < 34.5; x += 1.25) cab(x, -56.9, 0);                         // south wall, faces +z
  for (let z = -56.4; z < -32.5; z += 1.25) cab(34.2, z, -Math.PI / 2);          // east wall, faces -x
  for (let z = -56.4; z < -47.5; z += 1.25) cab(6.1, z, Math.PI / 2);            // west wall, faces +x
  // reading plinth in the middle: low bench
  b.span(M.machine, 14, 0, -50, 26, 0.55, -48.6, 1.5); b.span(M.machine, 14, 0, -42, 26, 0.55, -40.6, 1.5);
  const group = b.build('annex');

  const its = [] as RoomModule['interactables']; const updaters: ((dt: number, t: number, c: THREE.Camera) => void)[] = [];
  for (const id of ['about', 'experience', 'publications', 'resume']) {
    const s = sections.find(x => x.id === id)!; const d = destinations.find(x => x.id === id)!;
    const t = createTerminal(ctx, { id: 'terminal:' + id, label: `${s.code} — ${s.label}`, x: d.x, z: -31.4, yaw: Math.PI, y: 2.0, panel: { code: s.code, title: s.label, subtitle: s.subtitle, hint: 'ACCESS ▸', width: 1024, height: 576 }, onActivate: () => ctx.open(id), reach: 4.6, scale: 1.25 });
    group.add(t.group); its.push(t.interactable); updaters.push(t.update);
  }
  return { group, interactables: its, update: (dt, t, c) => updaters.forEach(u => u(dt, t, c)) };
}
