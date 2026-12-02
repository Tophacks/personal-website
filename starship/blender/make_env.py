"""Downsample a Poly Haven HDRI (CC0) to a small Radiance .hdr used only for PBR reflections (PMREM blurs it anyway)."""
import sys, bpy
src, dst, w = sys.argv[sys.argv.index('--') + 1:][:3]
w = int(w); img = bpy.data.images.load(src); img.scale(w, w // 2)
img.file_format = 'HDR'; img.filepath_raw = dst; img.save()
print('wrote', dst)
