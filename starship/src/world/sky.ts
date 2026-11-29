import * as THREE from 'three';
import { mulberry32 } from '../core/rng';

/** Camera-anchored deep-space backdrop: faint galactic haze dome + point stars. No planets. */
export class Sky {
  group = new THREE.Group();
  private points: THREE.Points;
  constructor(count: number) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4600, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: `precision highp float; varying vec3 vD;
        float h(vec3 p){ p = fract(p*0.3183+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){ vec3 d = vD; float band = exp(-pow(dot(d, normalize(vec3(0.25,0.9,0.35)))*3.2, 2.0));
          float cloud = n(d*3.0)*0.6 + n(d*7.0)*0.3 + n(d*15.0)*0.1;
          vec3 c = vec3(0.004,0.006,0.014) + band * cloud * vec3(0.030,0.040,0.075) + band*0.01*vec3(0.5,0.4,0.6);
          gl_FragColor = vec4(c,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    dome.renderOrder = -10; dome.frustumCulled = false; this.group.add(dome);

    const rnd = mulberry32(2024), pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * s * 4400; pos[i * 3 + 1] = u * 4400; pos[i * 3 + 2] = Math.sin(a) * s * 4400;
      const temp = rnd(), b = Math.pow(rnd(), 3.5) * 1.6 + 0.25;
      const c = temp < 0.2 ? [0.7, 0.8, 1.0] : temp < 0.85 ? [1, 0.97, 0.92] : [1.0, 0.8, 0.6];
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b; size[i] = 1 + Math.pow(rnd(), 6) * 2.2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexColors: true, transparent: true, depthWrite: false, uniforms: { uPx: { value: 1 } },
      vertexShader: 'attribute float aSize; uniform float uPx; varying vec3 vC; void main(){ vC = color; gl_PointSize = aSize*uPx; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: 'precision highp float; varying vec3 vC; void main(){ vec2 d = gl_PointCoord-0.5; float a = smoothstep(0.5,0.1,length(d)); gl_FragColor = vec4(vC*a, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = -9; this.group.add(this.points);
  }
  setPixelRatio(px: number) { (this.points.material as THREE.ShaderMaterial).uniforms.uPx.value = px; }
  follow(camera: THREE.Camera) { this.group.position.copy(camera.position); }
}
