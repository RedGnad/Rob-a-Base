#!/usr/bin/env python3
"""
The sentry: a toy cannon on a chess rook's foot (founder, 1 Dec 2026, on a render of it).

It was a glowing cone. A cone was kept on 4 and 5 Sep because the sentry did not shoot and a
modelled emitter read as stretched boxes; since then it fires a bolt everybody sees, and the V1
scope asks for a sentry recognisable as a defence. So: the foot of a rook with the rampart's cream
battlements, gold rings, and a short fat blue barrel with a lit core, every body turned on a lathe.

Two files, because the head turns on its foot: sentry-foot.glb stands at the origin, sentry-head.glb
pivots at (0, 0.62, 0) with its muzzle towards +Z. One shared palette, one material each.
Writes assets/toy/sentry-foot.glb and assets/toy/sentry-head.glb.
"""
import io, json, math, os, struct
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'toy')
PALETTE = [('blue', '#2f7de1'), ('gold', '#ffc72e'), ('navy', '#1b2a4a'), ('dark', '#0b0f1a'), ('cream', '#f4ead2'), ('core', '#5ff0ff')]
CELL = 8
SEG = 20
CREASE = math.radians(40)
PIVOT = 0.62


def uv(name):
    i = [n for n, _ in PALETTE].index(name)
    return ((i + 0.5) / len(PALETTE), 0.5)


class Mesh:
    def __init__(self):
        self.p, self.n, self.t, self.i = [], [], [], []

    def add(self, pos, nor, name):
        self.p.append(pos); self.n.append(nor); self.t.append(uv(name))
        return len(self.p) - 1

    def tri(self, a, b, c):
        """Wound so the face looks the way its normals do."""
        pa, pb, pc = self.p[a], self.p[b], self.p[c]
        u = [pb[k] - pa[k] for k in range(3)]; v = [pc[k] - pa[k] for k in range(3)]
        x = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        n = [sum(self.n[q][k] for q in (a, b, c)) for k in range(3)]
        self.i.extend((a, b, c) if sum(x[k] * n[k] for k in range(3)) >= 0 else (a, c, b))

    def lathe(self, profile, name, place=lambda p: p, turn=lambda n: n, seg=SEG):
        """`profile`: (radius, height) points from bottom to top, turned about the height axis."""
        dirs = []
        for (r0, h0), (r1, h1) in zip(profile, profile[1:]):
            l = math.hypot(r1 - r0, h1 - h0) or 1
            dirs.append(((h1 - h0) / l, -(r1 - r0) / l))

        def blend(k, j):
            a = dirs[k]
            if 0 <= j < len(dirs):
                b = dirs[j]
                if math.acos(max(-1, min(1, a[0] * b[0] + a[1] * b[1]))) < CREASE:
                    s = (a[0] + b[0], a[1] + b[1]); l = math.hypot(*s) or 1
                    return (s[0] / l, s[1] / l)
            return a
        for k in range(len(dirs)):
            ring = []
            for q in range(seg + 1):
                a = 2 * math.pi * q / seg
                c, s = math.cos(a), math.sin(a)
                for (r, h), j in ((profile[k], k - 1), (profile[k + 1], k + 1)):
                    nr, nh = blend(k, j)
                    ring.append(self.add(place((r * c, h, r * s)), turn((nr * c, nh, nr * s)), name))
            for q in range(seg):
                a, b, c, d = ring[2 * q], ring[2 * q + 1], ring[2 * q + 2], ring[2 * q + 3]
                if profile[k][0] > 1e-6: self.tri(a, b, c)
                if profile[k + 1][0] > 1e-6: self.tri(b, d, c)

    def block(self, size, centre, yaw, name, bevel=0.02):
        """A box with its edges cut, so it catches the light like moulded plastic."""
        sx, sy, sz = (v / 2 for v in size); b = bevel
        cy, sy_ = math.cos(yaw), math.sin(yaw)

        def put(p): return (p[0] * cy + p[2] * sy_ + centre[0], p[1] + centre[1], -p[0] * sy_ + p[2] * cy + centre[2])
        def rot(n): return (n[0] * cy + n[2] * sy_, n[1], -n[0] * sy_ + n[2] * cy)
        import itertools
        corners = {}
        for signs in itertools.product((-1, 1), repeat=3):
            x, y, z = signs
            corners[signs] = [(x * (sx - b), y * (sy - b), z * sz), (x * sx, y * (sy - b), z * (sz - b)), (x * (sx - b), y * sy, z * (sz - b))]
        def face(points, n):
            base = [self.add(put(p), rot(n), name) for p in points]
            for k in range(1, len(base) - 1): self.tri(base[0], base[k], base[k + 1])
        for s in (-1, 1):
            face([corners[(-1, -1, s)][0], corners[(1, -1, s)][0], corners[(1, 1, s)][0], corners[(-1, 1, s)][0]], (0, 0, s))
            face([corners[(s, -1, -1)][1], corners[(s, 1, -1)][1], corners[(s, 1, 1)][1], corners[(s, -1, 1)][1]], (s, 0, 0))
            face([corners[(-1, s, -1)][2], corners[(1, s, -1)][2], corners[(1, s, 1)][2], corners[(-1, s, 1)][2]], (0, s, 0))
        h = 1 / math.sqrt(2)
        for a, c in itertools.product((-1, 1), repeat=2):
            face([corners[(-1, a, c)][0], corners[(1, a, c)][0], corners[(1, a, c)][2], corners[(-1, a, c)][2]], (0, a * h, c * h))
            face([corners[(a, -1, c)][0], corners[(a, 1, c)][0], corners[(a, 1, c)][1], corners[(a, -1, c)][1]], (a * h, 0, c * h))
            face([corners[(a, c, -1)][1], corners[(a, c, 1)][1], corners[(a, c, 1)][2], corners[(a, c, -1)][2]], (a * h, c * h, 0))
        t = 1 / math.sqrt(3)
        for signs in corners: face(corners[signs], tuple(v * t for v in signs))


def foot():
    m = Mesh()
    m.lathe([(0.62, 0), (0.64, 0.04), (0.64, 0.12), (0.56, 0.18), (0.5, 0.24), (0.5, 0.36), (0.56, 0.42), (0.56, 0.48), (0, 0.48)], 'navy')
    m.lathe([(0.57, 0.1), (0.67, 0.1), (0.69, 0.135), (0.67, 0.17), (0.57, 0.17)], 'gold')
    for k in range(8):
        a = 2 * math.pi * k / 8 + math.pi / 8
        m.block((0.17, 0.15, 0.11), (0.5 * math.sin(a), 0.54, 0.5 * math.cos(a)), a, 'cream')
    m.lathe([(0.36, 0.48), (0.36, 0.58), (0.3, 0.62), (0, 0.62)], 'gold')
    return m


def head():
    """Pivot at the origin: the foot's turntable. Muzzle along +Z, its nose a little up."""
    m = Mesh()
    tilt = math.radians(8)
    ct, st = math.cos(tilt), math.sin(tilt)
    up = 0.38

    def put(p):                                    # lathe axis (y) laid along +Z, then the nose raised
        x, y, z = p[0], -p[2], p[1]
        return (x, y * ct + z * st + up, -y * st + z * ct)

    def turn(n):
        x, y, z = n[0], -n[2], n[1]
        return (x, y * ct + z * st, -y * st + z * ct)
    barrel = [(0.001, -0.46), (0.07, -0.46), (0.1, -0.42), (0.1, -0.38), (0.2, -0.36), (0.27, -0.28), (0.29, -0.16), (0.27, 0), (0.25, 0.2), (0.235, 0.42), (0.25, 0.5), (0.33, 0.56), (0.34, 0.64), (0.3, 0.68), (0.22, 0.68)]
    m.lathe(barrel, 'blue', put, turn)
    m.lathe([(0.22, 0.68), (0.2, 0.5), (0.001, 0.5)], 'dark', put, turn)
    for ring in ([(0.262, -0.08), (0.315, -0.08), (0.325, -0.04), (0.315, 0), (0.262, 0)],
                 [(0.225, 0.3), (0.275, 0.3), (0.285, 0.335), (0.275, 0.37), (0.225, 0.37)],
                 [(0.3, 0.6), (0.36, 0.6), (0.365, 0.63), (0.36, 0.66), (0.3, 0.66)]):
        m.lathe(ring, 'gold', put, turn)
    m.lathe([(0.12, 0.505), (0.12, 0.53), (0.001, 0.53)], 'core', put, turn)
    for s in (-1, 1):
        m.block((0.085, 0.42, 0.44), (s * 0.33, 0.2, 0), 0, 'navy', 0.03)
        side = lambda p, s=s: (s * 0.33 + p[1], up + p[0], p[2])
        sturn = lambda n: (n[1], n[0], n[2])
        m.lathe([(0.001, -0.05), (0.24, -0.05), (0.27, -0.03), (0.27, 0.03), (0.24, 0.05), (0.001, 0.05)], 'navy', side, sturn)
        pin = lambda p, s=s: (s * (0.36 + p[1]), up + p[0], p[2])
        pturn = lambda n, s=s: (s * n[1], n[0], n[2])
        m.lathe([(0.1, -0.08), (0.1, 0.06), (0.08, 0.08), (0.001, 0.08)], 'gold', pin, pturn, 20)
    return m


def png(colour):
    im = Image.new('RGB', (CELL * len(PALETTE), CELL))
    for k, (n, h) in enumerate(PALETTE):
        im.paste(colour(n, tuple(int(h[j:j + 2], 16) for j in (1, 3, 5))), (k * CELL, 0, (k + 1) * CELL, CELL))
    out = io.BytesIO(); im.save(out, format='PNG', optimize=True)
    return out.getvalue()


def write(name, m, lit=('core',), dim=0.12):
    base = png(lambda n, c: c)
    # A little of every colour fed back, so the toy keeps its colours in a shaded corner; the core shines.
    # `lit` names the colours that shine in full and `dim` is the share the others feed back.
    glow = png(lambda n, c: c if n in lit else tuple(int(v * dim) for v in c))
    parts = [b''.join(struct.pack('<3f', *v) for v in m.p), b''.join(struct.pack('<3f', *v) for v in m.n),
             b''.join(struct.pack('<2f', *v) for v in m.t), b''.join(struct.pack('<H', v) for v in m.i), base, glow]
    views, blob = [], b''
    for k, data in enumerate(parts):
        blob += b'\0' * ((4 - len(blob) % 4) % 4)
        view = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if k < 3: view['target'] = 34962
        elif k == 3: view['target'] = 34963
        views.append(view); blob += data
    blob += b'\0' * ((4 - len(blob) % 4) % 4)
    doc = {
        'asset': {'version': '2.0', 'generator': 'build-sentry.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': name}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'name': 'sentry', 'emissiveFactor': [1, 1, 1], 'emissiveTexture': {'index': 1},
                       'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.4}}],
        'textures': [{'source': 0, 'sampler': 0}, {'source': 1, 'sampler': 0}],
        'samplers': [{'magFilter': 9728, 'minFilter': 9728, 'wrapS': 33071, 'wrapT': 33071}],
        'images': [{'bufferView': 4, 'mimeType': 'image/png'}, {'bufferView': 5, 'mimeType': 'image/png'}],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(m.p), 'type': 'VEC3', 'min': [min(v[k] for v in m.p) for k in range(3)], 'max': [max(v[k] for v in m.p) for k in range(3)]},
            {'bufferView': 1, 'componentType': 5126, 'count': len(m.n), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5126, 'count': len(m.t), 'type': 'VEC2'},
            {'bufferView': 3, 'componentType': 5123, 'count': len(m.i), 'type': 'SCALAR'}],
        'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]
    }
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
    path = os.path.join(OUT, f'{name}.glb')
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    print(f'{name}.glb {os.path.getsize(path) / 1024:.1f} KB, {len(m.i) // 3} triangles')


if __name__ == '__main__':
    write('sentry-foot', foot())
    write('sentry-head', head())
