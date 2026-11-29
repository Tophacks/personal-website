import * as THREE from 'three';
import { Batch } from '../geo';
import { wallRun, floorAndCeiling, ceilingStructure, addConsole, pillar, Door } from '../components';
import { rooms, walls, doors } from '../layout';
import type { BuildCtx, RoomModule } from '../types';
import { CommandHologram } from '../../holo/commandHologram';
import { createTerminal } from '../../holo/terminal';
import { sections } from '../../data/portfolio';

/** Imperial command chamber: crew banks, panoramic observation windows, command table with the hologram. */
export function buildChamber(ctx: BuildCtx): RoomModule & { hologram: CommandHologram } {
  const M = ctx.M, r = rooms.chamber, b = new Batch(2.5);
  for (const w of walls.filter(w => ['chamberS', 'chamberN', 'chamberW', 'chamberE'].includes(w.id))) wallRun(b, M, w, { ribEvery: 5 });
  floorAndCeiling(b, M, r);
  ceilingStructure(b, M, r, { spacing: 5.75, depth: 1.2, panelRows: 3 });

  // crew banks hugging the side walls (gaps at the doors)
  const bankW = [-15.35, -12.05, -8.75, -5.45, 8.25, 11.55, 14.85, 18.15, 21.45];
  bankW.forEach((z, i) => { addConsole(b, M, -28.55, z, Math.PI / 2, { w: 3.2, seed: 100 + i }); addConsole(b, M, 28.55, z, -Math.PI / 2, { w: 3.2, seed: 200 + i }); });
  // window ledge consoles (face into the room)
  for (let x = -23; x <= 23; x += 3.3) { if (Math.abs(x) < 3) continue; addConsole(b, M, x, 24.9, Math.PI, { w: 3.1, d: 1.1, seed: 300 + Math.round(x) }); }
  // columns
  for (const [x, z] of [[-18, -14], [18, -14], [-18, 16], [18, 16]]) pillar(b, M, x, z, 16, 0.6);
  // floor inlays: rings around the table + aisle guides
  for (const rr of [3.5, 5.6]) {
    const t = new THREE.TorusGeometry(rr, 0.045, 4, 96); t.rotateX(Math.PI / 2); b.add(M.stripDim, t, 0, 0.02, 0, 0, 0, 0, 1, false);
  }
  b.span(M.stripDim, -2.6, 0, -19.5, -2.5, 0.012, -5.8); b.span(M.stripDim, 2.5, 0, -19.5, 2.6, 0.012, -5.8);
  // overhead command ring
  const ringG = new THREE.TorusGeometry(5.4, 0.12, 8, 96); ringG.rotateX(Math.PI / 2); b.add(M.strip, ringG, 0, 14.6, 0, 0, 0, 0, 1, false);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(M.trim, 0.3, 0.3, 5, Math.cos(a) * 8, 14.8, Math.sin(a) * 8, -a + Math.PI / 2, 1.5); }
  const group = b.build('chamber', { castShadow: true });

  // observation windows (glass)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(52, 10.6), M.glass); glass.position.set(0, 7.7, 26); glass.renderOrder = 2; group.add(glass);

  // doors
  const dW = new Door(doors.find(d => d.id === 'chamberW')!, M), dE = new Door(doors.find(d => d.id === 'chamberE')!, M);
  group.add(dW.group, dE.group);

  // command table + hologram
  const hologram = new CommandHologram(ctx); group.add(hologram.group);

  // communications pedestal at the windows
  const s = sections.find(x => x.id === 'contact')!;
  const comm = createTerminal(ctx, { id: 'comms', label: 'Communications terminal', x: 0, z: 22.4, yaw: 0, y: 2.1, panel: { code: s.code, title: s.label, subtitle: 'Email · GitHub · links', hint: 'ACCESS ▸', width: 1024, height: 576 }, onActivate: () => ctx.open('contact'), reach: 5.2, scale: 1.2 });
  group.add(comm.group);

  // shadow-casting key light over the table
  const spot = new THREE.SpotLight(0xcfe4ff, 520, 40, 0.62, 0.85, 1.6); spot.position.set(0, 15, 0); spot.target.position.set(0, 0, 0); spot.castShadow = ctx.q.shadows; spot.shadow.mapSize.set(ctx.q.shadowMap, ctx.q.shadowMap); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.05; spot.shadow.camera.near = 2; spot.shadow.camera.far = 30;
  group.add(spot, spot.target);

  return {
    group, hologram, doors: [dW, dE], interactables: [...hologram.interactables, comm.interactable],
    update: (dt, t, cam) => { hologram.update(dt, t, cam); comm.update(dt, t, cam); },
  };
}
