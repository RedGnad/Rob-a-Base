#!/usr/bin/env python3
"""
The belt and its pit, as ONE object: one mesh, one material, from the pictures the machines share
(`machinery.py`), where the first version was twelve boxes with six materials.

What makes a conveyor read at a glance: two side beams with a capping lip, so the band sits inside a
frame; rollers under it, seen between the legs; tapered legs on foot plates, tied and braced; danger
stripes along the outer face and round the pit. Since 17 Dec 2026 (founder: the complexity of the
textures, the shapes and the lights) every edge is cut, the beams are bolted and carry a lamp over
each leg, the legs have their brackets, and the pit has ribbed steel walls and corner posts. Same size, same colours, same outline.

Everything is authored around the numbers the scene uses (`BELT_LENGTH`, `BELT_HEIGHT`, `MAILLE`), so
the model and the gameplay cannot drift. The moving tread stays a separate plane in `belt.ts`: it is
the one part that needs its own scrolling material.

IT IS NOT ITS OWN COLLIDER. The scene stands plain boxes in its place (`BODY` in client/belt.ts):
thousands of small faces are a bad thing to walk against, and players have wedged in this object.

NO DRUM AT THE ENDS: the founder had it removed on 8 Sep 2026. The deck ends on its own flat face.

Run: python3 tools/model/build-belt.py [folder]
"""
import math
import os
import sys
from importlib import util as _u

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = _u.spec_from_file_location('machinery', os.path.join(HERE, 'machinery.py'))
machinery = _u.module_from_spec(_spec)
_spec.loader.exec_module(machinery)

# src/shared/schemas.ts and src/client/belt.ts: the model is built around the scene's numbers.
BELT_LENGTH = 26.0
BELT_HEIGHT = 1.35
MAILLE = 2.6
LONG = BELT_LENGTH + 0.2
HALF = LONG / 2
EDGE = MAILLE / 2          # 1.30, where the side beams stand
LEGS = [i * (LONG / 7) for i in range(-3, 4)]
# The pit: its centre and half-width. The half-width is a WALKWAY, not a look: at 2.2 it left 0.60 m
# on each side of the belt, the width of a player, who wedged in it (founder, 8 Sep 2026).
PIT_X = BELT_LENGTH / 2 + 1.3
PIT = 2.8


def stripes(m, x0, x1, y0, y1, z, side):
    """Danger stripes along x on an upright face looking towards `side` z."""
    n = max(1, round((x1 - x0) / ((y1 - y0) * 8)))
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        m.sheet([(a, y1, z), (b, y1, z), (b, y0, z), (a, y0, z)], (0, 0, side), 'hazard')


def frame(m):
    deck = BELT_HEIGHT
    m.block((0, deck, 0), (LONG, 0.30, MAILLE - 0.36), 'red', 0.02)
    for s in (-1, 1):
        z = s * EDGE
        m.block((0, deck, z), (LONG, 0.44, 0.20), 'slate', 0.02)
        m.block((0, deck + 0.24, z), (LONG, 0.06, 0.28), 'steel', 0.018)
        m.block((0, deck - 0.205, z + s * 0.02), (LONG, 0.04, 0.24), 'steel', 0.012)
        face = z + s * 0.1
        stripes(m, -HALF + 0.3, HALF - 0.3, deck - 0.14, deck + 0.02, face + s * 0.004, s)
        for k in range(40):
            x = -HALF + LONG * (k + 0.5) / 40
            if min(abs(x - leg) for leg in LEGS) > 0.2: m.bolt((x, deck + 0.115, face), (0, 0, s), 'bolt', 0.03)
        for x in LEGS:                                     # a lamp over each leg, in its iron frame
            m.block((x, deck + 0.10, face + s * 0.01), (0.30, 0.15, 0.04), 'iron', 0.012, hidden=((2, -s),))
            m.block((x, deck + 0.10, face + s * 0.02), (0.22, 0.07, 0.05), 'lamp', 0.012, hidden=((2, -s),))
    # Rollers under the deck, seen between the legs as you walk past.
    for x in (-HALF + LONG * (i + 0.5) / 14 for i in range(14)): m.pipe([(x, deck - 0.22, -1.18), (x, deck - 0.22, 1.18)], 0.09, 'steel', 10)
    # Legs: tapered posts on bolted foot plates, a bracket under the beams, ties and braces.
    for x in LEGS:
        m.stand((x, 0, 0), ((math.sqrt(0.5), 0, math.sqrt(0.5)), (0, 1, 0), (-math.sqrt(0.5), 0, math.sqrt(0.5))))
        m.lathe([(0.24, 0.08), (0.155, deck - 0.30)], 'cream', 4, edge=0)
        m.stand()
        m.block((x, 0.04, 0), (0.52, 0.08, 0.52), 'slate', 0.015, hidden=((1, -1),))
        for sx in (-1, 1):
            for sz in (-1, 1): m.bolt((x + sx * 0.2, 0.08, sz * 0.2), (0, 1, 0), 'bolt', 0.03)
        m.block((x, deck - 0.27, 0), (0.18, 0.12, 2.5), 'slate', 0.015)
        for s in (-1, 1): m.pipe([(x, 0.62, s * 0.08), (x, deck - 0.33, s * 0.72)], 0.035, 'steel', 8)
    x0, x1 = -HALF + 0.4, PIT_X - PIT                      # the tie stops at the pit's wall, out of the hole
    m.block(((x0 + x1) / 2, 0.22, 0), (x1 - x0, 0.10, 0.14), 'slate', 0.015)
    for a, b in zip(LEGS, LEGS[1:]):
        for p, q in ((a, b), (b, a)): m.pipe([(p, 0.28, 0), (q, deck - 0.34, 0)], 0.028, 'steel', 6)


def pit(m):
    h = 2 * PIT
    # The floor is BLACK and bare: it is a hole the boxes fall into (founder, 17 Dec 2026, on a
    # chequered steel floor tried the same day).
    m.block((PIT_X, 0.10, 0), (h, 0.20, h), 'dark', 0.02, hidden=((1, -1),))
    for turn in range(4):                                  # the four walls, each built along its own x
        c, s = ((1, 0), (0, 1), (-1, 0), (0, -1))[turn]
        m.stand((PIT_X, 0, 0), ((c, 0, s), (0, 1, 0), (-s, 0, c)))
        m.block((0, 0.45, PIT), (h + 0.24, 0.90, 0.24), 'steel', 0.015, hidden=((1, -1),))
        for side, z, w in ((1, PIT + 0.124, h), (-1, PIT - 0.124, h - 0.24)):
            for k in range(3):
                a, b = -w / 2 + w * k / 3, -w / 2 + w * (k + 1) / 3
                m.sheet([(a, 0.72, z), (b, 0.72, z), (b, 0.02, z), (a, 0.02, z)], (0, 0, side), 'panel')
            stripes(m, -w / 2, w / 2, 0.72, 0.88, z, side)
        m.block((0, 0.92, PIT), (h + 0.08, 0.08, 0.32), 'yellow', 0.02)
        m.stand()
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = PIT_X + sx * PIT, sz * PIT
            m.block((x, 0.49, z), (0.34, 0.98, 0.34), 'slate', 0.025, hidden=((1, -1),))
            m.block((x, 0.99, z), (0.38, 0.06, 0.38), 'yellow', 0.018)
            m.block((x, 1.04, z), (0.20, 0.07, 0.20), 'lamp', 0.02)
            for y in (0.2, 0.5, 0.8):
                m.bolt((x + sx * 0.17, y, z), (sx, 0, 0), 'bolt', 0.03); m.bolt((x, y, z + sz * 0.17), (0, 0, sz), 'bolt', 0.03)


def build():
    m = machinery.Part()
    frame(m)
    pit(m)
    return m


if __name__ == '__main__':
    machinery.write('Models', {'belt': build()}, *sys.argv[1:2])
