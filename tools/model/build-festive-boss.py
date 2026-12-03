#!/usr/bin/env python3
"""
The festive raid boss (founder, 2 Dec 2026): the Yeti the raid already has, in a red hat.

The raid draws one of three monsters from Quaternius' Ultimate Monsters (CC0, NOTICE.md); the
Yeti is the snow creature among them, so the festive boss is that one, dressed. The hat is added
to the model itself: a red cone that droops to one side, a white fur brim and a white pompom,
two more primitives of the same mesh, every vertex bound to the Head joint alone, so the hat
rides every clip the rig has (walk, slam, flinch, death) with nothing to animate. The rest of the
file is copied untouched: the same rig, the same fourteen clips under the same names, which is
what client/raid.ts drives.

Positions are written in the mesh's own space: Z up, the face towards -Y, one unit a hundred
metres (the mesh node carries a scale of 100). The head's crown was measured on the vertices
bound to the Head joint: top at z 0.0282, centre near (0, -0.0028), half-width 0.0045.
Reads assets/Models/boss-yeti.glb, writes assets/Models/boss-yeti-festive.glb.
"""
import json, math, os, struct

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.abspath(os.path.join(HERE, '..', '..', 'assets', 'Models'))
HEAD_JOINT = 'Head'
# Metres, in the mesh's axes; divided by 100 on the way out.
CROWN = (0.0, -0.20, 2.68)
BRIM_R, BRIM_THICK = 0.44, 0.12
# The cone's spine: (offset from the crown, radius). It rises, then falls over to the side.
SPINE = [((0.0, 0.0, 0.05), 0.42), ((0.06, 0.05, 0.42), 0.33), ((0.22, 0.12, 0.72), 0.23), ((0.48, 0.18, 0.86), 0.12), ((0.72, 0.22, 0.78), 0.03)]
POMPOM = ((0.80, 0.23, 0.72), 0.16)
SEG = 12
# Linear colour factors, like the file's own materials: #e2263b and a snow white.
RED = [0.76, 0.02, 0.045, 1.0]
WHITE = [0.90, 0.92, 0.95, 1.0]


class Part:
    def __init__(self):
        self.p, self.n, self.i = [], [], []

    def add(self, p, n):
        l = math.sqrt(sum(c * c for c in n)) or 1
        self.p.append(tuple(c / 100 for c in p)); self.n.append(tuple(c / l for c in n))
        return len(self.p) - 1

    def tri(self, a, b, c):
        pa, pb, pc = self.p[a], self.p[b], self.p[c]
        u = [pb[k] - pa[k] for k in range(3)]; v = [pc[k] - pa[k] for k in range(3)]
        x = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        n = [sum(self.n[q][k] for q in (a, b, c)) for k in range(3)]
        self.i.extend((a, b, c) if sum(x[k] * n[k] for k in range(3)) >= 0 else (a, c, b))


def at(offset):
    return tuple(CROWN[k] + offset[k] for k in range(3))


def frame(direction):
    """Two unit vectors square to `direction`, to draw a ring around it."""
    l = math.sqrt(sum(c * c for c in direction)) or 1
    d = tuple(c / l for c in direction)
    ref = (0.0, 1.0, 0.0) if abs(d[1]) < 0.9 else (1.0, 0.0, 0.0)
    u = (d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0])
    l = math.sqrt(sum(c * c for c in u)); u = tuple(c / l for c in u)
    v = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
    return u, v


def cone():
    m = Part()
    rings = []
    for k, (offset, r) in enumerate(SPINE):
        c = at(offset)
        a, b = at(SPINE[max(0, k - 1)][0]), at(SPINE[min(len(SPINE) - 1, k + 1)][0])
        u, v = frame(tuple(b[q] - a[q] for q in range(3)))
        ring = []
        for s in range(SEG):
            t = 2 * math.pi * s / SEG
            out = tuple(u[q] * math.cos(t) + v[q] * math.sin(t) for q in range(3))
            ring.append(m.add(tuple(c[q] + out[q] * r for q in range(3)), out))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for s in range(SEG):
            t = (s + 1) % SEG
            m.tri(a[s], a[t], b[s]); m.tri(a[t], b[t], b[s])
    return m


def ball(m, centre, r, rings=5, seg=8):
    rows = []
    for k in range(rings + 1):
        phi = math.pi * k / rings
        rows.append([m.add(tuple(centre[q] + r * d[q] for q in range(3)), d)
                     for d in ((math.sin(phi) * math.cos(2 * math.pi * s / seg), math.sin(phi) * math.sin(2 * math.pi * s / seg), math.cos(phi)) for s in range(seg))])
    for a, b in zip(rows, rows[1:]):
        for s in range(seg):
            t = (s + 1) % seg
            m.tri(a[s], a[t], b[s]); m.tri(a[t], b[t], b[s])


def trim():
    """The fur brim, a fat ring round the crown, and the pompom at the cone's tip."""
    m = Part()
    tube = 6
    rows = []
    for s in range(SEG):
        t = 2 * math.pi * s / SEG
        radial = (math.cos(t), math.sin(t), 0.0)
        centre = tuple(CROWN[q] + radial[q] * BRIM_R for q in range(3))
        row = []
        for k in range(tube):
            w = 2 * math.pi * k / tube
            out = tuple(radial[q] * math.cos(w) + (0.0, 0.0, 1.0)[q] * math.sin(w) for q in range(3))
            row.append(m.add(tuple(centre[q] + out[q] * BRIM_THICK for q in range(3)), out))
        rows.append(row)
    for s in range(SEG):
        a, b = rows[s], rows[(s + 1) % SEG]
        for k in range(tube):
            t = (k + 1) % tube
            m.tri(a[k], b[k], a[t]); m.tri(b[k], b[t], a[t])
    ball(m, at(POMPOM[0]), POMPOM[1])
    return m


def main():
    raw = open(os.path.join(MODELS, 'boss-yeti.glb'), 'rb').read()
    jl = struct.unpack('<I', raw[12:16])[0]
    doc = json.loads(raw[20:20 + jl])
    blob = bytearray(raw[20 + jl + 8:20 + jl + 8 + doc['buffers'][0]['byteLength']])
    joint = [doc['nodes'][k]['name'] for k in doc['skins'][0]['joints']].index(HEAD_JOINT)

    def view(data, target=None):
        while len(blob) % 4: blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if target: v['target'] = target
        blob.extend(data); doc['bufferViews'].append(v)
        return len(doc['bufferViews']) - 1

    def accessor(v, ctype, count, kind, bounds=None):
        a = {'bufferView': v, 'componentType': ctype, 'count': count, 'type': kind}
        if bounds: a['min'], a['max'] = bounds
        doc['accessors'].append(a)
        return len(doc['accessors']) - 1

    base = dict(doc['materials'][0])
    for name, colour, part in (('Festive_Hat', RED, cone()), ('Festive_Fur', WHITE, trim())):
        mat = json.loads(json.dumps(base)); mat['name'] = name
        mat.setdefault('pbrMetallicRoughness', {})['baseColorFactor'] = colour
        doc['materials'].append(mat)
        n = len(part.p)
        bounds = ([min(p[k] for p in part.p) for k in range(3)], [max(p[k] for p in part.p) for k in range(3)])
        prim = {'attributes': {
            'POSITION': accessor(view(b''.join(struct.pack('<3f', *p) for p in part.p), 34962), 5126, n, 'VEC3', bounds),
            'NORMAL': accessor(view(b''.join(struct.pack('<3f', *v) for v in part.n), 34962), 5126, n, 'VEC3'),
            'TEXCOORD_0': accessor(view(struct.pack('<2f', 0.0, 0.0) * n, 34962), 5126, n, 'VEC2'),
            'JOINTS_0': accessor(view(struct.pack('<4H', joint, 0, 0, 0) * n, 34962), 5123, n, 'VEC4'),
            'WEIGHTS_0': accessor(view(struct.pack('<4f', 1.0, 0.0, 0.0, 0.0) * n, 34962), 5126, n, 'VEC4'),
        }, 'indices': accessor(view(b''.join(struct.pack('<H', i) for i in part.i), 34963), 5123, len(part.i), 'SCALAR'),
            'material': len(doc['materials']) - 1, 'mode': 4}
        doc['meshes'][0]['primitives'].append(prim)
        print(f'{name}: {n} vertices, {len(part.i) // 3} triangles')

    while len(blob) % 4: blob.append(0)
    doc['buffers'][0]['byteLength'] = len(blob)
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
    path = os.path.join(MODELS, 'boss-yeti-festive.glb')
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(bytes(blob))
    print(f'boss-yeti-festive.glb {os.path.getsize(path) / 1024:.0f} KB, {len(doc["animations"])} clips kept')


if __name__ == '__main__':
    main()
