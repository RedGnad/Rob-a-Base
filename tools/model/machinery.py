#!/usr/bin/env python3
"""
What the machines are made of: the cannon, the fuser and the belt share one set of three pictures
and one set of shapes.

THE LEVEL OF FINISH (founder, 17 Dec 2026: the complexity of the textures, the shapes and the
lights, on a mock-up of the Basic Box he approved). The three machines were turned in flat colours.
Now their metals are brushed, worn bright along every cut edge and held by rivets, and the fuser's
dial, the boiler's plates, the danger stripes and the pit's floor are drawn. Same sizes, same
colours, same places: the scene hangs moving parts on these bodies.

The client counts rendered objects and materials, so each machine stays one mesh with one material
(tools/model/build-crates.py says it at length): detail costs triangles and pixels only.

Three pictures laid out the same way, cited by name: `machine-atlas.png` the colour,
`machine-shine.png` the roughness and the metal, `machine-glow.png` the light given. They are
written beside each family of models, in assets/Models and in assets/toy.
"""
import math, os, random
from importlib import util as _u
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(os.path.join(HERE, '..', '..', 'assets'))
_spec = _u.spec_from_file_location('crates', os.path.join(HERE, 'build-crates.py'))
crates = _u.module_from_spec(_spec); _spec.loader.exec_module(crates)
crates.PICTURES = ('machine-atlas.png', 'machine-shine.png', 'machine-glow.png')
rgb, scale, toward, norm, EDGE = crates.rgb, crates.scale, crates.toward, crates.norm, crates.EDGE

SIDE = 512
# name: (colour, roughness, metal, share of the colour given back as light)
METALS = {
    'iron': ('#3b3740', 130, 70, 0.10), 'copper': ('#c8743c', 105, 60, 0.10), 'copperDark': ('#8f4a26', 115, 60, 0.10),
    'brass': ('#e0b64a', 85, 45, 0.10), 'cream': ('#f2e9d8', 160, 0, 0.10), 'dark': ('#12141c', 200, 0, 0.0),
    'steel': ('#8d99ae', 105, 70, 0.10), 'navy': ('#1b2a4a', 120, 45, 0.14),
    'blue': ('#2f7de1', 95, 25, 0.12), 'gold': ('#ffc72e', 85, 45, 0.12), 'red': ('#e63946', 120, 10, 0.10),
    'yellow': ('#ffd23f', 120, 10, 0.10), 'slate': ('#2b2d42', 130, 50, 0.12), 'core': ('#ff2a1c', 60, 0, 0.75),
    'lamp': ('#ff9a2b', 80, 0, 0.55), 'bolt': ('#b9c2d0', 90, 70, 0.10)
}
REGION = {name: (k % 8 * 64, k // 8 * 96, k % 8 * 64 + 64, k // 8 * 96 + 96) for k, name in enumerate(METALS)}
REGION.update(boiler=(0, 192, 256, 352), dial=(256, 192, 416, 352), hazard=(0, 352, 256, 384), panel=(0, 384, 256, 512), plate=(256, 352, 384, 480))
WHITE = (255, 255, 255)


def swatch(colour, rng):
    """A metal: lighter above, darker below, faintly brushed, with its bright edge strip at the foot.
    It lightens towards a warm white: a gold merely multiplied loses its red and turns lemon."""
    w, h = 64, 96
    im = Image.new('RGB', (w, h)); px = im.load()
    for y in range(h):
        f = y / EDGE
        c = toward(colour, (255, 250, 238), 0.42) if y >= EDGE else toward(colour, WHITE, 0.14 * (1 - f / 0.45)) if f < 0.45 else scale(colour, 1 - 0.20 * (f - 0.45) / 0.55)
        for x in range(w): px[x, y] = c
    return crates.shade(im, crates.streaks(w, h, rng, 16, 0.045))


def shaded(size, colour, value):
    """A flat colour times `value(x, y)`."""
    im = Image.new('RGB', size); px = im.load()
    for y in range(size[1]):
        for x in range(size[0]): px[x, y] = scale(colour, value(x, y))
    return im


def boiler(rng):
    """The boiler's copper: plates joined by upright seams, darker where the heat and the hand have been."""
    w, h = 256, 160
    tones = [rng.uniform(0.93, 1.05) for _ in range(4)]

    def value(x, y):
        in_plate = x % 64
        seam = 0.55 if in_plate == 0 else 1.28 if in_plate in (1, 2) else 0.82 if in_plate == 63 else 1.0
        v = y / h
        soot = 1 - 0.30 * max(0, (v - 0.72) / 0.28) - 0.18 * max(0, 1 - v / 0.10)
        return tones[x // 64] * seam * soot * (1.10 - 0.14 * v)
    return crates.shade(shaded((w, h), rgb(METALS['copper'][0]), value), crates.streaks(w, h, rng, 6, 0.05))


def dial():
    """The pressure gauge. Its marks stand where client/fusion.ts turns the needle: 225 degrees when
    empty, then ninety less for each piece fed, and the last third is the green one."""
    n, k = 160, 4
    im = Image.new('RGB', (n * k, n * k), rgb('#f2e9d8')); d = ImageDraw.Draw(im); c = n * k / 2

    def at(deg, r): return (c + r * c * math.cos(math.radians(deg)), c - r * c * math.sin(math.radians(deg)))
    for j, colour in enumerate(('#8d99ae', '#e9a23b', '#3fae5a')):
        a0 = 225 - 90 * j
        d.arc([c * 0.16, c * 0.16, c * 1.84, c * 1.84], -a0, -a0 + 90, fill=rgb(colour), width=int(c * 0.13))
    for j in range(28):
        deg, big = 225 - 10 * j, j % 9 == 0
        d.line([at(deg, 0.86), at(deg, 0.56 if big else 0.70)], fill=rgb('#1d1b22'), width=int(c * (0.055 if big else 0.02)))
    d.ellipse([c * 0.88, c * 0.88, c * 1.12, c * 1.12], fill=rgb('#8f4a26'))
    return im.resize((n, n), Image.LANCZOS)


def hazard():
    w, h = 256, 32
    def value(x, y): return 0.80 if y in (0, h - 1) else 1.0
    im = shaded((w, h), rgb(METALS['yellow'][0]), value); d = ImageDraw.Draw(im)
    for x in range(-64, w + 64, 64): d.polygon([(x, h), (x + 32, h), (x + 64, 0), (x + 32, 0)], fill=rgb('#23243a'))
    return im


def panel(rng):
    """The pit's wall: a pressed steel sheet, four ribs to the length, with the grime of its foot."""
    w, h = 256, 128

    def value(x, y):
        k = x % 64
        rib = 1.22 if k in (8, 9) else 0.72 if k in (22, 23) else 1.08 if 9 < k < 22 else 0.97
        if y < 8 or y > h - 9: rib = 0.95
        if y in (8, h - 9): rib = 0.75
        return rib * (1.06 - 0.26 * max(0, (y / h - 0.45) / 0.55))
    return crates.shade(shaded((w, h), rgb(METALS['steel'][0]), value), crates.streaks(w, h, rng, 20, 0.07))


def plate():
    """Chequer plate: raised studs leaning one way then the other, so a floor does not read as a void."""
    n, cell = 128, 16

    def value(x, y):
        i, j = x // cell, y // cell
        u, v = (x % cell - 7.5) / 8, (y % cell - 7.5) / 8
        if (i + j) % 2: u, v = v, u
        a, b = (u + v) * 0.7, (u - v) * 0.7
        r = (a / 0.80) ** 2 + (b / 0.24) ** 2
        return (1.75 if b < 0 else 1.25) if r < 1 else 0.80 if r < 1.6 else 1.0
    return shaded((n, n), rgb(METALS['slate'][0]), value)


def pictures():
    rng = random.Random(17)
    colour, light = Image.new('RGB', (SIDE, SIDE)), Image.new('RGB', (SIDE, SIDE))
    shine = Image.new('RGB', (SIDE, SIDE), (0, 150, 0))
    for name, (c, rough, metal, back) in METALS.items():
        box = REGION[name]
        cell = Image.new('RGB', (64, 96), rgb(c)) if name in ('core', 'lamp', 'dark') else swatch(rgb(c), rng)
        colour.paste(cell, box); light.paste(cell.point(lambda v: int(v * back)), box); shine.paste((0, rough, metal), box)
    for name, im, rough, metal in (('boiler', boiler(rng), 105, 60), ('dial', dial(), 120, 0), ('hazard', hazard(), 130, 10),
                                   ('panel', panel(rng), 120, 60), ('plate', plate(), 140, 50)):
        colour.paste(im, REGION[name]); shine.paste((0, rough, metal), REGION[name])
        light.paste(im.point(lambda v, f=0.22 if name == 'dial' else 0.10: int(v * f)), REGION[name])
    return colour, shine.resize((128, 128), Image.BOX), light.resize((256, 256), Image.BOX)


class Part(crates.Crate):
    """The crates' shapes, wearing the machines' pictures, plus turned bodies, pipes and bolts."""
    def __init__(self):
        self.p, self.n, self.t, self.i = [], [], [], []
        self.axes, self.origin = None, (0, 0, 0)

    def stand(self, origin=(0, 0, 0), axes=None):
        """Where what follows is built: `axes` are the directions its x, y and z take."""
        self.origin, self.axes = origin, axes

    def add(self, pos, nor, uv):
        if self.axes is not None:
            pos, nor = (tuple(sum(v[j] * self.axes[j][k] for j in range(3)) for k in range(3)) for v in (pos, nor))
        return super().add(tuple(pos[k] + self.origin[k] for k in range(3)), nor, uv)

    def uv(self, region, a, b, inset=2.5):
        x0, y0, x1, y1 = REGION[region]
        return ((x0 + inset + a * (x1 - x0 - 2 * inset)) / SIDE, (y0 + inset + b * (y1 - y0 - 2 * inset)) / SIDE)

    def lathe(self, profile, region, seg=24, whole=False, edge=0.028):
        """`profile`: (radius, height) points, turned about y, its outside on the right of the way up.

        A step shorter than `edge` is a cut edge and takes the metal's bright strip. `whole` lays the
        region round the body instead of as a swatch, once there and once back."""
        dirs = []
        for (r0, h0), (r1, h1) in zip(profile, profile[1:]):
            l = math.hypot(r1 - r0, h1 - h0) or 1; dirs.append(((h1 - h0) / l, -(r1 - r0) / l))

        def blend(k, j):
            a = dirs[k]
            if 0 <= j < len(dirs):
                b = dirs[j]
                if a[0] * b[0] + a[1] * b[1] > 0.72: return norm((a[0] + b[0], a[1] + b[1]))
            return a
        low, high = min(h for _, h in profile), max(h for _, h in profile)
        for k in range(len(dirs)):
            (r0, h0), (r1, h1) = profile[k], profile[k + 1]
            if math.hypot(r1 - r0, h1 - h0) < 1e-9: continue
            cut = not whole and region not in ('dark', 'core', 'lamp') and math.hypot(r1 - r0, h1 - h0) < edge
            ring = []
            for q in range(seg + 1):
                a = 2 * math.pi * q / seg; c, s = math.cos(a), math.sin(a)
                turn = abs((q / seg * (2 if whole else 4)) % 2 - 1)
                for (r, h), j in ((profile[k], k - 1), (profile[k + 1], k + 1)):
                    nr, nh = blend(k, j); b = 1 - (h - low) / ((high - low) or 1)
                    t = self.uv(region, turn, b) if whole else self.edge(region) if cut else self.metal(region, turn, b)
                    ring.append(self.add((r * c, h, r * s), (nr * c, nh, nr * s), t))
            for q in range(seg):
                a, b, c, d = ring[2 * q:2 * q + 4]
                if r0 > 1e-6: self.tri(a, b, c)
                if r1 > 1e-6: self.tri(b, d, c)

    def hoop(self, y, radius, height, proud, region, seg=24):
        """A band round a body of `radius`, its two edges cut."""
        b, r = height * 0.28, radius + proud
        self.lathe([(radius, y - height / 2), (r, y - height / 2 + b), (r, y + height / 2 - b), (radius, y + height / 2)], region, seg)

    def torus(self, radius, thick, region, y=0.0, seg=24, sides=8):
        self.lathe([(radius + thick * math.cos(a), y + thick * math.sin(a)) for a in (math.pi * 2 * k / sides - math.pi / 2 for k in range(sides + 1))], region, seg, edge=0)

    def disc(self, at, radius, region, seg=28):
        """A drawn round face looking towards -Z, the picture's inscribed circle."""
        def put(a, r): return (at[0] + r * radius * math.cos(a), at[1] + r * radius * math.sin(a), at[2]), self.uv(region, 0.5 + r * math.cos(a) / 2, 0.5 - r * math.sin(a) / 2)
        q = [self.add(p, (0, 0, -1), t) for p, t in [put(0, 0)] + [put(2 * math.pi * k / seg, 1) for k in range(seg)]]
        for k in range(seg): self.tri(q[0], q[1 + k], q[1 + (k + 1) % seg])

    def bolt(self, at, facing, region='bolt', r=0.026, rise=0.016, sides=6):
        """A low dome: what it needs to be is a point of light."""
        n = norm(facing); side = norm((n[2], 0, -n[0])) if abs(n[1]) < 0.9 else (1, 0, 0)
        other = (n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0])
        top = self.add(tuple(at[k] + n[k] * rise for k in range(3)), n, self.edge(region)); ring = []
        for k in range(sides):
            c, s = math.cos(2 * math.pi * k / sides), math.sin(2 * math.pi * k / sides)
            out = tuple(side[j] * c + other[j] * s for j in range(3))
            ring.append(self.add(tuple(at[j] + out[j] * r for j in range(3)), norm(tuple(out[j] + n[j] * 0.5 for j in range(3))), self.metal(region, 0.5, 0.6)))
        for k in range(sides): self.tri(top, ring[k], ring[(k + 1) % sides])

    def bolts_round(self, count, radius, y, region='bolt', r=0.026, start=0.0, upward=False, rise=0.012):
        for k in range(count):
            a = 2 * math.pi * k / count + start; c, s = math.cos(a), math.sin(a)
            self.bolt((radius * c, y, radius * s), (0, 1, 0) if upward else (c, 0, s), region, r, rise)

    def pipe(self, path, r, region, seg=10):
        """A round pipe along `path`, its bends as smooth as the points given."""
        rings, side = [], None
        for k, p in enumerate(path):
            a, b = path[max(0, k - 1)], path[min(len(path) - 1, k + 1)]
            d = norm(tuple(b[j] - a[j] for j in range(3)))
            ref = side if side is not None else ((1, 0, 0) if abs(d[0]) < 0.8 else (0, 0, 1))
            dot = sum(ref[j] * d[j] for j in range(3)); side = norm(tuple(ref[j] - d[j] * dot for j in range(3)))
            other = (d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0])
            ring = []
            for q in range(seg + 1):
                c, s = math.cos(2 * math.pi * q / seg), math.sin(2 * math.pi * q / seg)
                out = tuple(side[j] * c + other[j] * s for j in range(3))
                ring.append(self.add(tuple(p[j] + out[j] * r for j in range(3)), out, self.metal(region, abs(q / seg * 2 - 1), 0.5 - 0.4 * out[1])))
            rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            for q in range(seg): self.tri(A[q], A[q + 1], B[q]); self.tri(A[q + 1], B[q + 1], B[q])

    def sheet(self, corners, facing, region, a=(0, 1), b=(0, 1)):
        """A drawn face: `corners` from its top left, clockwise as it is looked at."""
        self.quad(corners, facing, [self.uv(region, a[0], b[0]), self.uv(region, a[1], b[0]), self.uv(region, a[1], b[1]), self.uv(region, a[0], b[1])])


def bend(a, corner, c, r, steps=5):
    """The points of a pipe going from `a` to `c` round `corner`, its elbow of about `r`."""
    u, v = norm(tuple(a[k] - corner[k] for k in range(3))), norm(tuple(c[k] - corner[k] for k in range(3)))
    p, q = tuple(corner[k] + u[k] * r for k in range(3)), tuple(corner[k] + v[k] * r for k in range(3))
    out = []
    for j in range(steps + 1):
        t = j / steps
        out.append(tuple((1 - t) ** 2 * p[k] + 2 * t * (1 - t) * corner[k] + t * t * q[k] for k in range(3)))
    return out


def write(folder, models, out=None):
    """`models`: {name: Part}. Writes them with their pictures, in assets/`folder` or in `out`."""
    folder = out or os.path.join(ASSETS, folder)
    for name, im in zip(crates.PICTURES, pictures()): im.save(os.path.join(folder, name), optimize=True)
    for name, m in models.items():
        assert len(m.p) < 65536, name
        size = crates.write(os.path.join(folder, name + '.glb'), m)
        spans = '  '.join(f'{axis} {min(p[k] for p in m.p):.2f}..{max(p[k] for p in m.p):.2f}' for k, axis in enumerate('xyz'))
        print(f'{name}.glb  {size / 1024:.0f} KB  {len(m.i) // 3} triangles  {spans}')
