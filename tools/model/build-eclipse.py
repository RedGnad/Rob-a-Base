"""The Eclipse piece, the rung above the Secret: a black sun.

A ball in a ring of fire, and a corona of sixteen rays, eight long and eight short. The whole
stands upright where the Secret's ring lies flat: a mutation dresses the whole piece, so a Gold
Secret and a Gold Eclipse are told apart by their outline alone (founder, 23 Dec 2026, on the
mock-up of both side by side). Authored in the piece's unit space like the Secret, centred on the
origin, the rays' tips at half a unit.

Two files:
  - item-7.glb, awake: the corona is its own node, turns on itself like a wheel and goes round
    the ball, with the Secret's clip mechanism. `build-item-variants.py` bakes its fourteen mutations.
  - item-7-asleep.glb, what an Eclipse is outside a super base: turned to stone, the rays drawn
    in to stubs, no light, no clip, set down on its pad. One file whatever the mutation. The
    stone is painted, mottled and cracked, where the first draft was one flat grey that "would
    look in game like a texture bug" (founder, 23 Dec 2026, who then asked for stone and nothing
    more: « juste le mettre en pierre est suffisant »).

Usage: python3 tools/model/build-eclipse.py  ->  assets/toy/item-7.glb, item-7-asleep.glb
"""
import importlib.util, math, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../assets/toy'))
def load(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), os.path.join(HERE, name + '.py'))
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod
aplatir = load('aplatir-glb'); secret = load('build-secret'); variants = load('build-item-variants')
Mesh = secret.Mesh

BALL = 0.28
RING_IN, RING_OUT, RING_DEEP = 0.292, 0.345, 0.06
RAY_FROM = 0.335
RAYS = 16
LONG, SHORT = (0.165, 0.052), (0.09, 0.036)     # (length, half width at the foot)
STUB = (0.03, 0.036)
RAY_DEEP = 0.024                                # half depth at the foot, out of the corona's plane

# The asleep file's stone: its two greys and its cracks, in the picture's own 0 to 255.
STONE, STONE_DEEP, STONE_CRACK = (150, 152, 158), (104, 106, 114), (52, 54, 62)


def upright(m):
    """A mesh built lying in the XZ plane, stood up in the XY plane (a quarter turn about X)."""
    m.pos = [(x, -z, y) for x, y, z in m.pos]
    m.nor = [(x, -z, y) for x, y, z in m.nor]


def rays(m, sizes):
    """Four-sided spikes in the XY plane, one island a face so the bake paints each."""
    for k in range(RAYS):
        length, half = sizes[k % 2]
        a = 2 * math.pi * k / RAYS
        out, side = (math.cos(a), math.sin(a), 0.0), (-math.sin(a), math.cos(a), 0.0)
        foot = [c * RAY_FROM for c in out]
        tip = tuple(foot[i] + out[i] * length for i in range(3))
        ring = [tuple(foot[i] + side[i] * half for i in range(3)), (foot[0], foot[1], RAY_DEEP),
                tuple(foot[i] - side[i] * half for i in range(3)), (foot[0], foot[1], -RAY_DEEP)]
        for j in range(4):
            p, q = ring[j], ring[(j + 1) % 4]
            u = [q[i] - p[i] for i in range(3)]; v = [tip[i] - p[i] for i in range(3)]
            n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
            mid = [(p[i] + q[i] + tip[i]) / 3 - foot[i] for i in range(3)]
            if sum(n[i] * mid[i] for i in range(3)) < 0: n = [-c for c in n]
            l = math.sqrt(sum(c * c for c in n)) or 1; n = tuple(c / l for c in n)
            w = math.sqrt(sum(c * c for c in u))
            m.tri(m.vertex(p, n, (0.0, 0.0)), m.vertex(q, n, (w, 0.0)), m.vertex(tip, n, (w / 2, length)))


def corona(sizes):
    m = Mesh()
    secret.ring(m, RING_IN, RING_OUT, RING_DEEP)
    upright(m)
    rays(m, sizes)
    return m


def write(name, sizes, rest=False):
    ball = Mesh(); secret.sphere(ball, BALL)
    crown = corona(sizes)
    if rest:    # set down: its lowest point on the unit cube's floor, where the pad's top is
        low = min(p[1] for p in crown.pos)
        for m in (ball, crown): m.pos = [(x, y - low - 0.5, z) for x, y, z in m.pos]
    prim = lambda m: {'pos': m.pos, 'nor': m.nor, 'uv': m.uv, 'uv_atlas': m.uv, 'idx': m.idx}
    atlas = Image.new('RGBA', (4, 4), (255, 255, 255, 255))
    path = os.path.join(OUT, name)
    # The corona first: `animate` turns the first primitive about the second.
    aplatir.ecrire_glb(path, [(False, [prim(crown)]), (False, [prim(ball)])], atlas)
    secret.orient(path)
    return path, (len(ball.idx) + len(crown.idx)) // 3


def stone(pm):
    """Grey rock: two tones in blotches, a fine grain, and a net of thin dark cracks."""
    edge = variants.voronoi_edge(pm, 71, pm.size / 4.0)
    def f(i, p):
        blot = variants.noise3(p, pm.size / 5, 72)
        grain = variants.mottle(p, pm.size, 73)
        rock = [(a + (b - a) * blot) * grain for a, b in zip(STONE_DEEP, STONE)]
        k = variants.clamp((0.035 - edge[i]) / 0.035)
        return tuple(int(max(0, min(255, c + (t - c) * k))) for c, t in zip(rock, STONE_CRACK))
    return variants.png(pm, f)


def main():
    path, tris = write('item-7.glb', (LONG, SHORT))
    # Two rotations (founder, 24 Dec 2026: « son anneau pourrait rotater sur lui meme et aussi
    # autour de la boule ? », then of the lean first built: « je veux une rotation pas un
    # balancement »). The corona turns on itself, a turn in nine seconds about its own axis, and
    # goes round the ball, a turn in twelve about the level axis that lies in its plane; the
    # piece's own spin (the client's, 4.8 seconds a turn, 4 when mutated) is about the vertical,
    # the third. Thirty-six seconds hold four turns of one and three of the other, so the clip
    # closes on itself.
    secret.animate(path, period=36.0, axis=(0.0, 0.0, 1.0), names=('ball', 'corona'), turns=4, tumble=((1.0, 0.0, 0.0), 3))
    print(f'item-7.glb  {os.path.getsize(path) / 1024:.1f} Ko  {tris} triangles')

    path, tris = write('item-7-asleep.glb', (STUB, STUB), rest=True)
    # Painted where the stone is, not along the unwrap, as the mutations are: no seam shows.
    js, chunk = variants.repack_uvs(*variants.read_glb(path))
    pm = variants.PositionMap(js, chunk)
    for k in ('textures', 'images', 'samplers', 'extensionsUsed'): js.pop(k, None)
    idx, chunk = variants.embed_texture(js, chunk, stone(pm))
    js['materials'] = [{'name': 'eclipse-asleep', 'doubleSided': False,
                        'pbrMetallicRoughness': {'baseColorTexture': {'index': idx}, 'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.9}}
                       for _ in js['materials']]
    variants.write_glb(path, js, chunk)
    print(f'item-7-asleep.glb  {os.path.getsize(path) / 1024:.1f} Ko  {tris} triangles')


if __name__ == '__main__':
    main()
