#!/usr/bin/env python3
"""
The festive dressing (founder, 1 Dec 2026, on drawings): a red ribbon on every crate of the belt and
a lit garland along the rampart. No new crate, no new rarity: the same sixteen, wrapped.

The crates share one body (1.15 to 1.18 wide, from -0.53); only the lid's height changes with the
tier, so there are four ribbons, one per lid (CRATE_TOP in client/toy.ts). The garland is one wall's
length, centred on the origin, hanging in the XY plane; the scene places it four times.
The snow is a ground of soft drifts, tileable, with no board in it: the resting checker under a white
tint read as concrete (capture, 1 Dec 2026).
Writes assets/toy/ribbon-<top>.glb, assets/Models/garland.glb, the two pictures they share beside each
(festive.png, festive-glow.png), and assets/textures/mat-snow.png and fx-flake.png.
"""
import importlib.util, math, os, random, sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sentry', os.path.join(HERE, 'build-sentry.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)

"""
THE LEVEL OF FINISH (founder, 17 Dec 2026, on a mock-up of the wreath beside the old one: the
complexity of the textures, the shapes and the lights). The ribbon was a frame of flat bars, the
wreath a smooth green ring, its bow five blocks, its lights octahedra. Now: satin with a gold edge
that bends where it goes, fir needles with snow on those that look up, round glass balls with their
gold caps. Same places, same sizes, same colours, and still one object a ribbon and one a wall.

One small picture dresses all of it, with a second one for its light. A needle runs down its column
from a dark root to a light tip; a satin band lies across its own column, gold at both edges.
"""
SHEET = 128
CELLS = {'satin': (0, 0, 48, 64), 'deep': (0, 64, 48, 128), 'needle-0': (48, 0, 60, 64), 'needle-1': (60, 0, 72, 64), 'needle-2': (72, 0, 84, 64),
         'needle-snow': (84, 0, 96, 64), 'core': (48, 64, 72, 88), 'amber': (72, 64, 96, 88), 'mint': (96, 64, 120, 88), 'sky': (48, 88, 72, 112),
         'cap': (72, 88, 84, 112), 'warm': (84, 88, 96, 112), 'pith': (96, 88, 120, 112), 'red': (96, 0, 112, 32), 'gold': (112, 0, 128, 32)}
BALLS = {'core': '#f0202c', 'amber': '#ffbe1a', 'mint': '#1fb457', 'sky': '#1f9ff0'}
COLOURS = ('core', 'amber', 'mint', 'sky')


def hexa(h): return tuple(int(h[j:j + 2], 16) for j in (1, 3, 5))
def blend(a, b, k): return tuple(int(round(x + (y - x) * k)) for x, y in zip(a, b))


def sheets():
    """(colour, light): the light gives the balls and the small lamps in full, and a little of
    everything else back, so the dressing keeps its colours in the shade of the wall."""
    from PIL import Image
    im = Image.new('RGB', (SHEET, SHEET), hexa('#1f7a3a')); px = im.load()
    def fill(name, f):
        x0, y0, x1, y1 = CELLS[name]
        for y in range(y0, y1):
            for x in range(x0, x1): px[x, y] = f((x - x0) / (x1 - x0 - 1), (y - y0) / (y1 - y0 - 1))
    def satin(base):
        def f(u, v):
            if u < 0.09 or u > 0.91: return hexa('#ffcf5a')
            if u < 0.13 or u > 0.87: return blend(base, (0, 0, 0), 0.35)
            return blend(base, (255, 255, 255), 0.10 * math.sin(math.pi * u) ** 3 + 0.04 * (1 + math.sin(v * 24)) / 2)
        return f
    fill('satin', satin(hexa('#e2263b'))); fill('deep', satin(hexa('#a5162a')))
    for name, root, tip in (('needle-0', '#1a6a38', '#3fb05a'), ('needle-1', '#22783f', '#78cf6c'), ('needle-2', '#165c33', '#2f9450'), ('needle-snow', '#1f6f3c', '#f3f8ff')):
        fill(name, lambda u, v, a=hexa(root), b=hexa(tip): blend(a, b, v ** 1.1))
    for name, h in BALLS.items():
        fill(name, lambda u, v, c=hexa(h): blend(blend(c, (0, 0, 0), 0.22 * v), (255, 255, 255), 0.35 * max(0, 1 - v * 3)))
    fill('cap', lambda u, v: blend(hexa('#ffcf5a'), hexa('#a8741c'), v)); fill('warm', lambda u, v: hexa('#ffe9b0'))
    fill('pith', lambda u, v: hexa('#175a31')); fill('red', lambda u, v: blend(hexa('#e2263b'), hexa('#a5162a'), v)); fill('gold', lambda u, v: hexa('#ffcf5a'))
    light = im.point(lambda v: int(v * 0.12))
    for name, k in [(n, 0.34) for n in BALLS] + [('warm', 1.0)]:
        box = CELLS[name]; light.paste(im.crop(box).point(lambda v: int(v * k)), box)
    return im, light


def at(name, u=0.5, v=0.5):
    x0, y0, x1, y1 = CELLS[name]
    return ((x0 + 1 + u * (x1 - x0 - 2)) / SHEET, (y0 + 1 + v * (y1 - y0 - 2)) / SHEET)


# `Mesh.add` takes the name of a colour; here it also takes a place in the sheet.
S.uv = lambda n: n if isinstance(n, tuple) else at(n)


def unit(v):
    l = math.sqrt(sum(a * a for a in v)) or 1
    return tuple(a / l for a in v)
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def plus(a, b, k=1.0): return tuple(x + y * k for x, y in zip(a, b))


def strip(m, path, outer='satin', inner='deep'):
    """A satin band through `path`: (centre, half width as a vector), seen from both sides. Its
    normals bend with it, so the light slides along a loop instead of stepping."""
    n = len(path); sides = []
    for i in range(n):
        a, b = path[max(0, i - 1)][0], path[min(n - 1, i + 1)][0]
        sides.append(unit(cross(path[i][1], plus(b, a, -1))))
    for s, name in ((1, outer), (-1, inner)):
        rows = []
        for i, (c, w) in enumerate(path):
            nor = tuple(s * k for k in sides[i]); v = (i % 5) / 4
            rows.append([m.add(plus(plus(c, w, e), sides[i], s * 0.002), nor, at(name, (e + 1) / 2, v)) for e in (-1, 1)])
        for p, q in zip(rows, rows[1:]): m.tri(p[0], p[1], q[0]); m.tri(p[1], q[1], q[0])


def ball(m, c, r, name, cap=True, seg=8, ring=5):
    """A glass ball and, over it, its gold cap."""
    grid = []
    for j in range(ring + 1):
        t = math.pi * j / ring
        grid.append([m.add((c[0] + r * math.sin(t) * math.cos(a), c[1] + r * math.cos(t), c[2] + r * math.sin(t) * math.sin(a)),
                           (math.sin(t) * math.cos(a), math.cos(t), math.sin(t) * math.sin(a)), at(name, 0.5, j / ring))
                     for a in (2 * math.pi * k / seg for k in range(seg + 1))])
    for j in range(ring):
        for k in range(seg):
            if j: m.tri(grid[j][k], grid[j][k + 1], grid[j + 1][k])
            if j < ring - 1: m.tri(grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k])
    if cap: m.lathe([(r * 0.30, r * 0.93), (r * 0.30, r * 1.22), (0.001, r * 1.26)], 'cap', lambda p: plus(c, p), seg=6)


def needle(m, base, d, length, width, out, name):
    """Three faces from a root to a point. It takes the light of the branch it stands on."""
    a = unit(cross(d, (0.31, 0.52, 0.79))); b = cross(d, a)
    q = [m.add(plus(plus(base, a, width * math.cos(t)), b, width * math.sin(t)), unit(plus(out, plus((0, 0, 0), a, math.cos(t)), 0.4)), at(name, 0.5, 0.0))
         for t in (0, 2.094, 4.189)]
    tip = m.add(plus(base, d, length), unit(plus(out, d, 0.6)), at(name, 0.5, 1.0))
    for k in range(3): m.tri(q[k], q[(k + 1) % 3], tip)


def branch(m, rng, point, count, tube, length):
    """Needles all round a fir branch; `point(t)` gives (centre, direction) for t from 0 to 1."""
    for k in range(count):
        c, along = point((k + rng.random()) / count)
        e1 = unit(cross(along, (0, 0, 1))); e2 = cross(along, e1)
        a = rng.uniform(0, 2 * math.pi)
        out = unit(plus(plus((0, 0, 0), e1, math.cos(a)), e2, math.sin(a)))
        if out[2] < -0.45: continue                      # against the wall: never seen
        d = unit(plus(plus(out, along, rng.uniform(0.45, 1.0)), (rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)), 0.22))
        snow = out[1] > 0.35 and rng.random() < 0.6
        needle(m, plus(c, out, tube * 0.55), d, length * rng.uniform(0.75, 1.2), length * 0.23, out, 'needle-snow' if snow else f'needle-{rng.randrange(3)}')


def loop(m, c, side, k, axis_x, up, wide):
    """One loop of a bow: out along `axis_x`, rounded, back to the knot, pinched there."""
    path, n = [], 12
    for i in range(n + 1):
        t = 2 * math.pi * i / n; r = math.sin(t / 2)
        p = plus(plus(c, axis_x, side * k * r * (1 - 0.12 * math.cos(t))), up, k * (0.10 * r - 0.30 * r * math.sin(t)))
        path.append((p, tuple(v * (0.35 + 0.65 * r) for v in wide)))
    strip(m, path if side > 0 else path[::-1])


# The lid each ribbon goes over, as the (outward, up) points its two bands pass through, from the
# edge of the lid to the bow (build-crates.py: trim, rounded lid, crown).
OVER = {0.53: [(0.612, 0.50), (0.575, 0.542)], 0.56: [(0.612, 0.555), (0.585, 0.572)],
        0.66: [(0.612, 0.555), (0.585, 0.572), (0.40, 0.625), (0.16, 0.672)], 0.75: [(0.612, 0.60), (0.600, 0.705), (0.55, 0.715), (0.30, 0.740), (0.14, 0.765)]}


def ribbon(top):
    m = S.Mesh()
    half = [(0.540, -0.525), (0.600, -0.06), (0.612, 0.05), (0.612, 0.28)] + OVER[top]
    for lift, put, wide in ((0.0, lambda o, y: (0, y, o), (0.1, 0, 0)), (0.004, lambda o, y: (o, y, 0), (0, 0, -0.1))):
        line = [(o, y + (lift if o < 0.6 else 0)) for o, y in half]
        strip(m, [(put(o, y), wide) for o, y in line] + [(put(0, line[-1][1]), wide)] + [(put(-o, y), wide) for o, y in reversed(line)])
    y = OVER[top][-1][1] + 0.03
    for side in (-1, 1):
        loop(m, (0, y + 0.01, 0), side, 0.46, unit((1, side * 0.12, 0)), (0, 1, 0), (0, 0, -0.105))
        loop(m, (0, y, 0), side, 0.33, unit((0, side * 0.05, 1)), (0, 1, 0), (0.085, 0, 0))
        # Two tails, falling toward the crate's face.
        d, w = unit((side * 0.62, 0, 1)), unit((1, 0, -side * 0.62))
        strip(m, [(plus((d[0] * r, y - 0.005, d[2] * r), (0, h, 0)), tuple(v * 0.07 for v in w)) for r, h in ((0.03, 0.02), (0.14, 0.035), (0.25, 0.005), (0.36, 0.02), (0.46, -0.005))][::-1])
    m.lathe([(0.001, y - 0.03), (0.085, y - 0.01), (0.1, y + 0.045), (0.07, y + 0.10), (0.001, y + 0.115)], 'red', seg=12)
    return m


"""
The garland, bigger (founder, 2 Dec 2026: more decor on the ramparts, larger and remarkable).

It was a cord 40 cm across on a wall 12 m high and 192 m long: from the plaza, 96 m away, it was a
line. Every measure is now about three times what it was (a cord over a metre across, bulbs of
1.2 m, bows of 3.6 m, deeper and longer swags), and each of the five towers of a wall carries a
wreath between the wall's coping and its own frieze, 5 m across, with a bow and lights of its own.
Still one file hung four times: more triangles, not one more object.
"""
LENGTH, SPAN, SAG = 184.0, 11.5, 2.7
CORD, BULB, BOW = 0.55, 0.6, 2.2
# Where the scene hangs it (GARLAND_Y and GARLAND_IN in client/decor.ts): the wreaths are placed from these.
HUNG_Y, HUNG_IN = 8.9, 2.2
# The towers of one wall, along it from its middle: (centre, wreath radius). build-rampart.py, TOWERS.
# A corner tower shows two faces, one to each wall, that meet 1.15 m from each edge: a wreath in the
# middle of the tower's 7 m crossed the next wall's wreath there (seen 2 Dec 2026). The two end
# wreaths are smaller and sit 4.5 m from the edge, in the middle of the face that shows.
WREATHS = [(-91.5, 1.6), (-48.0, 2.0), (0.0, 2.4), (48.0, 2.0), (91.5, 1.6)]
# The middle of a tower's bare masonry, between the wall's coping (12.4 m) and the tower's frieze (17.6 m).
WREATH_Y = 15.0
# A tower's inner face stands 1.15 m in from the edge.
TOWER_FACE = 1.15


def bow(m, c, k):
    """A satin bow facing the field: two loops, two tails cut in a point, a knot. `k` is its scale."""
    x, y, z = c
    for side in (-1, 1):
        loop(m, (x, y + 0.04 * k, z), side, 0.82 * k, unit((1, side * 0.16, 0)), (0, 0, 1), (0, 0.27 * k, 0))
        path = []
        for i in range(6):
            t = i / 5
            path.append(((x + side * k * (0.06 + 0.42 * t), y - k * (0.05 + 1.02 * t), z + k * (0.06 + 0.05 * math.sin(t * 7))), (0.15 * k * (0.6 + 0.6 * t), side * 0.05 * k, 0)))
        strip(m, path[::-1])
    m.lathe([(0.001, -0.20 * k), (0.14 * k, -0.14 * k), (0.19 * k, 0), (0.14 * k, 0.14 * k), (0.001, 0.20 * k)], 'red', lambda p: (x + p[0], y + p[1], z + 0.10 * k + p[2] * 0.8), seg=10)


def tube(m, pts, r, ring=5):
    """The dark heart of a branch, so nothing shows through between the needles."""
    rows = []
    for i, (c, d) in enumerate(pts):
        e1 = unit(cross(d, (0, 0, 1))); e2 = cross(d, e1)
        rows.append([m.add(plus(plus(c, e1, r * math.cos(t)), e2, r * math.sin(t)), plus(plus((0, 0, 0), e1, math.cos(t)), e2, math.sin(t)), 'pith') for t in (2 * math.pi * k / ring for k in range(ring))])
    for a, b in zip(rows, rows[1:]):
        for k in range(ring): m.tri(a[k], b[k], a[(k + 1) % ring]); m.tri(b[k], b[(k + 1) % ring], a[(k + 1) % ring])


def wreath(m, rng, x, radius):
    """A ring of fir against a tower, balls and lamps round it, a bow at its foot."""
    y, thick = WREATH_Y - HUNG_Y, radius * 0.25
    z = TOWER_FACE - HUNG_IN + thick + 0.05
    def point(t):
        a = 2 * math.pi * t
        return (x + radius * math.cos(a), y + radius * math.sin(a), z), (-math.sin(a), math.cos(a), 0)
    tube(m, [point(k / 18) for k in range(19)], thick * 0.72)
    branch(m, rng, point, int(250 * radius), thick, radius * 0.22)
    for s in range(9):
        t = (s + 0.5) / 9
        if abs(t - 0.75) < 0.08: continue                  # the bow hangs there
        c, _ = point(t)
        ball(m, (c[0], c[1], z + thick + 0.08), radius * 0.145, COLOURS[s % 4], True, 12, 7)
    for s in range(16):                                    # small warm lamps between the balls
        c, _ = point((s + 0.25) / 16); k = 1 + 0.14 * (-1) ** s
        ball(m, (x + (c[0] - x) * k, y + (c[1] - y) * k, z + thick * 0.95), radius * 0.035, 'warm', False, 4, 2)
    k = radius * 0.80; foot = (x, y - radius, z + thick + 0.20)
    bow(m, foot, k)
    # A lit point in each loop of the bow (founder, 3 Dec 2026, who asked for one on each side).
    for side in (-1, 1): ball(m, (x + side * 0.52 * k, foot[1] + 0.12 * k, foot[2] + 0.30 * k), radius * 0.05, 'sky', False, 6, 4)


def garland():
    m, rng = S.Mesh(), random.Random(7)
    n = int(LENGTH / SPAN)
    x0 = -n * SPAN / 2
    for s in range(n):
        def point(t):
            slope = SAG * 4 * (2 * t - 1) / SPAN
            return (x0 + (s + t) * SPAN, -SAG * (1 - (2 * t - 1) ** 2), 0), unit((1, slope, 0))
        tube(m, [point(q / 8) for q in range(9)], CORD * 0.6)
        branch(m, rng, point, 150, CORD * 0.85, 0.95)
        for q in range(1, 8):
            (x, y, _), _ = point(q / 8)
            ball(m, (x, y - CORD * 0.35, CORD + 0.2), BULB * 0.72, COLOURS[(s * 7 + q) % 4], True, 7, 4)
    for s in range(n + 1): bow(m, (x0 + s * SPAN, 0.2, CORD + 0.15), BOW * 0.82)
    for x, radius in WREATHS: wreath(m, rng, x, radius)
    return m


def write(path, m, pictures):
    """One mesh, one material, its two pictures cited by name beside it."""
    import json, struct
    parts = [b''.join(struct.pack('<3f', *v) for v in m.p), b''.join(struct.pack('<3f', *unit(v)) for v in m.n),
             b''.join(struct.pack('<2f', *v) for v in m.t), b''.join(struct.pack('<H', v) for v in m.i)]
    assert len(m.p) < 65536, len(m.p)
    views, blob = [], b''
    for k, data in enumerate(parts):
        blob += b'\0' * (-len(blob) % 4)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': 34963 if k == 3 else 34962}); blob += data
    blob += b'\0' * (-len(blob) % 4)
    doc = {
        'asset': {'version': '2.0', 'generator': 'build-festive.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': 'festive'}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'name': 'festive', 'emissiveFactor': [1, 1, 1], 'emissiveTexture': {'index': 1},
                       'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.38}}],
        'textures': [{'source': 0, 'sampler': 0}, {'source': 1, 'sampler': 0}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'images': [{'uri': name} for name in pictures],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(m.p), 'type': 'VEC3', 'min': [min(v[k] for v in m.p) for k in range(3)], 'max': [max(v[k] for v in m.p) for k in range(3)]},
            {'bufferView': 1, 'componentType': 5126, 'count': len(m.n), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5126, 'count': len(m.t), 'type': 'VEC2'},
            {'bufferView': 3, 'componentType': 5123, 'count': len(m.i), 'type': 'SCALAR'}],
        'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]
    }
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    print(f'{os.path.basename(path)} {os.path.getsize(path) / 1024:.0f} KB, {len(m.i) // 3} triangles')


def snow(size=256):
    import random
    from PIL import Image, ImageFilter
    rng = random.Random(24)
    out = Image.new('L', (size, size), 0)
    layers = []
    for blur, weight in ((22, 0.62), (9, 0.28), (3, 0.10)):
        n = Image.new('L', (size, size)); n.putdata([rng.randrange(256) for _ in range(size * size)])
        big = Image.new('L', (size * 3, size * 3))
        for i in range(3):
            for j in range(3): big.paste(n, (i * size, j * size))
        b = big.filter(ImageFilter.GaussianBlur(blur)).crop((size, size, size * 2, size * 2))
        lo, hi = b.getextrema()
        layers.append(([(v - lo) / max(1, hi - lo) for v in b.tobytes()], weight))
    px = []
    for i in range(size * size):
        v = sum(l[i] * w for l, w in layers)
        k = 0.86 + 0.14 * v
        px.append((int(232 * k + 20 * v), int(241 * k + 13 * v), int(254 * k)))
    im = Image.new('RGB', (size, size)); im.putdata(px)
    for _ in range(90):
        im.putpixel((rng.randrange(size), rng.randrange(size)), (255, 255, 255))
    im.save(os.path.join(S.ROOT, 'assets', 'textures', 'mat-snow.png'), optimize=True)
    print('mat-snow.png', im.size)


def flake(size=64):
    from PIL import Image
    im = Image.new('RGBA', (size, size), (255, 255, 255, 0))
    c = (size - 1) / 2
    for y in range(size):
        for x in range(size):
            r = math.hypot(x - c, y - c) / c
            im.putpixel((x, y), (255, 255, 255, int(255 * max(0.0, min(1.0, (0.8 - r) / 0.18 + 0.5)))))
    im.save(os.path.join(S.ROOT, 'assets', 'textures', 'fx-flake.png'), optimize=True)


def main(toy=S.OUT, models=os.path.join(S.ROOT, 'assets', 'Models')):
    colour, light = sheets()
    for folder in (toy, models):
        colour.save(os.path.join(folder, 'festive.png'), optimize=True); light.save(os.path.join(folder, 'festive-glow.png'), optimize=True)
    names = ('festive.png', 'festive-glow.png')
    for top in (0.53, 0.56, 0.66, 0.75): write(os.path.join(toy, f'ribbon-{round(top * 100)}.glb'), ribbon(top), names)
    write(os.path.join(models, 'garland.glb'), garland(), names)


if __name__ == '__main__':
    if len(sys.argv) == 1:
        snow()
        flake()
    main(*sys.argv[1:3])
