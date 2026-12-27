#!/usr/bin/env python3
"""
The sentry: a toy cannon on a chess rook's foot (founder, 1 Dec 2026, on a render of it).

It was a glowing cone. A cone was kept on 4 and 5 Sep because the sentry did not shoot and a
modelled emitter read as stretched boxes; since then it fires a bolt everybody sees, and the V1
scope asks for a sentry recognisable as a defence. So: the foot of a rook with the rampart's cream
battlements, gold rings, and a short fat blue barrel with a lit core, every body turned on a lathe.

Two files, because the head turns on its foot: sentry-foot.glb stands at the origin, sentry-head.glb
pivots at (0, 0.62, 0) with its muzzle towards +Z. One material each, from the machines' shared
pictures (machinery.py). Writes both files in assets/toy, or in the folder given.

`Mesh`, `write` and `PALETTE` are the flat-colour kit the podiums and the festive weapons are still
built with; the cannon itself left them on 17 Dec 2026.
"""
import importlib.util, io, json, math, os, struct, sys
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


def part(shift=(0, 0, 0)):
    """A Part whose every `stand` is moved by `shift`: a piece of the cannon built about its own middle."""
    m = machinery.Part()
    stand = m.stand
    m.stand = lambda origin=(0, 0, 0), axes=None: stand(tuple(o + d for o, d in zip(origin, shift)), axes)
    m.stand()
    return m


def foot_base(m):
    m.lathe([(0.62, 0), (0.64, 0.04), (0.64, 0.12), (0.56, 0.18), (0.5, 0.24), (0.5, 0.36), (0.56, 0.42), (0.56, 0.465), (0.545, 0.48), (0, 0.48)], 'navy')
    m.lathe([(0.57, 0.1), (0.66, 0.1), (0.685, 0.12), (0.685, 0.15), (0.66, 0.17), (0.57, 0.17)], 'gold')
    m.bolts_round(16, 0.683, 0.135, 'gold', 0.02)
    m.hoop(0.265, 0.5, 0.03, 0.014, 'gold')


def foot_crown(m, merlons=True, slits=True):
    for k in range(8):
        a = 2 * math.pi * k / 8 + math.pi / 8; c, s = math.cos(a), math.sin(a)
        if merlons:
            m.stand((0.5 * s, 0.54, 0.5 * c), ((c, 0, -s), (0, 1, 0), (s, 0, c)))
            m.block((0, 0, 0), (0.17, 0.15, 0.11), 'cream', 0.02)
        # A slit of the core's light between two merlons: it is loaded, seen from any side.
        a += math.pi / 8; c, s = math.cos(a), math.sin(a)
        if slits:
            m.stand((0.505 * s, 0.315, 0.505 * c), ((c, 0, -s), (0, 1, 0), (s, 0, c)))
            m.block((0, 0, -0.008), (0.115, 0.06, 0.03), 'gold', 0.008, hidden=((2, -1),))
            m.block((0, 0, 0.004), (0.085, 0.03, 0.03), 'core', 0.004, hidden=((2, -1),))
    m.stand()


def foot_cap(m):
    m.lathe([(0.36, 0.48), (0.36, 0.565), (0.345, 0.58), (0.3, 0.62), (0, 0.62)], 'gold')
    m.bolts_round(10, 0.36, 0.53, 'navy', 0.02)


def foot():
    m = machinery.Part()
    foot_base(m)
    foot_crown(m)
    foot_cap(m)
    return m


UP = 0.38


def head_barrel(m):
    tilt = math.radians(8)
    ct, st = math.cos(tilt), math.sin(tilt)
    barrel = ((0, UP, 0), ((1, 0, 0), (0, st, ct), (0, -ct, st)))      # the lathe's axis laid along +Z, then the nose raised
    m.stand(*barrel)
    m.lathe([(0.001, -0.46), (0.06, -0.46), (0.09, -0.44), (0.1, -0.41), (0.09, -0.385), (0.07, -0.37)], 'gold', 16)
    m.lathe([(0.07, -0.37), (0.2, -0.36), (0.27, -0.28), (0.29, -0.16), (0.27, 0), (0.25, 0.2), (0.235, 0.42), (0.25, 0.5), (0.33, 0.56), (0.34, 0.64), (0.325, 0.665), (0.3, 0.68), (0.235, 0.68), (0.22, 0.665)], 'blue')
    m.lathe([(0.22, 0.665), (0.2, 0.5), (0.001, 0.5)], 'dark', 20)
    for y, r, high, proud, count in ((-0.04, 0.268, 0.08, 0.055, 12), (0.335, 0.232, 0.07, 0.05, 10), (0.63, 0.33, 0.06, 0.033, 14)):
        m.hoop(y, r, high, proud, 'gold')
        m.bolts_round(count, r + proud - 0.002, y, 'navy', 0.015, rise=0.006)
    # The light in the throat: a ring round the core, so it is seen from the side too.
    m.lathe([(0.12, 0.505), (0.12, 0.53), (0.001, 0.545)], 'core', 20)
    m.torus(0.168, 0.014, 'core', 0.55, 16, 5)
    # Cooling ribs between the two rings, and the sight on top.
    for y in (0.07, 0.125, 0.18, 0.235): m.lathe([(0.25, y - 0.014), (0.278, y), (0.25, y + 0.014)], 'blue', 20, edge=0)
    m.block((0, 0.335, -0.30), (0.05, 0.07, 0.06), 'gold', 0.010)


def head_cheek(m, s):
    if True:
        m.stand()
        m.block((s * 0.33, 0.2, 0), (0.085, 0.42, 0.44), 'navy', 0.02)
        for z in (-0.17, 0.17): m.bolt((s * 0.3725, 0.05, z), (s, 0, 0), 'gold', 0.022)
        m.stand((s * 0.33, UP, 0), ((0, 1, 0), (s, 0, 0), (0, 0, 1)))
        m.lathe([(0.24, -0.05), (0.27, -0.025), (0.27, 0.025), (0.245, 0.05), (0.2, 0.05), (0.19, 0.042), (0.001, 0.042)], 'navy', 20)
        m.bolts_round(8, 0.222, 0.05, 'gold', 0.016, upward=True)
        m.lathe([(0.11, 0.04), (0.11, 0.075), (0.085, 0.105), (0.001, 0.115)], 'gold', 14)


def head():
    """Pivot at the origin: the foot's turntable. Muzzle along +Z, its nose a little up."""
    m = machinery.Part()
    head_barrel(m)
    for s in (-1, 1): head_cheek(m, s)
    return m


def bits():
    """
    The cannon in pieces, for the second a forced turret bursts (founder, 27 Dec 2026,
    src/shared/forced-turret.ts): the same parts, each built about its own middle so it tumbles
    about it. Where each sat is written there (`TURRET_BITS`): keep the two in step.
    """
    base = part((0, -0.24, 0)); foot_base(base); foot_crown(base, merlons=False)
    cap = part((0, -0.55, 0)); foot_cap(cap)
    barrel = part((0, -UP, 0)); head_barrel(barrel)
    cheek = part((-0.33, -0.2, 0)); head_cheek(cheek, 1)
    merlon = machinery.Part(); merlon.block((0, 0, 0), (0.17, 0.15, 0.11), 'cream', 0.02)
    return {'sentry-bit-base': base, 'sentry-bit-cap': cap, 'sentry-bit-barrel': barrel, 'sentry-bit-cheek': cheek, 'sentry-bit-merlon': merlon}


def beam():
    """The aiming beam, one metre along +Z: the scene stretches it from the muzzle to what it points at."""
    m = machinery.Part()
    m.stand((0, 0, 0), ((1, 0, 0), (0, 0, 1), (0, -1, 0)))
    m.lathe([(0.022, 0), (0.022, 1)], 'core', 6, edge=0)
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
    spec = importlib.util.spec_from_file_location('machinery', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'machinery.py'))
    machinery = importlib.util.module_from_spec(spec); spec.loader.exec_module(machinery)
    machinery.write('toy', {'sentry-foot': foot(), 'sentry-head': head(), 'sentry-beam': beam(), **bits()}, *sys.argv[1:2])
