import * as THREE from 'three';
import { createHoloMaterial } from './holoMaterial';
import { createBeam, createParticles, FONT_DISPLAY, FONT_MONO } from './parts';
import type { BuildCtx, Interactable } from '../world/types';
import { markInteractive } from '../world/types';
import { skills, projects } from '../data/portfolio';

function labelSprite(text: string, color: string, size = 0.34, mono = false): THREE.Sprite {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d')!; g.font = `${mono ? 500 : 600} 44px ${mono ? FONT_MONO : FONT_DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(70,160,255,0.95)'; g.shadowBlur = 14; g.fillStyle = color; g.fillText(text, 256, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.set(size * 5.33, size, 1); return s;
}

/**
 * Engineering Systems: an interactive evidence graph. Skills (inner ring) link to
 * the projects (outer ring) whose case studies cite them. No proficiency numbers
 * are shown or implied — the graph shows only documented evidence.
 */
export class SkillsGraph {
  group = new THREE.Group();
  interactables: Interactable[] = [];
  private nodes: { id: string; mesh: THREE.Mesh; base: THREE.Vector3; hover: number; target: number; kind: 'skill' | 'project'; mat: THREE.MeshBasicMaterial; label: THREE.Sprite }[] = [];
  private lines: THREE.LineSegments; private colors: Float32Array; private links: [number, number, string, string][] = [];
  private rotor = new THREE.Group();
  selected: string | null = null;
  private hoverId: string | null = null;

  constructor(private ctx: BuildCtx, x: number, z: number) {
    const M = ctx.M, g = this.group; g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.8, 24), M.holoBase); base.position.y = 0.4;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.1, 0.12, 24), M.machine); cap.position.y = 0.86;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 8, 48), M.strip); ring.rotation.x = Math.PI / 2; ring.position.y = 0.93;
    g.add(base, cap, ring);
    const beam = createBeam(0.9, 0.3, 1.6, ctx.clock, 1.0); beam.position.y = 0.95; g.add(beam);
    const parts = createParticles(Math.floor(220 * ctx.q.particles), 3.4, 3.4, 55, 5); parts.position.y = 0.6; g.add(parts);
    (this.group.userData as any).parts = parts;
    g.add(this.rotor); this.rotor.position.y = 2.15;

    const Ri = 1.45, Ro = 2.9;
    const sMat = (c: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2), toneMapped: false, transparent: true, opacity: 0.95 });
    skills.forEach((s, i) => {
      const a = (i / skills.length) * Math.PI * 2;
      const mat = sMat(0x62b8ff);
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), mat);
      const p = new THREE.Vector3(Math.cos(a) * Ri, Math.sin(a * 3) * 0.12, Math.sin(a) * Ri); mesh.position.copy(p);
      const label = labelSprite(s.name, 'rgba(210,240,255,1)', 0.2); label.position.copy(p).add(new THREE.Vector3(Math.cos(a) * 0.5, 0.3, Math.sin(a) * 0.5));
      this.rotor.add(mesh, label); markInteractive(mesh);
      const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); wrap.position.copy(p); this.rotor.add(wrap); markInteractive(wrap);
      const n = { id: s.id, mesh, base: p, hover: 0, target: 0, kind: 'skill' as const, mat, label };
      this.nodes.push(n);
      this.interactables.push({ id: 'skill:' + s.id, label: `Skill — ${s.name}`, verb: 'Inspect', object: wrap, reach: 14, activate: () => { this.selected = s.id; ctx.open('skills', s.id); }, setHover: on => { n.target = on ? 1 : 0; this.hoverId = on ? s.id : (this.hoverId === s.id ? null : this.hoverId); } });
    });
    projects.forEach((pr, i) => {
      const a = (i / projects.length) * Math.PI * 2 + 0.2;
      const mat = sMat(0x9fe0ff);
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), mat);
      const p = new THREE.Vector3(Math.cos(a) * Ro, Math.sin(a * 2) * 0.35, Math.sin(a) * Ro); mesh.position.copy(p);
      const label = labelSprite(pr.name, 'rgba(150,215,255,1)', 0.16, true); label.position.copy(p).add(new THREE.Vector3(Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42));
      this.rotor.add(mesh, label);
      this.nodes.push({ id: pr.id, mesh, base: p, hover: 0, target: 0, kind: 'project', mat, label });
    });
    // links
    const pos: number[] = [], col: number[] = [];
    const idx = (id: string) => this.nodes.findIndex(n => n.id === id);
    for (const s of skills) for (const pid of s.evidence) {
      const a = idx(s.id), b = idx(pid); if (a < 0 || b < 0) continue;
      this.links.push([a, b, s.id, pid]);
      pos.push(...this.nodes[a].base.toArray(), ...this.nodes[b].base.toArray()); col.push(0.12, 0.28, 0.5, 0.12, 0.28, 0.5);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.colors = new Float32Array(col); lg.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.rotor.add(this.lines);
    // ground rings
    for (const r of [Ri, Ro]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.01, 6, 96), M.stripDim); t.rotation.x = Math.PI / 2; t.position.y = -0.55; this.rotor.add(t); }
  }

  /** highlight links for a skill id (from hover or the open reader) */
  focus(id: string | null) { this.selected = id; }

  update(dt: number, t: number, cam: THREE.Camera) {
    if (!this.ctx.reducedMotion()) this.rotor.rotation.y += dt * 0.06;
    const active = this.hoverId ?? this.selected;
    // link colors
    for (let i = 0; i < this.links.length; i++) {
      const [, , sid, pid] = this.links[i];
      const on = active && (sid === active || pid === active);
      const k = on ? 1 : active ? 0.25 : 0.55;
      const c = on ? [0.45 * 1.6, 0.85 * 1.6, 1.0 * 1.6] : [0.12, 0.28, 0.5];
      for (let v = 0; v < 2; v++) { this.colors[(i * 2 + v) * 3] = c[0] * k; this.colors[(i * 2 + v) * 3 + 1] = c[1] * k; this.colors[(i * 2 + v) * 3 + 2] = c[2] * k; }
    }
    (this.lines.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    const linkedProjects = new Set<string>(); const linkedSkills = new Set<string>();
    if (active) for (const [, , sid, pid] of this.links) { if (sid === active) linkedProjects.add(pid); if (pid === active) linkedSkills.add(sid); }
    for (const n of this.nodes) {
      n.hover += (n.target - n.hover) * Math.min(1, dt * 10);
      const lit = n.id === active || linkedProjects.has(n.id) || linkedSkills.has(n.id);
      const s = 1 + n.hover * 0.7 + (lit ? 0.35 : 0) + (this.ctx.reducedMotion() ? 0 : Math.sin(t * 1.5 + n.base.x * 3) * 0.04);
      n.mesh.scale.setScalar(s);
      n.mat.opacity = active && !lit ? 0.35 : 0.95;
      n.label.material.opacity = active && !lit ? 0.25 : 1;
      n.mesh.rotation.y += dt * 0.8;
    }
    // sprites need cam only for sizing; Three handles billboarding
    void cam;
    ((this.group.userData as any).parts.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
  }
}
