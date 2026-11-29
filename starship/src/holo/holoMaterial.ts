import * as THREE from 'three';

/**
 * Hologram shader: additive, scan-lined, flickering, with a noise-driven
 * dissolve (`uReveal`) used for the materialisation effect.
 */
const VS = /* glsl */`
varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying vec3 vWorld;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position,1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FS = /* glsl */`
precision highp float;
uniform sampler2D uMap; uniform float uTime; uniform float uReveal; uniform float uOpacity;
uniform vec3 uColor; uniform float uHover; uniform float uFlicker; uniform float uScan; uniform float uHasMap;
varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying vec3 vWorld;
float h21(vec2 p){ p = fract(p*vec2(233.34, 851.73)); p += dot(p, p+23.45); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec4 tex = uHasMap > 0.5 ? texture2D(uMap, vUv) : vec4(1.0);
  float a = tex.a;
  // dissolve reveal with glowing edge
  float n = vn(vUv*vec2(38.0,22.0) + 3.0) * 0.6 + vn(vUv*vec2(120.0,70.0)) * 0.4;
  float rv = uReveal * 1.25 - 0.1;
  float vis = smoothstep(n - 0.04, n + 0.02, rv);
  float edge = smoothstep(n - 0.12, n, rv) * (1.0 - vis);
  // scan lines in world-space so they stay continuous across panels
  float sl = 0.82 + 0.18 * sin(vWorld.y * 260.0 - uTime * 6.0 * uScan);
  float sweep = smoothstep(0.0, 0.02, abs(fract(vWorld.y*0.5 - uTime*0.18) - 0.5) - 0.47) ; // rare bright sweep
  float band = 1.0 + 0.55 * smoothstep(0.985, 1.0, sin(vUv.y*3.14159 - uTime*0.9 + vWorld.x));
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.0);
  float fl = 1.0 - uFlicker * (step(0.965, h21(vec2(floor(uTime*18.0), 1.0))) * 0.45 + 0.04*sin(uTime*53.0));
  vec3 c = uColor * (1.0 + uHover*0.9);
  float alpha = a * uOpacity * fl * sl * (vis + edge*1.6) * band;
  vec3 col = c * (0.9 + fres*0.8) + vec3(0.35,0.65,1.0)*edge*2.2;
  gl_FragColor = vec4(col * alpha * 1.6, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface HoloOpts { map?: THREE.Texture | null; color?: THREE.ColorRepresentation; opacity?: number; reveal?: number; flicker?: number; side?: THREE.Side }

export function createHoloMaterial(o: HoloOpts = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: o.side ?? THREE.DoubleSide,
    uniforms: {
      uMap: { value: o.map ?? null }, uHasMap: { value: o.map ? 1 : 0 }, uTime: { value: 0 }, uReveal: { value: o.reveal ?? 1 },
      uOpacity: { value: o.opacity ?? 1 }, uColor: { value: new THREE.Color(o.color ?? 0x4fb4ff) }, uHover: { value: 0 }, uFlicker: { value: o.flicker ?? 1 }, uScan: { value: 1 },
    },
  });
  return mat;
}

/** Registry so one tick updates every hologram material's clock / reduced-motion state. */
export class HoloClock {
  private mats = new Set<THREE.ShaderMaterial>();
  time = 0; reducedMotion = false;
  register(m: THREE.ShaderMaterial) { this.mats.add(m); return m; }
  update(dt: number) {
    this.time += dt;
    for (const m of this.mats) { m.uniforms.uTime.value = this.time; m.uniforms.uFlicker.value = this.reducedMotion ? 0 : 1; m.uniforms.uScan.value = this.reducedMotion ? 0 : 1; }
  }
}
