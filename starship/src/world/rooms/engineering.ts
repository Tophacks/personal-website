import * as THREE from 'three';
import { Batch } from '../geo';
import { wallRun, floorAndCeiling, ceilingStructure, addConsole, Door } from '../components';
import { rooms, walls, doors } from '../layout';
import type { BuildCtx, RoomModule } from '../types';
import { SkillsGraph } from '../../holo/skillsGraph';

/** Engineering Bay: reactor column, pipe banks, catwalk, and the skills evidence-graph projector. */
export function buildEngineering(ctx: BuildCtx): RoomModule & { graph: SkillsGraph } {
  const M = ctx.M, r = rooms.engineering, b = new Batch(2.5);
  for (const w of walls.filter(w => ['corrE-N', 'corrE-S', 'engW', 'engE', 'engS', 'engN'].includes(w.id))) wallRun(b, M, w, { ribEvery: 6 });
  floorAndCeiling(b, M, rooms.corrE); floorAndCeiling(b, M, r);
  ceilingStructure(b, M, rooms.corrE, { spacing: 4, depth: 0.7, panelRows: 1 });
  ceilingStructure(b, M, r, { spacing: 6, depth: 1.4, panelRows: 3 });

  // pipe banks along walls (match collision boxes in layout.ts)
  const pipe = (x: number, z: number, rad: number) => { b.cyl(M.machine, rad, rad, 18, x, 9, z, 10, 1.5); for (let y = 2; y < 17; y += 3.2) b.cyl(M.trim, rad * 1.25, rad * 1.25, 0.18, x, y, z, 10, 1.5); };
  for (let z = -17.6; z < -3.5; z += 0.95) pipe(57.9, z, 0.28);
  for (let z = 7.6; z < 38; z += 0.95) pipe(57.9, z, 0.28);
  for (let z = -17.6; z < 38; z += 0.95) pipe(104.3, z, 0.28);
  // overhead conduits and catwalk
  for (let z = -16; z <= 36; z += 8) { b.add(M.machine, new THREE.CylinderGeometry(0.45, 0.45, 50, 12), 81, 16.4, z, 0, 0, Math.PI / 2, 1.5); }
  b.span(M.trim, 57, 9.8, -20, 59, 10.2, 40); b.span(M.trim, 103, 9.8, -20, 105, 10.2, 40);
  for (let z = -18; z < 40; z += 3) { b.span(M.strip, 57, 10.2, z, 57.04, 11.1, z + 0.08); }
  // consoles on the south wall
  for (let x = 62; x <= 100; x += 6) addConsole(b, M, x, -18.6, 0, { w: 3.4, seed: 400 + x });
  // reactor platform
  b.cyl(M.machine, 5.2, 5.2, 0.5, 92, 0.25, 10, 40, 3); b.cyl(M.trim, 5.35, 5.35, 0.12, 92, 0.56, 10, 40, 3);
  const rc = new THREE.TorusGeometry(5.0, 0.04, 6, 80); rc.rotateX(Math.PI / 2); b.add(M.amber, rc, 92, 0.62, 10, 0, 0, 0, 1, false);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.cyl(M.machine, 0.33, 0.33, 17.5, 92 + Math.cos(a) * 2.35, 8.75, 10 + Math.sin(a) * 2.35, 10, 1.5); }
  b.cyl(M.trim, 3.2, 3.2, 0.5, 92, 17.7, 10, 24, 2);
  const group = b.build('engineering');

  // reactor core: glowing column + rotating collars
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 16, 24, 1, true), M.reactor); core.position.set(92, 8.6, 10); group.add(core);
  const collars: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.16, 10, 36), M.machine); c.rotation.x = Math.PI / 2; c.position.set(92, 2.4 + i * 3.1, 10); group.add(c); collars.push(c); }

  // windows (north)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(38, 8), M.glass); glass.position.set(81, 9, 40); glass.renderOrder = 2; group.add(glass);
  const door = new Door(doors.find(d => d.id === 'engineeringE')!, M); group.add(door.group);

  const graph = new SkillsGraph(ctx, 78, 10); group.add(graph.group);
  return {
    group, graph, doors: [door], interactables: graph.interactables,
    update: (dt, t, cam) => {
      graph.update(dt, t, cam);
      if (!ctx.reducedMotion()) collars.forEach((c, i) => { c.rotation.z += dt * 0.25 * (i % 2 ? 1 : -1); });
      core.scale.set(1 + Math.sin(t * 2) * 0.03, 1, 1 + Math.sin(t * 2) * 0.03);
    },
  };
}
