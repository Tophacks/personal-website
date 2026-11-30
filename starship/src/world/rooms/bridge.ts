import * as THREE from 'three';
import { Batch } from '../geo';
import { bev, wallRun, floorAndCeiling, ceilingStructure, addConsole, pillar } from '../components';
import { bridge, walls, stations, WINDOW } from '../layout';
import type { BuildCtx, RoomModule } from '../types';
import { CommandHologram } from '../../holo/commandHologram';
import { createStation } from '../../holo/station';
import { SkillsGraph } from '../../holo/skillsGraph';

const SUBTITLES: Record<string, string> = { about: 'Background · education', experience: 'Timeline', publications: 'Articles · interests', resume: 'Four PDF versions', contact: 'Email · GitHub' };

/** The command bridge: panoramic windows, crew banks, command table, and every portfolio system as a holographic station. */
export function buildBridge(ctx: BuildCtx): RoomModule & { hologram: CommandHologram; graph: SkillsGraph } {
  const M = ctx.M, r = bridge, b = new Batch(2.5);
  for (const w of walls) wallRun(b, M, w, { ribEvery: 5 });
  floorAndCeiling(b, M, r); ceilingStructure(b, M, r);
  // crew banks hugging the side walls, plus the window ledge
  for (let i = 0; i < 12; i++) { const z = -15.6 + i * 3.35; addConsole(b, M, -28.55, z, Math.PI / 2, { w: 3.2, seed: 100 + i }); addConsole(b, M, 28.55, z, -Math.PI / 2, { w: 3.2, seed: 200 + i }); }
  for (let x = -23; x <= 23; x += 3.3) { if (Math.abs(x) < 8) continue; addConsole(b, M, x, 24.9, Math.PI, { w: 3.1, d: 1.1, seed: 300 + Math.round(x) }); }
  for (const [x, z] of [[-18, -14], [18, -14], [-18, 16], [18, 16]]) pillar(b, M, x, z, r.height, 0.55);
  // inlaid guide rings + aisle
  for (const rr of [4.6, 6.2]) { const t = new THREE.TorusGeometry(rr, 0.03, 4, 96); t.rotateX(Math.PI / 2); b.add(M.stripDim, t, 0, 0.235, 0, 0, 0, 0, 1, true); }
  // overhead command ring with spokes
  const rg = new THREE.TorusGeometry(5.6, 0.1, 10, 96); rg.rotateX(Math.PI / 2); b.add(M.strip, rg, 0, r.height - 0.9, 0, 0, 0, 0, 1, true);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; bev(b, M.trim, 0.28, 0.28, 4.6, Math.sin(a) * 8, r.height - 0.8, Math.cos(a) * 8, 0.1, a); }
  const group = b.build('bridge', { castShadow: true });

  // panoramic glass
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WINDOW.to - WINDOW.from, WINDOW.y1 - WINDOW.y0), M.glass); glass.position.set(0, (WINDOW.y0 + WINDOW.y1) / 2, 26); glass.renderOrder = 2; group.add(glass);

  const hologram = new CommandHologram(ctx); group.add(hologram.group);
  const interactables = [...hologram.interactables]; const ups: ((dt: number, t: number, c: THREE.Camera) => void)[] = [];
  let graph!: SkillsGraph;
  for (const st of stations) {
    if (st.kind === 'projector') { graph = new SkillsGraph(ctx, st.x, st.z); group.add(graph.group); interactables.push(...graph.interactables); continue; }
    const s = createStation(ctx, st, SUBTITLES[st.id] ?? ''); group.add(s.group); interactables.push(s.interactable); ups.push(s.update);
  }
  // one shadow-casting key light over the table
  const spot = new THREE.SpotLight(0xcfe4ff, 520, 40, 0.62, 0.85, 1.6); spot.position.set(0, 14, 0); spot.target.position.set(0, 0, 0);
  spot.castShadow = ctx.q.shadows; spot.shadow.mapSize.set(ctx.q.shadowMap, ctx.q.shadowMap); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.05; spot.shadow.camera.near = 2; spot.shadow.camera.far = 30;
  group.add(spot, spot.target);
  return { group, hologram, graph, interactables, update: (dt, t, cam) => { hologram.update(dt, t, cam); graph.update(dt, t, cam); ups.forEach(u => u(dt, t, cam)); } };
}
