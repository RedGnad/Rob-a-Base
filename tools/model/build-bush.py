#!/usr/bin/env python3
"""
The two bushes of the field: lumps of foliage under a coat of leaves.

They were three faceted stones painted green, forty-five and sixty triangles, and read as rocks
(founder, 17 Dec 2026, asking for more detail in the shapes of the whole game). Same places, same
width and same height; build-vegetation.py merges them into one object with one material, so the
leaves cost triangles only.

A leaf is a folded kite in one flat colour, darker low in the bush and lighter on top, and its
normal leans outward with the lump it grows on: the bush is lit as a soft mass, not leaf by leaf.

Writes assets/Models/bush-02.glb and bush-03.glb.

    python3 tools/model/build-bush.py && python3 tools/model/build-vegetation.py
"""
import importlib.util, math, os, random, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sentry', os.path.join(HERE, 'build-sentry.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.PALETTE = [('deep', '#1f4a2a'), ('low', '#2f6b36'), ('mid', '#478a41'), ('high', '#68a850'), ('tip', '#8cc267')]
# (x, z, radius, height, leaves) of each lump.
BUSHES = {'bush-02': [(0.12, 0.10, 0.70, 0.56, 34), (-0.62, -0.22, 0.34, 0.38, 14), (0.62, 0.62, 0.34, 0.32, 12)],
          'bush-03': [(0.06, 0.12, 0.66, 0.72, 36), (0.44, -0.62, 0.36, 0.42, 14), (-0.20, -0.66, 0.30, 0.34, 12)]}


def norm(v):
    l = math.sqrt(sum(c * c for c in v)) or 1
    return tuple(c / l for c in v)


def lump(m, x, z, r, h, leaves, rng):
    # The dark heart of it, seen between the leaves.
    m.lathe([(r * 0.72, -0.02), (r * 0.70, h * 0.28), (r * 0.46, h * 0.60), (0.001, h * 0.74)], 'deep', lambda p: (p[0] + x, p[1], p[2] + z), seg=7)
    for k in range(leaves):
        # An even spread over the half ball: the golden angle round, the height by equal shares.
        up = (k + 0.5) / leaves; a = k * 2.39996 + rng.uniform(-0.2, 0.2); flat = math.sqrt(1 - up * up)
        out = (math.cos(a) * flat, up, math.sin(a) * flat)
        foot = (x + out[0] * r * 0.82, max(0.0, out[1] * h * 0.84 - h * 0.08), z + out[2] * r * 0.82)
        # It lies against the bush like a tile, its tip up the slope and lifted: seen flat, not on edge.
        spin = rng.uniform(-0.8, 0.8); across = (-math.sin(a), 0.0, math.cos(a)); rise = (-math.cos(a) * up, flat, -math.sin(a) * up)
        lie = tuple(rise[j] * math.cos(spin) + across[j] * math.sin(spin) for j in range(3))
        along = norm(tuple(lie[j] + out[j] * rng.uniform(0.25, 0.60) for j in range(3)))
        side = norm((out[1] * along[2] - out[2] * along[1], out[2] * along[0] - out[0] * along[2], out[0] * along[1] - out[1] * along[0]))
        long = r * rng.uniform(0.50, 0.66); wide = long * 0.46
        at = lambda f, w, lift: tuple(foot[j] + along[j] * long * f + side[j] * wide * w + (lift if j == 1 else 0) for j in range(3))
        colour = ('low', 'mid', 'high', 'tip')[min(3, max(0, int(up * 3.4 + rng.uniform(-0.4, 0.8))))]
        n = norm((out[0], up + 0.35, out[2]))
        base, left, tip, right = (m.add(p, n, colour) for p in (at(-0.25, 0, 0), at(0.40, 1, 0), at(1, 0, -0.02), at(0.40, -1, 0)))
        rib = m.add(tuple(v - out[j] * 0.22 * wide for j, v in enumerate(at(0.42, 0, 0))), n, colour)
        for q in ((base, left, rib), (left, tip, rib), (tip, right, rib), (right, base, rib)): m.tri(*q)


if __name__ == '__main__':
    for name, lumps in BUSHES.items():
        m, rng = S.Mesh(), random.Random(name)
        for x, z, r, h, leaves in lumps: lump(m, x, z, r, h, leaves, rng)
        S.write(name, m, lit=(), dim=0.0)
        shutil.move(os.path.join(S.OUT, name + '.glb'), os.path.join(S.ROOT, 'assets', 'Models', name + '.glb'))
        print('  ' + '  '.join(f'{c} {min(p[k] for p in m.p):.2f}..{max(p[k] for p in m.p):.2f}' for k, c in enumerate('xyz')))
