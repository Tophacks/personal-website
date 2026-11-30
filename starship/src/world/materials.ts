import * as THREE from 'three';
import { panelTextures, floorTextures } from './textures';

export interface Mats {
  hull: THREE.MeshStandardMaterial; hullDark: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial; wallDark: THREE.MeshStandardMaterial; trim: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial; ceiling: THREE.MeshStandardMaterial; machine: THREE.MeshStandardMaterial;
  console: THREE.MeshStandardMaterial; blast: THREE.MeshStandardMaterial;
  strip: THREE.MeshBasicMaterial; panelLight: THREE.MeshBasicMaterial; stripDim: THREE.MeshBasicMaterial; amber: THREE.MeshBasicMaterial; red: THREE.MeshBasicMaterial; windowLight: THREE.MeshBasicMaterial;
  screen: THREE.ShaderMaterial; glass: THREE.MeshStandardMaterial; engineCore: THREE.MeshBasicMaterial;
  reactor: THREE.MeshBasicMaterial; holoBase: THREE.MeshStandardMaterial;
  uniforms: { time: { value: number } };
}

const hdr = (r: number, g: number, b: number, k: number) => new THREE.Color(r, g, b).multiplyScalar(k);

const SCREEN_VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SCREEN_FS = /* glsl */`
precision highp float;
varying vec2 vUv; uniform float uTime;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 id = floor(vUv); vec2 f = fract(vUv);
  float rows = 12.0; float r = floor(f.y*rows); float ry = fract(f.y*rows);
  float seed = h21(id + r);
  float speed = 0.15 + seed*0.5;
  float len = fract(seed*7.0 + floor(uTime*speed*0.6 + seed*9.0)*0.37);
  float bar = step(f.x, 0.08 + len*0.84) * step(0.18, ry) * step(ry, 0.62);
  float tick = step(0.5, fract(f.x*24.0 + uTime*speed)) * 0.35;
  float col = bar * (0.55 + tick) * step(0.25, seed);
  float amber = step(0.93, h21(id + r + 3.0));
  vec3 base = vec3(0.015,0.035,0.06);
  vec3 c = base + col * mix(vec3(0.25,0.62,1.0), vec3(1.0,0.62,0.18), amber) * 1.15;
  float scan = 0.88 + 0.12*sin(vUv.y*120.0 + uTime*3.0);
  float edge = smoothstep(0.0,0.03,f.x)*smoothstep(1.0,0.97,f.x)*smoothstep(0.0,0.03,f.y)*smoothstep(1.0,0.97,f.y);
  c *= scan * (0.4+0.6*edge);
  gl_FragColor = vec4(c*2.1, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createMaterials(texSize = 1024): Mats {
  const uniforms = { time: { value: 0 } };
  const hullT = panelTextures({ size: texSize, seed: 11, base: [158, 162, 168], panels: 8, macro: 2, weather: 0.5, rivets: false, plates: true, vents: true });
  const hullDT = panelTextures({ size: texSize, seed: 12, base: [96, 100, 108], panels: 8, macro: 2, weather: 0.6, rivets: false, plates: true });
  const wallT = panelTextures({ size: 512, seed: 21, base: [100, 106, 116], panels: 1, weather: 0.22, vents: false });
  const wallDT = panelTextures({ size: 512, seed: 22, base: [58, 63, 72], panels: 2, weather: 0.3 });
  const floorT = floorTextures(31);
  const ceilT = panelTextures({ size: 512, seed: 41, base: [58, 63, 72], panels: 2, weather: 0.5 });
  const machT = panelTextures({ size: 512, seed: 51, base: [86, 92, 102], panels: 2, weather: 0.8, vents: true });
  const blastT = panelTextures({ size: 512, seed: 61, base: [104, 110, 120], panels: 1, weather: 0.5, rivets: true });

  const std = (t: { map: THREE.Texture; bump: THREE.Texture; rough: THREE.Texture }, metal: number, rough: number, bump: number, tint = 0xffffff) =>
    new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: bump, roughnessMap: t.rough, roughness: rough, metalness: metal, color: tint, envMapIntensity: 0.9 });

  const screen = new THREE.ShaderMaterial({ vertexShader: SCREEN_VS, fragmentShader: SCREEN_FS, uniforms: { uTime: uniforms.time } });

  return {
    hull: std(hullT, 0.45, 1.0, 0.8), hullDark: std(hullDT, 0.6, 1.0, 0.8),
    wall: std(wallT, 0.75, 0.95, 1.4), wallDark: std(wallDT, 0.8, 0.95, 1.2),
    trim: new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.85, roughness: 0.45 }),
    floor: std(floorT, 0.8, 0.75, 1.0, 0x80868f), ceiling: std(ceilT, 0.7, 1.0, 1.0, 0x9aa2ae),
    machine: std(machT, 0.85, 0.9, 1.2), console: std(machT, 0.8, 0.9, 1.0, 0x9aa2b0), blast: std(blastT, 0.85, 0.9, 1.6, 0xb8c0cc),
    strip: new THREE.MeshBasicMaterial({ color: hdr(0.62, 0.8, 1.0, 1.5), toneMapped: false }),
    panelLight: new THREE.MeshBasicMaterial({ color: hdr(0.78, 0.88, 1.0, 0.7), toneMapped: false }),
    stripDim: new THREE.MeshBasicMaterial({ color: hdr(0.4, 0.6, 1.0, 1.1), toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: hdr(1.0, 0.55, 0.15, 2.0), toneMapped: false }),
    red: new THREE.MeshBasicMaterial({ color: hdr(1.0, 0.12, 0.08, 1.8), toneMapped: false }),
    windowLight: new THREE.MeshBasicMaterial({ color: hdr(1.0, 0.86, 0.6, 2.4), toneMapped: false }),
    screen, glass: new THREE.MeshStandardMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 }),
    engineCore: new THREE.MeshBasicMaterial({ color: hdr(0.55, 0.78, 1.0, 2.8), toneMapped: false }),
    reactor: new THREE.MeshBasicMaterial({ color: hdr(0.35, 0.65, 1.0, 1.5), toneMapped: false, transparent: true, opacity: 0.8 }),
    holoBase: new THREE.MeshStandardMaterial({ color: 0x20262e, metalness: 0.9, roughness: 0.3 }),
    uniforms,
  };
}

/** UV block so every screen is its own cell in the screen shader. */
let screenSeed = 1;
export function screenGeometry(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const k = screenSeed++;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + (k % 37), uv.getY(i) + Math.floor(k / 37));
  return g;
}
