import * as THREE from 'three';
import { createHoloMaterial } from './holoMaterial';
import { createBeam, createParticles, panelTexture, nameTexture } from './parts';
import type { BuildCtx, Interactable } from '../world/types';
import { markInteractive } from '../world/types';
import { projects, person } from '../data/portfolio';
import { smooth, clamp } from '../core/rng';

/**
 * The command table: a physical projector that casts the introduction
 * hologram plus a ring of seven selectable section panels.
 * `setPower(p)` (0..1) drives the activation sequence used by the intro.
 */
export class CommandHologram {
  group = new THREE.Group();
  interactables: Interactable[] = [];
  private name: THREE.Mesh; private nameMat: THREE.ShaderMaterial;
  private beam: THREE.Mesh; private beamMat: THREE.ShaderMaterial;
  private tiles: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; hover: number; target: number; angle: number }[] = [];
  private ring = new THREE.Group();
  private spinners: THREE.Mesh[] = [];
  private parts: THREE.Points; private glow: THREE.PointLight;
  power = 0;
  private spin = 0;

  constructor(private ctx: BuildCtx) {
    const M = ctx.M, g = this.group;
    // physical table
    const prof = [[0.01, 0], [2.9, 0], [3.0, 0.08], [2.8, 0.22], [2.45, 0.5], [2.3, 0.86], [2.38, 0.95], [2.1, 1.0], [1.95, 1.04], [0.01, 1.04]].map(([x, y]) => new THREE.Vector2(x, y));
    const drum = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), M.holoBase);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.9, 0.22, 72), M.trim); dais.position.y = 0.11;
    const daisRim = new THREE.Mesh(new THREE.TorusGeometry(7.62, 0.035, 8, 96), M.strip); daisRim.rotation.x = Math.PI / 2; daisRim.position.y = 0.23;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.03, 8, 64), M.strip); rim.rotation.x = Math.PI / 2; rim.position.y = 1.05;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), M.engineCore); lens.rotation.x = -Math.PI / 2; lens.position.y = 1.045;
    drum.position.y = 0.22; g.add(dais, daisRim, drum, rim, lens);
    for (const [r, s] of [[0.8, 0.02], [1.15, 0.03], [1.5, 0.025]] as [number, number][]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, s, 8, 64), M.strip); t.rotation.x = Math.PI / 2; t.position.y = 1.07 + 0.22; g.add(t); this.spinners.push(t);
    }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.1), i % 5 === 0 ? M.amber : M.stripDim); s.position.set(Math.cos(a) * 2.2, 1.02, Math.sin(a) * 2.2); s.rotation.y = -a; g.add(s); }

    this.beam = createBeam(1.1, 0.35, 2.4, ctx.clock, 1.1); this.beam.position.y = 1.27; this.beamMat = this.beam.material as THREE.ShaderMaterial; g.add(this.beam);
    this.parts = createParticles(Math.floor(380 * ctx.q.particles), 1.6, 2.6, 99, 6); this.parts.position.y = 1.3; g.add(this.parts);

    // name hologram (billboards around Y)
    const tex = nameTexture([
      { text: person.name.toUpperCase(), size: 150, weight: '600', spacing: 8 },
      { text: person.title, size: 64, weight: '400', color: 'rgba(160,220,255,1)' },
      { text: person.org, size: 56, weight: '500', mono: true, color: 'rgba(130,200,255,1)', spacing: 6 },
    ]);
    this.nameMat = ctx.clock.register(createHoloMaterial({ map: tex, color: 0x7fd0ff, reveal: 0 }));
    this.name = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.3 * 640 / 2048), this.nameMat); this.name.position.y = 3.7; this.name.renderOrder = 6; g.add(this.name);

    // selection ring of section panels
    this.ring.position.y = 2.2; g.add(this.ring);
    const R = 3.8;
    projects.forEach((p, i) => {
      const a = (i / projects.length) * Math.PI * 2;
      const tex = panelTexture({ code: `PROJECT ${String(i + 1).padStart(2, '0')}`, title: p.name, subtitle: p.statusText.split('·')[0].trim(), width: 640, height: 362 });
      const mat = ctx.clock.register(createHoloMaterial({ map: tex, color: 0x8fc6ff, reveal: 0, opacity: 0.8, flicker: 0.3 }));
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.96), mat);
      mesh.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); mesh.rotation.y = a; mesh.renderOrder = 5; mesh.rotation.x = -0.1;
      this.ring.add(mesh); markInteractive(mesh);
      const tile = { mesh, mat, hover: 0, target: 0, angle: a }; this.tiles.push(tile);
      this.interactables.push({ id: 'project:' + p.id, label: `Project — ${p.name}`, verb: 'Open', object: mesh, reach: 16, activate: () => ctx.open('projects', p.id), setHover: on => { tile.target = on ? 1 : 0; } });
    });
    // guide ring line
    const gl = new THREE.Mesh(new THREE.TorusGeometry(R + 0.15, 0.01, 6, 128), M.stripDim); gl.rotation.x = Math.PI / 2; gl.position.y = 2.2 - 0.5; g.add(gl);
    this.glow = new THREE.PointLight(0x4aa8ff, 0, 14, 1.6); this.glow.position.y = 2.6; g.add(this.glow);
    this.setPower(0);
  }

  /** 0 = dormant, 1 = fully projecting. Staged: beam → name → section ring. */
  setPower(p: number) {
    this.power = p;
    const beam = clamp(p / 0.35, 0, 1), name = clamp((p - 0.3) / 0.35, 0, 1);
    this.beamMat.uniforms.uReveal.value = smooth(beam);
    this.beamMat.uniforms.uOpacity.value = 1.1 * smooth(beam);
    this.nameMat.uniforms.uReveal.value = smooth(name);
    this.tiles.forEach((t, i) => { t.mat.uniforms.uReveal.value = smooth(clamp((p - 0.62 - i * 0.04) / 0.28, 0, 1)); });
    (this.parts.material as THREE.ShaderMaterial).uniforms.uAlpha.value = smooth(beam);
    this.glow.intensity = 30 * smooth(beam);
    this.group.userData.power = p;
  }
  get ready() { return this.power >= 0.999; }

  update(dt: number, t: number, cam: THREE.Camera) {
    const calm = this.ctx.reducedMotion();
    this.spin += dt * (calm ? 0 : 0.35 * (0.2 + this.power));
    this.spinners.forEach((s, i) => { s.rotation.z = this.spin * (i % 2 ? -1.6 : 1.2); });
    if (!calm && this.power > 0.99) this.ring.rotation.y += dt * 0.045;
    const wp = new THREE.Vector3(); this.group.getWorldPosition(wp);
    this.name.rotation.y = Math.atan2(cam.position.x - wp.x, cam.position.z - wp.z);
    this.name.position.y = 3.7 + (calm ? 0 : Math.sin(t * 0.9) * 0.03);
    for (const tl of this.tiles) { tl.hover += (tl.target - tl.hover) * Math.min(1, dt * 10); tl.mat.uniforms.uHover.value = tl.hover; }
    (this.parts.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
  }
}
