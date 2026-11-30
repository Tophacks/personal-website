"""
Turn the (CC0) Poly Haven source maps into neutral gunmetal PBR sets:
  <name>_albedo.png  (desaturated + tinted, so rust/colour from the photographs does not leak in)
  <name>_orm.png     (R = ambient occlusion, G = roughness, B = metalness — the glTF packing)
  <name>_normal.png  (OpenGL-convention tangent-space normal, as glTF expects)
Run with the Blender venv:  .venv-blender/bin/python blender/process_textures.py
"""
import numpy as np
from PIL import Image
from pathlib import Path

SRC = Path(__file__).parent / 'sources' / 'polyhaven'; OUT = Path(__file__).parent / 'textures'; OUT.mkdir(exist_ok=True)
def load(name, mode='RGB'): return Image.open(SRC / name).convert(mode)
def arr(img, size): return np.asarray(img.resize((size, size), Image.LANCZOS), dtype=np.float32) / 255.0
def grey(a): return (a * np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)).sum(-1, keepdims=True)

SETS = {
  # name: (poly haven asset, tint rgb, desaturate 0..1, brightness, roughness bias, metal base, metal-map weight, has AO)
  'hull':      ('metal_plate_02',   (0.80, 0.83, 0.88), 0.92, 1.35, -0.05, 0.62, 0.30, True),
  'hull_dark': ('blue_metal_plate', (0.55, 0.60, 0.68), 0.80, 0.85, 0.00, 0.72, 0.00, False),
  'wall':      ('blue_metal_plate', (0.62, 0.67, 0.75), 0.72, 1.00, -0.02, 0.78, 0.00, False),
  'floor':     ('metal_plate',      (0.55, 0.58, 0.64), 0.90, 0.75, 0.05, 0.50, 0.45, False),
}
for name, (asset, tint, desat, bright, rbias, metal0, metalw, hasao) in SETS.items():
    for size in (1024, 512):
        alb = arr(load(f'{asset}_Diffuse_1k.jpg'), size)
        g = grey(alb); alb = (alb * (1 - desat) + g * desat) * bright * np.array(tint, dtype=np.float32) * 1.15
        Image.fromarray((np.clip(alb, 0, 1) * 255).astype('uint8')).save(OUT / f'{name}_{size}_albedo.png')
        rough = np.clip(arr(load(f'{asset}_Rough_1k.jpg', 'L'), size)[..., None] * 0.85 + 0.12 + rbias, 0.18, 1.0)
        mp = SRC / f'{asset}_Metal_1k.jpg'
        metal = np.clip(metal0 + (arr(load(f'{asset}_Metal_1k.jpg', 'L'), size)[..., None] - 0.5) * metalw * 2, 0, 1) if mp.exists() and metalw else np.full_like(rough, metal0)
        ao = arr(load(f'{asset}_AO_1k.jpg', 'L'), size)[..., None] if hasao and (SRC / f'{asset}_AO_1k.jpg').exists() else np.ones_like(rough)
        orm = np.concatenate([np.clip(ao * 0.6 + 0.4, 0, 1), rough, metal], axis=-1)
        Image.fromarray((orm * 255).astype('uint8')).save(OUT / f'{name}_{size}_orm.png')
        nor = Image.open(SRC / f'{asset}_nor_gl_1k.jpg').convert('RGB').resize((size, size), Image.LANCZOS); nor.save(OUT / f'{name}_{size}_normal.png')
print('wrote', len(list(OUT.glob('*.png'))), 'textures to', OUT)
