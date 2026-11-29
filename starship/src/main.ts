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
import { Sky } from './world/sky';
import { LightPool } from './world/lightpool';
import { HoloClock } from './holo/holoMaterial';
import { Collision } from './nav/collision';
import { Player } from './nav/player';
import { Interactions } from './nav/interaction';
import { Minimap } from './nav/minimap';
import { IntroDirector } from './cinematic/director';
import { Hud } from './ui/hud';
import { Reader } from './ui/reader';
import type { SectionId } from './ui/sections';
import { buildEntry } from './world/rooms/entry';
import { buildChamber } from './world/rooms/chamber';
import { destinations, findPath, rooms, roomAt, SPAWN, type Destination, type RoomId } from './world/layout';
import type { BuildCtx, RoomModule } from './world/types';
import type { Door } from './world/components';
import type { SkillsGraph } from './holo/skillsGraph';
import type { CommandHologram } from './holo/commandHologram';
import { sections, DISCLAIMER } from './data/portfolio';
import { damp, clamp } from './core/rng';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const tick = () => new Promise<void>(r => setTimeout(r, 0));

/* ───────────── classic (accessible) mode ───────────── */
function enterClassic(reason?: string) {
  document.body.classList.add('classic-mode');
  const c = $('classic'); c.removeAttribute('inert');
  $('app').setAttribute('hidden', ''); $('skip-classic').hidden = true;
  if (reason) { const n = document.createElement('p'); n.className = 'callout info'; n.textContent = reason; c.prepend(n); }
  document.title = document.title.replace(' · Star Destroyer Portfolio', ' · Accessible Portfolio');
  c.querySelector<HTMLElement>('h1')?.setAttribute('tabindex', '-1'); c.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  void loadFonts();
  (window as any).__ship = { mode: 'classic' };
}
document.addEventListener('click', e => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-return-3d]')) { e.preventDefault(); const u = new URL(location.href); u.searchParams.delete('mode'); u.hash = ''; location.href = u.toString(); }
  const a = t.closest<HTMLAnchorElement>('a[href="#classic"]'); if (a) { e.preventDefault(); enterClassic(); history.replaceState(null, '', '#classic'); }
});

async function loadFonts() {
  const base = (f: string) => new URL('../assets/fonts/' + f, document.baseURI).toString();
  const faces: [string, string, string][] = [['Space Grotesk', 'space-grotesk-latin-500-normal.woff2', '500'], ['Space Grotesk', 'space-grotesk-latin-700-normal.woff2', '700'], ['IBM Plex Mono', 'ibm-plex-mono-latin-500-normal.woff2', '500'], ['DM Sans', 'dm-sans-latin-400-normal.woff2', '400'], ['DM Sans', 'dm-sans-latin-500-normal.woff2', '500']];
  await Promise.all(faces.map(async ([fam, file, w]) => { try { const f = new FontFace(fam, `url(${base(file)})`, { weight: w, display: 'swap' }); await f.load(); document.fonts.add(f); } catch { /* fall back to system fonts */ } }));
}

/* ───────────── main app ───────────── */
class App {
  caps: Capabilities; tier: QualityTier; auto = true;
  pipeline!: RenderPipeline; sceneExt = new THREE.Scene(); sceneInt = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(72, 1, 0.1, 7000);
  M!: Mats; clock = new HoloClock(); audio = new AudioEngine();
  input!: Input; collision = new Collision(); player = new Player(this.collision); interactions = new Interactions();
  hud = new Hud(); reader = new Reader(); minimap!: Minimap;
  exterior!: Exterior; sky!: Sky; lights!: LightPool; director!: IntroDirector;
  modules = new Map<string, RoomModule>(); loaded = new Set<string>(); doors = new Map<string, Door>();
  hologram!: CommandHologram; graph: SkillsGraph | null = null;
  state: 'boot' | 'intro' | 'play' = 'boot';
  lightPower = 1; baseStrip!: THREE.Color; baseStripDim!: THREE.Color;
  reduced = false; governor!: AdaptiveQuality;
  frameTimes: number[] = []; lastStats = 0; fpsSmooth = 60; showStats = false; heapMB = 0;
  travel: null | { pts: [number, number][]; i: number; speed: number; dest: Destination; wait: number; finalTurn: boolean } = null;
  lazy: Promise<void> | null = null; introDone = false; private lastNear = 0.1; private time = 0; private last = 0; private lastRender = 0; private coverT = 0; private last0 = 0;
  activeDest: string | null = null; private doorAuto = false; debugCam: { p: THREE.Vector3; l: THREE.Vector3; fov: number } | null = null;

  constructor(caps: Capabilities) {
    this.caps = caps;
    const q = params.get('quality') as QualityTier | null;
    this.tier = q && TIERS[q] ? q : caps.suggestedTier; this.auto = !(q && TIERS[q]);
    this.reduced = caps.reducedMotion;
  }

  ctx(): BuildCtx {
    return { M: this.M, clock: this.clock, q: TIERS[this.tier], audio: this.audio, open: (s, i) => this.openSection(s as SectionId, i), reducedMotion: () => this.reduced };
  }

  progress(p: number, msg: string) { $('progress-bar').style.width = p + '%'; $('boot-status').textContent = msg; $('boot').querySelector('[role=progressbar]')!.setAttribute('aria-valuenow', String(Math.round(p))); }

  async boot() {
    const q = TIERS[this.tier];
    this.progress(4, 'Calibrating optics…'); await tick();
    const canvas = $<HTMLCanvasElement>('gl');
    this.pipeline = new RenderPipeline(canvas, q);
    this.input = new Input(canvas, $('hud'));
    document.body.classList.toggle('touch', this.caps.coarsePointer); document.body.classList.toggle('reduced-motion', this.reduced);
    this.clock.reducedMotion = this.reduced; this.reader.reducedMotion = this.reduced; this.player.settings.bob = !this.reduced;
    await loadFonts();
    this.progress(12, 'Polishing hull plating…'); await tick();
    this.M = createMaterials();
    this.baseStrip = this.M.strip.color.clone(); this.baseStripDim = this.M.stripDim.color.clone();
    const pm = new THREE.PMREMGenerator(this.pipeline.renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.sceneExt.environment = env; this.sceneInt.environment = env; this.sceneExt.environmentIntensity = 0.12; this.sceneInt.environmentIntensity = 0.16; pm.dispose();

    this.progress(28, 'Assembling the Star Destroyer…'); await tick();
    this.sky = new Sky(q.starCount); this.sceneExt.add(this.sky.group);
    this.exterior = new Exterior(this.M, q); this.exterior.setDetail(q.greebles); this.sceneExt.add(this.exterior.group);
    const sun = new THREE.DirectionalLight(0xfff4e6, 3.0); sun.position.set(500, 900, 300); this.sceneExt.add(sun);
    const rim = new THREE.DirectionalLight(0xa9bfe6, 0.9); rim.position.set(-700, 250, -900); this.sceneExt.add(rim);
    const fill = new THREE.DirectionalLight(0x5a6478, 0.35); fill.position.set(0, -500, 300); this.sceneExt.add(fill);
    this.sceneExt.add(new THREE.AmbientLight(0x1b2230, 0.55));

    this.progress(52, 'Pressurising the command deck…'); await tick();
    this.sceneInt.add(new THREE.AmbientLight(0x8aa0c0, 0.5)); this.sceneInt.add(new THREE.HemisphereLight(0xaac0e0, 0x10161e, 0.3));
    this.lights = new LightPool(this.sceneInt, 6);
    const entry = buildEntry(this.ctx()); this.addModule('entry', entry); await tick();
    const chamber = buildChamber(this.ctx()); this.addModule('chamber', chamber); this.hologram = chamber.hologram;
    this.progress(82, 'Energising projectors…'); await tick();

    this.setupUI(); this.setupDirector(); this.setQuality(this.tier, true);
    this.resize(); window.addEventListener('resize', () => this.resize());
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw); this.player.applyTo(this.camera, 0);
    this.lights.snap(0, 1.7, -56, 0.25);
    this.hologram.setPower(0);
    this.kickLazy();
    this.progress(100, `Ready · ${this.caps.gpu.replace(/^ANGLE \(|\)$/g, '').slice(0, 64)} · ${this.tier} quality${this.auto ? ' (auto)' : ''}`);
    ($('btn-enter') as HTMLButtonElement).disabled = false; ($('btn-skip') as HTMLButtonElement).disabled = false; $('btn-enter').focus();
    this.pipeline.renderer.setAnimationLoop(t => this.frame(t));
    this.expose();
    if (params.has('autostart')) this.enter(params.has('skip'));
  }

  addModule(id: string, m: RoomModule) {
    this.modules.set(id, m); this.sceneInt.add(m.group); this.interactions.add(m.interactables);
    for (const d of m.doors ?? []) this.doors.set(d.def.id, d);
    this.collision.setDoors([...this.doors.values()]);
    for (const d of m.doors ?? []) d.onMove = (door, moving) => { if (moving && this.audio.enabled && this.state !== 'boot') this.audio.doorMove(door.def.kind === 'blast', door.target === 1); };
    m.group.traverse(o => { o.matrixWorldAutoUpdate = true; });
    for (const id2 of id === 'entry' ? ['entry'] : id === 'chamber' ? ['chamber'] : [id]) this.loaded.add(id2);
  }

  /** lazily fetch + build remaining decks as separate code-split chunks */
  kickLazy() {
    if (this.lazy) return this.lazy;
    this.lazy = (async () => {
      const mods = await Promise.all([import('./world/rooms/annex'), import('./world/rooms/engineering'), import('./world/rooms/hangar')]);
      const build = async (key: string, fn: () => RoomModule, covers: string[]) => { await tick(); const m = fn(); this.addModule(key, m); covers.forEach(c => this.loaded.add(c)); if (key === 'engineering') this.graph = (m as any).graph; };
      await build('annex', () => mods[0].buildAnnex(this.ctx()), ['annex']);
      await build('engineering', () => mods[1].buildEngineering(this.ctx()), ['engineering', 'corrE']);
      await build('hangar', () => mods[2].buildHangar(this.ctx()), ['hangar', 'corrW']);
    })();
    return this.lazy;
  }

  setupDirector() {
    const h = this.hud;
    this.director = new IntroDirector({
      camera: this.camera, blast: this.doors.get('blast')!, hologram: this.hologram, audio: this.audio,
      setLightPower: v => { this.lightPower = v; }, setInside: v => this.exterior.setInside(v),
      caption: (m, s) => h.setCaption(m, s), fade: v => h.setFade(v), flash: v => h.setFlash(v), letterbox: v => h.setLetterbox(v),
      onFinish: f => this.finishIntro(f),
    }, this.reduced);
  }

  setupUI() {
    const h = this.hud, r = this.reader;
    this.minimap = new Minimap($<HTMLCanvasElement>('minimap'));
    this.minimap.doorOpen = id => this.doors.get(id)?.open ?? 0;
    this.minimap.onTravel = d => this.travelTo(d.id);
    // reader wiring
    r.onSound = k => this.audio.blip(k);
    r.onOpen = (s, item) => { this.input.enabled = false; this.input.exitLock(); this.input.keys.clear(); if (s === 'skills') this.graph?.focus(item ?? null); };
    r.onClose = () => { this.input.enabled = this.state === 'play'; this.graph?.focus(null); };
    h.onPanelClose = () => { this.input.enabled = this.state === 'play' && !r.isOpen; };
    // nav menu
    const list = $('nav-list');
    list.innerHTML = destinations.map(d => `<li><button class="btn" data-dest="${d.id}"><span>${d.label}</span><span class="tag">${d.section ? sections.find(s => s.id === d.section)!.hotkey : 'H'}</span></button></li>`).join('');
    list.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-dest]'); if (b) { h.closePanel(false); this.input.enabled = true; this.travelTo(b.dataset.dest!); } });
    $('btn-nav').addEventListener('click', () => this.openPanel('navmenu'));
    $('nav-close').addEventListener('click', () => h.closePanel());
    $('btn-settings').addEventListener('click', () => this.openPanel('settings')); $('set-close').addEventListener('click', () => h.closePanel());
    $('btn-help').addEventListener('click', () => this.openPanel('help')); $('help-close').addEventListener('click', () => h.closePanel());
    $('q-projects').addEventListener('click', () => this.openSection('projects')); $('q-resume').addEventListener('click', () => this.openSection('resume')); $('q-home').addEventListener('click', () => this.travelTo('command'));
    $('btn-sound').addEventListener('click', () => this.toggleSound());
    // settings
    $<HTMLSelectElement>('set-quality').addEventListener('change', e => this.applyQualityChoice((e.target as HTMLSelectElement).value));
    $<HTMLSelectElement>('opt-quality').addEventListener('change', e => this.applyQualityChoice((e.target as HTMLSelectElement).value));
    $<HTMLInputElement>('set-sens').addEventListener('input', e => { this.player.settings.sensitivity = 0.0022 * parseFloat((e.target as HTMLInputElement).value); });
    $<HTMLInputElement>('set-bob').addEventListener('change', e => { this.player.settings.bob = (e.target as HTMLInputElement).checked; });
    $<HTMLInputElement>('set-invert').addEventListener('change', e => { this.player.settings.invertY = (e.target as HTMLInputElement).checked; });
    $<HTMLInputElement>('set-motion').addEventListener('change', e => this.setReduced((e.target as HTMLInputElement).checked));
    $<HTMLInputElement>('set-stats').addEventListener('change', e => this.setStats((e.target as HTMLInputElement).checked));
    $<HTMLInputElement>('set-sprint').addEventListener('change', e => { this.input.sprintToggle = (e.target as HTMLInputElement).checked; });
    $<HTMLInputElement>('set-motion').checked = this.reduced; if (this.reduced) $('boot-note').textContent = 'Reduced motion is on: the cinematic is skipped by default. You can still play it.';
    // boot buttons
    $('btn-enter').addEventListener('click', () => this.enter(this.reduced));
    $('btn-skip').addEventListener('click', () => this.enter(true));
    h.skipIntro.addEventListener('click', () => this.director.skip());
    $<HTMLInputElement>('opt-sound').addEventListener('change', e => { if (!(e.target as HTMLInputElement).checked) this.audio.setEnabled(false); });
    // input
    this.input.onClick = () => this.onPointerClick();
    this.input.onTap = (x, y) => this.onTap(x, y);
    document.addEventListener('keydown', e => this.onKeyDown(e), true);
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) this.hud.setPrompt(null); });
    $('hud').addEventListener('stick', ((e: CustomEvent) => { const s = $('stick'), k = s.querySelector('i') as HTMLElement; const d = e.detail; if (d.active) { if (d.x !== undefined) { s.style.left = d.x - 60 + 'px'; s.style.top = d.y - 60 + 'px'; s.style.bottom = 'auto'; } k.style.transform = `translate(${d.dx ?? 0}px,${d.dy ?? 0}px)`; } else { s.style.left = '7vw'; s.style.top = ''; s.style.bottom = '26vh'; k.style.transform = ''; } }) as EventListener);
    window.addEventListener('hashchange', () => this.applyHash());
    $('notice').textContent = DISCLAIMER;
  }

  setReduced(on: boolean) { this.reduced = on; this.clock.reducedMotion = on; this.reader.reducedMotion = on; this.player.settings.bob = !on; document.body.classList.toggle('reduced-motion', on); }
  setStats(on: boolean) { this.showStats = on; this.hud.stats.hidden = !on; $<HTMLInputElement>('set-stats').checked = on; }

  openPanel(id: string) { if (this.state !== 'play') return; this.input.enabled = false; this.input.exitLock(); this.input.keys.clear(); this.hud.showPanel(id); }
  openSection(id: SectionId, item?: string) { if (this.state !== 'play') return; this.hud.closePanel(false); this.travel = null; this.reader.open(id, item); }
  applyHash() { const m = location.hash.match(/^#\/(\w+)(?:\/([\w-]+))?/); if (m && sections.some(s => s.id === m[1]) && this.state === 'play') this.reader.open(m[1] as SectionId, m[2], 'overview', false); }

  async toggleSound() {
    await this.audio.setEnabled(!this.audio.enabled);
    const b = $('btn-sound'); b.textContent = 'Sound: ' + (this.audio.enabled ? 'on' : 'off'); b.setAttribute('aria-pressed', String(this.audio.enabled));
    if (this.audio.enabled) this.audio.blip('select');
  }
  applyQualityChoice(v: string) { if (v === 'auto') { this.auto = true; this.governor = new AdaptiveQuality(this.tier); } else { this.auto = false; this.setQuality(v as QualityTier); } $<HTMLSelectElement>('set-quality').value = v; $<HTMLSelectElement>('opt-quality').value = v; }
  setQuality(t: QualityTier, initial = false) {
    this.tier = t; const q = TIERS[t];
    this.pipeline.setQuality(q, { ext: this.sceneExt, int: this.sceneInt, camera: this.camera });
    this.exterior.setDetail(q.greebles); this.sky.setPixelRatio(this.pipeline.pixelRatio);
    if (!initial) { this.hud.toast('Graphics: ' + t + (this.auto ? ' (auto-adjusted)' : '')); this.resize(); }
    this.governor = new AdaptiveQuality(t, { slowMs: 26, fastMs: 12, window: 90, cooldownS: 5, upgradeAfterS: 15, allowUpgrade: this.auto });
  }

  async enter(skip: boolean) {
    if (this.state !== 'boot') return;
    const sound = $<HTMLInputElement>('opt-sound').checked; if (sound) { await this.audio.setEnabled(true); const b = $('btn-sound'); b.textContent = 'Sound: on'; b.setAttribute('aria-pressed', 'true'); }
    $('boot').hidden = true; this.state = 'intro'; this.input.enabled = false;
    document.body.classList.add('immersive');
    this.hud.skipIntro.hidden = false;
    if (skip) { this.director.skip(); } else { this.director.start(); }
  }

  finishIntro(f: { x: number; z: number; yaw: number; pitch: number }) {
    this.state = 'play'; this.introDone = true; this.exterior.setInside(true); this.hud.skipIntro.hidden = true;
    this.player.teleport(f.x, f.z, f.yaw, f.pitch); this.lightPower = 1; this.doorAuto = true;
    this.hud.showHud(true); this.minimap.resize(); this.input.enabled = true;
    this.hud.setFade(this.director.t < this.director.total ? 0 : 0);
    if (!this.reduced) { this.fadeIn = 0.8; }
    this.hud.toast('Click the view to look around · M opens destinations · 1–7 opens sections', 5000);
    this.kickLazy().then(() => this.applyHash());
    this.applyHash();
    if (!this.reader.isOpen) $('btn-nav').focus({ preventScroll: true });
  }
  private fadeIn = 0;

  /* ───────── interaction ───────── */
  onKeyDown(e: KeyboardEvent) {
    if (this.hud.trapKey(e)) return;
    if (this.reader.isOpen) { if (e.key === 'Escape') { e.preventDefault(); this.reader.close(); } return; }   // Esc closes the reader even if focus drifted
    if (this.state === 'intro') { if (e.key === 'Escape' || e.code === 'Space') { e.preventDefault(); this.director.skip(); } return; }
    if (this.state !== 'play') return;
    const t = e.target as HTMLElement; if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.code) {
      case 'KeyE': case 'NumpadEnter': this.useTarget(); break;
      case 'Enter': if (document.activeElement === document.body || document.activeElement === $('gl')) this.useTarget(); break;
      case 'KeyM': e.preventDefault(); this.openPanel('navmenu'); break;
      case 'KeyH': this.travelTo('command'); break;
      case 'Backquote': this.setStats(!this.showStats); break;
      case 'Slash': if (e.shiftKey) this.openPanel('help'); break;
      case 'Escape': if (this.input.locked) this.input.exitLock(); break;
      default: { const m = e.code.match(/^(?:Digit|Numpad)([1-7])$/); if (m) this.openSection(sections[parseInt(m[1]) - 1].id as SectionId); }
    }
  }
  useTarget() { const t = this.interactions.current ?? this.interactions.nearest; if (t) { this.audio.blip('select'); t.activate(); } else this.audio.blip('deny'); }
  onPointerClick() {
    if (this.state !== 'play' || this.reader.isOpen || this.hud.openPanel) return;
    const t = this.interactions.current;
    if (t) { this.audio.blip('select'); t.activate(); } else this.input.requestLock();
  }
  onTap(x: number, y: number) {
    if (this.state !== 'play') return;
    const r = $('gl').getBoundingClientRect();
    this.interactions.update(this.camera, { x: ((x - r.left) / r.width) * 2 - 1, y: -(((y - r.top) / r.height) * 2 - 1) }, this.player);
    const t = this.interactions.current; if (t) { this.audio.blip('select'); t.activate(); }
  }

  /* ───────── assisted navigation ───────── */
  async travelTo(id: string) {
    if (this.state !== 'play') return;
    const d = destinations.find(x => x.id === id); if (!d) return;
    if (['annex', 'engineering', 'hangar'].includes(d.room) && !this.loaded.has(d.room)) { this.hud.toast('Loading deck…'); await this.kickLazy(); }
    const pts = findPath(this.player.x, this.player.z, id);
    this.activeDest = id; this.travel = { pts, i: 1, speed: 0, dest: d, wait: 0, finalTurn: false };
    this.hud.toast('Travelling: ' + d.label, 2200); this.audio.blip('hover');
    if (this.reader.isOpen) this.reader.close();
  }
  private stepTravel(dt: number) {
    const tr = this.travel!, p = this.player;
    const cancel = this.input.axes(); if (Math.abs(cancel.x) + Math.abs(cancel.y) > 0.1) { this.travel = null; this.activeDest = null; return; }
    if (!tr.finalTurn) {
      const target = tr.pts[tr.i]; const dx = target[0] - p.x, dz = target[1] - p.z, dist = Math.hypot(dx, dz);
      const last = tr.pts[tr.pts.length - 1], rem = Math.hypot(last[0] - p.x, last[1] - p.z);
      if (dist < 0.35) { tr.i++; if (tr.i >= tr.pts.length) { tr.finalTurn = true; return; } }
      else {
        const want = Math.atan2(dx, dz); p.turnToward(want, dt, 2.6);
        const ease = clamp(rem / 4, 0.25, 1), aligned = Math.cos(Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)));
        tr.speed = damp(tr.speed, 6.2 * ease * clamp(aligned, 0.2, 1), 5, dt);
        const step = Math.min(dist, tr.speed * dt), nx = p.x + (dx / dist) * step, nz = p.z + (dz / dist) * step;
        const res = this.collision.resolve(nx, nz);
        if (res.hit && Math.hypot(res.x - nx, res.z - nz) > 0.04) { tr.wait += dt; tr.speed = 0; if (tr.wait > 2.5) { this.travel = null; this.hud.toast('Path blocked'); } }
        else { tr.wait = 0; p.x = res.x; p.z = res.z; p.speed = tr.speed; p.bobT += step * 1.2; }
        p.pitch = damp(p.pitch, 0.02, 3, dt);
      }
    } else {
      p.turnToward(tr.dest.yaw, dt, 2.4); p.pitch = damp(p.pitch, 0.04, 3, dt); p.speed = 0;
      const d = Math.atan2(Math.sin(tr.dest.yaw - p.yaw), Math.cos(tr.dest.yaw - p.yaw));
      if (Math.abs(d) < 0.02) { this.hud.toast('Arrived: ' + tr.dest.label, 2000); this.travel = null; this.activeDest = null; }
    }
  }

  /* ───────── frame ───────── */
  resize() {
    const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.pipeline.resize(w, h); this.sky.setPixelRatio(this.pipeline.pixelRatio); this.minimap?.resize();
  }

  frame(nowMs: number) {
    const now = nowMs / 1000, delta = this.last ? Math.min(0.5, now - this.last) : 0.016, dt = Math.min(0.5, delta); this.last = now; this.time += dt;
    const rawDt = this.last0 ? Math.min(5, nowMs / 1000 - this.last0) : 0.016;   // unclamped (for stats / governor); `delta` is the clamped simulation step
    this.last0 = nowMs / 1000;
    this.frameTimes.push(rawDt * 1000); if (this.frameTimes.length > 600) this.frameTimes.shift();
    this.clock.update(dt); this.M.uniforms.time.value = this.time;
    this.M.strip.color.copy(this.baseStrip).multiplyScalar(this.lightPower); this.M.stripDim.color.copy(this.baseStripDim).multiplyScalar(0.4 + 0.6 * this.lightPower);

    if (this.state === 'intro') this.director.update(delta);   // wall-clock: the film keeps its length at any frame rate
    else if (this.state === 'play') this.updatePlay(dt);

    // near plane: tight near inside the ship, relaxed in open space to protect depth precision
    const c = this.camera.position, dTower = Math.hypot(c.x, c.y + 10, c.z + 20);
    const near = dTower < 170 ? 0.1 : 1.5; if (near !== this.lastNear) { this.camera.near = near; this.camera.updateProjectionMatrix(); this.lastNear = near; }
    this.sky.follow(this.camera); this.exterior.update(this.time);
    this.lights.update(dt, c.x, c.y, c.z, this.lightPower);
    this.updateRooms(dt);
    if (this.fadeIn > 0) { this.fadeIn = Math.max(0, this.fadeIn - dt); this.hud.setFade(this.fadeIn / 0.8 * 0.9); }

    // While a full-screen reader covers the view the 3D scene is not redrawn: saves GPU/battery and keeps the UI responsive
    this.coverT = this.reader.isOpen ? this.coverT + delta : 0;
    const covered = this.coverT > 0.5;                 // reader has been open > 0.5 s: freeze the redraw (resumes on close)
    if (!covered) { this.pipeline.render(this.sceneExt, this.sceneInt, this.camera); this.lastRender = now; }
    if (this.auto && this.state !== 'boot') { const t = this.governor.push(rawDt); if (t) this.setQuality(t); }
    if (now - this.lastStats > 0.5) { this.lastStats = now; this.updateStats(); }
  }

  private updateRooms(dt: number) {
    const p = this.camera.position;
    for (const [id, m] of this.modules) {
      const covers = id === 'hangar' ? ['hangar', 'corrW'] : id === 'engineering' ? ['engineering', 'corrE'] : [id];
      let dmin = Infinity;
      for (const rid of covers) { const r = rooms[rid as RoomId]; const dx = Math.max(r.x0 - p.x, 0, p.x - r.x1), dz = Math.max(r.z0 - p.z, 0, p.z - r.z1); dmin = Math.min(dmin, Math.hypot(dx, dz)); }
      const vis = dmin < 75 || this.state === 'intro';
      if (m.group.visible !== vis) m.group.visible = vis;
      if (vis) m.update?.(dt, this.time, this.camera);
    }
    for (const d of this.doors.values()) d.update(dt);
  }

  private updatePlay(dt: number) {
    const p = this.player, inp = this.input;
    for (const code of inp.consumePressed()) void code;
    const canMove = inp.enabled && !this.reader.isOpen && !this.hud.openPanel;
    const look = inp.enabled ? inp.consumeLook() : (inp.consumeLook(), { x: 0, y: 0 });
    if (this.travel && canMove) { const n = Math.max(1, Math.ceil(dt / (1 / 30))); for (let i = 0; i < n && this.travel; i++) this.stepTravel(dt / n); if (Math.abs(look.x) + Math.abs(look.y) > 0) { p.yaw += look.x * p.settings.sensitivity; p.pitch = clamp(p.pitch - look.y * p.settings.sensitivity, -1.25, 1.25); } }
    else {
      // sub-step <= 1/30 s: real-time speed at low frame rates, and no wall tunnelling at 6.4 m/s
      const n = Math.max(1, Math.ceil(dt / (1 / 30))), axes = canMove ? inp.axes() : { x: 0, y: 0, sprint: false };
      p.onStep = s => this.audio.step(s);
      for (let i = 0; i < n; i++) p.update(dt / n, axes, i === 0 ? look : { x: 0, y: 0 }, canMove);
    }
    if (this.debugCam) { this.camera.position.copy(this.debugCam.p); this.camera.lookAt(this.debugCam.l); if (this.camera.fov !== this.debugCam.fov) { this.camera.fov = this.debugCam.fov; this.camera.updateProjectionMatrix(); } } else p.applyTo(this.camera, this.time);
    // doors: proximity (auto) — the blast doors are scripted until the intro ends
    if (this.doorAuto) for (const d of this.doors.values()) {
      const cx = d.def.plane === 'z' ? d.def.center : d.def.at, cz = d.def.plane === 'z' ? d.def.at : d.def.center;
      const dist = Math.hypot(p.x - cx, p.z - cz), near = dist < d.def.proximity, far = dist > d.def.proximity + 2;
      if (near) d.setTarget(1); else if (far) d.setTarget(0);
    }
    // interaction
    if (inp.enabled && !this.reader.isOpen) {
      const ndc = inp.locked || this.caps.coarsePointer ? null : (inp.pointer.inside ? inp.pointer : null);
      const hit = this.interactions.update(this.camera, ndc, p) ?? null;
      const show = hit ?? this.interactions.nearest;   // crosshair target first, else the nearest hologram in front of the visitor
      this.hud.setPrompt(show ? `${this.caps.coarsePointer ? 'Tap' : '[E]'} ${show.verb ?? 'Access'} · ${show.label}` : null);
    } else this.hud.setPrompt(null);
    const room = roomAt(p.x, p.z); this.hud.setLocation(room?.name ?? 'Ship interior');
    const lvl = room?.id === 'engineering' ? 1.0 : room?.id === 'hangar' ? 0.7 : 0.55; this.audio.setAmbienceLevel(lvl);
    this.minimap.draw({ x: p.x, z: p.z, yaw: p.yaw }, this.activeDest, this.loaded);
  }

  updateStats() {
    const ft = this.frameTimes; if (!ft.length) return;
    const avg = ft.reduce((a, b) => a + b, 0) / ft.length; this.fpsSmooth = 1000 / avg;
    const mem = (performance as any).memory; this.heapMB = mem ? mem.usedJSHeapSize / 1048576 : 0;
    if (this.showStats) {
      const i = this.pipeline.info, sorted = [...ft].sort((a, b) => a - b);
      this.hud.stats.textContent = `${this.fpsSmooth.toFixed(0)} fps · ${avg.toFixed(1)} ms (p95 ${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)})\ncalls ${i.render.calls} · tris ${(i.render.triangles / 1000).toFixed(0)}k\ngeom ${i.memory.geometries} · tex ${i.memory.textures}${this.heapMB ? ` · heap ${this.heapMB.toFixed(0)} MB` : ''}\n${this.tier}${this.auto ? ' (auto)' : ''} · dpr ${this.pipeline.pixelRatio.toFixed(2)} · ${this.pipeline.width}×${this.pipeline.height}`;
    }
  }

  getStats() {
    const ft = [...this.frameTimes].sort((a, b) => a - b); const n = ft.length || 1; const avg = ft.reduce((a, b) => a + b, 0) / n; const i = this.pipeline.info;
    return { frames: ft.length, fpsAvg: 1000 / avg, msAvg: avg, msP95: ft[Math.floor(n * 0.95)] ?? 0, msMax: ft[n - 1] ?? 0, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, heapMB: this.heapMB, tier: this.tier, dpr: this.pipeline.pixelRatio, width: this.pipeline.width, height: this.pipeline.height, gpu: this.caps.gpu, exteriorTriangles: this.exterior.triangles };
  }

  expose() {
    (window as any).__ship = {
      mode: '3d', app: this,
      get state() { return app.state; }, get introDone() { return app.introDone; },
      stats: () => app.getStats(), clearFrames: () => { app.frameTimes.length = 0; },
      player: () => ({ x: app.player.x, z: app.player.z, yaw: app.player.yaw, pitch: app.player.pitch }),
      teleport: (x: number, z: number, yaw = 0, pitch = 0) => { app.player.teleport(x, z, yaw, pitch); app.travel = null; },
      travel: (id: string) => app.travelTo(id), traveling: () => !!app.travel,
      open: (s: SectionId, item?: string) => app.openSection(s, item),
      setQuality: (t: QualityTier) => { app.auto = false; app.setQuality(t); }, skip: () => app.director.skip(),
      doors: () => Object.fromEntries([...app.doors].map(([k, d]) => [k, d.open])),
      loaded: () => [...app.loaded], whenLoaded: () => app.kickLazy(),
      introTime: () => app.director.t, seekIntro: (t: number) => { const d = app.director; d.t = Math.max(0, Math.min(d.total, t)); (d as any).apply(d.t, false); },
      holoPower: () => app.hologram.power, interactables: () => app.interactions.all().map(i => ({ id: i.id, label: i.label })),
      minimapPoint: (id: string) => app.minimap.pointFor(id),
      collision: () => app.collision, lightPower: () => app.lightPower,
      debugCam: (p: number[] | null, l?: number[], fov = 60) => { app.debugCam = p && l ? { p: new THREE.Vector3(...p), l: new THREE.Vector3(...l), fov } : null; },
    };
  }
}

let app: App;

async function start() {
  const caps = detectCapabilities();
  if (params.get('mode') === 'classic' || location.hash === '#classic') { enterClassic(); return; }
  if (!caps.webgl2) { enterClassic('Your browser or device does not provide WebGL 2, so the 3D experience cannot run. This is the full portfolio in conventional form.'); return; }
  try {
    app = new App(caps);
    await app.boot();
  } catch (err) {
    console.error(err);
    enterClassic('The 3D experience could not start on this device (' + (err instanceof Error ? err.message : 'unknown error') + '). Here is the conventional portfolio instead.');
  }
}
start();
