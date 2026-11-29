import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { QualitySettings } from './quality';

/**
 * Two-pass scene composition: exterior (sun-lit, stars) then interior (point-lit) into one
 * depth buffer. Keeping lights in separate scenes stops the sun from lighting ship interiors.
 */
export class RenderPipeline {
  renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private extPass: RenderPass | null = null;
  private intPass: RenderPass | null = null;
  q: QualitySettings;
  width = 1; height = 1; pixelRatio = 1;
  private cssW = 1; private cssH = 1;

  constructor(public canvas: HTMLCanvasElement, q: QualitySettings) {
    this.q = q;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.msaa > 0 && !q.bloom, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = q.shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
  }

  get info() { return this.renderer.info; }

  setQuality(q: QualitySettings, scenes: { ext: THREE.Scene; int: THREE.Scene; camera: THREE.Camera }) {
    this.q = q;
    this.renderer.shadowMap.enabled = q.shadows;
    scenes.int.traverse(o => {
      const l = o as THREE.SpotLight;
      if (l.isSpotLight && l.shadow) { l.castShadow = q.shadows; l.shadow.mapSize.set(q.shadowMap, q.shadowMap); l.shadow.map?.dispose(); (l.shadow as { map: unknown }).map = null; }
    });
    this.disposeComposer();
    if (q.bloom) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa });
      this.composer = new EffectComposer(this.renderer, rt);
      this.extPass = new RenderPass(scenes.ext, scenes.camera);
      this.intPass = new RenderPass(scenes.int, scenes.camera); this.intPass.clear = false; this.intPass.clearDepth = false;
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.95);
      this.composer.addPass(this.extPass); this.composer.addPass(this.intPass); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    }
    this.resize(this.cssW, this.cssH);
  }

  resize(w: number, h: number) {
    this.cssW = w; this.cssH = h;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.q.maxPixelRatio);
    this.renderer.setPixelRatio(this.pixelRatio); this.renderer.setSize(w, h, false);
    this.width = Math.floor(w * this.pixelRatio); this.height = Math.floor(h * this.pixelRatio);
    if (this.composer) { this.composer.setPixelRatio(this.pixelRatio); this.composer.setSize(w, h); this.bloom?.setSize(w * this.pixelRatio * this.q.bloomScale * 2, h * this.pixelRatio * this.q.bloomScale * 2); }
  }

  render(ext: THREE.Scene, int: THREE.Scene, camera: THREE.Camera) {
    if (this.composer && this.extPass && this.intPass) {
      this.extPass.camera = camera; this.intPass.camera = camera; this.extPass.scene = ext; this.intPass.scene = int;
      this.renderer.info.reset(); this.renderer.info.autoReset = false;
      this.composer.render();
      this.renderer.info.autoReset = true;
    } else {
      this.renderer.info.autoReset = false; this.renderer.info.reset();
      this.renderer.clear(true, true, false);
      this.renderer.render(ext, camera); this.renderer.render(int, camera);
      this.renderer.info.autoReset = true;
    }
  }

  private disposeComposer() { if (this.composer) { this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.bloom?.dispose(); this.composer = null; this.bloom = null; this.extPass = this.intPass = null; } }
  dispose() { this.disposeComposer(); this.renderer.dispose(); }
}
