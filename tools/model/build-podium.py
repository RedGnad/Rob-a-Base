#!/usr/bin/env python3
"""
The steps a piece stands on, one more per tenfold of what it earns (founder, 1 Dec 2026, on a drawing).

Colour says the rarity and the mutation, and neither says the income: a Gold Common earns less than
a plain Epic. The scope asks for value to be seen, and a number on every piece was set aside (nobody
reads it). Steps are read from the door, before any colour: navy and gold, like the cannon's foot.

Four files, podium-1 to podium-4, standing on the pad's top face. One palette, one material each.
Writes assets/toy/podium-<n>.glb.
"""
import importlib.util, os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sentry', os.path.join(HERE, 'build-sentry.py'))
sentry = importlib.util.module_from_spec(spec); spec.loader.exec_module(sentry)

STEP = 0.095   # client/toy.ts STEP_HEIGHT
TOP = 0.66
SHRINK = 0.045
SEG = 32


def podium(n):
    m = sentry.Mesh()
    for k in range(n):
        z, r = k * STEP, TOP - SHRINK * k
        m.lathe([(r - 0.004, z), (r, z + 0.006), (r, z + 0.044), (r - 0.006, z + 0.05)], 'navy', seg=SEG)
        g = r - 0.02
        m.lathe([(g, z + 0.05), (g, z + 0.083), (g - 0.012, z + STEP), (0.001, z + STEP)], 'gold', seg=SEG)
    return m


if __name__ == '__main__':
    for n in (1, 2, 3, 4):
        sentry.write(f'podium-{n}', podium(n))
