#!/usr/bin/env python3
"""
The festive dressing (founder, 1 Dec 2026, on drawings): a red ribbon on every crate of the belt and
a lit garland along the rampart. No new crate, no new rarity: the same sixteen, wrapped.

The crates share one body (1.15 to 1.18 wide, from -0.53); only the lid's height changes with the
tier, so there are four ribbons, one per lid (CRATE_TOP in client/toy.ts). The garland is one wall's
length, centred on the origin, hanging in the XY plane; the scene places it four times.
The snow is a ground of soft drifts, tileable, with no board in it: the resting checker under a white
tint read as concrete (capture, 1 Dec 2026).
Writes assets/toy/ribbon-<top>.glb, assets/Models/garland.glb, and assets/textures/mat-snow.png
and fx-flake.png.
"""
import importlib.util, math, os, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sentry', os.path.join(HERE, 'build-sentry.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.PALETTE = [('red', '#e2263b'), ('deep', '#a5162a'), ('green', '#1f7a3a'), ('core', '#ff3b3b'), ('amber', '#ffd23f'), ('mint', '#3bd16f'), ('sky', '#4dd2ff')]
LIT = {'core', 'amber', 'mint', 'sky'}


def glow_png():
    from PIL import Image
    import io
    im = Image.new('RGB', (S.CELL * len(S.PALETTE), S.CELL))
    for k, (n, h) in enumerate(S.PALETTE):
        c = tuple(int(h[j:j + 2], 16) for j in (1, 3, 5))
        im.paste(c if n in LIT else tuple(int(v * 0.12) for v in c), (k * S.CELL, 0, (k + 1) * S.CELL, S.CELL))
    out = io.BytesIO(); im.save(out, format='PNG', optimize=True); return out.getvalue()


real_png = S.png
S.png = lambda colour: glow_png() if colour('red', (200, 200, 200)) != (200, 200, 200) else real_png(colour)


def band_loop(m, side, k, y):
    """A ribbon band bent into a drop, pinched at the knot."""
    pts, n = [], 18
    for i in range(n + 1):
        a = math.pi * 2 * i / n
        r = math.sin(a / 2) ** 0.8
        pts.append((side * k * 0.40 * r * (1 - 0.15 * math.cos(a)), y + k * (0.02 + 0.13 * r - 0.15 * r * math.sin(a))))
    w, t = 0.10 * k, 0.02 * k
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        d = math.hypot(x1 - x0, y1 - y0)
        if d < 1e-5: continue
        nx, ny = -(y1 - y0) / d, (x1 - x0) / d
        for s, name in ((1, 'red'), (-1, 'deep')):
            q = [m.add((x + s * nx * t / 2, yy + s * ny * t / 2, z), (s * nx, s * ny, 0), name) for x, yy in ((x0, y0), (x1, y1)) for z in (-w, w)]
            m.tri(q[0], q[1], q[2]); m.tri(q[1], q[3], q[2])


def ribbon(top):
    m = S.Mesh()
    w, d, y0, y1 = 0.605, 0.62, -0.525, top + 0.012
    h = (y1 - y0) / 2; c = (y0 + y1) / 2
    for z in (-d, d): m.block((0.2, 2 * h, 0.02), (0, c, z), 0, 'red', 0.006)
    for x in (-w, w): m.block((0.02, 2 * h, 0.2), (x, c, 0), 0, 'red', 0.006)
    m.block((0.2, 0.02, 2 * d), (0, y1, 0), 0, 'red', 0.006)
    m.block((2 * w, 0.021, 0.2), (0, y1 + 0.001, 0), 0, 'red', 0.006)
    for side in (-1, 1): band_loop(m, side, 1.15, y1 + 0.02)
    m.lathe([(0.001, y1), (0.085, y1 + 0.02), (0.1, y1 + 0.075), (0.07, y1 + 0.13), (0.001, y1 + 0.145)], 'red', seg=14)
    for side in (-1, 1): m.block((0.13, 0.02, 0.34), (side * 0.13, y1 + 0.02, 0.22), side * 0.5, 'deep', 0.005)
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
GEM = [(1, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0), (0, -1, 0), (0, 0, -1)]


def gem(m, c, r, name):
    v = [m.add(tuple(c[k] + r * e[k] for k in range(3)), e, name) for e in GEM]
    for f in ((0, 1, 2), (1, 3, 2), (3, 4, 2), (4, 0, 2), (1, 0, 5), (3, 1, 5), (4, 3, 5), (0, 4, 5)): m.tri(v[f[0]], v[f[1]], v[f[2]])


def bow(m, x, y, z, k):
    """The knot, its two loops and its two tails, `k` times the first garland's."""
    m.block((0.5 * k, 0.5 * k, 0.34 * k), (x, y, z), 0, 'red', 0.06 * k)
    for side in (-1, 1):
        m.block((0.62 * k, 0.42 * k, 0.22 * k), (x + side * 0.5 * k, y + 0.12 * k, z), 0, 'red', 0.08 * k)
        m.block((0.26 * k, 0.9 * k, 0.12 * k), (x + side * 0.22 * k, y - 0.6 * k, z - 0.02 * k), 0, 'deep', 0.04 * k)


def wreath(m, x, radius):
    """A ring of fir against a tower, lights round it, a bow at its foot."""
    y, tube = WREATH_Y - HUNG_Y, radius * 0.27
    z = TOWER_FACE - HUNG_IN + tube + 0.05
    seg, ring = 18, 6
    rows = []
    for s in range(seg):
        a = 2 * math.pi * s / seg
        ca, sa = math.cos(a), math.sin(a)
        fat = tube * (1.0 if s % 2 else 0.86)
        rows.append([m.add((x + (radius + fat * math.cos(t)) * ca, y + (radius + fat * math.cos(t)) * sa, z + fat * math.sin(t)),
                           (math.cos(t) * ca, math.cos(t) * sa, math.sin(t)), 'green')
                     for t in (2 * math.pi * k / ring for k in range(ring))])
    for s in range(seg):
        a, b = rows[s], rows[(s + 1) % seg]
        for k in range(ring):
            m.tri(a[k], b[k], a[(k + 1) % ring]); m.tri(b[k], b[(k + 1) % ring], a[(k + 1) % ring])
    for s in range(9):
        a = 2 * math.pi * (s + 0.5) / 9
        if abs(a - 1.5 * math.pi) < 0.5: continue      # the bow hangs there
        gem(m, (x + radius * math.cos(a), y + radius * math.sin(a), z + tube + 0.2), radius * 0.19, ('core', 'amber', 'mint', 'sky')[s % 4])
    # A lit point in each loop of the bow. The right one began as an accident: the ring's light at
    # 300 degrees stands behind that loop and its tip comes through the ribbon. The founder liked it
    # and asked for one on each side (3 Dec 2026): the left loop gets the same light, mirrored.
    a = 2 * math.pi * 7.5 / 9
    gem(m, (x - radius * math.cos(a), y + radius * math.sin(a), z + tube + 0.2), radius * 0.19, 'sky')
    bow(m, x, y - radius, z + tube + 0.25, radius * 1.15)


def garland():
    m = S.Mesh()
    n = int(LENGTH / SPAN)
    x0 = -n * SPAN / 2
    ring, seg = 6, 8
    for s in range(n):
        pts = []
        for q in range(seg + 1):
            u = q / seg
            pts.append((x0 + (s + u) * SPAN, -SAG * (1 - (2 * u - 1) ** 2)))
        rows = []
        for i, (x, y) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(seg, i + 1)]
            l = math.hypot(b[0] - a[0], b[1] - a[1]); nx, ny = -(b[1] - a[1]) / l, (b[0] - a[0]) / l
            thick = CORD + (0.12 if i % 2 else 0)
            rows.append([m.add((x + nx * math.cos(t) * thick, y + ny * math.cos(t) * thick, math.sin(t) * thick), (nx * math.cos(t), ny * math.cos(t), math.sin(t)), 'green')
                         for t in (2 * math.pi * k / ring for k in range(ring))])
        for a, b in zip(rows, rows[1:]):
            for k in range(ring):
                m.tri(a[k], b[k], a[(k + 1) % ring]); m.tri(b[k], b[(k + 1) % ring], a[(k + 1) % ring])
        for q in range(1, seg):
            x, y = pts[q]
            gem(m, (x, y - CORD - BULB * 0.7, CORD * 0.6), BULB, ('core', 'amber', 'mint', 'sky')[(s * 7 + q) % 4])
    for s in range(n + 1):
        bow(m, x0 + s * SPAN, 0.2, CORD * 0.5, BOW)
    for x, radius in WREATHS:
        wreath(m, x, radius)
    return m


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


if __name__ == '__main__':
    snow()
    flake()
    for top in (0.53, 0.56, 0.66, 0.75):
        S.write(f'ribbon-{round(top * 100)}', ribbon(top))
    S.write('garland', garland())
    shutil.move(os.path.join(S.OUT, 'garland.glb'), os.path.join(S.ROOT, 'assets', 'Models', 'garland.glb'))
