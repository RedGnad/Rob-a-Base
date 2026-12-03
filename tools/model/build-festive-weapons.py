#!/usr/bin/env python3
"""
The festive weapons (founder, 2 Dec 2026: « on remplace les armes par des sucres d'orges », and
« aussi pour les armes de mêlée »): in a festive build the pistol, the slap and the taser are
candy canes. Nothing but the held model changes: reach, cooldown, sound and HUD stay the weapon's.

Each cane is a striped tube along a path drawn in a plane through the hand, written in the grip's
own space (client/combat.ts: the holder's origin is where the hand closes, +Z is where the barrel
points, +Y is up out of the fist), so the scene hangs it on the grip with no correction:
- the pistol is a cane held by its crook: the straight part is the barrel and ends exactly on the
  bore (BOUCHE in combat.ts), so the flash and the bolt leave the tip of the candy;
- the slap is a tall red cane held by its foot, the club it is. Its crook turns to the holder's
  left and a little forward: turned straight ahead it pointed away from the eye in first person
  and the cane read as a plain pole (seen in the Explorer, 3 Dec 2026);
- the taser is a straight green stick with a lit ball at its tip, where the taser had its lit tip.
The three differ by shape and colour because a player must see which weapon is in the hand
(tester, 28 Aug: "I still see a gun").

The client mirrors X on import (combat.ts, on the pistol's skewed slide), so what must stand at -X
in the hand is written at +X here: the pistol's plane, on the bore, and the slap's crook.

Writes assets/Models/festive-gun.glb, festive-slap.glb and festive-taser.glb.

    python3 tools/model/build-festive-weapons.py
"""
import importlib.util, math, os, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sentry', os.path.join(HERE, 'build-sentry.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
# The lit ball is a deep cyan: the glow adds the colour to itself, and a pale one burnt to white.
S.PALETTE = [('red', '#e2263b'), ('white', '#fbf7f0'), ('green', '#1f9a4a'), ('core', '#1fb4e6')]
SEG = 12
# The bore at the muzzle, from the grip (BOUCHE in client/combat.ts), with X mirrored back.
BORE = (0.0232, 0.0884, 0.2485)


def arc(centre, radius, a0, a1, step):
    """Points of a circle in the YZ plane, (z, y) pairs, angles in degrees from +Z towards +Y."""
    n = max(2, int(round(abs(math.radians(a1 - a0)) * radius / step)))
    return [(centre[0] + radius * math.cos(math.radians(a0 + (a1 - a0) * k / n)), centre[1] + radius * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def line(a, b, step):
    n = max(1, int(round(math.hypot(b[0] - a[0], b[1] - a[1]) / step)))
    return [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]


def join(*parts):
    out = []
    for part in parts:
        out.extend(part if not out else part[1:])
    return out


def tube(m, path, radius, colours, origin=(0.0, 0.0, 0.0), along=(0.0, 0.0, 1.0)):
    """
    A round tube along `path`, striped in a spiral. The path is drawn in the upright plane through
    `origin` that holds the level direction `along`: each point is (distance along it, height).

    The rings are one facet apart and every facet is cut along its diagonal, each half in the
    colour of the band it falls in: the stripes' edges are those diagonals, so they climb at
    forty-five degrees in one clean line whatever the tube's width. Coloured by whole facets they
    climbed in steps, like a staircase (seen in the Explorer, 3 Dec 2026). Each half owns its
    three corners, so its colour stays flat while its normals stay round.
    """
    across = (along[2], 0.0, -along[0])                     # the plane's normal, level too

    def at(a, b):
        return tuple(origin[k] + along[k] * a + (b if k == 1 else 0.0) for k in range(3))

    frames = []
    for i, (a, b) in enumerate(path):
        p, q = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
        l = math.hypot(q[0] - p[0], q[1] - p[1])
        ta, tb = (q[0] - p[0]) / l, (q[1] - p[1]) / l
        # In the plane and square to the path: the tangent turned a quarter.
        frames.append((at(a, b), tuple(along[k] * tb - (ta if k == 1 else 0.0) for k in range(3))))

    def corner(i, s):
        centre, side = frames[i]
        t = 2 * math.pi * s / SEG
        out = tuple(across[k] * math.sin(t) + side[k] * math.cos(t) for k in range(3))
        return tuple(centre[k] + out[k] * radius for k in range(3)), out

    band = SEG // 4
    for i in range(len(frames) - 1):
        for s in range(SEG):
            # The diagonal runs from (i, s) to (i + 1, s + 1): one half lies ahead of it, one behind.
            ahead, behind = colours[((s - i) // band) % 2], colours[((s - i - 1) // band) % 2]
            m.tri(m.add(*corner(i, s), ahead), m.add(*corner(i, s + 1), ahead), m.add(*corner(i + 1, s + 1), ahead))
            m.tri(m.add(*corner(i, s), behind), m.add(*corner(i + 1, s + 1), behind), m.add(*corner(i + 1, s), behind))
    # Both ends closed by a low dome in the second colour.
    for i, j in ((0, 1), (len(frames) - 1, len(frames) - 2)):
        centre, away = frames[i][0], frames[j][0]
        l = math.sqrt(sum((centre[k] - away[k]) ** 2 for k in range(3)))
        out = tuple((centre[k] - away[k]) / l for k in range(3))
        top = m.add(tuple(centre[k] + out[k] * radius * 0.45 for k in range(3)), out, colours[1])
        for s in range(SEG):
            pa, na = corner(i, s); pb, nb = corner(i, s + 1)
            m.tri(top, m.add(pa, tuple((na[k] + out[k]) / 2 for k in range(3)), colours[1]), m.add(pb, tuple((nb[k] + out[k]) / 2 for k in range(3)), colours[1]))


def ball(m, centre, radius, name, rings=6, seg=10):
    rows = []
    for k in range(rings + 1):
        phi = math.pi * k / rings
        rows.append([m.add(tuple(centre[q] + radius * d[q] for q in range(3)), d, name)
                     for d in ((math.sin(phi) * math.cos(2 * math.pi * s / seg), math.cos(phi), math.sin(phi) * math.sin(2 * math.pi * s / seg)) for s in range(seg))])
    for a, b in zip(rows, rows[1:]):
        for s in range(seg):
            t = (s + 1) % seg
            m.tri(a[s], a[t], b[s]); m.tri(a[t], b[t], b[s])


def gun():
    """Held by the crook: the fist closes on the crook's end, the straight part is the barrel."""
    m = S.Mesh()
    r, crook = 0.017, 0.042
    step = 2 * math.pi * r / SEG
    top = BORE[1]
    path = join(line((BORE[2], top), (-0.035, top), step),
                arc((-0.035, top - crook), crook, 90, 270, step),
                line((-0.035, top - 2 * crook), (0.004, top - 2 * crook), step))
    tube(m, path, r, ('red', 'white'), origin=(BORE[0], 0.0, 0.0))
    return m


def slap():
    """A club: the foot in the fist, the crook up, to the holder's left and a little forward."""
    m = S.Mesh()
    # As tall over the fist as the taser's tip: taller, it ran through the holder's chest when held across.
    r, crook, straight = 0.024, 0.055, 0.22
    step = 2 * math.pi * r / SEG
    turn = math.radians(60)
    path = join(line((0.0, -0.13), (0.0, straight), step),
                arc((crook, straight), crook, 180, 0, step),
                line((2 * crook, straight), (2 * crook, straight - 0.045), step))
    tube(m, path, r, ('red', 'white'), along=(math.sin(turn), 0.0, math.cos(turn)))
    return m


def taser():
    """A straight stick of barley sugar, green, with the taser's lit tip as a ball of light."""
    m = S.Mesh()
    r = 0.019
    step = 2 * math.pi * r / SEG
    tube(m, line((0.0, -0.13), (0.0, 0.25), step), r, ('green', 'white'))
    ball(m, (0.0, 0.285, 0.0), 0.042, 'core')
    return m


if __name__ == '__main__':
    for name, mesh in (('festive-gun', gun()), ('festive-slap', slap()), ('festive-taser', taser())):
        S.write(name, mesh)
        shutil.move(os.path.join(S.OUT, name + '.glb'), os.path.join(S.ROOT, 'assets', 'Models', name + '.glb'))
