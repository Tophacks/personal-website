import * as THREE from 'three';
import { Batch } from '../geo';
import { wallRun, floorAndCeiling, ceilingStructure, Door } from '../components';
import { rooms, walls, doors } from '../layout';
import type { BuildCtx, RoomModule } from '../types';
import { createHoloMaterial } from '../../holo/holoMaterial';

/** Docking approach: airlock force-field, three bulkhead arches and the two blast doors. */
export function buildEntry(ctx: BuildCtx): RoomModule {
  const M = ctx.M, r = rooms.entry, b = new Batch(2.5);
  for (const w of walls.filter(w => ['entryW', 'entryE-annexW'].includes(w.id))) wallRun(b, M, w, { ribEvery: 4 });
  floorAndCeiling(b, M, r);
  ceilingStructure(b, M, r, { spacing: 4.2, depth: 1.0, panelRows: 2 });
  // bulkhead arches
  for (const z of [-54, -42, -30]) {
    for (const s of [-1, 1]) { b.span(M.machine, s * 4.3 - 0.45, 0, z - 0.6, s * 4.3 + 0.45, 8.6, z + 0.6, 2); b.span(M.strip, s * 3.82, 1.0, z - 0.45, s * 3.86, 7.5, z + 0.45); }
    b.span(M.trim, -4.8, 8.6, z - 0.8, 4.8, 9.4, z + 0.8, 2);
    b.span(M.amber, -0.5, 8.5, z - 0.3, 0.5, 8.6, z + 0.3);
  }
  // centre floor guide strip (restrained)
  b.span(M.stripDim, -0.08, 0, r.z0 + 1, 0.08, 0.012, r.z1 - 0.5);
  // airlock frame
  const az = r.z0;
  b.span(M.trim, -6.0, -0.5, az - 0.9, 6.0, 0.4, az + 1.2, 2); b.span(M.trim, -6.0, 8, az - 0.9, 6.0, 10.2, az + 1.2, 2);
  b.span(M.machine, -6.0, 0, az - 0.9, -5.0, 8, az + 1.2, 2); b.span(M.machine, 5.0, 0, az - 0.9, 6.0, 8, az + 1.2, 2);
  for (let i = 0; i < 6; i++) { b.span(M.amber, -5.9, 0.6 + i * 1.2, az - 1.0, -5.75, 1.0 + i * 1.2, az - 0.9); b.span(M.amber, 5.75, 0.6 + i * 1.2, az - 1.0, 5.9, 1.0 + i * 1.2, az - 0.9); }
  const group = b.build('entry');
  // force field across the airlock
  const ff = createHoloMaterial({ color: 0x4aa0ff, opacity: 0.38, flicker: 0.6 }); ctx.clock.register(ff);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), ff); field.position.set(0, 4, az + 0.15); field.renderOrder = 3; group.add(field);

  const door = new Door(doors.find(d => d.id === 'blast')!, M);
  const annex = new Door(doors.find(d => d.id === 'annex')!, M);
  group.add(door.group, annex.group);
  // blast door detailing: heavy frame + header
  const fb = new Batch(1.5);
  fb.span(M.trim, -5.9, 9.8, -20.7, 5.9, 11.0, -19.3); fb.span(M.machine, -6.9, 0, -20.8, -5.2, 11.0, -19.2); fb.span(M.machine, 5.2, 0, -20.8, 6.9, 11.0, -19.2);
  for (let i = 0; i < 5; i++) { fb.span(M.amber, -6.6, 1 + i * 2, -20.85, -6.3, 1.8 + i * 2, -20.8); fb.span(M.amber, 6.3, 1 + i * 2, -20.85, 6.6, 1.8 + i * 2, -20.8); }
  group.add(fb.build('blastFrame'));
  return { group, interactables: [], doors: [door, annex] };
}
