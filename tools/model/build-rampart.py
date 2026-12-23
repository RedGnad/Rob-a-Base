#!/usr/bin/env python3
"""
The rampart: a tall textured wall around the whole field, in place of the 3.2 m rim.

Why. The rim was low enough that the horizon of every capture was the landscape Decentraland
generates around a World, in its own default colours, not ours (owner, 30 Oct). Turning that
landscape off (`landscapeTerrain: false` in scene.json) leaves the sky, and a wall tall enough
to close the view becomes the horizon. Nothing can stand outside the parcels (geometry past the
scene edge is not rendered), so the horizon has to be the wall itself.

The footprint is the hard rule. A base's centre may stand 9 m from the edge (`EDGE_MARGIN`), so
its walls come to 2 m and its door to about 1.3 m. Every piece here stays within 1.3 m of the
edge at every height: the rampart gains height, never depth, and takes no ground from the
field.

Everything is ONE mesh with ONE material. Its picture is indexed by HEIGHT: a row of the image is
a height on the wall, the same everywhere, and it repeats along the wall every `TILE` metres. So
the chess frieze and the yellow coping run as continuous bands round the whole field and round
every tower, and a box needs no UV logic beyond "u along, v up". Above the last height, the same
picture keeps a few cells for what is not masonry: cut edges, corner stones, the arrow slits.

THE LEVEL OF FINISH (founder, 17 Dec 2026: the complexity of the textures, the shapes and the
lights). Stones of several widths and tones, worn and chipped, darker under the copings; corner
stones on the towers; brackets under the walk; merlons and copings with their edges cut; and
arrow slits lit from inside. Same heights, same footprint, same colours.

Run: python3 tools/model/build-rampart.py [folder]
"""
import math
import os
import random
import sys
from importlib import util as _u

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = _u.spec_from_file_location('crates', os.path.join(HERE, 'build-crates.py'))
crates = _u.module_from_spec(_spec)
_spec.loader.exec_module(crates)
crates.PICTURES = ('rampart.png', 'rampart-shine.png', 'rampart-glow.png')

OUT = os.path.abspath(os.path.join(HERE, '..', '..', 'assets', 'Models'))

# src/shared/schemas.ts
SIDE = 192.0
# The deepest any piece may reach from the edge: a base's door can come to about 1.3 m.
DEPTH = 1.3

# The picture: TILE metres wide, TOP metres tall (the last CELLS of them are the cells), PX pixels a metre.
TILE = 8.0
TEX_TOP = 21.0
CELLS = 2.0
TOP = TEX_TOP + CELLS
PX = 64
W, H = int(TILE * PX), int(TOP * PX)

# Heights, in metres. The wall runs to its coping; towers rise above it with their own.
PLINTH_TOP = 0.8
WALL_TOP = 12.0
TOWER_TOP = 18.8
COPING = 0.4
MERLON = 1.4
# Height bands of the picture, bottom to top: (from, to, kind).
BANDS = [
    (0.0, PLINTH_TOP, 'plinth'),
    (PLINTH_TOP, 9.6, 'masonry'),
    (9.6, 10.6, 'frieze'),
    (10.6, WALL_TOP, 'masonry'),
    (WALL_TOP, WALL_TOP + COPING, 'coping'),
    (WALL_TOP + COPING, 17.6, 'masonry'),
    (17.6, 18.6, 'frieze'),
    (18.6, TOWER_TOP, 'masonry'),
    (TOWER_TOP, TOWER_TOP + COPING, 'coping'),
    (TOWER_TOP + COPING, TEX_TOP, 'masonry'),
]

# The palette of src/client/toy.ts where it exists (wall cream, ramp yellow), and the two
# squares of a wooden chessboard for the frieze.
CREAM = (242, 233, 216)
MORTAR = (196, 182, 158)
PLINTH = (206, 194, 172)
YELLOW = (255, 210, 63)
YELLOW_DARK = (222, 168, 34)
BOARD_LIGHT = (240, 217, 181)
BOARD_DARK = (181, 136, 99)
FRAME = (122, 88, 58)

# The cells above TEX_TOP, in pixels: (x0, y0, x1, y1).
CELL = {'edge': (0, 0, 64, 64), 'gold': (64, 0, 128, 64), 'quoin': (128, 0, 256, 64), 'under': (256, 0, 320, 64), 'slit': (320, 0, 384, 128), 'stone': (384, 0, 512, 128)}

# Towers: the four corners, and three along each side. (centre along the side, width).
TOWERS = [(3.5, 7.0), (48.0, 8.0), (96.0, 10.0), (144.0, 8.0), (SIDE - 3.5, 7.0)]


def shade(c, k):
    return tuple(max(0, min(255, int(round(v * k)))) for v in c)


def stone(d, x0, y0, x1, y1, colour, rng):
    """One block in pixels, its light painted: lit above and on the left, shaded below and on the right."""
    d.rectangle([x0, y0, x1, y1], fill=colour)
    for _ in range(int((x1 - x0) * (y1 - y0) / 260)):         # the grain, a few soft marks
        x, y = rng.randint(x0 + 3, max(x0 + 3, x1 - 8)), rng.randint(y0 + 3, max(y0 + 3, y1 - 4))
        d.line([(x, y), (x + rng.randint(2, 7), y)], fill=shade(colour, rng.choice((0.95, 0.97, 1.03))))
    d.line([(x0, y0), (x1, y0)], fill=shade(colour, 1.10)); d.line([(x0, y0 + 1), (x1, y0 + 1)], fill=shade(colour, 1.05))
    d.line([(x0, y0), (x0, y1)], fill=shade(colour, 1.06))
    d.line([(x0, y1), (x1, y1)], fill=shade(colour, 0.80)); d.line([(x0, y1 - 1), (x1, y1 - 1)], fill=shade(colour, 0.89))
    d.line([(x1, y0), (x1, y1)], fill=shade(colour, 0.86))
    if rng.random() < 0.22:                                    # a chipped corner
        n, right, low = rng.randint(4, 9), rng.random() < 0.5, rng.random() < 0.5
        cx, cy = (x1 if right else x0), (y1 if low else y0)
        d.polygon([(cx, cy), (cx + (-n if right else n), cy), (cx, cy + (-n if low else n))], fill=MORTAR)


def course(d, y0, y1, base, widths, rng, spread):
    """One row of blocks across the whole tile; a block cut by the border carries on at the other end."""
    start, x = rng.randrange(0, 48), 0
    total = sum(widths)
    edges = [0]
    for w in widths: edges.append(edges[-1] + w)
    for a, b in zip(edges, edges[1:]):
        x0, x1 = round(a * W / total) + start, round(b * W / total) + start - 2
        tone, warm = rng.uniform(1 - spread, 1 + spread * 0.5), rng.uniform(-0.02, 0.02)
        colour = shade((base[0] * (1 + warm), base[1], base[2] * (1 - warm)), tone)
        state = rng.getstate()
        for shift in ((0, -W) if x1 >= W else (0,)):
            rng.setstate(state)                                # the same block drawn twice, not two blocks
            stone(d, x0 + shift, y0, x1 + shift, y1, colour, rng)


def picture():
    rng = random.Random(12)
    im = Image.new('RGB', (W, H), MORTAR)
    d = ImageDraw.Draw(im)

    def row(y): return H - int(round(y * PX))                  # row 0 is the top of the image: v = 0
    for a, b, kind in BANDS:
        top, low = row(b), row(a)
        if kind == 'plinth':
            course(d, top, low - 2, PLINTH, [2.2, 1.6, 2.4, 1.8], rng, 0.06)
        elif kind == 'masonry':
            n = max(1, round((b - a) / 0.5))
            for k in range(n):
                widths = [rng.choice((0.7, 0.9, 1.0, 1.1, 1.3)) for _ in range(8)]
                course(d, round(top + (low - top) * k / n), round(top + (low - top) * (k + 1) / n) - 2, CREAM, widths, rng, 0.075)
        elif kind == 'coping':
            d.rectangle([0, top, W, low], fill=YELLOW)
            d.rectangle([0, top, W, top + 3], fill=(255, 232, 140)); d.rectangle([0, low - 5, W, low], fill=YELLOW_DARK)
            for x in range(0, W, 128): d.line([(x, top), (x, low)], fill=(190, 140, 28), width=2); d.line([(x + 2, top), (x + 2, low)], fill=(255, 232, 140))
            for x in range(32, W, 64):
                c = (top + low) // 2
                d.ellipse([x - 4, c - 3, x + 4, c + 5], fill=YELLOW_DARK); d.ellipse([x - 4, c - 4, x + 3, c + 3], fill=(255, 236, 160))
        else:
            d.rectangle([0, top, W, low], fill=FRAME)
            size = 32
            for k in range(W // size):
                for r in range(2):
                    c = shade(BOARD_LIGHT if (k + r) % 2 == 0 else BOARD_DARK, rng.uniform(0.95, 1.03))
                    x0, y0 = k * size, top + 2 + r * 30
                    d.rectangle([x0, y0, x0 + size - 1, y0 + 29], fill=c)
                    for g in range(3): d.line([(x0 + 2, y0 + 6 + g * 8 + rng.randint(-2, 2)), (x0 + size - 3, y0 + 6 + g * 8 + rng.randint(-2, 2))], fill=shade(c, 0.955))
                    d.line([(x0, y0), (x0 + size - 1, y0)], fill=shade(c, 1.12)); d.line([(x0, y0), (x0, y0 + 29)], fill=shade(c, 1.08))
                    d.line([(x0, y0 + 29), (x0 + size - 1, y0 + 29)], fill=shade(c, 0.78)); d.line([(x0 + size - 1, y0), (x0 + size - 1, y0 + 29)], fill=shade(c, 0.82))
    # The weather: shade under each coping and each frieze, the splash of the ground at the foot.
    px = im.load()
    for under, depth, k in ((WALL_TOP, 1.3, 0.22), (TOWER_TOP, 0.8, 0.20), (9.6, 0.5, 0.16), (17.6, 0.5, 0.16)):
        for y in range(row(under), row(under - depth)):
            f = 1 - k * (1 - (y - row(under)) / (depth * PX)) ** 1.5
            for x in range(W): px[x, y] = shade(px[x, y], f)
    for y in range(row(2.4), H):
        f = 1 - 0.16 * ((y - row(2.4)) / (2.4 * PX)) ** 1.6
        for x in range(W): px[x, y] = shade(px[x, y], f)

    glow = Image.new('RGB', (W, H))
    def cell(name, colour): d.rectangle([CELL[name][0], CELL[name][1], CELL[name][2] - 1, CELL[name][3] - 1], fill=colour)
    cell('edge', shade(CREAM, 1.05)); cell('gold', (255, 226, 120)); cell('under', shade(CREAM, 0.66))
    stone(d, *[v - (1 if k > 1 else 0) for k, v in enumerate(CELL['quoin'])], shade(CREAM, 1.03), rng)
    stone(d, *[v - (1 if k > 1 else 0) for k, v in enumerate(CELL['stone'])], shade(CREAM, 0.93), rng)
    # The slit: a warm light deep in the wall, brighter at its heart.
    x0, y0, x1, y1 = CELL['slit']; g = ImageDraw.Draw(glow)
    for k in range(16):
        box, f = [x0 + k * 2, y0 + k * 4, x1 - 1 - k * 2, y1 - 1 - k * 4], k / 15
        c = (int(150 + 105 * f), int(78 + 92 * f), int(24 + 46 * f))
        d.rectangle(box, fill=c); g.rectangle(box, fill=shade(c, 0.62))
    return im, Image.new('RGB', (4, 4), (0, 225, 0)), glow.resize((W // 4, H // 4), Image.BOX)


def v_of(y): return (TOP - y) / TOP


class Mesh(crates.Crate):
    """Built along one side at a time: a along it, y up, c inward from its edge."""
    def __init__(self):
        self.p, self.n, self.t, self.i = [], [], [], []
        self.side = 'south'

    def add(self, pos, nor, uv):
        (a, y, c), (na, ny, nc) = pos, nor
        place = {'south': ((a, y, c), (na, ny, nc)), 'north': ((a, y, SIDE - c), (na, ny, -nc)),
                 'west': ((c, y, a), (nc, ny, na)), 'east': ((SIDE - c, y, a), (-nc, ny, na))}[self.side]
        return super().add(*place, uv)

    def cell(self, name, u=0.5, v=0.5, inset=3):
        x0, y0, x1, y1 = CELL[name]
        return ((x0 + inset + u * (x1 - x0 - 2 * inset)) / W, (y0 + inset + v * (y1 - y0 - 2 * inset)) / H)

    def wall(self, a0, a1, y0, y1, c, ends=(0.0, 0.0)):
        """The face seen from the field, and the two ends when they go back to the depths `ends`."""
        self.quad([(a0, y1, c), (a1, y1, c), (a1, y0, c), (a0, y0, c)], (0, 0, 1),
                  [(a0 / TILE, v_of(y1)), (a1 / TILE, v_of(y1)), (a1 / TILE, v_of(y0)), (a0 / TILE, v_of(y0))])
        for a, s, back in ((a0, -1, ends[0]), (a1, 1, ends[1])):
            if back >= c: continue
            self.quad([(a, y1, back), (a, y1, c), (a, y0, c), (a, y0, back)], (s, 0, 0),
                      [((a + back) / TILE, v_of(y1)), ((a + c) / TILE, v_of(y1)), ((a + c) / TILE, v_of(y0)), ((a + back) / TILE, v_of(y0))])

    def flat(self, a0, a1, y, c0, c1, name, up=1):
        self.quad([(a0, y, c0), (a1, y, c0), (a1, y, c1), (a0, y, c1)], (0, up, 0), [self.cell(name)] * 4)

    def ledge(self, a0, a1, y0, y1, c, back, name, cut=0.07, ends=(True, True), corners=(False, False)):
        """A band standing out of the wall, its upper edge cut: the line of light of the whole rampart.

        `corners` marks an end that meets the side built across it. Both sides used to lay their
        top and their underside over the same square there, one plane drawn twice, which shimmers
        (playtest, 22 Dec 2026): the side with the corner marked leaves that square to the other.
        """
        top0, top1 = (a0 + (c - cut) if corners[0] else a0), (a1 - (c - cut) if corners[1] else a1)
        low0, low1 = (a0 + c if corners[0] else a0), (a1 - c if corners[1] else a1)
        self.wall(a0, a1, y0, y1 - cut, c, tuple(back if e else c for e in ends))
        self.quad([(a0, y1, c - cut), (a1, y1, c - cut), (a1, y1 - cut, c), (a0, y1 - cut, c)], (0, 0.7, 0.7), [self.cell(name)] * 4)
        self.flat(top0, top1, y1, 0.0, c - cut, name)
        self.flat(low0, low1, y0, back, c, 'under', -1)


def merlons(m, a0, a1, y0, width, gap, c0, c1):
    """Crenellations between a0 and a1, centred so both ends finish on a merlon, each with a cut cap."""
    pitch = width + gap
    n = max(1, int((a1 - a0 + gap) // pitch))
    start, cut = a0 + ((a1 - a0) - (n * pitch - gap)) / 2, 0.11
    for k in range(n):
        b0 = start + k * pitch; b1, y1 = b0 + width, y0 + MERLON
        m.wall(b0, b1, y0, y1 - cut, c1, (c0, c0))
        low = [(b0, y1 - cut, c0), (b1, y1 - cut, c0), (b1, y1 - cut, c1), (b0, y1 - cut, c1)]
        up = [(b0 + cut, y1, c0 + cut), (b1 - cut, y1, c0 + cut), (b1 - cut, y1, c1 - cut), (b0 + cut, y1, c1 - cut)]
        for j, normal in ((1, (0.7, 0.7, 0)), (2, (0, 0.7, 0.7)), (3, (-0.7, 0.7, 0))):
            q = (j + 1) % 4
            m.quad([low[j], low[q], up[q], up[j]], normal, [m.cell('edge')] * 4)


def brackets(m, a0, a1, y1, c0, c1, pitch=1.2, width=0.36, high=0.62):
    """The stones that carry the walk: a square nose, then a slope back into the wall."""
    n = max(1, int((a1 - a0) // pitch))
    for k in range(n):
        a = a0 + (a1 - a0) * (k + 0.5) / n; l, r, nose, foot = a - width / 2, a + width / 2, y1 - 0.2, y1 - high
        m.quad([(l, y1, c1), (r, y1, c1), (r, nose, c1), (l, nose, c1)], (0, 0, 1), [m.cell('stone', u, v) for u, v in ((0, 0), (1, 0), (1, 0.4), (0, 0.4))])
        m.quad([(l, nose, c1), (r, nose, c1), (r, foot, c0), (l, foot, c0)], (0, -0.5, 0.8), [m.cell('stone', u, v) for u, v in ((0, 0.4), (1, 0.4), (1, 1), (0, 1))])
        for x, s in ((l, -1), (r, 1)):
            m.quad([(x, y1, c0), (x, y1, c1), (x, nose, c1), (x, foot, c0)], (s, 0, 0), [m.cell('stone', u, v) for u, v in ((0, 0), (1, 0), (1, 0.4), (0, 1))])


def corner_stones(m, a, inward, y0, y1, c):
    """Long and short stones up a tower's edge, standing two fingers proud of it."""
    k, y, out, cut = 0, y0, 0.07, 0.025
    while y + 0.5 <= y1 + 1e-6:
        long = 1.0 if k % 2 else 0.62
        b0, b1 = sorted((a - inward * out, a + inward * long)); f = c + out
        lo, hi = y + 0.02, y + 0.48
        m.quad([(b0 + cut, hi - cut, f), (b1 - cut, hi - cut, f), (b1 - cut, lo + cut, f), (b0 + cut, lo + cut, f)], (0, 0, 1), [m.cell('quoin', u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
        m.quad([(b0, hi, f - cut), (b1, hi, f - cut), (b1 - cut, hi - cut, f), (b0 + cut, hi - cut, f)], (0, 0.7, 0.7), [m.cell('edge')] * 4)
        m.quad([(b0, lo, f - cut), (b1, lo, f - cut), (b1 - cut, lo + cut, f), (b0 + cut, lo + cut, f)], (0, -0.7, 0.7), [m.cell('under')] * 4)
        side = 1 if b1 == a - inward * out else -1               # the face that turns the corner
        x = a - inward * out; back = 0.0 if c < 1.1 else 0.95
        m.quad([(x, hi, back), (x, hi, f - cut), (x, lo, f - cut), (x, lo, back)], (side, 0, 0), [m.cell('quoin', u, v) for u, v in ((0, 0), (0.5, 0), (0.5, 1), (0, 1))])
        other = a + inward * long
        m.quad([(other, hi, c), (other, hi, f - cut), (other, lo, f - cut), (other, lo, c)], (-side, 0, 0), [m.cell('edge')] * 4)
        y += 0.5; k += 1


def slit(m, a, y, c, width=0.34, high=1.5):
    """An arrow slit, lit from inside: a stone frame with its edges cut, and the light set back in it."""
    b, f = 0.16, c + 0.07
    l, r, lo, hi = a - width / 2, a + width / 2, y - high / 2, y + high / 2
    m.quad([(l, hi, c + 0.004), (r, hi, c + 0.004), (r, lo, c + 0.004), (l, lo, c + 0.004)], (0, 0, 1), [m.cell('slit', u, v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
    outer = [(l - b, hi + b), (r + b, hi + b), (r + b, lo - b), (l - b, lo - b)]; inner = [(l, hi), (r, hi), (r, lo), (l, lo)]
    for j, n in enumerate(((0, 1, 0), (1, 0, 0), (0, -1, 0), (-1, 0, 0))):
        q = (j + 1) % 4; (oa, ob), (ia, ib) = (outer[j], outer[q]), (inner[j], inner[q])
        m.quad([(*oa, f), (*ob, f), (*ib, f), (*ia, f)], (0, 0, 1), [m.cell('quoin', u, v) for u, v in ((0, 0), (1, 0), (1, 0.4), (0, 0.4))])
        m.quad([(*oa, c), (*ob, c), (*ob, f), (*oa, f)], n, [m.cell('edge')] * 4)
        m.quad([(*ia, f), (*ib, f), (*ib, c), (*ia, c)], tuple(-v for v in n), [m.cell('under')] * 4)


def build_side(m, side):
    m.side = side
    # West and east meet south and north at the four corners, and leave them the corner squares.
    across = side in ('west', 'east')
    # The plinth runs the whole length: the foot every other piece stands on.
    m.ledge(0.0, SIDE, 0.0, PLINTH_TOP, DEPTH, 0.0, 'edge', ends=(False, False), corners=(across, across))
    spans, prev, face = [], 0.0, DEPTH - 0.15
    for (centre, width) in TOWERS:
        t0, t1 = max(0.0, centre - width / 2), min(SIDE, centre + width / 2)
        # The tower: deeper than the wall, its coping the full depth.
        m.wall(t0, t1, PLINTH_TOP, TOWER_TOP, face)
        m.ledge(t0, t1, TOWER_TOP, TOWER_TOP + COPING, DEPTH, 0.0, 'gold', corners=(across and t0 == 0.0, across and t1 == SIDE))
        merlons(m, t0, t1, TOWER_TOP + COPING, 1.0, 1.0, 0.1, DEPTH - 0.25)
        for a, inward in ((t0, 1), (t1, -1)):
            if 0.0 < a < SIDE:
                corner_stones(m, a, inward, PLINTH_TOP, 9.6, face); corner_stones(m, a, inward, 12.6, 17.6, face)
        if t1 < SIDE and t0 > 0.0:                             # a wreath hangs between them in the festive dress
            for s in (-1, 1): slit(m, centre + s * width * 0.30, 5.6, face); slit(m, centre + s * width * 0.30, 14.6, face)
        if t0 > prev: spans.append((prev, t0))
        prev = t1
    for (s0, s1) in spans:
        # The run between two towers: wall, coping overhanging inward on its brackets, crenellations.
        m.wall(s0, s1, PLINTH_TOP, WALL_TOP, 1.0, (1.0, 1.0))
        m.ledge(s0, s1, WALL_TOP, WALL_TOP + COPING, DEPTH, 1.0, 'gold')
        brackets(m, s0, s1, WALL_TOP, 1.0, DEPTH - 0.06)
        merlons(m, s0, s1, WALL_TOP + COPING, 1.2, 1.2, 0.1, 0.9)
        # Pilasters on the inner face, up to the frieze: the rhythm along the run.
        n = int((s1 - s0) // 6.0)
        for k in range(1, n):
            a = s0 + k * (s1 - s0) / n
            m.wall(a - 0.6, a + 0.6, PLINTH_TOP, 9.42, DEPTH, (1.0, 1.0))
            m.quad([(a - 0.6, 9.6, 1.0), (a + 0.6, 9.6, 1.0), (a + 0.6, 9.42, DEPTH), (a - 0.6, 9.42, DEPTH)], (0, 0.8, 0.5), [m.cell('edge')] * 4)


def main(out=OUT):
    for name, im in zip(crates.PICTURES, picture()):
        im.save(os.path.join(out, name), optimize=True)
        print(f'{name}  {im.width}x{im.height}  {os.path.getsize(os.path.join(out, name)) / 1024:.0f} KB')
    m = Mesh()
    for side in ('south', 'north', 'west', 'east'): build_side(m, side)
    assert len(m.p) < 65536, len(m.p)
    size = crates.write(os.path.join(out, 'rampart.glb'), m, wrap=10497)
    print(f'rampart.glb  {size / 1024:.0f} KB  {len(m.i) // 3} triangles, {len(m.p)} points, 1 material')
    print('  ' + '  '.join(f'{axis} {min(p[k] for p in m.p):.2f}..{max(p[k] for p in m.p):.2f}' for k, axis in enumerate('xyz')))


if __name__ == '__main__':
    main(*sys.argv[1:2])
