#!/usr/bin/env python3
"""
The fuser, as a small steam machine: a riveted copper boiler with three funnels, a porthole,
a pressure gauge, a chimney and an output chute.

Why. The fuser was a red drum on a plinth with a floating ball: it read as "some object", not
as a machine that turns three pieces into one (founder, 17 Nov 2026, asking for steampunk
machinery or at least something that evokes a fusing machine). Every part here says one rule
of the fusion, so the look is also the explanation:

  - three funnels on top, one per piece to feed (`FUSION_NEEDS` is 3); the scene drops a lit
    ball into a funnel for each piece the player has fed, in the piece's rarity colour;
  - a porthole on the front, where the scene spins the piece being fused, lit from behind;
  - a pressure gauge whose needle the scene turns a third of the way per piece fed;
  - a chimney the scene breathes steam from, and blows a puff out of at each fusion;
  - a chute on the side, where the new piece comes out.

This file builds only the fixed body. The parts that change (the funnel balls, the needle, the
porthole's back light, the piece, the steam) are entities of their own in
`src/client/fusion.ts`, placed with the numbers below, which that file repeats.

ONE mesh, ONE material, from the pictures the machines share (`machinery.py`). Since 17 Dec 2026
(founder: the complexity of the textures, the shapes and the lights) its copper is plates held by
riveted bands, its dial is drawn and graduated, its pipes bend and carry a valve, two lamps frame
the dial, and a fire shows through a grate at its foot. Same size, same colours, same places.

Front is -Z. The scene turns the whole machine to face the plaza. Units are the machine's own;
the scene scales the root by `FUSION_ECHELLE` (1.35).

Run: python3 tools/model/build-fuser.py [folder]
"""
import math
import os
import sys
from importlib import util as _u

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = _u.spec_from_file_location('machinery', os.path.join(HERE, 'machinery.py'))
machinery = _u.module_from_spec(_spec)
_spec.loader.exec_module(machinery)

# The body. Repeated in src/client/fusion.ts for the parts the scene moves.
PLINTH_TOP = 0.3
BOILER_R = 0.85
BOILER_TOP = 2.0
SHOULDER_TOP = 2.35
SHOULDER_R = 0.5
FUNNEL_X = (-0.55, 0.0, 0.55)
FUNNEL_Z = -0.25
FUNNEL_TOP = 2.86
CHIMNEY = (0.0, 0.42)          # x, z
CHIMNEY_TOP = 3.3
GAUGE_Y = 1.6
PORTHOLE_Y = 0.85
PORTHOLE_R = 0.29
FRONT = -BOILER_R               # the boiler's front face, on -Z

# The directions a body turned about y takes when it lies on the front face, its top towards the eye.
ON_FRONT = ((1, 0, 0), (0, 0, -1), (0, 1, 0))


def funnel(m, x):
    """A steel neck out of the shoulder, a brass cone with a rolled rim, dark inside."""
    m.stand((x, 0, FUNNEL_Z))
    m.lathe([(0.07, 2.13), (0.07, 2.56)], 'steel', 14)
    m.hoop(2.3 if x else 2.42, 0.07, 0.06, 0.03, 'brass', 14)
    m.lathe([(0.09, 2.52), (0.10, 2.55), (0.21, FUNNEL_TOP - 0.06), (0.225, FUNNEL_TOP - 0.03)], 'brass', 20)
    m.torus(0.228, 0.022, 'brass', FUNNEL_TOP - 0.022, 20, 6)
    # Its inside, low enough for the scene's ball to sit on it.
    m.lathe([(0.21, FUNNEL_TOP - 0.02), (0.12, 2.67), (0.001, 2.665)], 'dark', 20)
    m.stand()


def build():
    m = machinery.Part()

    # Plinth: a dark iron step with bolted corners, then a brass-trimmed chequer plate.
    m.block((0, 0.12, 0), (2.6, 0.24, 2.6), 'iron', 0.03, hidden=((1, -1),))
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.block((sx * 1.2, 0.13, sz * 1.2), (0.24, 0.26, 0.24), 'brass', 0.02, hidden=((1, -1),))
            m.bolt((sx * 1.32, 0.13, sz * 1.2), (sx, 0, 0), 'iron', 0.035)
            m.bolt((sx * 1.2, 0.13, sz * 1.32), (0, 0, sz), 'iron', 0.035)
    m.block((0, 0.27, 0), (2.2, 0.06, 2.2), 'brass', 0.015, hidden=((1, -1),))
    h = 1.02
    m.sheet([(-h, 0.302, h), (h, 0.302, h), (h, 0.302, -h), (-h, 0.302, -h)], (0, 1, 0), 'plate')

    # The boiler: plates of copper, a foot, three riveted bands, a shoulder and the cap the funnels stand round.
    m.lathe([(BOILER_R + 0.09, PLINTH_TOP), (BOILER_R + 0.09, PLINTH_TOP + 0.05), (BOILER_R + 0.06, PLINTH_TOP + 0.08), (BOILER_R, PLINTH_TOP + 0.08)], 'iron', 32)
    m.lathe([(BOILER_R, PLINTH_TOP), (BOILER_R, BOILER_TOP)], 'boiler', 32, whole=True)
    for y in (0.42, 1.27, 1.93):
        m.hoop(y, BOILER_R, 0.085, 0.032, 'brass', 32)
        m.bolts_round(24, BOILER_R + 0.030, y, 'brass', 0.021, math.pi / 24)
    m.lathe([(BOILER_R, BOILER_TOP), (BOILER_R - 0.06, BOILER_TOP + 0.10), (SHOULDER_R + 0.14, SHOULDER_TOP - 0.09), (SHOULDER_R, SHOULDER_TOP)], 'copperDark', 32)
    m.lathe([(SHOULDER_R + 0.02, SHOULDER_TOP - 0.02), (SHOULDER_R + 0.02, SHOULDER_TOP + 0.05), (SHOULDER_R - 0.08, SHOULDER_TOP + 0.1), (0.001, SHOULDER_TOP + 0.1)], 'brass', 32)
    m.bolts_round(16, SHOULDER_R - 0.03, SHOULDER_TOP + 0.078, 'iron', 0.02, upward=True)

    for x in FUNNEL_X: funnel(m, x)

    # The chimney, behind the funnels, with its collars and a dark mouth.
    m.stand((CHIMNEY[0], 0, CHIMNEY[1]))
    m.lathe([(0.21, 2.1), (0.21, 2.40), (0.14, 2.47), (0.14, CHIMNEY_TOP - 0.1)], 'iron', 20)
    for y in (2.46, 2.82): m.hoop(y, 0.14, 0.05, 0.022, 'brass', 20)
    m.lathe([(0.14, CHIMNEY_TOP - 0.16), (0.19, CHIMNEY_TOP - 0.10), (0.19, CHIMNEY_TOP), (0.175, CHIMNEY_TOP + 0.02), (0.15, CHIMNEY_TOP + 0.02), (0.14, CHIMNEY_TOP - 0.06)], 'brass', 20)
    m.lathe([(0.15, CHIMNEY_TOP - 0.05), (0.001, CHIMNEY_TOP - 0.05)], 'dark', 20)
    m.stand()

    # The gauge: a brass bezel round the drawn dial.
    m.stand((0, GAUGE_Y, FRONT), ON_FRONT)
    m.lathe([(0.27, -0.05), (0.27, 0.09), (0.25, 0.13), (0.225, 0.13), (0.21, 0.112)], 'brass', 28)
    m.bolts_round(8, 0.262, 0.05, 'iron', 0.018, math.pi / 8)
    m.stand()
    m.disc((0, GAUGE_Y, FRONT - 0.112), 0.215, 'dial')

    # The porthole: a dark window flush with the boiler, inside an open brass tube bolted round its face.
    m.stand((0, PORTHOLE_Y, FRONT), ON_FRONT)
    m.lathe([(PORTHOLE_R + 0.02, 0.03), (0.001, 0.03)], 'dark', 24)
    m.lathe([(PORTHOLE_R + 0.13, -0.06), (PORTHOLE_R + 0.13, 0.06), (PORTHOLE_R + 0.105, 0.085), (PORTHOLE_R + 0.08, 0.085), (PORTHOLE_R + 0.08, 0.27), (PORTHOLE_R + 0.06, 0.30), (PORTHOLE_R + 0.02, 0.30), (PORTHOLE_R, 0.28), (PORTHOLE_R, 0.0)], 'brass', 28)
    m.bolts_round(10, PORTHOLE_R + 0.108, 0.07, 'iron', 0.017, upward=True)
    m.bolts_round(8, PORTHOLE_R + 0.04, 0.30, 'iron', 0.017, math.pi / 8, upward=True)
    m.stand()

    # A lamp on each side of the dial, on its bracket.
    for s in (-1, 1):
        a = math.radians(36) * s; c, k = math.cos(a), math.sin(a)
        m.stand(((BOILER_R + 0.02) * k, 1.6, -(BOILER_R + 0.02) * c), ((c, 0, k), (0, 1, 0), (k, 0, -c)))
        m.block((0, 0, 0), (0.15, 0.26, 0.06), 'iron', 0.012)
        m.block((0, -0.095, 0.07), (0.13, 0.03, 0.13), 'brass', 0.008)
        m.block((0, 0.095, 0.07), (0.15, 0.035, 0.15), 'brass', 0.010)
        m.block((0, 0, 0.07), (0.10, 0.165, 0.10), 'lamp', 0.02)
    m.stand()

    # The chute on the +X side: a tray that slopes down and away, with two rails and its rollers.
    x0, x1, y0, y1, w = BOILER_R - 0.05, BOILER_R + 0.6, 0.95, 0.6, 0.22
    l = math.hypot(x1 - x0, y1 - y0); ux, uy = (x1 - x0) / l, (y1 - y0) / l
    m.stand(((x0 + x1) / 2, (y0 + y1) / 2, 0), ((ux, uy, 0), (-uy, ux, 0), (0, 0, 1)))
    m.block((0, -0.03, 0), (l, 0.05, 2 * w), 'steel', 0.012)
    for z in (-w, w): m.block((0, 0.03, z), (l + 0.02, 0.15, 0.045), 'brass', 0.012)
    for k in range(5): m.pipe([(-l / 2 + 0.14 + 0.13 * k, 0.005, -w + 0.02), (-l / 2 + 0.14 + 0.13 * k, 0.005, w - 0.02)], 0.026, 'bolt', 8)
    m.stand()
    m.pipe([(x1 - 0.24, 0.24, 0), (x1 - 0.24, 0.70, 0)], 0.035, 'iron', 8)
    # The hatch the piece comes out of, dark in its brass frame, above the chute.
    m.block((BOILER_R - 0.015, y0 + 0.16, 0), (0.07, 0.36, 0.48), 'brass', 0.015, hidden=((0, -1),))
    m.block((BOILER_R - 0.005, y0 + 0.16, 0), (0.07, 0.26, 0.36), 'dark', 0.008, hidden=((0, -1),))

    # A feed pipe from the shoulder to the plinth, with its flanges and a red valve, on the -X side.
    top, out, foot = (-0.62, 2.12, 0.12), (-1.06, 2.12, 0.12), (-1.06, 0.30, 0.12)
    m.pipe([top] + machinery.bend(top, out, foot, 0.18) + [foot], 0.06, 'steel', 12)
    m.stand((out[0], 0, out[2]))
    for y in (0.34, 0.95, 1.55): m.hoop(y, 0.055, 0.06, 0.045, 'brass', 14)
    m.stand((out[0], 1.25, out[2]), ((0, 0, 1), (-1, 0, 0), (0, 1, 0)))
    m.lathe([(0.10, -0.03), (0.10, 0.04), (0.05, 0.08), (0.03, 0.13), (0.03, 0.17), (0.001, 0.175)], 'brass', 14)
    m.torus(0.15, 0.022, 'red', 0.15, 20, 6)
    m.block((0, 0.15, 0), (0.28, 0.02, 0.03), 'red', 0.006); m.block((0, 0.15, 0), (0.03, 0.02, 0.28), 'red', 0.006)
    m.stand()
    # Its twin down the back, so the chimney has a feed.
    a, b, c = (-0.45, 2.05, 0.62), (-0.45, 2.05, 0.96), (-0.45, 0.30, 0.96)
    m.pipe([a] + machinery.bend(a, b, c, 0.16) + [c], 0.05, 'copper', 10)

    # The firebox at the back: a grate, and the fire behind it.
    m.block((0, 0.62, BOILER_R), (0.62, 0.36, 0.10), 'iron', 0.02, hidden=((2, -1),))
    m.block((0, 0.62, BOILER_R + 0.02), (0.48, 0.24, 0.07), 'lamp', 0.006, hidden=((2, -1),))
    for k in range(5): m.block((-0.2 + 0.1 * k, 0.62, BOILER_R + 0.055), (0.028, 0.26, 0.03), 'iron', 0.006)
    return m


if __name__ == '__main__':
    machinery.write('Models', {'fuser': build()}, *sys.argv[1:2])
