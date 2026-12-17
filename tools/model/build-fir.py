#!/usr/bin/env python3
"""
The firs of the festive dressing (founder, 2 Dec 2026: « remplace nos arbres par des sapins,
avec du blanc dessus comme de la neige », then « des guirlandes sur les arbres », and a decor
placed where it shows most without costing frames).

Two trees, one way of building them: stacked tiers, each a cone whose foot is notched into branch
tips, green below and snow above. The snow is a shell laid on the upper part of each cone, its
lower edge scalloped (it hangs lower on a branch tip than in the notch between two) and given a
short lip, so it reads as a layer lying on the branches rather than as white paint. Each tier is
closed from below in a darker green, because a large tree's upper tiers are above the camera. The
tiers overlap: each hides the top half of the one below, so what shows of a tier is its skirt,
about one third snow and two thirds green, and the top tier wears a full white cap.

- The fir of the treeline, at scale 1, trunk at the origin: four tiers, a lit bauble under every
  branch tip of the three lower ones, a gold star on top. It is not served: build-vegetation.py
  merges it per cell into assets/Models/vegetation-firs-<x>-<z>.glb, at the places the round trees
  stand, with the glow picture written beside it. Fringed with needles too, fewer of them.
- The great fir of the plaza, one object at its real size: seven tiers to 13.7 m, fringed with
  needles, a glass ball or a lamp under every tip, a row of small lights on every skirt, a star,
  and wrapped boxes round the trunk.
  A landmark works by standing out from what surrounds it (Lynch, The Image of the City, 1960),
  and the plaza is the one place every player looks at, on a phone included: the rampart is 96 m
  from the centre, past the phone's fog.

The lights are the garland's own three colours, so the rampart, the trees and the great fir read
as one string of lights. They shine through the emissive picture; nothing else of a tree does.
Writes tools/model/source/fir-snow.glb, tools/model/source/fir-snow-glow.png and
assets/Models/festive-tree.glb.

    python3 tools/model/build-fir.py && python3 tools/model/build-vegetation.py
"""
import importlib.util, math, os, random, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sentry', os.path.join(HERE, 'build-sentry.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.PALETTE = [('pine', '#23804b'), ('pine-under', '#14553a'), ('snow', '#f3f8ff'), ('snow-lip', '#d3e2f4'), ('bark', '#6e4a2e'),
             ('red', '#ff3b3b'), ('gold', '#ffd23f'), ('ice', '#4dd2ff'),
             ('box-red', '#d92b3a'), ('box-blue', '#2f7de1'), ('box-green', '#2fbf5b'), ('box-purple', '#8e5bd6'),
             ('pine-tip', '#4fb765'), ('cap', '#d9a032'), ('ball-red', '#e0202c'), ('ball-gold', '#ffbe1a'), ('ball-ice', '#1f9ff0')]
LIT = ('red', 'gold', 'ice')

# The satin bow of the garland and the ribbons, in this tree's own colours.
spec = importlib.util.spec_from_file_location('festive', os.path.join(HERE, 'build-festive.py'))
F = importlib.util.module_from_spec(spec); spec.loader.exec_module(F)
F.at = lambda name, u=0.5, v=0.5: {'satin': 'snow', 'deep': 'snow-lip'}.get(name, name)
LIGHTS = ('red', 'gold', 'ice')

# How far down the cone the snow reaches, as a share of apex-to-foot: at a tip, in a notch.
SNOW_TIP, SNOW_NOTCH = 0.78, 0.64
# A notch sits this much further in than a branch tip.
NOTCH_IN = 0.84

# The great fir's glass balls. Lit in full they came out pastel in the game (seen 17 Dec 2026): they
# are coloured glass, and the small lamps beside them are what shines.
BALLS = ('ball-red', 'ball-gold', 'ball-ice')

# The fir of the treeline. (foot height, foot radius, apex height) of each tier, bottom to top.
TIERS = [(0.55, 1.55, 2.35), (1.35, 1.25, 3.00), (2.10, 0.95, 3.65), (2.80, 0.62, 4.35)]
SEG = 10
NOTCH_UP = 0.12
SNOW_THICK = 0.06
TRUNK = (0.2, -0.25, 0.9)
BAUBLE = 0.14
STAR = 0.36

# The great fir of the plaza.
# The lowest branch tips are at 2.3 m with their baubles under them: a player walks beneath, not through.
GRAND_TIERS = [(2.3, 4.4, 6.1), (3.9, 3.8, 7.6), (5.5, 3.2, 9.0), (7.0, 2.6, 10.3), (8.4, 2.0, 11.5), (9.7, 1.45, 12.6), (10.9, 0.9, 13.7)]
GRAND_SEG = 24
GRAND_NOTCH_UP = 0.3
GRAND_SNOW_THICK = 0.14
GRAND_TRUNK = (0.6, -0.3, 3.1)
GRAND_BAUBLE = 0.3
GRAND_LIGHT = 0.15
GRAND_STAR = 1.0
# The wrapped boxes: (angle in degrees, distance from the trunk, side, height, colour).
BOXES = [(20, 2.6, 1.3, 1.1, 'box-red'), (75, 3.1, 1.0, 0.8, 'box-blue'), (140, 2.5, 1.2, 1.4, 'box-green'),
         (200, 3.0, 1.1, 0.9, 'box-purple'), (255, 2.6, 1.4, 1.0, 'box-blue'), (315, 3.0, 1.0, 1.2, 'box-red')]


def norm(v):
    l = math.sqrt(sum(c * c for c in v)) or 1
    return tuple(c / l for c in v)


def gem(m, c, r, name):
    """A light: eight faces, the garland's own bulb."""
    axes = [(1, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0), (0, -1, 0), (0, 0, -1)]
    v = [m.add(tuple(c[k] + r * e[k] for k in range(3)), e, name) for e in axes]
    for f in ((0, 1, 2), (1, 3, 2), (3, 4, 2), (4, 0, 2), (1, 0, 5), (3, 1, 5), (4, 3, 5), (0, 4, 5)):
        m.tri(v[f[0]], v[f[1]], v[f[2]])


def ball(m, c, r, name):
    """A glass ball and its cap."""
    arc = [(max(0.001, r * math.sin(math.pi * k / 6)), -r * math.cos(math.pi * k / 6)) for k in range(7)]
    put = lambda p: tuple(c[k] + p[k] for k in range(3))
    m.lathe(arc, name, put, seg=9)
    m.lathe([(r * 0.3, r * 0.9), (r * 0.3, r * 1.22), (0.001, r * 1.26)], 'cap', put, seg=6)


def fringe(m, foot, y1, rng, length, each=4):
    """Needles along a skirt's edge, pointing out and down: the silhouette of a branch, not of a cone."""
    for i, p in enumerate(foot):
        q = foot[(i + 1) % len(foot)]
        for k in range(each):
            t = (k + rng.random()) / each
            c = tuple(a + (b - a) * t for a, b in zip(p, q))
            rad = math.hypot(c[0], c[2]); out = (c[0] / rad, 0.0, c[2] / rad)
            up = rng.uniform(0.0, 0.10)                          # some start a little higher on the skirt
            c = (c[0] * (1 - up), c[1] + (y1 - c[1]) * up, c[2] * (1 - up))
            side = rng.uniform(-0.5, 0.5)
            d = norm((out[0] - out[2] * side, -rng.uniform(0.45, 0.9), out[2] + out[0] * side))
            n = norm((out[0], 0.5, out[2])); w = length * 0.16
            # One colour a needle: two columns of the palette on one face would run through all those between.
            tone = 'pine-tip' if rng.random() < 0.4 else 'pine'
            a = m.add((c[0] - out[2] * w, c[1], c[2] + out[0] * w), n, tone); b = m.add((c[0] + out[2] * w, c[1], c[2] - out[0] * w), n, tone)
            e = m.add((c[0] + out[0] * w, c[1] + w, c[2] + out[2] * w), n, tone)
            tip = m.add(tuple(c[j] + d[j] * length * rng.uniform(0.7, 1.2) for j in range(3)), n, tone)
            m.tri(a, e, tip); m.tri(e, b, tip); m.tri(a, b, tip)


def star(m, c, r, name):
    """Two five-pointed stars crossed at right angles, so it is a star from every side."""
    for plane in (0, 1):
        def put(x, y, z): return (c[0] + (x if plane == 0 else z), c[1] + y, c[2] + (z if plane == 0 else x))
        def turn(x, y, z): return (x if plane == 0 else z, y, z if plane == 0 else x)
        rim = []
        for k in range(10):
            a = math.pi / 2 + 2 * math.pi * k / 10
            rr = r if k % 2 == 0 else r * 0.45
            rim.append((rr * math.cos(a), rr * math.sin(a)))
        for side in (1, -1):
            hub = m.add(put(0, 0, side * r * 0.22), turn(0, 0, side), name)
            pts = [m.add(put(x, y, 0), turn(x * 0.3 / r, y * 0.3 / r, side), name) for x, y in rim]
            for k in range(10):
                m.tri(hub, pts[k], pts[(k + 1) % 10])


def tier(m, y0, r, y1, seg, notch_up, thick, rng=None, needles=4):
    """One tier; returns its branch tips and, per notch, a point on the green skirt."""
    apex = (0.0, y1, 0.0)
    foot, reach = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        notch = i % 2 == 1
        rr = r * (NOTCH_IN if notch else 1.0)
        foot.append((rr * math.cos(a), y0 + (notch_up if notch else 0.0), rr * math.sin(a)))
        reach.append(SNOW_NOTCH if notch else SNOW_TIP)

    def on_cone(i, f):
        b = foot[i]
        return tuple(apex[k] + f * (b[k] - apex[k]) for k in range(3))

    def cone_normal(i):
        b = foot[i]
        rad = math.hypot(b[0], b[2]) or 1
        return norm((b[0] / rad * (y1 - b[1]), rad, b[2] / rad * (y1 - b[1])))

    # Green skirt, from the foot up to the snow's edge.
    lo = [m.add(foot[i], cone_normal(i), 'pine') for i in range(seg)]
    hi = [m.add(on_cone(i, reach[i]), cone_normal(i), 'pine') for i in range(seg)]
    for i in range(seg):
        j = (i + 1) % seg
        m.tri(lo[i], lo[j], hi[i]); m.tri(lo[j], hi[j], hi[i])

    # The snow shell, from its edge to the apex, a little off the green.
    def lifted(i, f):
        p, n = on_cone(i, f), cone_normal(i)
        return tuple(p[k] + n[k] * thick for k in range(3))
    edge = [m.add(lifted(i, reach[i]), cone_normal(i), 'snow') for i in range(seg)]
    for i in range(seg):
        j = (i + 1) % seg
        mid = norm(tuple(cone_normal(i)[k] + cone_normal(j)[k] for k in range(3)))
        top = m.add((0.0, y1 + thick, 0.0), mid, 'snow')
        m.tri(edge[i], edge[j], top)

    # Its lip: the thickness of the layer, seen from the side, facing out and down.
    for i in range(seg):
        j = (i + 1) % seg
        out = lambda q: norm((cone_normal(q)[0], -0.6, cone_normal(q)[2]))
        a = m.add(on_cone(i, reach[i]), out(i), 'snow-lip'); b = m.add(on_cone(j, reach[j]), out(j), 'snow-lip')
        c = m.add(lifted(i, reach[i]), out(i), 'snow-lip'); d = m.add(lifted(j, reach[j]), out(j), 'snow-lip')
        m.tri(a, b, c); m.tri(b, d, c)

    # The underside, closed a little upwards into the tier, the way a real fir's skirt is hollow.
    under = [m.add(foot[i], (0.0, -1.0, 0.0), 'pine-under') for i in range(seg)]
    centre = m.add((0.0, y0 + (y1 - y0) * 0.14, 0.0), (0.0, -1.0, 0.0), 'pine-under')
    for i in range(seg):
        m.tri(under[i], under[(i + 1) % seg], centre)

    tips = [foot[i] for i in range(0, seg, 2)]
    if rng is not None: fringe(m, foot, y1, rng, r * 0.10 + 0.16, needles)
    skirt = []
    for i in range(1, seg, 2):
        p, n = on_cone(i, (1 + reach[i]) / 2), cone_normal(i)
        skirt.append(tuple(p[k] + n[k] * thick for k in range(3)))
    return tips, skirt


def fir():
    # Two needles between a tip and a notch: there are over a hundred of these trees, and their file is copied as many times.
    m, rng = S.Mesh(), random.Random(5)
    r, ya, yb = TRUNK
    m.lathe([(r, ya), (r * 0.8, yb)], 'bark', seg=7)
    for k, (y0, rr, y1) in enumerate(TIERS):
        tips, _ = tier(m, y0, rr, y1, SEG, NOTCH_UP, SNOW_THICK, rng, 2)
        if k < len(TIERS) - 1:
            for i, (x, y, z) in enumerate(tips):
                gem(m, (x, y - BAUBLE * 1.1, z), BAUBLE, LIGHTS[(i + k) % 3])
    star(m, (0.0, TIERS[-1][2] + SNOW_THICK + STAR * 0.8, 0.0), STAR, 'gold')
    return m


def grand():
    m, rng = S.Mesh(), random.Random(3)
    r, ya, yb = GRAND_TRUNK
    m.lathe([(r, ya), (r * 0.75, yb)], 'bark', seg=10)
    for k, (y0, rr, y1) in enumerate(GRAND_TIERS):
        tips, skirt = tier(m, y0, rr, y1, GRAND_SEG, GRAND_NOTCH_UP, GRAND_SNOW_THICK, rng)
        for i, (x, y, z) in enumerate(tips):      # a glass ball and a lamp by turns
            if i % 2 == 0: ball(m, (x, y - GRAND_BAUBLE * 1.3, z), GRAND_BAUBLE, BALLS[(i // 2 + k) % 3])
            else: gem(m, (x, y - GRAND_LIGHT * 1.4, z), GRAND_LIGHT, LIGHTS[(i // 2 + k) % 3])
        for i, p in enumerate(skirt):
            gem(m, p, GRAND_LIGHT, LIGHTS[(i + k + 1) % 3])
    star(m, (0.0, GRAND_TIERS[-1][2] + GRAND_SNOW_THICK + GRAND_STAR * 0.8, 0.0), GRAND_STAR, 'gold')
    for deg, dist, side, height, colour in BOXES:
        a = math.radians(deg)
        c = (dist * math.cos(a), height / 2, dist * math.sin(a))
        yaw = a + 0.4
        m.block((side, height, side), c, yaw, colour, 0.05)
        # The ribbon: a white cross over the lid and down the four faces.
        m.block((side + 0.04, height + 0.04, side * 0.2), c, yaw, 'snow', 0.01)
        m.block((side * 0.2, height + 0.04, side + 0.04), c, yaw, 'snow', 0.01)
        # And its bow, four loops round a knot.
        knot, w = (c[0], height + 0.05, c[2]), side * 0.10
        for quarter in range(4):
            t = yaw + quarter * math.pi / 2
            F.loop(m, knot, 1, side * 0.36, (math.cos(t), 0.0, -math.sin(t)), (0, 1, 0), (math.sin(t) * w, 0, math.cos(t) * w))
        m.lathe([(0.001, -0.02), (side * 0.09, 0.0), (side * 0.10, side * 0.06), (0.001, side * 0.12)], 'snow', lambda p, o=knot: tuple(o[j] + p[j] for j in range(3)), seg=8)
    return m


if __name__ == '__main__':
    S.write('fir-snow', fir(), lit=LIT, dim=0.0)
    shutil.move(os.path.join(S.OUT, 'fir-snow.glb'), os.path.join(HERE, 'source', 'fir-snow.glb'))
    with open(os.path.join(HERE, 'source', 'fir-snow-glow.png'), 'wb') as f:
        f.write(S.png(lambda n, c: c if n in LIT else (0, 0, 0)))
    S.write('festive-tree', grand(), lit=LIT, dim=0.10)
    shutil.move(os.path.join(S.OUT, 'festive-tree.glb'), os.path.join(S.ROOT, 'assets', 'Models', 'festive-tree.glb'))
