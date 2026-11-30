import * as THREE from 'three';
import { mulberry32, valueNoise, fbm, hash2 } from '../core/rng';

/**
 * Procedural PBR texture sets — every texture is generated at load from code,
 * so there are no image downloads and no third-party licensing.
 */
export interface TexSet { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture }

interface PanelOpts {
  macro?: number;
  size?: number; seed?: number; base: [number, number, number]; panels?: number; rivets?: boolean;
  weather?: number; plates?: boolean; grid?: boolean; vents?: boolean;
}

function mkCanvas(size: number) { const c = document.createElement('canvas'); c.width = c.height = size; return c; }

export function panelTextures(o: PanelOpts): TexSet {
  const size = o.size ?? 512, seed = o.seed ?? 1, rnd = mulberry32(seed);
  const n = o.panels ?? 2, cell = size / n;
  const cMap = mkCanvas(size), cBump = mkCanvas(size), cRough = mkCanvas(size);
  const g = cMap.getContext('2d')!, gb = cBump.getContext('2d')!, gr = cRough.getContext('2d')!;
  const img = g.createImageData(size, size), imb = gb.createImageData(size, size), imr = gr.createImageData(size, size);
  const weather = o.weather ?? 0.5;

  // per-cell tone so panels differ subtly
  const cellTone: number[] = [];
  for (let i = 0; i < n * n; i++) cellTone.push(0.95 + rnd() * 0.1);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      const lx = (x % cell) / cell, ly = (y % cell) / cell;
      const edge = Math.min(lx, 1 - lx, ly, 1 - ly) * cell; // px to seam
      let h = 0.55;                                          // height (bump)
      let rough = 0.45;
      let tone = cellTone[cy * n + cx];
      // seams
      if (edge < 1.6) { h = 0.05; tone *= 0.35; rough = 0.8; }
      else if (edge < 4) { h = 0.8; tone *= 1.08; }
      // inset plate
      if (o.plates !== false && edge > 12 && edge < 14) { h = 0.2; tone *= 0.6; }
      if (o.plates !== false && edge > 14) { h = 0.62; }
      // fine grain + weathering
      const grain = valueNoise(x * 0.3, y * 0.3, seed) * 0.35 + valueNoise(x * 0.04, y * 0.04, seed + 3) * 0.65;
      const streak = fbm(x * 0.01, y * 0.06, 3, seed + 9);                // vertical streaks
      const grime = fbm(x * 0.02, y * 0.02, 4, seed + 5);
      tone *= 0.96 + grain * 0.07;
      if (o.macro) { const mc = size / o.macro, mx = Math.floor(x / mc), my = Math.floor(y / mc); tone *= 0.84 + hash2(mx, my, seed + 40) * 0.3; const me = Math.min(x % mc, mc - (x % mc), y % mc, mc - (y % mc)); if (me < 2.2) { tone *= 0.45; h = 0.1; } }
      tone *= 1 - weather * 0.35 * Math.max(0, streak - 0.45) * 2;
      rough = Math.min(1, rough + weather * 0.5 * grime + (1 - grain) * 0.1);
      if (o.grid) { const gx = x % 32, gy = y % 32; if (gx < 1 || gy < 1) { tone *= 0.7; h *= 0.7; } }
      const r = o.base[0] * tone, gg = o.base[1] * tone, b = o.base[2] * tone;
      img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
      const hv = Math.max(0, Math.min(255, h * 255 + (grain - 0.5) * 24));
      imb.data[i] = imb.data[i + 1] = imb.data[i + 2] = hv; imb.data[i + 3] = 255;
      const rv = Math.max(0, Math.min(255, rough * 255));
      imr.data[i] = imr.data[i + 1] = imr.data[i + 2] = rv; imr.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0); gb.putImageData(imb, 0, 0); gr.putImageData(imr, 0, 0);

  // rivets & vents drawn on top
  const drawRivet = (px: number, py: number) => {
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(px + 0.8, py + 0.8, 2.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(190,200,215,0.55)'; g.beginPath(); g.arc(px, py, 1.7, 0, 7); g.fill();
    gb.fillStyle = '#fff'; gb.beginPath(); gb.arc(px, py, 2, 0, 7); gb.fill();
  };
  if (o.rivets !== false) {
    for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
      const x0 = cx * cell, y0 = cy * cell, m = 22;
      for (let k = 1; k < 6; k++) { const t = k / 6; drawRivet(x0 + m + t * (cell - 2 * m), y0 + m); drawRivet(x0 + m + t * (cell - 2 * m), y0 + cell - m); drawRivet(x0 + m, y0 + m + t * (cell - 2 * m)); drawRivet(x0 + cell - m, y0 + m + t * (cell - 2 * m)); }
    }
  }
  if (o.vents) {
    for (let k = 0; k < n * n; k++) {
      if (rnd() < 0.5) continue;
      const cx = k % n, cy = Math.floor(k / n);
      const vx = cx * cell + cell * 0.55, vy = cy * cell + cell * 0.18;
      for (let s = 0; s < 6; s++) {
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(vx, vy + s * 7, cell * 0.28, 3);
        gb.fillStyle = '#000'; gb.fillRect(vx, vy + s * 7, cell * 0.28, 3);
      }
    }
  }

  const mk = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true; return t;
  };
  return { map: mk(cMap, true), bump: mk(cBump, false), rough: mk(cRough, false) };
}

/** Floor: dark deck plating with diamond-tread zones. */
export function floorTextures(seed = 7): TexSet {
  const t = panelTextures({ size: 512, seed, base: [40, 44, 52], panels: 2, rivets: true, weather: 0.35, plates: false, grid: true });
  return t;
}

export function radialGlowTexture(size = 128, inner = 'rgba(160,210,255,1)', outer = 'rgba(80,140,255,0)'): THREE.CanvasTexture {
  const c = mkCanvas(size), g = c.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, 'rgba(110,170,255,0.45)'); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Soft vertical gradient used by the projection beam. */
export function beamTexture(): THREE.CanvasTexture {
  const c = mkCanvas(64), g = c.getContext('2d')!;
  c.height = 256;
  const gr = g.createLinearGradient(0, 256, 0, 0);
  gr.addColorStop(0, 'rgba(120,190,255,0.95)'); gr.addColorStop(0.5, 'rgba(90,160,255,0.28)'); gr.addColorStop(1, 'rgba(80,140,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
