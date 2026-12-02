import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { detectCapabilities, type Capabilities, type QualityTier } from './core/capabilities';
import { TIERS, AdaptiveQuality } from './core/quality';
import { RenderPipeline } from './core/renderer';
import { AudioEngine } from './core/audio';
import { Input } from './core/input';
import { createMaterials, type Mats } from './world/materials';
import { Exterior } from './world/exterior';
import { loadModel, loadEnvironment, prepare } from './assets/models';
import { Sky } from './world/sky';
import { LightPool } from './world/lightpool';
import { HoloClock } from './holo/holoMaterial';
import { Collision } from './nav/collision';
import { Player } from './nav/player';
import { Interactions } from './nav/interaction';
import { IntroDirector } from './cinematic/director';
import { Hud } from './ui/hud';
import { Reader } from './ui/reader';
import type { SectionId } from './ui/sections';
import { buildBridge } from './world/rooms/bridge';
import { destinations, findPath, SPAWN, type Destination } from './world/layout';
import type { BuildCtx, RoomModule } from './world/types';
import type { SkillsGraph } from './holo/skillsGraph';
import type { CommandHologram } from './holo/commandHologram';
import { sections } from './data/portfolio';
import { damp, clamp } from './core/rng';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const tick = () => new Promise<void>(r => setTimeout(r, 0));

/* ───────────── classic (accessible) mode ───────────── */
function enterClassic(reason?: string) {
  document.body.classList.add('classic-mode');
  const c = $('classic'); c.removeAttribute('inert'); $('app').setAttribute('hidden', ''); $('skip-classic').hidden = true;
  if (reason) { const n = document.createElement('p'); n.className = 'callout info'; n.textContent = reason; c.prepend(n); }
  document.title = document.title.replace(' · 3D Portfolio', ' · Portfolio');
  c.querySelector<HTMLElement>('h1')?.setAttribute('tabindex', '-1'); c.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  void loadFonts(); (window as any).__ship = { mode: 'classic' };
}
document.addEventListener('click', e => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-return-3d]')) { e.preventDefault(); const u = new URL(location.href); u.searchParams.delete('mode'); u.hash = ''; location.href = u.toString(); }
  const a = t.closest<HTMLAnchorElement>('a[href="#classic"]'); if (a) { e.preventDefault(); enterClassic(); history.replaceState(null, '', '#classic'); }
});
async function loadFonts() {
  const base = (f: string) => new URL('../assets/fonts/' + f, document.baseURI).toString();
  const faces: [string, string, string][] = [['Space Grotesk', 'space-grotesk-latin-500-normal.woff2', '500'], ['Space Grotesk', 'space-grotesk-latin-700-normal.woff2', '700'], ['IBM Plex Mono', 'ibm-plex-mono-latin-500-normal.woff2', '500'], ['DM Sans', 'dm-sans-latin-400-normal.woff2', '400'], ['DM Sans', 'dm-sans-latin-500-normal.woff2', '500']];
  await Promise.all(faces.map(async ([fam, file, w]) => { try { const f = new FontFace(fam, `url(${base(file)})`, { weight: w, display: 'swap' }); await f.load(); document.fonts.add(f); } catch { /* system fonts */ } }));
}

/* ───────────── main app ───────────── */
class App {
  caps: Capabilities; tier: QualityTier; auto = true;
  pipeline!: RenderPipeline; sceneExt = new THREE.Scene(); sceneInt = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(72, 1, 0.1, 7000);
  M!: Mats; clock = new HoloClock(); audio = new AudioEngine();
  input!: Input; collision = new Collision(); player = new Player(this.collision); interactions = new Interactions();
  hud = new Hud(); reader = new Reader();
  exterior!: Exterior; sky!: Sky; lights!: LightPool; director!: IntroDirector; sun!: THREE.DirectionalLight;
  hologram!: CommandHologram; graph!: SkillsGraph; bridgeMod!: RoomModule;
  state: 'boot' | 'intro' | 'play' = 'boot'; introDone = false;
  reduced = false; governor!: AdaptiveQuality; baseStrip!: THREE.Color; baseStripDim!: THREE.Color; lightPower = 1;
  frameTimes: number[] = []; lastStats = 0; showStats = false; heapMB = 0; fps = 60;
  travel: null | { pts: [number, number][]; i: number; speed: number; dest: Destination; wait: number; finalTurn: boolean } = null;
  private lastNear = 0.1; private time = 0; private last = 0; private last0 = 0; private lastRender = 0; private coverT = 0; private fadeIn = 0;
  debugCam: { p: THREE.Vector3; l: THREE.Vector3; fov: number } | null = null; activeDest: string | null = null; freezeNarrow = false;

  constructor(caps: Capabilities) {
    this.caps = caps; const q = params.get('quality') as QualityTier | null;
    this.tier = q && TIERS[q] ? q : caps.suggestedTier; this.auto = !(q && TIERS[q]); this.reduced = caps.reducedMotion;
  }
  ctx(): BuildCtx { return { M: this.M, clock: this.clock, q: TIERS[this.tier], audio: this.audio, open: (s, i) => this.openSection(s as SectionId, i), reducedMotion: () => this.reduced }; }

  /** vertical FOV adapted to the viewport: portrait phones get a taller FOV so the horizontal view stays usable */
  fitFov(v: number) { const a = this.camera.aspect; if (a >= 1.5) return v; const k = 1 + (1.5 - Math.max(a, 0.4)) * 0.42; return Math.min(v * k, 96); }
  framing() { const a = this.camera.aspect; return a >= 1.2 ? 1 : Math.min(1.9, 1 + (1.2 - Math.max(a, 0.4)) * 0.9); }

  async boot() {
    const q = TIERS[this.tier]; const h = this.hud;
    h.progress(6); await tick();
    const canvas = $<HTMLCanvasElement>('gl');
    this.pipeline = new RenderPipeline(canvas, q); this.input = new Input(canvas, $('hud'));
    document.body.classList.toggle('touch', this.caps.coarsePointer); document.body.classList.toggle('reduced-motion', this.reduced);
    this.clock.reducedMotion = this.reduced; this.reader.reducedMotion = this.reduced; this.player.settings.bob = !this.reduced;
    this.freezeNarrow = innerWidth < 720 || params.has('freeze');
    await loadFonts(); h.progress(18); await tick();
    this.M = createMaterials(this.caps.coarsePointer ? 512 : 1024);
    this.baseStrip = this.M.strip.color.clone(); this.baseStripDim = this.M.stripDim.color.clone();
    const pm = new THREE.PMREMGenerator(this.pipeline.renderer); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const hdr = params.has('procedural') ? null : await loadEnvironment(); const extEnv = hdr ? pm.fromEquirectangular(hdr).texture : env; hdr?.dispose();
    this.sceneExt.environment = extEnv; this.sceneInt.environment = env; this.envMap = hdr ? 'hdri' : 'room'; this.sceneExt.environmentIntensity = 0.14; this.sceneInt.environmentIntensity = 0.2; pm.dispose();
    h.progress(36); await tick();
    this.sky = new Sky(q.starCount); this.sceneExt.add(this.sky.group);
    this.exterior = new Exterior(this.M, q); this.exterior.setDetail(q.greebles); this.sceneExt.add(this.exterior.group);
    if (!params.has('procedural')) await this.loadShip(q.tier === 'high' && !this.caps.coarsePointer ? 'ship_hi' : 'ship_lo');
    this.sun = new THREE.DirectionalLight(0xfff3e4, 3.4); this.sun.position.set(560, 1000, 520); this.sun.target.position.set(0, -50, -40); this.sceneExt.add(this.sun, this.sun.target);
    const sc = this.sun.shadow.camera; sc.left = -380; sc.right = 380; sc.top = 380; sc.bottom = -380; sc.near = 200; sc.far = 2600; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 1.2;
    const rim = new THREE.DirectionalLight(0xa9bfe6, 0.9); rim.position.set(-700, 250, -900); this.sceneExt.add(rim);
    const fill = new THREE.DirectionalLight(0x5a6478, 0.35); fill.position.set(0, -500, 300); this.sceneExt.add(fill); this.sceneExt.add(new THREE.AmbientLight(0x1b2230, 0.55));
    h.progress(62); await tick();
    this.sceneInt.add(new THREE.AmbientLight(0x8aa0c0, 0.6)); this.sceneInt.add(new THREE.HemisphereLight(0xaac0e0, 0x10161e, 0.34));
    this.lights = new LightPool(this.sceneInt);
    this.bridgeMod = buildBridge(this.ctx()); this.hologram = (this.bridgeMod as any).hologram; this.graph = (this.bridgeMod as any).graph;
    this.sceneInt.add(this.bridgeMod.group); this.interactions.add(this.bridgeMod.interactables);
    h.progress(86); await tick();
    this.setupUI(); this.setupDirector(); this.setQuality(this.tier, true); this.resize(); window.addEventListener('resize', () => this.resize());
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw); this.hologram.setPower(0); this.expose();
    this.pipeline.renderer.setAnimationLoop(t => this.frame(t));
    h.progress(100);
    if (this.reduced || params.has('skip')) { this.state = 'intro'; this.director.skip(); } else { this.state = 'intro'; this.director.start(); h.skipIntro.hidden = false; }
  }

  setupDirector() {
    this.director = new IntroDirector({
      camera: this.camera, hologram: this.hologram, audio: this.audio, setInside: v => this.exterior.setInside(v), fade: v => this.hud.setFade(v),
      fitFov: v => this.fitFov(v), framing: () => this.framing(), onFinish: f => this.finishIntro(f),
    });
  }

  setupUI() {
    const h = this.hud, r = this.reader;
    r.onSound = k => this.audio.blip(k);
    r.onOpen = (s, item) => { this.input.enabled = false; this.input.exitLock(); this.input.keys.clear(); if (s === 'skills') this.graph.focus(item ?? null); };
    r.onClose = () => { this.input.enabled = this.state === 'play'; this.graph.focus(null); };
    h.onPanelClose = () => { this.input.enabled = this.state === 'play' && !r.isOpen; };
    $('nav-list').innerHTML = destinations.map(d => `<li><button data-dest="${d.id}"><span>${d.label}</span><span class="tag">${d.hotkey}</span></button></li>`).join('');
    $('nav-list').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-dest]'); if (b) { h.closePanel(false); this.input.enabled = true; this.travelTo(b.dataset.dest!); } });
    h.menuBtn.addEventListener('click', () => this.openPanel('navmenu')); $('nav-close').addEventListener('click', () => h.closePanel());
    $('btn-settings').addEventListener('click', () => this.openPanel('settings')); $('set-close').addEventListener('click', () => h.closePanel());
    $('btn-help').addEventListener('click', () => this.openPanel('help')); $('help-close').addEventListener('click', () => h.closePanel());
    $('btn-sound').addEventListener('click', () => this.toggleSound()); $('nav-sound').addEventListener('click', () => this.toggleSound());
    $<HTMLSelectElement>('set-quality').addEventListener('change', e => this.applyQualityChoice((e.target as HTMLSelectElement).value));
    $<HTMLInputElement>('set-sens').addEventListener('input', e => { this.player.settings.sensitivity = 0.0022 * parseFloat((e.target as HTMLInputElement).value); });
    $<HTMLInputElement>('set-bob').addEventListener('change', e => { this.player.settings.bob = (e.target as HTMLInputElement).checked; });
    $<HTMLInputElement>('set-invert').addEventListener('change', e => { this.player.settings.invertY = (e.target as HTMLInputElement).checked; });
    $<HTMLInputElement>('set-motion').addEventListener('change', e => this.setReduced((e.target as HTMLInputElement).checked));
    $<HTMLInputElement>('set-stats').addEventListener('change', e => this.setStats((e.target as HTMLInputElement).checked));
    $<HTMLInputElement>('set-sprint').addEventListener('change', e => { this.input.sprintToggle = (e.target as HTMLInputElement).checked; });
    $<HTMLInputElement>('set-motion').checked = this.reduced;
    h.skipIntro.addEventListener('click', () => this.director.skip());
    this.input.onClick = () => this.onPointerClick(); this.input.onTap = (x, y) => this.onTap(x, y);
    document.addEventListener('keydown', e => this.onKeyDown(e), true);
    $('hud').addEventListener('stick', ((e: CustomEvent) => { const s = $('stick'), k = s.querySelector('i') as HTMLElement; const d = e.detail; if (d.active) { if (d.x !== undefined) { s.style.left = d.x - 56 + 'px'; s.style.top = d.y - 56 + 'px'; s.style.bottom = 'auto'; } k.style.transform = `translate(${d.dx ?? 0}px,${d.dy ?? 0}px)`; } else { s.style.left = ''; s.style.top = ''; s.style.bottom = ''; k.style.transform = ''; } }) as EventListener);
    window.addEventListener('hashchange', () => this.applyHash());
  }

  setReduced(on: boolean) { this.reduced = on; this.clock.reducedMotion = on; this.reader.reducedMotion = on; this.player.settings.bob = !on; document.body.classList.toggle('reduced-motion', on); }
  setStats(on: boolean) { this.showStats = on; this.hud.stats.hidden = !on; $<HTMLInputElement>('set-stats').checked = on; }
  openPanel(id: string) { if (this.state !== 'play') return; this.input.enabled = false; this.input.exitLock(); this.input.keys.clear(); this.hud.showPanel(id); }
  openSection(id: SectionId, item?: string) { if (this.state !== 'play') return; this.hud.closePanel(false); this.travel = null; this.reader.open(id, item); }
  applyHash() { const m = location.hash.match(/^#\/(\w+)(?:\/([\w-]+))?/); if (m && sections.some(s => s.id === m[1]) && this.state === 'play') this.reader.open(m[1] as SectionId, m[2], 'overview', false); }
  async toggleSound() {
    await this.audio.setEnabled(!this.audio.enabled); const on = this.audio.enabled;
    const b = $('btn-sound'); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
    const n = $('nav-sound'); n.setAttribute('aria-pressed', String(on)); n.textContent = on ? 'Sound on' : 'Sound';
    if (on) { this.audio.blip('select'); if (this.state === 'intro') this.audio.engineRumble(Math.max(2, this.director.total - this.director.t)); }
  }
  /** Blender-authored hull (see blender/). Any failure keeps the procedural ship. */
  async loadShip(name: string) {
    try {
      const g = await loadModel(name, f => this.hud.progress(36 + f * 24));
      prepare(g.scene, { anisotropy: Math.min(8, this.pipeline.renderer.capabilities.getMaxAnisotropy()), envIntensity: 1 });
      if (!this.exterior.attachModel(g.scene)) console.warn('ship model has no Tower node; using procedural hull'); else this.shipModel = name;
    } catch (e) { console.warn('ship model unavailable; using procedural hull', e); }
  }
  shipModel = ''; envMap = '';
  applyQualityChoice(v: string) { if (v === 'auto') { this.auto = true; this.governor = new AdaptiveQuality(this.tier); } else { this.auto = false; this.setQuality(v as QualityTier); } $<HTMLSelectElement>('set-quality').value = v; }
  setQuality(t: QualityTier, initial = false) {
    this.tier = t; const q = TIERS[t];
    this.pipeline.setQuality(q, { ext: this.sceneExt, int: this.sceneInt, camera: this.camera });
    this.exterior.setDetail(q.greebles); this.sky.setPixelRatio(this.pipeline.pixelRatio);
    this.sun.castShadow = q.shadows; this.sun.shadow.mapSize.set(q.shadowMap * 2, q.shadowMap * 2); this.sun.shadow.map?.dispose(); (this.sun.shadow as { map: unknown }).map = null;
    if (!initial) { this.hud.toast('Graphics: ' + t + (this.auto ? ' (auto-adjusted)' : '')); this.resize(); }
    this.governor = new AdaptiveQuality(t, { slowMs: 26, fastMs: 12, window: 90, cooldownS: 5, upgradeAfterS: 15, allowUpgrade: this.auto });
  }

  finishIntro(f: { x: number; z: number; yaw: number; pitch: number }) {
    this.state = 'play'; this.introDone = true; this.exterior.setInside(true); this.hud.skipIntro.hidden = true;
    this.player.teleport(f.x, f.z, f.yaw, f.pitch); this.hud.showHud(true); this.input.enabled = true; if (!this.reduced) this.fadeIn = 0.6;
    this.hud.toast(this.caps.coarsePointer ? 'Drag to look · tap a hologram to open it' : 'Click to look around · M for the menu', 4200);
    this.applyHash(); if (!this.reader.isOpen) this.hud.menuBtn.focus({ preventScroll: true });
  }

  /* ───────── interaction ───────── */
  onKeyDown(e: KeyboardEvent) {
    if (this.hud.trapKey(e)) return;
    if (this.reader.isOpen) { if (e.key === 'Escape') { e.preventDefault(); this.reader.close(); } return; }
    if (this.state === 'intro') { if (e.key === 'Escape' || e.code === 'Space') { e.preventDefault(); this.director.skip(); } return; }
    if (this.state !== 'play') return;
    const t = e.target as HTMLElement; if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return; if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.code) {
      case 'KeyE': case 'NumpadEnter': this.useTarget(); break;
      case 'Enter': if (document.activeElement === document.body || document.activeElement === $('gl')) this.useTarget(); break;
      case 'KeyM': e.preventDefault(); this.openPanel('navmenu'); break;
      case 'KeyH': this.travelTo('projects'); break;
      case 'Backquote': this.setStats(!this.showStats); break;
      case 'Slash': if (e.shiftKey) this.openPanel('help'); break;
      case 'Escape': if (this.input.locked) this.input.exitLock(); break;
      default: { const m = e.code.match(/^(?:Digit|Numpad)([1-7])$/); if (m) this.openSection(sections[parseInt(m[1]) - 1].id as SectionId); }
    }
  }
  useTarget() { const t = this.interactions.current ?? this.interactions.nearest; if (t) { this.audio.blip('select'); t.activate(); } else this.audio.blip('deny'); }
  onPointerClick() {
    if (this.state !== 'play' || this.reader.isOpen || this.hud.openPanel) return;
    const t = this.interactions.current; if (t) { this.audio.blip('select'); t.activate(); } else this.input.requestLock();
  }
  onTap(x: number, y: number) {
    if (this.state !== 'play' || this.reader.isOpen || this.hud.openPanel) return;
    const r = $('gl').getBoundingClientRect();
    this.interactions.update(this.camera, { x: ((x - r.left) / r.width) * 2 - 1, y: -(((y - r.top) / r.height) * 2 - 1) }, this.player);
    const t = this.interactions.current; if (t) { this.audio.blip('select'); t.activate(); }
  }

  /* ───────── assisted navigation ───────── */
  travelTo(id: string) {
    if (this.state !== 'play') return; const d = destinations.find(x => x.id === id); if (!d) return;
    this.activeDest = id; this.travel = { pts: findPath(this.player.x, this.player.z, id, this.collision.segmentFree), i: 1, speed: 0, dest: d, wait: 0, finalTurn: false };
    this.audio.blip('hover'); if (this.reader.isOpen) this.reader.close();
  }
  private stepTravel(dt: number) {
    const tr = this.travel!, p = this.player;
    const c = this.input.axes(); if (Math.abs(c.x) + Math.abs(c.y) > 0.1) { this.travel = null; this.activeDest = null; return; }
    if (!tr.finalTurn) {
      const t = tr.pts[tr.i], dx = t[0] - p.x, dz = t[1] - p.z, dist = Math.hypot(dx, dz), last = tr.pts[tr.pts.length - 1], rem = Math.hypot(last[0] - p.x, last[1] - p.z);
      if (dist < 0.3) { tr.i++; if (tr.i >= tr.pts.length) tr.finalTurn = true; return; }
      const want = Math.atan2(dx, dz); p.turnToward(want, dt, 2.8);
      const aligned = Math.cos(Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)));
      tr.speed = damp(tr.speed, 5.4 * clamp(rem / 3, 0.3, 1) * clamp(aligned, 0.25, 1), 5, dt);
      const step = Math.min(dist, tr.speed * dt), nx = p.x + (dx / dist) * step, nz = p.z + (dz / dist) * step, res = this.collision.resolve(nx, nz);
      if (res.hit && Math.hypot(res.x - nx, res.z - nz) > 0.04) { tr.wait += dt; tr.speed = 0; if (tr.wait > 2) { this.travel = null; } } else { tr.wait = 0; p.x = res.x; p.z = res.z; p.speed = tr.speed; p.bobT += step * 1.2; }
      p.pitch = damp(p.pitch, 0.02, 3, dt);
    } else {
      p.turnToward(tr.dest.yaw, dt, 2.6); p.pitch = damp(p.pitch, 0.05, 3, dt); p.speed = 0;
      if (Math.abs(Math.atan2(Math.sin(tr.dest.yaw - p.yaw), Math.cos(tr.dest.yaw - p.yaw))) < 0.02) { this.travel = null; this.activeDest = null; }
    }
  }

  /* ───────── frame ───────── */
  resize() {
    const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.freezeNarrow = w < 720 || params.has('freeze');
    if (this.state !== 'intro') { this.camera.fov = this.fitFov(72); } this.camera.updateProjectionMatrix();
    this.pipeline.resize(w, h); this.sky.setPixelRatio(this.pipeline.pixelRatio);
  }

  frame(nowMs: number) {
    const now = nowMs / 1000, delta = this.last ? Math.min(0.5, now - this.last) : 0.016, dt = Math.min(0.5, delta); this.last = now; this.time += dt;
    const rawDt = this.last0 ? Math.min(5, now - this.last0) : 0.016; this.last0 = now;
    this.frameTimes.push(rawDt * 1000); if (this.frameTimes.length > 600) this.frameTimes.shift();
    this.clock.update(dt); this.M.uniforms.time.value = this.time;
    this.M.strip.color.copy(this.baseStrip).multiplyScalar(this.lightPower); this.M.stripDim.color.copy(this.baseStripDim).multiplyScalar(0.4 + 0.6 * this.lightPower);
    if (this.state === 'intro') this.director.update(delta); else if (this.state === 'play') this.updatePlay(dt);
    const c = this.camera.position, dTower = Math.hypot(c.x, c.y + 10, c.z + 20);
    const near = dTower < 170 ? 0.1 : 1.5; if (near !== this.lastNear) { this.camera.near = near; this.camera.updateProjectionMatrix(); this.lastNear = near; }
    this.sky.follow(this.camera); this.exterior.update(this.time);
    this.bridgeMod.update?.(dt, this.time, this.camera);
    if (this.fadeIn > 0) { this.fadeIn = Math.max(0, this.fadeIn - dt); this.hud.setFade((this.fadeIn / 0.6) * 0.9); }
    // a reader sheet covers the view: freeze the redraw on phones (bottom sheet), throttle on desktop
    this.coverT = this.reader.isOpen ? this.coverT + delta : 0;
    const skip = this.reader.isOpen && (this.freezeNarrow ? this.coverT > 0.5 : now - this.lastRender < 0.066);
    if (!skip) { this.pipeline.render(this.sceneExt, this.sceneInt, this.camera); this.lastRender = now; }
    if (this.auto && this.state !== 'boot') { const t = this.governor.push(rawDt); if (t) this.setQuality(t); }
    if (now - this.lastStats > 0.5) { this.lastStats = now; this.updateStats(); }
  }

  private updatePlay(dt: number) {
    const p = this.player, inp = this.input;
    inp.consumePressed();
    const canMove = inp.enabled && !this.reader.isOpen && !this.hud.openPanel;
    const look = inp.enabled ? inp.consumeLook() : (inp.consumeLook(), { x: 0, y: 0 });
    if (this.travel && canMove) {
      const n = Math.max(1, Math.ceil(dt / (1 / 30))); for (let i = 0; i < n && this.travel; i++) this.stepTravel(dt / n);
      if (Math.abs(look.x) + Math.abs(look.y) > 0) { p.yaw += look.x * p.settings.sensitivity; p.pitch = clamp(p.pitch - look.y * p.settings.sensitivity, -1.25, 1.25); }
    } else {
      const n = Math.max(1, Math.ceil(dt / (1 / 30))), axes = canMove ? inp.axes() : { x: 0, y: 0, sprint: false };
      p.onStep = s => this.audio.step(s);
      for (let i = 0; i < n; i++) p.update(dt / n, axes, i === 0 ? look : { x: 0, y: 0 }, canMove);
    }
    if (this.debugCam) { this.camera.position.copy(this.debugCam.p); this.camera.lookAt(this.debugCam.l); if (this.camera.fov !== this.debugCam.fov) { this.camera.fov = this.debugCam.fov; this.camera.updateProjectionMatrix(); } }
    else p.applyTo(this.camera, this.time, this.fitFov(72) - 72);
    if (inp.enabled && !this.reader.isOpen) {
      const ndc = inp.locked || this.caps.coarsePointer ? null : (inp.pointer.inside ? inp.pointer : null);
      const hit = this.interactions.update(this.camera, ndc, p) ?? null, show = hit ?? this.interactions.nearest;
      this.hud.setPrompt(show ? `${this.caps.coarsePointer ? 'Tap' : '[E]'} ${show.label}` : null);
    } else this.hud.setPrompt(null);
  }

  updateStats() {
    const ft = this.frameTimes; if (!ft.length) return; const avg = ft.reduce((a, b) => a + b, 0) / ft.length; this.fps = 1000 / avg;
    const mem = (performance as any).memory; this.heapMB = mem ? mem.usedJSHeapSize / 1048576 : 0;
    if (this.showStats) { const i = this.pipeline.info, s = [...ft].sort((a, b) => a - b); this.hud.stats.textContent = `${this.fps.toFixed(0)} fps · ${avg.toFixed(1)} ms (p95 ${s[Math.floor(s.length * 0.95)].toFixed(1)})\ncalls ${i.render.calls} · tris ${(i.render.triangles / 1000).toFixed(0)}k\ngeom ${i.memory.geometries} · tex ${i.memory.textures}${this.heapMB ? ` · heap ${this.heapMB.toFixed(0)} MB` : ''}\n${this.tier}${this.auto ? ' (auto)' : ''} · dpr ${this.pipeline.pixelRatio.toFixed(2)} · ${this.pipeline.width}×${this.pipeline.height}`; }
  }
  getStats() {
    const ft = [...this.frameTimes].sort((a, b) => a - b), n = ft.length || 1, avg = ft.reduce((a, b) => a + b, 0) / n, i = this.pipeline.info;
    return { frames: ft.length, fpsAvg: 1000 / avg, msAvg: avg, msP95: ft[Math.floor(n * 0.95)] ?? 0, msMax: ft[n - 1] ?? 0, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, heapMB: this.heapMB, tier: this.tier, dpr: this.pipeline.pixelRatio, width: this.pipeline.width, height: this.pipeline.height, gpu: this.caps.gpu, exteriorTriangles: this.exterior.triangles, shipModel: this.shipModel, envMap: this.envMap };
  }
  expose() {
    (window as any).__ship = {
      mode: '3d', app: this, get state() { return app.state; }, get introDone() { return app.introDone; },
      stats: () => app.getStats(), clearFrames: () => { app.frameTimes.length = 0; },
      player: () => ({ x: app.player.x, z: app.player.z, yaw: app.player.yaw, pitch: app.player.pitch }),
      teleport: (x: number, z: number, yaw = 0, pitch = 0) => { app.player.teleport(x, z, yaw, pitch); app.travel = null; },
      travel: (id: string) => app.travelTo(id), traveling: () => !!app.travel, open: (s: SectionId, item?: string) => app.openSection(s, item),
      setQuality: (t: QualityTier) => { app.auto = false; app.setQuality(t); }, skip: () => app.director.skip(),
      introTime: () => app.director.t, seekIntro: (t: number) => { const d = app.director; d.running = false; d.t = Math.max(0, Math.min(d.total, t)); d.apply(d.t, true); },
      holoPower: () => app.hologram.power, interactables: () => app.interactions.all().map(i => ({ id: i.id, label: i.label })),
      destinations: () => destinations, collision: () => app.collision, debugCam: (p: number[] | null, l?: number[], fov = 60) => { app.debugCam = p && l ? { p: new THREE.Vector3(...p), l: new THREE.Vector3(...l), fov } : null; },
    };
  }
}
let app: App;
async function start() {
  const caps = detectCapabilities();
  if (params.get('mode') === 'classic' || location.hash === '#classic') { enterClassic(); return; }
  if (!caps.webgl2) { enterClassic('Your browser or device does not provide WebGL 2, so the 3D experience cannot run. This is the full portfolio in conventional form.'); return; }
  try { app = new App(caps); await app.boot(); }
  catch (err) { console.error(err); enterClassic('The 3D experience could not start on this device (' + (err instanceof Error ? err.message : 'unknown error') + '). Here is the conventional portfolio instead.'); }
}
start();
