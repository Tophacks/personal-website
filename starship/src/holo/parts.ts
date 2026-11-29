import * as THREE from 'three';
import { createHoloMaterial, type HoloClock } from './holoMaterial';
import { mulberry32 } from '../core/rng';

/** Canvas helpers ---------------------------------------------------------- */
export const FONT_DISPLAY = '"Space Grotesk", "Segoe UI", system-ui, sans-serif';
export const FONT_MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

function fitText(g: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight: string, family: string): number {
  let s = size;
  for (; s > 10; s -= 2) { g.font = `${weight} ${s}px ${family}`; if (g.measureText(text).width <= maxW) break; }
  return s;
}

export interface PanelSpec { code?: string; title: string; subtitle?: string; hint?: string; width?: number; height?: number; corner?: boolean; status?: string }

/** A holographic info panel texture: frame brackets, small mono code line, large title, subtitle, hint. */
export function panelTexture(s: PanelSpec): THREE.CanvasTexture {
  const W = s.width ?? 1024, H = s.height ?? 576;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(40,110,200,0.14)'; g.fillRect(8, 8, W - 16, H - 16);
  // grid
  g.strokeStyle = 'rgba(120,190,255,0.10)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // frame
  g.strokeStyle = 'rgba(150,215,255,0.95)'; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20);
  g.lineWidth = 8; const L = 54;
  for (const [x, y, dx, dy] of [[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1]] as number[][]) { g.beginPath(); g.moveTo(x, y + dy * L); g.lineTo(x, y); g.lineTo(x + dx * L, y); g.stroke(); }
  g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(200,236,255,1)';
  const pad = 56;
  if (s.code) { g.font = `500 28px ${FONT_MONO}`; g.fillStyle = 'rgba(130,200,255,0.95)'; g.fillText(s.code, pad, 78); }
  g.fillStyle = 'rgba(225,244,255,1)';
  const ts = fitText(g, s.title, W - pad * 2, 92, '600', FONT_DISPLAY); g.font = `600 ${ts}px ${FONT_DISPLAY}`;
  g.fillText(s.title, pad, H * 0.5 + 10);
  if (s.subtitle) { const ss = fitText(g, s.subtitle, W - pad * 2, 38, '400', FONT_DISPLAY); g.font = `400 ${ss}px ${FONT_DISPLAY}`; g.fillStyle = 'rgba(160,215,255,0.95)'; g.fillText(s.subtitle, pad, H * 0.5 + 70); }
  if (s.status) { g.font = `500 26px ${FONT_MONO}`; g.fillStyle = 'rgba(255,200,120,0.95)'; g.fillText(s.status, pad, H - 110); }
  if (s.hint) { g.font = `500 28px ${FONT_MONO}`; g.fillStyle = 'rgba(130,200,255,0.95)'; g.fillText(s.hint, pad, H - 52); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Name block used by the cinematic: large name + two lines. */
export function nameTexture(lines: { text: string; size: number; weight?: string; mono?: boolean; color?: string; spacing?: number }[], W = 2048, H = 640): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  let y = 40;
  for (const l of lines) {
    const fam = l.mono ? FONT_MONO : FONT_DISPLAY;
    y += l.size;
    g.fillStyle = l.color ?? 'rgba(220,243,255,1)';
    const sz = fitText(g, l.text, W - 100, l.size, l.weight ?? '600', fam);
    g.font = `${l.weight ?? '600'} ${sz}px ${fam}`;
    (g as any).letterSpacing = `${l.spacing ?? 0}px`;
    const w = g.measureText(l.text).width;
    g.shadowColor = 'rgba(80,170,255,0.9)'; g.shadowBlur = 24;
    g.fillText(l.text, (W - w) / 2, y);
    g.shadowBlur = 0;
    y += l.size * 0.55;
  }
  // underline rule
  g.fillStyle = 'rgba(130,205,255,0.8)'; g.fillRect(W * 0.2, y - 6, W * 0.6, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Upward drifting hologram particles (GPU animated). */
export function createParticles(count: number, radius: number, height: number, seed = 5, size = 7): THREE.Points {
  const rnd = mulberry32(seed);
  const pos = new Float32Array(count * 3), rand = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = rnd() * height; pos[i * 3 + 2] = Math.sin(a) * r;
    rand[i * 2] = rnd(); rand[i * 2 + 1] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aRand', new THREE.BufferAttribute(rand, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uHeight: { value: height }, uSize: { value: size }, uAlpha: { value: 1 }, uPx: { value: 1 } },
    vertexShader: `attribute vec2 aRand; uniform float uTime, uHeight, uSize, uPx; varying float vA;
      void main(){ vec3 p = position; float t = fract(aRand.x + uTime*(0.03 + aRand.y*0.05)); p.y = t*uHeight; p.x += sin(uTime*0.6 + aRand.x*30.0)*0.05; p.z += cos(uTime*0.5 + aRand.y*30.0)*0.05;
        vA = sin(t*3.14159); vec4 mv = modelViewMatrix*vec4(p,1.0); gl_PointSize = uSize*uPx*(0.5+aRand.y)*(8.0/ -mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `precision highp float; uniform float uAlpha; varying float vA; void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); float a = smoothstep(0.5,0.0,r)*vA*uAlpha; gl_FragColor = vec4(vec3(0.45,0.78,1.0)*a*2.0, a);\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

/** Soft cone of light from emitter up to the hologram. */
export function createBeam(rBottom: number, rTop: number, h: number, clock: HoloClock, intensity = 1): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, 48, 1, true);
  geo.translate(0, h / 2, 0);
  const m = createHoloMaterial({ opacity: 0.0, color: 0x3a9bff, flicker: 0.6 });
  m.fragmentShader = /* glsl */`
    precision highp float; uniform float uTime, uOpacity, uReveal, uFlicker; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying vec3 vWorld;
    float h21(vec2 p){ p = fract(p*vec2(233.34, 851.73)); p += dot(p, p+23.45); return fract(p.x*p.y); }
    void main(){ float y = vUv.y; float fall = pow(1.0-y, 1.3); float lines = 0.7 + 0.3*sin(vUv.x*220.0 + uTime*0.5);
      float rise = smoothstep(0.0, 1.0, uReveal*1.4 - (y*0.9)); float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 1.2);
      float fl = 1.0 - uFlicker*0.08*step(0.9, h21(vec2(floor(uTime*14.0),3.0)));
      float a = fall*lines*rise*uOpacity*(0.25+fres*0.9)*fl; gl_FragColor = vec4(uColor*a*1.7, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment> }`;
  m.uniforms.uOpacity.value = intensity; m.uniforms.uReveal.value = 1;
  clock.register(m);
  const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 4; return mesh;
}
