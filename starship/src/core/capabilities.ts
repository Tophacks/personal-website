export type QualityTier = 'high' | 'medium' | 'low';

export interface Capabilities {
  webgl2: boolean;
  gpu: string;
  softwareRenderer: boolean;
  maxTexture: number;
  coarsePointer: boolean;
  reducedMotion: boolean;
  deviceMemory: number;
  cores: number;
  saveData: boolean;
  suggestedTier: QualityTier;
  reasons: string[];
}

const SOFTWARE = /swiftshader|llvmpipe|software|softpipe|microsoft basic render/i;

export function detectCapabilities(win: Window = window): Capabilities {
  const reasons: string[] = [];
  let webgl2 = false, gpu = 'unknown', maxTexture = 0;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') as WebGL2RenderingContext | null;
    if (gl) {
      webgl2 = true;
      maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { /* leave webgl2 false */ }
  const nav = win.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const coarsePointer = win.matchMedia?.('(pointer: coarse)').matches ?? false;
  const reducedMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const deviceMemory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 4;
  const saveData = !!nav.connection?.saveData;
  const softwareRenderer = SOFTWARE.test(gpu);

  let tier: QualityTier = 'high';
  if (softwareRenderer) { tier = 'low'; reasons.push('software renderer'); }
  else if (coarsePointer) { tier = 'medium'; reasons.push('touch device'); }
  if (deviceMemory <= 2 || cores <= 2 || saveData) { tier = 'low'; reasons.push('limited device'); }
  else if (tier === 'high' && (deviceMemory <= 4 || cores <= 4)) { tier = 'medium'; reasons.push('modest device'); }
  if (maxTexture && maxTexture < 4096) { tier = 'low'; reasons.push('small texture limit'); }

  return { webgl2, gpu, softwareRenderer, maxTexture, coarsePointer, reducedMotion, deviceMemory, cores, saveData, suggestedTier: tier, reasons };
}
