#!/usr/bin/env python3
"""
The portcullis: iron bars that drop into a SEALED base's doorway (founder, 9 Dec 2026, boards
validated). The red glass round the building says "sealed" from every side; the bars say it at the
one place a thief walks to, the door, in the shape every player already reads as "shut".

One mesh, one material, a single dark iron colour, written for the 2 m opening: x across the door,
y from the storey's floor, z through the wall. The client shows it only while the base is sealed.

Writes assets/Models/portcullis.glb.
"""
import os
from importlib import util as _u
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = _u.spec_from_file_location('aplatir', os.path.join(HERE, 'aplatir-glb.py'))
aplatir = _u.module_from_spec(_spec); _spec.loader.exec_module(aplatir)
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'Models')

DOOR_WIDTH = 2.0        # shared/schemas.ts
TOP = 3.2               # the gate's lintel starts here (tools/model/build-storey.js, LINTEAU_BAS)
BARS = 9
IRON = (44, 48, 58)

def box(cx, cy, cz, sx, sy, sz):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    faces = [
        ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
        ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
        ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
        ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
        ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
        ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
    ]
    pos, nor, uv, idx = [], [], [], []
    for n, cs in faces:
        b = len(pos)
        for c in cs:
            pos.append((c[0] + cx, c[1] + cy, c[2] + cz)); nor.append(n); uv.append((0.5, 0.5))
        idx.extend([b, b + 1, b + 2, b, b + 2, b + 3])
    return pos, nor, uv, idx

def build():
    parts = []
    step = (DOOR_WIDTH - 0.24) / (BARS - 1)
    for i in range(BARS):
        x = -DOOR_WIDTH / 2 + 0.12 + i * step
        parts.append(box(x, (0.34 + TOP) / 2, 0, 0.07, TOP - 0.34, 0.07))   # the bar
        parts.append(box(x, 0.24, 0, 0.045, 0.2, 0.045))                    # its spike
    for y in (0.9, 1.6, 2.3, 3.0):
        parts.append(box(0, y, 0, DOOR_WIDTH - 0.1, 0.07, 0.1))             # the rails
    P, N, U, I = [], [], [], []
    for p in parts:
        b = len(P); P += p[0]; N += p[1]; U += p[2]; I += [k + b for k in p[3]]
    return {'pos': P, 'nor': N, 'uv': U, 'uv_atlas': U, 'idx': I}

def main():
    import json, struct
    atlas = Image.new('RGB', (4, 4), IRON)
    chemin = os.path.join(OUT, 'portcullis.glb')
    aplatir.ecrire_glb(chemin, [(False, [build()])], atlas)
    b = open(chemin, 'rb').read(); L = struct.unpack_from('<I', b, 12)[0]; js = json.loads(b[20:20 + L])
    js['materials'][0]['pbrMetallicRoughness'].update({'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.6, 'roughnessFactor': 0.45})
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
    rest = b[20 + L:]
    with open(chemin, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + len(rest))); f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(rest)
    print(f'portcullis.glb {os.path.getsize(chemin) / 1024:.1f} KB, {len(build()["idx"]) // 3} triangles')

if __name__ == '__main__':
    main()
