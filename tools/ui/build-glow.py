#!/usr/bin/env python3
"""
A soft round glow, white at its heart and gone at its rim: the flash behind a word in the
game's moments (src/client/turret-hero.tsx). White, so one picture serves every colour: the
interface tints it. 256 pixels, its opacity falling as (1 - r) ** 2.2.

    python3 tools/ui/build-glow.py
"""
import math, os
from PIL import Image

SIZE = 256
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'ui', 'glow.png')
a = Image.new('L', (SIZE, SIZE), 0)
px = a.load()
c = (SIZE - 1) / 2
for y in range(SIZE):
    for x in range(SIZE):
        r = math.hypot(x - c, y - c) / (SIZE / 2)
        px[x, y] = int(255 * max(0.0, 1 - r) ** 2.2)
img = Image.new('RGBA', (SIZE, SIZE), (255, 255, 255, 0))
img.putalpha(a)
img.save(OUT, optimize=True)
print(OUT, os.path.getsize(OUT), 'bytes')
