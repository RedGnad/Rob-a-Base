#!/usr/bin/env python3
"""
The crates: one model, one mesh, one material each, and three pictures shared by the first sixteen.

The client counts RENDERED objects, so a crate stays one mesh with one material whatever it wears:
detail costs triangles and pixels, never draw calls. Every colour and every surface comes from one
atlas (`crate-atlas.png`), cited by name and not embedded, with two companions laid out the same way:
`crate-shine.png` says what is metal and how polished it is, `crate-glow.png` what gives light.
The atlas also serves the smash: heating a crate replaces its whole material, and `client/toy.ts`
hands the same picture back to it.

ONE FAMILY, ORNAMENTS BY TIER (2 Nov 2026). Every crate is the same lidded box; colour then size say
the rarity first (rule of 5 Sep 2026, for readability) and each tier ADDS to the one below:
  - Basic: planks, iron brackets at the corners, two iron bands over the lid.
  - Good: straps over the lid and down the body, and a belt.
  - Rare: iron posts the whole height of the corners.
  - Epic: a metal trim round the lid, and a stone on the latch.
  - Legendary: the treasure chest's rounded lid, with its bands, and handles.
  - Mythic: a gold crown of eight points round the lid and a stone on top.
  - Eclipse (23 Dec 2026): the black sun of its piece on the front and on the back, a disc of black
    glass in a gold ring with sixteen rays, laid over the belt. Black planks, gold metal, bronze
    posts. The shared sheet's sixteen cells are taken and a sheet may not pass 1024 pixels, so this
    crate cites three pictures of its own, one cell each (`crate-16-atlas.png` and its companions).
A themed crate wears its own tier's ornaments, in its event's matter: the body and the lid take the
tile of its mutation (founder, 5 Sep 2026: readability first), its metal is its event's (`METAL`).

THE LEVEL OF FINISH (founder, 17 Dec 2026, on a mock-up of the Basic Box beside the old one: the
complexity of the textures, the shapes and the lights). The boxes were bare blocks with one flat
colour a face. Now: the planks are cut apart by real grooves, the wood has a grain, every metal part
has its edges cut and a brighter line along them, rivets hold it, metal shines and a theme's light
(lava's cracks, the galaxy's stars) glows. Same sizes, same colours, same envelope as before.

Everything stays inside |x| < 0.595 and |z| < 0.61, under `TOP`: the festive ribbon goes round it.
Frame: the crate's centre, in the stand-in's units. Writes assets/toy/crate-<id>.glb and the three
pictures.
"""
import json, math, os, random, struct, sys
from importlib import util as _u
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..', '..', 'assets', 'toy'))
_spec = _u.spec_from_file_location('variants', os.path.join(HERE, 'build-item-variants.py'))
variants = _u.module_from_spec(_spec); _spec.loader.exec_module(variants)
MUTATIONS = {i: c for i, c in enumerate(variants.MUTATIONS) if c}
SKINS = os.path.join(HERE, 'source', 'skin-tiles')

CREAM = '#f2e9d8'
GOLD = '#ffd23f'
# A themed crate's metal, by mutation id: what its event is made of, chosen to stand off both
# its body and its lid. Tier crates keep cream, and gold from Mythic up.
METAL = {
    1: '#b8860b',   # Gold: dark gold on bright gold
    5: '#2e211d',   # Lava: basalt
    9: '#9dff5c',   # Cursed: a sickly green glow on the dark
    6: '#e6e0ff',   # Galaxy: starlight
    7: '#1b1b1f',   # Yin Yang: black
    8: '#1f1f1f',   # Radioactive: hazard black
    10: '#ffd23f',  # Divine: gold
    11: '#ffffff',  # Rainbow: white
    12: '#ff2bd6',  # Cyber: neon pink against the cyan
    13: '#2e8f74',  # Phantom: deep teal under the pale mint
}
CRATES = [
    dict(id=0, tier=0, theme=-1, color='#9aa3ad'),
    dict(id=1, tier=1, theme=-1, color='#4ec04e'),
    dict(id=2, tier=2, theme=-1, color='#3d8ef0'),
    dict(id=3, tier=3, theme=-1, color='#a855f7'),
    dict(id=4, tier=1, theme=1,  color='#ffd700'),
    dict(id=5, tier=2, theme=5,  color='#ff5722'),
    dict(id=6, tier=3, theme=9,  color='#3b0a45'),
    dict(id=7, tier=4, theme=-1, color='#f5a524'),
    dict(id=8, tier=5, theme=-1, color='#ff4d6d'),
    # One themed crate per new mutation (shared/loot-table.ts ids 9 to 15), Epic tier.
    dict(id=9,  tier=3, theme=6,  color='#5b2c8d'),
    dict(id=10, tier=3, theme=7,  color='#b6b6be'),
    dict(id=11, tier=3, theme=8,  color='#7fff00'),
    dict(id=12, tier=3, theme=10, color='#ffe9a8'),
    dict(id=13, tier=3, theme=11, color='#ff00ff'),
    dict(id=14, tier=3, theme=12, color='#00e5ff'),
    dict(id=15, tier=3, theme=13, color='#86ffd0'),
    # The box of the rung above Secret, bought by super base owners only.
    dict(id=16, tier=6, theme=-1, color='#ffd700')
]
SHARED = 16                  # the crates of the shared sheet; a later one carries its own pictures
# How high each tier's crate reaches, in model units.
# `src/client/toy.ts` (`crateTop`) mirrors these so the belt's labels ride above them.
TOP = {0: 0.53, 1: 0.53, 2: 0.53, 3: 0.56, 4: 0.66, 5: 0.75, 6: 0.75}


# ------------------------------------------------------------------ colours

def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def scale(c, f):
    """f < 1 darkens, f > 1 lightens without overflowing."""
    return tuple(max(0, min(255, int(round(v * f)))) for v in c)

def toward(c, d, k): return tuple(int(round(a + (b - a) * k)) for a, b in zip(c, d))

def luminance(c): return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255

def stand_off(colour, ground):
    """The same colour, pushed until it shows on this ground: a theme's straps share its body's hue."""
    for f in (0.62, 0.50, 0.40) if luminance(ground) > 0.5 else (1.55, 1.9, 2.4):
        c = scale(colour, f)
        if abs(luminance(c) - luminance(ground)) >= 0.22: return c
    return c

def colours_of(c):
    if c['tier'] >= 6:      # the Eclipse: black wood, gold metal, bronze posts, a stone of black glass
        return dict(body=(30, 25, 40), lid=(42, 35, 56), strap=rgb('#e0b030'), latch=rgb(GOLD), iron=(120, 84, 30), gem=(14, 11, 20))
    theme = MUTATIONS.get(c['theme']) if c['theme'] >= 0 else None
    base = rgb(c['color'])
    strap = stand_off(rgb(theme), base) if theme else scale(base, 0.55)
    return dict(body=base, lid=scale(base, 1.30), strap=strap,
                latch=rgb(METAL.get(c['theme']) or (GOLD if c['tier'] >= 5 else CREAM)), iron=scale(strap, 0.78),
                gem=toward(scale(base, 1.30), (255, 255, 255), 0.15))


# ------------------------------------------------------------------ the atlas
# Sixteen cells of 256, four by four. In a cell: the body's planks, the lid's planks, then four
# swatches: strap, latch metal, iron, stone. The foot of a metal swatch is a brighter strip, which
# the cut edges point at; a dark patch at the end of the iron's strip serves the keyhole.
CELL, GRID = 256, 4
REGION = {'body': (0, 0, 160, 160), 'lid': (160, 0, 256, 160), 'strap': (0, 160, 64, 256), 'latch': (64, 160, 128, 256),
          'iron': (128, 160, 192, 256), 'gem': (192, 160, 256, 256)}
EDGE = 78            # where a swatch's bright strip starts, in pixels from its top
BODY_PLANKS, LID_PLANKS = 4, 5

def streaks(w, h, rng, stretch, depth):
    """A picture of long fibres along x, as a multiplier centred on 1."""
    coarse = Image.new('L', (max(2, w // stretch), h)); coarse.putdata([rng.randrange(256) for _ in range(coarse.width * h)])
    fine = Image.new('L', (max(2, w // 8), h)); fine.putdata([rng.randrange(256) for _ in range(fine.width * h)])
    a, b = coarse.resize((w, h), Image.BICUBIC), fine.resize((w, h), Image.BICUBIC)
    mix = Image.blend(a, b, 0.35).filter(ImageFilter.GaussianBlur(0.6))
    return mix.point(lambda v: int(max(0, min(255, 128 * (1 + depth * (v - 128) / 64)))))

def shade(im, mult):
    """`im` times `mult`, where 128 keeps the colour."""
    out = [ch_.point(lambda v: v) for ch_ in im.split()]
    return Image.merge('RGB', [ImageChops.multiply(c, mult).point(lambda v: min(255, v * 2)) for c in out])

def planks(surface, count, rng, grain, occlusion):
    """Cuts a surface into planks lying along x: a tone each, a lit upper edge, a dark joint."""
    w, h = surface.size
    mult = streaks(w, h, rng, 40, grain) if grain else Image.new('L', (w, h), 128)
    px = mult.load(); band = h / count
    for k in range(count):
        tone = rng.uniform(0.90, 1.06)
        y0, y1 = round(k * band), round((k + 1) * band)
        for y in range(y0, y1):
            up, down = y - y0, y1 - 1 - y
            f = tone * (1.22 if up in (2, 3) else 1.0) * (0.45 if up == 0 or down == 0 else 0.72 if up == 1 or down == 1 else 1.0)
            if occlusion:                         # under the lid's overhang, and down by the ground
                f *= 1 - 0.34 * max(0, 1 - y / (h * 0.14)) - 0.26 * max(0, 1 - (h - 1 - y) / (h * 0.20))
            for x in range(w): px[x, y] = max(0, min(255, int(px[x, y] * f)))
    return shade(surface, mult)

def swatch(colour, rng, size=(64, 96)):
    """A metal: lighter above, darker below, faintly brushed, with its bright edge strip."""
    w, h = size
    im = shade(Image.new('RGB', size, colour), streaks(w, h, rng, 32, 0.10))
    px = im.load()
    for y in range(EDGE):
        f = 1.16 - 0.34 * y / EDGE
        for x in range(w): px[x, y] = scale(px[x, y], f)
    im.paste(toward(scale(colour, 1.25), (255, 255, 255), 0.30), (0, EDGE, w, h))
    return im

def skin(name, size): return Image.open(os.path.join(SKINS, name)).convert('RGB').resize((size, size), Image.LANCZOS)

# The share of its tile one face shows; the others show it whole.
WINDOW = {5: 1 / 3, 9: 1 / 2}

def tile_of(theme):
    """(surface, light) of a theme at 512 pixels, or None for a crate of plain planks."""
    n = 512
    dark = Image.new('RGB', (n, n))
    if theme in (5, 9): return skin(f'skin-{theme}-albedo.png', n), skin(f'skin-{theme}-glow.png', n)
    if theme in (11, 7): return skin(f'skin-{theme}-albedo.png', n), dark
    if theme == 6: return ImageChops.add(skin('skin-6-albedo.png', n), skin('skin-6-glow.png', n)), skin('skin-6-glow.png', n)
    if theme == 12:
        light = skin('skin-12-glow.png', n)
        return ImageChops.add(Image.new('RGB', (n, n), (8, 26, 33)), light), light
    im = Image.new('RGB', (n, n)); d = ImageDraw.Draw(im)
    if theme == 8:     # radioactive: acid green under dark hazard bands, the green alight
        light = Image.new('RGB', (n, n), (38, 78, 0)); l = ImageDraw.Draw(light)
        im.paste((110, 220, 0), (0, 0, n, n))
        for k in range(-2, 5):
            band = [(k * 192, 0), (k * 192 + 80, 0), (k * 192 - 112, n), (k * 192 - 192, n)]
            d.polygon(band, fill=(28, 40, 10)); l.polygon(band, fill=(0, 0, 0))
        return im, light
    if theme == 10:    # divine: cream, two gold bands
        im.paste((255, 233, 168), (0, 0, n, n))
        for y in (140, 372): d.rectangle([0, y - 12, n, y + 12], fill=(214, 168, 60))
        return im, dark
    if theme == 13:    # phantom: pale mint with soft drifts, faintly alight
        small = Image.new('RGB', (128, 128)); px = small.load()
        for y in range(128):
            for x in range(128):
                v = 0.5 + 0.5 * math.sin(x / 11.5) * math.cos(y / 15.5 + x / 28.5)
                px[x, y] = (int(120 + 30 * v), int(235 + 20 * v), int(190 + 25 * v))
        im = small.resize((n, n), Image.BICUBIC)
        return im, im.point(lambda v: int(v * 0.16))
    return None

def cell_of(c):
    """The three 256-pixel pictures of a crate: colour, light, and (roughness, metal)."""
    rng = random.Random(1000 + c['id'])
    col = colours_of(c)
    colour, light = Image.new('RGB', (CELL, CELL)), Image.new('RGB', (CELL, CELL))
    surface = Image.new('RGB', (CELL, CELL), (0, 205, 0))          # G roughness, B metal
    tile = tile_of(c['theme']); metal_body = c['theme'] == 1
    for name, count in (('body', BODY_PLANKS), ('lid', LID_PLANKS)):
        x0, y0, x1, y1 = REGION[name]; w, h = x1 - x0, y1 - y0
        if tile is not None:
            win = int(512 * WINDOW.get(c['theme'], 1)); ox = 0 if name == 'body' else 512 - win
            cut = (ox, ox, ox + win, ox + win) if name == 'body' else (ox, 512 - win, ox + int(win * w / h), 512)
            face, glow = (t.crop(cut).resize((w, h), Image.LANCZOS) for t in tile)
            light.paste(glow, (x0, y0))
        else:
            face = Image.new('RGB', (w, h), col[name])
        grain = 0 if tile is not None else 0.04 if metal_body else 0.09
        colour.paste(planks(face, count, rng, grain, name == 'body'), (x0, y0))
        if metal_body: surface.paste((0, 95, 25), (x0, y0, x1, y1))
        elif tile is not None: surface.paste((0, 165, 0), (x0, y0, x1, y1))
    for name, rough, metal in (('strap', 125, 40), ('latch', 85, 45), ('iron', 115, 70), ('gem', 25, 0)):
        x0, y0, x1, y1 = REGION[name]
        colour.paste(swatch(col[name], rng), (x0, y0)); surface.paste((0, rough, metal), (x0, y0, x1, y1))
    x0, y0, x1, y1 = REGION['iron']
    colour.paste((14, 15, 20), (x1 - 16, y0 + EDGE, x1, y1))
    # A tenth of every colour fed back, as the other toys do: a crate keeps its colour in the shade.
    light = ImageChops.add(light, colour.point(lambda v: int(v * 0.10)))
    if 3 <= c['tier'] < 6: light.paste(scale(col['gem'], 0.75), REGION['gem'])
    if c['tier'] >= 6:                                              # the gold burns, the glass stays black
        for name in ('latch', 'strap'): light.paste(scale(col[name], 0.45), REGION[name])
    if c['theme'] in (9, 12):                                       # cursed and cyber: the metal itself is the light
        light.paste(scale(col['latch'], 0.55), REGION['latch'])
    return colour, light, surface


# ------------------------------------------------------------------ the mesh

def norm(v):
    l = math.sqrt(sum(a * a for a in v)) or 1
    return tuple(a / l for a in v)

class Crate:
    def __init__(self, ident):
        own = ident >= SHARED
        self.cell = (0, 0) if own else (ident % GRID * CELL, ident // GRID * CELL)
        self.sheet = CELL if own else CELL * GRID
        self.p, self.n, self.t, self.i = [], [], [], []

    def uv(self, region, a, b, inset=2.5):
        """`a` across and `b` down a region, both 0 to 1, kept off its border."""
        x0, y0, x1, y1 = REGION[region]
        return ((self.cell[0] + x0 + inset + a * (x1 - x0 - 2 * inset)) / self.sheet,
                (self.cell[1] + y0 + inset + b * (y1 - y0 - 2 * inset)) / self.sheet)

    def metal(self, region, a, b): return self.uv(region, a, b * (EDGE - 8) / 96)
    def edge(self, region): return self.uv(region, 0.4, 0.91)
    def dark(self): return self.uv('iron', 0.89, 0.91)

    def add(self, pos, nor, uv):
        self.p.append(pos); self.n.append(nor); self.t.append(uv)
        return len(self.p) - 1

    def tri(self, a, b, c):
        """Wound so the face looks the way its normals do."""
        pa, pb, pc = self.p[a], self.p[b], self.p[c]
        u = [pb[k] - pa[k] for k in range(3)]; v = [pc[k] - pa[k] for k in range(3)]
        x = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        n = [sum(self.n[q][k] for q in (a, b, c)) for k in range(3)]
        self.i.extend((a, b, c) if sum(x[k] * n[k] for k in range(3)) >= 0 else (a, c, b))

    def quad(self, pts, nor, uvs):
        q = [self.add(p, nor, t) for p, t in zip(pts, uvs)]
        self.tri(q[0], q[1], q[2]); self.tri(q[0], q[2], q[3])

    def block(self, centre, size, region, bevel=0.014, hidden=()):
        """A box with cut edges. The cuts keep the normals of the faces they join, so they read as
        rounded, and take the swatch's bright strip, so every edge carries its highlight."""
        h = [s / 2 for s in size]; b = min(bevel, *(v * 0.8 for v in h))
        face, rim = {}, {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    s = (sx, sy, sz)
                    for ax in range(3):
                        p = tuple(centre[k] + s[k] * (h[k] if k == ax else h[k] - b) for k in range(3))
                        n = tuple(s[k] if k == ax else 0 for k in range(3))
                        u, v = [k for k in range(3) if k != ax]
                        if ax != 1: u, v = (u if u != 1 else v), 1
                        face[s, ax] = self.add(p, n, self.metal(region, (s[u] + 1) / 2, (1 - s[v]) / 2))
                        rim[s, ax] = self.add(p, n, self.edge(region))
        for ax in range(3):
            u, v = [k for k in range(3) if k != ax]
            for side in (-1, 1):
                if (ax, side) in hidden: continue
                def at(a, c):
                    s = [0, 0, 0]; s[ax], s[u], s[v] = side, a, c
                    return face[tuple(s), ax]
                self.tri(at(-1, -1), at(1, -1), at(1, 1)); self.tri(at(-1, -1), at(1, 1), at(-1, 1))
        for ax in range(3):                       # the twelve edges, each running along `ax`
            u, v = [k for k in range(3) if k != ax]
            for a in (-1, 1):
                for c in (-1, 1):
                    if (u, a) in hidden or (v, c) in hidden: continue
                    lo, hi = [0, 0, 0], [0, 0, 0]
                    lo[ax], hi[ax] = -1, 1; lo[u] = hi[u] = a; lo[v] = hi[v] = c
                    q = rim[tuple(lo), u], rim[tuple(hi), u], rim[tuple(hi), v], rim[tuple(lo), v]
                    self.tri(q[0], q[1], q[2]); self.tri(q[0], q[2], q[3])
        for s in {k[0] for k in rim}:
            if any((ax, s[ax]) in hidden for ax in range(3)): continue
            self.tri(rim[s, 0], rim[s, 1], rim[s, 2])

    def rivet(self, at, axis, side, region, r=0.021, rise=0.012):
        """A low dome of six facets: what it needs to be is a point of light."""
        u, v = [k for k in range(3) if k != axis]
        def place(a, c, h):
            p = list(at); p[u] += a; p[v] += c; p[axis] += side * h
            return tuple(p)
        up = [0, 0, 0]; up[axis] = side
        top = self.add(place(0, 0, rise), tuple(up), self.edge(region)); ring = []
        for k in range(6):
            a, c = math.cos(math.pi * k / 3), math.sin(math.pi * k / 3)
            n = [0, 0, 0]; n[u], n[v], n[axis] = a, c, side * 0.5
            ring.append(self.add(place(a * r, c * r, 0), norm(n), self.metal(region, 0.5, 0.5)))
        for k in range(6): self.tri(top, ring[k], ring[(k + 1) % 6])

    def gem(self, at, axis, side, r, rise):
        """A cut stone, flat facets and a table, facing along `axis`."""
        u, v = [k for k in range(3) if k != axis]
        def place(a, rad, h):
            p = list(at); p[u] += rad * math.cos(a); p[v] += rad * math.sin(a); p[axis] += side * h
            return tuple(p)
        angles = [math.pi * (k + 0.5) / 4 for k in range(9)]
        up = [0, 0, 0]; up[axis] = side
        for k in range(8):
            mid = (angles[k] + angles[k + 1]) / 2
            n = [0, 0, 0]; n[u], n[v], n[axis] = math.cos(mid) * rise, math.sin(mid) * rise, side * r * 0.45
            q = [place(angles[k], r, 0), place(angles[k + 1], r, 0), place(angles[k + 1], r * 0.58, rise), place(angles[k], r * 0.58, rise)]
            self.quad(q, norm(n), [self.metal('gem', 0.5, (k * 5 % 8) / 8)] * 4)
            t = [self.add(p, tuple(up), self.edge('gem')) for p in (place(0, 0, rise), q[3], q[2])]
            self.tri(*t)

    def sun(self, at, side, disc=0.105, ring=0.128, long=0.20, short=0.165, proud=0.03):
        """The black sun on a face looking along z: a low dome of black glass, a gold ring round it
        and sixteen rays, each a ridge of two facets."""
        cx, cy, z0 = at
        def place(a, rad, h): return (cx + rad * math.cos(a), cy + rad * math.sin(a), z0 + side * h)
        n = 16
        centre = self.add(place(0, 0, proud * 1.5), (0, 0, side), self.metal('gem', 0.5, 0.2))
        dome = [self.add(place(2 * math.pi * k / n, disc, proud * 0.55), norm((math.cos(2 * math.pi * k / n) * 0.7, math.sin(2 * math.pi * k / n) * 0.7, side)),
                         self.metal('gem', 0.5, 0.8)) for k in range(n)]
        for k in range(n): self.tri(centre, dome[k], dome[(k + 1) % n])
        for k in range(n):
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            self.quad([place(a, disc, proud), place(b, disc, proud), place(b, ring, proud), place(a, ring, proud)], (0, 0, side), [self.metal('latch', 0.5, 0.3)] * 4)
            mid = (a + b) / 2
            self.quad([place(a, ring, proud), place(b, ring, proud), place(b, ring, 0), place(a, ring, 0)],
                      norm((math.cos(mid), math.sin(mid), side * 0.4)), [self.edge('latch')] * 4)
        for k in range(n):
            a = 2 * math.pi * k / n; half = math.pi / n * 0.62
            tip = place(a, long if k % 2 == 0 else short, 0.004); ridge = place(a, ring - 0.004, proud * 0.9)
            for sgn in (-1, 1):
                foot = place(a + sgn * half, ring - 0.004, 0.004)
                nor = norm((-math.sin(a) * sgn * 0.8, math.cos(a) * sgn * 0.8, side))
                t = [self.add(ridge, nor, self.edge('latch')), self.add(foot, nor, self.metal('latch', 0.5, 0.6)), self.add(tip, nor, self.metal('latch', 0.5, 0.1))]
                self.tri(*t)

    def body(self):
        """Four planks a side, cut apart by grooves, mitred at the corners."""
        lo, hi, cut, deep = -0.52, 0.27, 0.016, 0.024
        rows, band = [], (hi - lo) / BODY_PLANKS
        for k in range(BODY_PLANKS):                # from the top down: (y, inset, v)
            y1, y0 = hi - k * band, hi - (k + 1) * band
            if k: rows.append((y1 - cut, 0, (k + cut / band) / BODY_PLANKS))
            else: rows.append((y1, 0, 0))
            if k < BODY_PLANKS - 1: rows += [(y0 + cut, 0, (k + 1 - cut / band) / BODY_PLANKS), (y0, deep, (k + 1) / BODY_PLANKS)]
            else: rows.append((y0, 0, 1))
        for turn in range(4):
            c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][turn]
            def put(a, y, d): return (a * c + d * s, y, -a * s + d * c)
            for (ya, ia, va), (yb, ib, vb) in zip(rows, rows[1:]):
                n = norm((0, ib - ia, ya - yb)); nor = (n[2] * s, n[1], n[2] * c)
                if abs(ib - ia) > 1e-9: nor = norm((nor[0], (1 if ib < ia else -1) * abs(nor[1]), nor[2]))
                wa, wb = 0.5 - ia, 0.5 - ib
                u0, u1 = (0, 1) if turn % 2 == 0 else (1, 0)
                self.quad([put(-wa, ya, wa), put(wa, ya, wa), put(wb, yb, wb), put(-wb, yb, wb)], nor,
                          [self.uv('body', u0, va), self.uv('body', u1, va), self.uv('body', u1, vb), self.uv('body', u0, vb)])
        self.quad([(-0.5, lo, -0.5), (0.5, lo, -0.5), (0.5, lo, 0.5), (-0.5, lo, 0.5)], (0, -1, 0), [self.uv('body', a, b) for a, b in ((0, .8), (1, .8), (1, 1), (0, 1))])

    def lid(self, line, half, floor):
        """Five planks lying across, following `line` (z, y) from back to front, down to `floor`."""
        cut, deep, run = 0.015, 0.018, []
        for k, (p, q) in enumerate(zip(line, line[1:])):
            l = math.hypot(q[0] - p[0], q[1] - p[1]); d = ((q[0] - p[0]) / l, (q[1] - p[1]) / l)
            a, b = (p[0] + d[0] * cut, p[1] + d[1] * cut), (q[0] - d[0] * cut, q[1] - d[1] * cut)
            if k == 0: run += [((p[0], floor), 0.0), ((p[0], p[1] - cut), 0.05)]
            run += [(a, (k + 0.07) / LID_PLANKS), (b, (k + 0.93) / LID_PLANKS)]
            if k < len(line) - 2: run.append(((q[0], q[1] - deep), (k + 1) / LID_PLANKS))
            else: run += [((q[0], q[1] - cut), 0.95), ((q[0], floor), 1.0)]
        for (p, va), (q, vb) in zip(run, run[1:]):
            n = norm((0, q[0] - p[0], p[1] - q[1]))
            self.quad([(-half, p[1], p[0]), (half, p[1], p[0]), (half, q[1], q[0]), (-half, q[1], q[0])], n,
                      [self.uv('lid', 0, va), self.uv('lid', 1, va), self.uv('lid', 1, vb), self.uv('lid', 0, vb)])
            if abs(q[0] - p[0]) < 1e-6: continue
            for side in (-1, 1):                    # the planks' ends
                self.quad([(side * half, floor, p[0]), (side * half, p[1], p[0]), (side * half, q[1], q[0]), (side * half, floor, q[0])], (side, 0, 0),
                          [self.uv('lid', 0.30, va), self.uv('lid', 0, va), self.uv('lid', 0, vb), self.uv('lid', 0.30, vb)])

    def band(self, line, x, width, thick, region, rivets=()):
        """A metal band laid over `line` (z, y), its two long edges cut slanting."""
        normals = []
        for p, q in zip(line, line[1:]):
            l = math.hypot(q[0] - p[0], q[1] - p[1]); normals.append((-(q[1] - p[1]) / l, (q[0] - p[0]) / l))
        out = []
        for k, p in enumerate(line):
            a, b = normals[max(0, k - 1)], normals[min(k, len(normals) - 1)]
            m = (a[0] + b[0], a[1] + b[1]); l = math.hypot(*m); m = (m[0] / l, m[1] / l)
            f = thick / max(0.5, m[0] * a[0] + m[1] * a[1])
            out.append((p[0] + m[0] * f, p[1] + m[1] * f))
        w, b = width / 2, 0.010
        for k, n in enumerate(normals):
            p, q, P, Q = line[k], line[k + 1], out[k], out[k + 1]
            va, vb = k / len(normals), (k + 1) / len(normals)
            self.quad([(x - w + b, P[1], P[0]), (x + w - b, P[1], P[0]), (x + w - b, Q[1], Q[0]), (x - w + b, Q[1], Q[0])], (0, n[1], n[0]),
                      [self.metal(region, 0, va), self.metal(region, 1, va), self.metal(region, 1, vb), self.metal(region, 0, vb)])
            for side in (-1, 1):
                self.quad([(x + side * w, p[1], p[0]), (x + side * (w - b), P[1], P[0]), (x + side * (w - b), Q[1], Q[0]), (x + side * w, q[1], q[0])],
                          norm((side, n[1] * 0.6, n[0] * 0.6)), [self.edge(region)] * 4)
        for z, y in rivets: self.rivet((x, y, z), 1, 1, 'latch')


LID_LINE = [(-0.56, 0.485), (-0.336, 0.503), (-0.112, 0.511), (0.112, 0.511), (0.336, 0.503), (0.56, 0.485)]
BARREL_LINE = [(-0.47, 0.52), (-0.31, 0.595), (-0.11, 0.640), (0.11, 0.640), (0.31, 0.595), (0.47, 0.52)]

def build(c):
    tier, m = c['tier'], Crate(c['id'])
    m.body()
    m.block((0, 0.285, 0), (1.08, 0.05, 1.08), 'iron', 0.008, hidden=((1, 1), (1, -1)))      # the rim hiding the joint
    m.lid(LID_LINE, 0.56, 0.30)
    # The corners. Everybody's are iron; from Rare they run the whole height.
    for sx in (-1, 1):
        for sz in (-1, 1):
            spans = [(-0.525, 0.262)] if tier >= 2 else [(-0.525, -0.345), (0.10, 0.262)]
            for y0, y1 in spans:
                m.block((sx * 0.465, (y0 + y1) / 2, sz * 0.465), (0.125, y1 - y0, 0.125), 'iron', 0.018)
                for y in ((-0.44, -0.13, 0.18) if tier >= 2 else ((y0 + y1) / 2,)):
                    m.rivet((sx * 0.5275, y, sz * 0.47), 0, sx, 'latch'); m.rivet((sx * 0.47, y, sz * 0.5275), 2, sz, 'latch')
            top = 0.555 if tier >= 3 else 0.53
            m.block((sx * 0.52, (0.292 + top) / 2, sz * 0.52), (0.14, top - 0.292, 0.14), 'iron', 0.02)
    # The bands over the lid, down its two faces.
    over = [(-0.56, 0.315)] + LID_LINE + [(0.56, 0.315)]
    for x in (-0.28, 0.28):
        wide = 0.075 if tier == 0 else 0.11
        m.band(over, x, wide, 0.0175, 'iron' if tier == 0 else 'strap', () if tier >= 4 else [(z, y + 0.0165) for z, y in ((-0.44, 0.494), (0.44, 0.494))])
        if tier >= 1:
            for sz in (-1, 1):
                m.block((x, -0.125, sz * 0.508), (0.11, 0.79, 0.036), 'strap', 0.010, hidden=((2, -sz),))
                for y in (-0.42, -0.12, 0.18): m.rivet((x, y, sz * 0.526), 2, sz, 'latch')
    if tier >= 1:                                 # the belt, a little less proud than the straps it passes under
        for side in (-1, 1):
            m.block((0, -0.12, side * 0.505), (1.0, 0.11, 0.028), 'strap', 0.008, hidden=((2, -side),))
            m.block((side * 0.505, -0.12, 0), (0.028, 0.11, 1.0), 'strap', 0.008, hidden=((0, -side),))
    # The latch.
    if tier >= 3:
        m.block((0, 0.17, 0.552), (0.26, 0.26, 0.06), 'latch', 0.016, hidden=((2, -1),))
        m.gem((0, 0.17, 0.5825), 2, 1, 0.085, 0.022)
        for sz in (-1, 1): m.block((0, 0.5225, sz * 0.53), (1.14, 0.075, 0.08), 'latch', 0.016)
        for sx in (-1, 1): m.block((sx * 0.53, 0.5225, 0), (0.08, 0.075, 0.98), 'latch', 0.016)
    else:
        m.block((0, 0.18, 0.552), (0.20, 0.24, 0.06), 'latch', 0.018, hidden=((2, -1),))
        z, hole = 0.586, [(math.cos(math.pi * k / 4) * 0.028, 0.205 + math.sin(math.pi * k / 4) * 0.028) for k in range(8)]
        q = [m.add((x, y, z), (0, 0, 1), m.dark()) for x, y in hole]
        for k in range(1, 7): m.tri(q[0], q[k], q[k + 1])
        m.quad([(-0.012, 0.20, z), (0.012, 0.20, z), (0.02, 0.125, z), (-0.02, 0.125, z)], (0, 0, 1), [m.dark()] * 4)
    if tier >= 4:
        m.lid(BARREL_LINE, 0.47, 0.48)
        for x in (-0.28, 0.28): m.band(BARREL_LINE, x, 0.10, 0.0175, 'latch')
        for sx in (-1, 1):                        # a handle on each side: two mounts and a bar
            for z in (-0.15, 0.15): m.block((sx * 0.54, 0.05, z), (0.06, 0.09, 0.07), 'iron', 0.012)
            m.block((sx * 0.568, 0.035, 0), (0.044, 0.05, 0.34), 'latch', 0.014)
    if tier >= 5:
        for px, pz in ((-0.5, -0.5), (0.5, -0.5), (-0.5, 0.5), (0.5, 0.5), (0, -0.53), (0, 0.53), (-0.53, 0), (0.53, 0)):
            m.block((px, 0.61, pz), (0.12, 0.18, 0.12), 'latch', 0.020)
        m.block((0, 0.672, 0), (0.24, 0.036, 0.24), 'latch', 0.012)
        m.gem((0, 0.69, 0), 1, 1, 0.10, 0.06)
    if tier >= 6:
        for side in (-1, 1): m.sun((0, -0.165, side * 0.519), side)
    return m

def write(path, m, wrap=33071, pictures=None):
    """X is flipped here, and only here: glTF is right-handed, the engine left-handed.
    `wrap` is the picture's behaviour past its borders: 33071 stops, 10497 repeats.
    `pictures` names the three pictures of a crate that is not on the shared sheet."""
    pos = [(-x, y, z) for x, y, z in m.p]; nor = [(-x, y, z) for x, y, z in (norm(n) for n in m.n)]
    idx = [m.i[k + j] for k in range(0, len(m.i), 3) for j in (0, 2, 1)]
    parts = [b''.join(struct.pack('<3f', *v) for v in pos), b''.join(struct.pack('<3f', *v) for v in nor),
             b''.join(struct.pack('<2f', *v) for v in m.t), b''.join(struct.pack('<H', v) for v in idx)]
    views, blob = [], b''
    for k, data in enumerate(parts):
        blob += b'\0' * (-len(blob) % 4)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': 34963 if k == 3 else 34962}); blob += data
    blob += b'\0' * (-len(blob) % 4)
    doc = {
        'asset': {'version': '2.0', 'generator': 'build-crates.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': 'crate'}],
        'meshes': [{'name': 'crate', 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'name': 'crate', 'emissiveFactor': [1, 1, 1], 'emissiveTexture': {'index': 2},
                       'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 1}, 'metallicFactor': 1, 'roughnessFactor': 1}}],
        'textures': [{'source': k, 'sampler': 0} for k in range(3)],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': wrap, 'wrapT': wrap}],
        'images': [{'uri': name} for name in (pictures or PICTURES)],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3', 'min': [min(v[k] for v in pos) for k in range(3)], 'max': [max(v[k] for v in pos) for k in range(3)]},
            {'bufferView': 1, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5126, 'count': len(pos), 'type': 'VEC2'},
            {'bufferView': 3, 'componentType': 5123, 'count': len(idx), 'type': 'SCALAR'}],
        'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]
    }
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    return 28 + len(j) + len(blob)

PICTURES = ('crate-atlas.png', 'crate-shine.png', 'crate-glow.png')
def own_pictures(ident): return tuple(name.replace('crate-', f'crate-{ident}-') for name in PICTURES)

def save(out, names, atlas, shine, glow):
    # The light and the polish need less detail than the colour: a half and a quarter of its side.
    side = atlas.width
    for name, im in zip(names, (atlas, shine.resize((side // 4, side // 4), Image.BOX), glow.resize((side // 2, side // 2), Image.BOX))):
        im.save(os.path.join(out, name), optimize=True)
        print(f'{name}  {im.width}x{im.height}  {os.path.getsize(os.path.join(out, name)) / 1024:.0f} KB')

def main(out=OUT):
    side = CELL * GRID
    atlas, glow, shine = (Image.new('RGB', (side, side)) for _ in range(3))
    for c in CRATES:
        colour, light, surface = cell_of(c)
        if c['id'] >= SHARED: save(out, own_pictures(c['id']), colour, surface, light); continue
        at = (c['id'] % GRID * CELL, c['id'] // GRID * CELL)
        for sheet, picture in zip((atlas, glow, shine), (colour, light, surface)): sheet.paste(picture, at)
    save(out, PICTURES, atlas, shine, glow)
    for c in CRATES:
        m = build(c)
        size = write(os.path.join(out, f"crate-{c['id']}.glb"), m, pictures=own_pictures(c['id']) if c['id'] >= SHARED else None)
        top = max(p[1] for p in m.p); wide = max(abs(p[0]) for p in m.p); deep = max(abs(p[2]) for p in m.p)
        # The table the client reads must say what was built, or the belt's labels sit in the crown.
        assert abs(top - TOP[c['tier']]) < 0.006, (c['id'], top, TOP[c['tier']])
        assert wide < 0.595 and deep < 0.61, (c['id'], wide, deep)
        print(f"crate-{c['id']}.glb  {size / 1024:.0f} KB  {len(m.i) // 3} triangles  top {top:.3f}  x {wide:.3f}  z {deep:.3f}")

if __name__ == '__main__':
    main(*sys.argv[1:2])
