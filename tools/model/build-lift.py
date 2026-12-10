#!/usr/bin/env python3
"""
The elevator as light on the floor, not a bar (founder, 9 Dec 2026, boards validated: "juste faire
un effet au sol plutot qu'une barre generique").

On every storey: a lit disc on the slab, two rings, and a column of light rising from it that fades
out towards the ceiling, so the spot reads as "step here to go up" from across the room and through
the glass. The glow is painted in the texture and emitted, no light source: the scene's lights are
spent elsewhere, and a phone draws at most a handful.

One file per height of base (lift-2.glb .. lift-12.glb), because the lift serves every storey and
a single model stretched over the building would stretch its fade with it. Each file is one mesh,
one material, so a base's lift costs the one draw call the bar cost; the texture is one shared PNG.
Both shells of the column are drawn, like the shield, so it reads from inside the light as well.

Writes assets/Models/lift-N.glb and lift.png. Coordinates are local to the lift's spot on the
slab of the ground floor: x and z centred on it, y from the ground floor's floor.
"""
import os, math
from importlib import util as _u
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = _u.spec_from_file_location('aplatir', os.path.join(HERE, 'aplatir-glb.py'))
aplatir = _u.module_from_spec(_spec); _spec.loader.exec_module(aplatir)
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'Models')
TEX = 'lift.png'

FLOOR_HEIGHT = 4.0      # shared/schemas.ts
SLAB = 0.24             # SLAB_THICKNESS
MAX_FLOORS = 12
DISC_R = 0.8
COL_R = 0.62
COL_H = 3.3
SEG = 24

def texture():
    """Top half: the column, opaque-ish at its foot and gone at its top, with bands. Bottom half: the disc."""
    w, h = 128, 256
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); px = im.load()
    for y in range(128):
        t = y / 127                                  # 0 at the column's top, 1 at its foot
        band = 1.0 if (y % 18) < 3 else 0.0
        a = 0.04 + 0.46 * t ** 1.8 + band * 0.22 * t
        v = 0.4 + 0.6 * t
        for x in range(w):
            px[x, y] = (int(150 + 100 * v), int(225 + 30 * v), 255, int(255 * min(1, a)))
    cx, cy = 64, 192
    for y in range(128, 256):
        for x in range(w):
            r = math.hypot(x - cx + 0.5, y - cy + 0.5) / 63.5
            if r > 1: continue
            a, v = 0.28, 0.5                          # the lit fill
            if r > 0.84: a, v = 0.95, 1.0             # the rim
            elif 0.5 < r < 0.58: a, v = 0.8, 1.0      # the inner ring
            elif r < 0.12: a, v = 0.6, 1.0            # the centre
            px[x, y] = (int(150 + 100 * v), int(225 + 30 * v), 255, int(255 * a))
    return im

def disc(y):
    pos, nor, uv, idx = [], [], [], []
    pos.append((0, y, 0)); nor.append((0, 1, 0)); uv.append((0.5, 0.75))
    for i in range(SEG + 1):
        a = 2 * math.pi * i / SEG
        pos.append((DISC_R * math.cos(a), y, DISC_R * math.sin(a))); nor.append((0, 1, 0))
        uv.append((0.5 + 0.49 * math.cos(a), 0.75 - 0.245 * math.sin(a)))
    for i in range(SEG):
        idx.extend([0, 2 + i, 1 + i])
    return pos, nor, uv, idx

def column(y0):
    pos, nor, uv, idx = [], [], [], []
    for inward in (False, True):
        base = len(pos)
        for i in range(SEG + 1):
            a = 2 * math.pi * i / SEG
            n = (math.cos(a), 0, math.sin(a))
            if inward: n = (-n[0], 0, -n[2])
            for (yy, v) in ((y0, 0.495), (y0 + COL_H, 0.005)):
                pos.append((COL_R * math.cos(a), yy, COL_R * math.sin(a))); nor.append(n); uv.append((3 * i / SEG, v))
        for i in range(SEG):
            a0, a1, b0, b1 = base + 2 * i, base + 2 * i + 1, base + 2 * i + 2, base + 2 * i + 3
            if inward: idx.extend([a0, b0, a1, a1, b0, b1])
            else: idx.extend([a0, a1, b0, a1, b1, b0])
    return pos, nor, uv, idx

def build(floors):
    P, N, U, I = [], [], [], []
    for f in range(floors):
        y = f * FLOOR_HEIGHT + SLAB + 0.02
        for part in (disc(y), column(y)):
            b = len(P); P += part[0]; N += part[1]; U += part[2]; I += [k + b for k in part[3]]
    return {'pos': P, 'nor': N, 'uv': U, 'uv_atlas': U, 'idx': I}

def main():
    import json, struct
    os.makedirs(OUT, exist_ok=True)
    atlas = texture()
    atlas.save(os.path.join(OUT, TEX), format='PNG', optimize=True)
    for floors in range(2, MAX_FLOORS + 1):
        chemin = os.path.join(OUT, f'lift-{floors}.glb')
        aplatir.ecrire_glb(chemin, [(True, [build(floors)])], atlas, image_uri=TEX)
        b = open(chemin, 'rb').read(); L = struct.unpack_from('<I', b, 12)[0]; js = json.loads(b[20:20 + L])
        m = js['materials'][0]
        m['pbrMetallicRoughness'].update({'baseColorFactor': [1.0, 1.0, 1.0, 1.0], 'metallicFactor': 0.0, 'roughnessFactor': 0.3})
        m['emissiveTexture'] = {'index': 0}
        m['emissiveFactor'] = [0.55, 0.85, 1.0]
        m['alphaMode'] = 'BLEND'
        m['doubleSided'] = True
        j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
        rest = b[20 + L:]
        with open(chemin, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + len(rest))); f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(rest)
    print(f'lift-2..{MAX_FLOORS}.glb, {TEX} {os.path.getsize(os.path.join(OUT, TEX)) / 1024:.1f} KB')

if __name__ == '__main__':
    main()
