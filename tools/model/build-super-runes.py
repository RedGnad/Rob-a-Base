#!/usr/bin/env python3
"""
The two textures of a super base's light, both white on transparent so one file serves every
colour (the material tints it, src/client/super-base.ts):

- super-runes.png, the rune circle a super base stands in (founder, 23 Dec 2026, look validated), drawn flat on the
ground around the plinth: two rings, sixteen ticks between them, a rune in each gap, and a kerb
of light round the plinth. The plane it is drawn on is 20 m across.
- super-orbit.png, a golden orbit ring on the rim of its plane, tilted round the floors, with
  three bright heads so its turning shows.
- super-bolt.png, the lightning between the corner crystals, four shapes.
- super-beam.png, a pillar of light: a bright core in a soft sheath, narrowing and fading into the sky.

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


# The orbit ring (founder, 23 Dec 2026, on a picture of it finer with bright points: « l'anneau est bien et tu peux
# meme le faire plus visible ou epais »). A line at the plane's rim that swells three times round into a bright head:
# a ring that is the same all the way round turns without anyone seeing it turn. The plane is 25 m across, so a
# pixel is 2.5 cm: the line is 0.3 m thick, 0.6 m at a head.
ORBIT = os.path.join(os.path.dirname(OUT), 'super-orbit.png')
O = 1024
big = Image.new('L', (O * S, O * S), 0)
od = ImageDraw.Draw(big)
oc, r = O * S / 2, O * S / 2 * 0.94
STEPS, HEADS = 2400, 3
for k in range(STEPS):
    a = 2 * math.pi * k / STEPS
    phase = (k / STEPS * HEADS) % 1.0
    w = (12.0 + 12.0 * phase ** 3) * S
    x, y = oc + r * math.cos(a), oc + r * math.sin(a)
    od.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=int(185 + 70 * phase ** 2))
for j in range(HEADS):
    a = 2 * math.pi * (j + 0.995) / HEADS
    x, y = oc + r * math.cos(a), oc + r * math.sin(a)
    od.ellipse((x - 17 * S, y - 17 * S, x + 17 * S, y + 17 * S), fill=255)
ring = big.resize((O, O), Image.LANCZOS)
halo = ring.filter(ImageFilter.GaussianBlur(7)).point(lambda v: int(v * 0.6))
orbit = Image.new('RGBA', (O, O), (255, 255, 255, 0))
orbit.putalpha(ImageChops.lighter(ring, halo))
orbit.save(ORBIT, optimize=True)
print(ORBIT, os.path.getsize(ORBIT), 'bytes')

# The lightning between the corner crystals (founder, 23 Dec 2026: « je valide cet effet electrique »): four shapes,
# one per row, each a jagged line from one short edge of its cell to the other with two short offshoots. A cell is
# four times as long as it is high, the plane it is drawn on reaches from one crystal to the next (14.2 m), so a
# pixel is 1.4 cm. The client shows two shapes in a row for a few frames (src/client/super-base.ts).
import random
BOLT = os.path.join(os.path.dirname(OUT), 'super-bolt.png')
BW, ROWS = 1024, 4
BH = BW // ROWS
random.seed(23)


def jagged(a, b, depth, sway):
    """Midpoint displacement: the big kinks first, the small ones after."""
    if depth == 0:
        return [a, b]
    mid = ((a[0] + b[0]) / 2 + random.uniform(-0.15, 0.15) * sway, (a[1] + b[1]) / 2 + random.uniform(-1, 1) * sway)
    return jagged(a, mid, depth - 1, sway * 0.72)[:-1] + jagged(mid, b, depth - 1, sway * 0.72)


core = Image.new('L', (BW * S, BW * S), 0)
bd = ImageDraw.Draw(core)
for row in range(ROWS):
    y0 = (row + 0.5) * BH * S
    line = jagged((10 * S, y0), ((BW - 10) * S, y0), 5, 44 * S)
    bd.line(line, fill=255, width=int(3.6 * S), joint='curve')
    for _ in range(2):
        k = random.randrange(6, len(line) - 6)
        tip = (line[k][0] + random.uniform(-25, 25) * S, line[k][1] + random.choice((-1, 1)) * random.uniform(60, 95) * S)
        tip = (tip[0], min(max(tip[1], (row * BH + 8) * S), ((row + 1) * BH - 8) * S))
        bd.line(jagged(line[k], tip, 3, 14 * S), fill=255, width=int(2.4 * S), joint='curve')
core = core.resize((BW, BW), Image.LANCZOS)
halo = core.filter(ImageFilter.GaussianBlur(5)).point(lambda v: min(255, int(v * 1.5)))
bolt = Image.new('RGBA', (BW, BW), (255, 255, 255, 0))
bolt.putalpha(ImageChops.lighter(core, halo.point(lambda v: int(v * 0.6))))
bolt.save(BOLT, optimize=True)
print(BOLT, os.path.getsize(BOLT), 'bytes')


# The pillar of light over each corner crystal (founder, 23 Dec 2026: « En ameliorant un peu les collones de lumiere
# et les anneaux on sera parfait »; shown beside the old one, then « go »). It was a cylinder: one flat tone, hard
# edges, a hard point at its top. Now a picture on a plane that turns to whoever looks: a bright core, a soft
# sheath, soft edges, narrower with height and gone before the top of the plane, soft at its foot.
BEAM = os.path.join(os.path.dirname(OUT), 'super-beam.png')
BEAM_W, BEAM_H = 128, 1024
beam = Image.new('L', (BEAM_W, BEAM_H), 0)
bp = beam.load()
for y in range(BEAM_H):
    t = 1 - y / (BEAM_H - 1)                  # 0 at the foot, 1 in the sky
    width = 1 - 0.62 * t
    fade = (1 - t) ** 0.8 * min(1.0, t / 0.025)
    for x in range(BEAM_W):
        u = (x - (BEAM_W - 1) / 2) / ((BEAM_W - 1) / 2) / width
        if abs(u) >= 1:
            continue
        v = math.exp(-(u / 0.16) ** 2) + 0.5 * math.exp(-(u / 0.5) ** 2)
        bp[x, y] = int(255 * min(1.0, v * (1 - abs(u)) ** 0.5 * fade))
out_beam = Image.new('RGBA', (BEAM_W, BEAM_H), (255, 255, 255, 0))
out_beam.putalpha(beam)
out_beam.save(BEAM, optimize=True)
print(BEAM, os.path.getsize(BEAM), 'bytes')
