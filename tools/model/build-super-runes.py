#!/usr/bin/env python3
"""
The two textures of a super base's light, both white on transparent so one file serves every
colour (the material tints it, src/client/super-base.ts):

- super-runes.png, the rune circle a super base stands in (founder, 23 Dec 2026, look validated), drawn flat on the
ground around the plinth: two rings, sixteen ticks between them, a rune in each gap, and a kerb
of light round the plinth. The plane it is drawn on is 20 m across.
- super-orbit.png, a golden orbit ring: one thin circle on the rim of its plane, tilted round
  the storeys (the validated render's two rings, 23 Dec 2026).

    python3 tools/model/build-super-runes.py
"""
import math, os
from PIL import Image, ImageDraw, ImageFilter

SIZE, METRES = 512, 20.0
PX = SIZE / METRES
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'textures', 'super-runes.png')

S = 4  # drawn four times larger, then reduced: smooth edges
img = Image.new('L', (SIZE * S, SIZE * S), 0)
d = ImageDraw.Draw(img)
c = SIZE * S / 2
m = PX * S


def ring(r, w):
    d.ellipse((c - (r + w / 2) * m, c - (r + w / 2) * m, c + (r + w / 2) * m, c + (r + w / 2) * m), fill=255)
    d.ellipse((c - (r - w / 2) * m, c - (r - w / 2) * m, c + (r - w / 2) * m, c + (r - w / 2) * m), fill=0)


ring(9.9, 0.26)
ring(9.0, 0.5)
for k in range(16):
    a = 2 * math.pi * k / 16
    x, y = c + 9.45 * m * math.cos(a), c + 9.45 * m * math.sin(a)
    # a tick across the band, turned with it
    dx, dy = math.cos(a), math.sin(a)
    px, py = -dy, dx
    hl, hw = 0.45 * m, 0.12 * m
    d.polygon([(x - dx * hl - px * hw, y - dy * hl - py * hw), (x + dx * hl - px * hw, y + dy * hl - py * hw),
               (x + dx * hl + px * hw, y + dy * hl + py * hw), (x - dx * hl + px * hw, y - dy * hl + py * hw)], fill=255)
    # a small rune in the gap after it: a stem and two strokes, never twice the same
    b = a + math.pi / 16
    rx, ry = c + 9.45 * m * math.cos(b), c + 9.45 * m * math.sin(b)
    tx, ty = math.cos(b), math.sin(b)
    nx, ny = -ty, tx
    w = max(2, int(0.09 * m))
    s = 0.3 * m
    d.line((rx - tx * s, ry - ty * s, rx + tx * s, ry + ty * s), fill=255, width=w)
    f = (k * 7) % 5
    for j, (u, v) in enumerate([(0.2, 0.8), (-0.6, 0.3), (0.5, -0.5), (-0.2, -0.9), (0.7, 0.1)][f:f + 2]):
        d.line((rx + tx * s * u, ry + ty * s * u, rx + tx * s * u + nx * s * 0.7 * (1 if j else -1), ry + ty * s * u + ny * s * 0.7 * (1 if j else -1)), fill=255, width=w)
# the kerb of light round the plinth: a square band, 16.9 m outside, 0.4 m wide
h, k2 = 8.45 * m, 0.2 * m
for x0, y0, x1, y1 in ((-h - k2, -h - k2, h + k2, -h + k2), (-h - k2, h - k2, h + k2, h + k2),
                       (-h - k2, -h - k2, -h + k2, h + k2), (h - k2, -h - k2, h + k2, h + k2)):
    d.rectangle((c + x0, c + y0, c + x1, c + y1), fill=255)

from PIL import ImageChops
alpha = img.resize((SIZE, SIZE), Image.LANCZOS)
# a soft halo under the lines, so they read as light and not as paint
glow = alpha.filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * 0.55))
out = Image.new('RGBA', (SIZE, SIZE), (255, 255, 255, 0))
out.putalpha(ImageChops.lighter(alpha, glow))
out.save(OUT, optimize=True)
print(OUT, os.path.getsize(OUT), 'bytes')


# The orbit ring: a thin circle at the plane's rim, its glow on both sides.
ORBIT = os.path.join(os.path.dirname(OUT), 'super-orbit.png')
O = 256
big = Image.new('L', (O * S, O * S), 0)
od = ImageDraw.Draw(big)
oc, r, w = O * S / 2, O * S / 2 * 0.94, O * S * 0.012
od.ellipse((oc - r - w, oc - r - w, oc + r + w, oc + r + w), fill=255)
od.ellipse((oc - r + w, oc - r + w, oc + r - w, oc + r - w), fill=0)
ring = big.resize((O, O), Image.LANCZOS)
halo = ring.filter(ImageFilter.GaussianBlur(2.5)).point(lambda v: int(v * 0.6))
orbit = Image.new('RGBA', (O, O), (255, 255, 255, 0))
orbit.putalpha(ImageChops.lighter(ring, halo))
orbit.save(ORBIT, optimize=True)
print(ORBIT, os.path.getsize(ORBIT), 'bytes')
