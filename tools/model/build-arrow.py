#!/usr/bin/env python3
"""
The flat white arrow that points the way over the player's head (founder, 1 Dec 2026).

It was two primitives, a cone on a square bar. The founder asked for a flatter, rectangular shape
with no round edge: from behind the cone was a disc. The SDK's primitives hold no triangular
prism, so the arrow is a file: one outline of seven points, extruded, every edge sharp.

It lies in the XZ plane and points to +Z, as the two primitives did together (tail at -0.64, point
at 0.53), so `client/guidage.ts` keeps its position and its rotation unchanged. White and
matte, with a light glow of its own (founder, 1 Dec 2026): enough for the faces in shadow to stay
white against the sky, not enough to light up.
Writes assets/Models/head-arrow.glb.
"""
import json, os, struct

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'Models', 'head-arrow.glb')
TAIL, NECK, POINT = -0.64, 0.05, 0.53
SHAFT, HEAD, THICK = 0.26, 0.72, 0.14
GLOW = 0.25
OUT_GROUND = os.path.join(ROOT, 'assets', 'Models', 'ground-arrow.glb')
# The rim: how far it stands out of the arrow, and how far under the white face its top sits.
RIM, RIM_DROP = 0.09, 0.015
# The lettering's navy (tools/ui/build-font-atlas.py, 0x16294a), in the linear values glTF takes.
NAVY_LINEAR = [((c / 255 + 0.055) / 1.055) ** 2.4 for c in (0x16, 0x29, 0x4a)]



def build():
    """Flat shading: no vertex is shared between two faces."""
    pos, nor, idx = [], [], []

    def face(points, n):
        base = len(pos)
        pos.extend(points)
        nor.extend([n] * len(points))
        for i in range(1, len(points) - 1):
            a, b, c = points[0], points[i], points[i + 1]
            u = [b[k] - a[k] for k in range(3)]
            v = [c[k] - a[k] for k in range(3)]
            cross = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            facing = sum(cross[k] * n[k] for k in range(3)) > 0
            idx.extend((base, base + i, base + i + 1) if facing else (base, base + i + 1, base + i))

    s, h, y = SHAFT / 2, HEAD / 2, THICK / 2
    shaft = [(-s, TAIL), (s, TAIL), (s, NECK), (-s, NECK)]
    head = [(-h, NECK), (h, NECK), (0, POINT)]
    for side in (1, -1):
        for part in (shaft, head):
            face([(x, side * y, z) for x, z in part], (0.0, float(side), 0.0))
    outline = [(-s, TAIL), (s, TAIL), (s, NECK), (h, NECK), (0, POINT), (-h, NECK), (-s, NECK)]
    for i, a in enumerate(outline):
        b = outline[(i + 1) % len(outline)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = (dx * dx + dz * dz) ** 0.5
        face([(a[0], y, a[1]), (b[0], y, b[1]), (b[0], -y, b[1]), (a[0], -y, a[1])], (dz / length, 0.0, -dx / length))
    return pos, nor, idx


def grow(outline, d):
    """The outline pushed outwards by d on every edge, corners kept sharp."""
    n, lines, out = len(outline), [], []
    for i in range(n):
        a, b = outline[i], outline[(i + 1) % n]
        ex, ez = b[0] - a[0], b[1] - a[1]
        length = (ex * ex + ez * ez) ** 0.5
        lines.append(((a[0] + ez / length * d, a[1] - ex / length * d), (ex, ez)))
    for i in range(n):
        (p, r), (q, t) = lines[i - 1], lines[i]
        k = ((q[0] - p[0]) * t[1] - (q[1] - p[1]) * t[0]) / (r[0] * t[1] - r[1] * t[0])
        out.append((p[0] + r[0] * k, p[1] + r[1] * k))
    return out


def build_rim():
    """A slab a little wider than the arrow and a hair lower: its rim shows all round the white face."""
    pos, nor, idx = [], [], []

    def face(points, n):
        base = len(pos)
        pos.extend(points)
        nor.extend([n] * len(points))
        for i in range(1, len(points) - 1):
            a, b, c = points[0], points[i], points[i + 1]
            u = [b[k] - a[k] for k in range(3)]
            v = [c[k] - a[k] for k in range(3)]
            cross = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            facing = sum(cross[k] * n[k] for k in range(3)) > 0
            idx.extend((base, base + i, base + i + 1) if facing else (base, base + i + 1, base + i))

    s, h = SHAFT / 2, HEAD / 2
    big = grow([(-s, TAIL), (s, TAIL), (s, NECK), (h, NECK), (0, POINT), (-h, NECK), (-s, NECK)], RIM)
    top, bottom = THICK / 2 - RIM_DROP, -THICK / 2
    # The neck's two edges stay on one line when pushed out, so the slab is still a bar and a triangle.
    for y, n in ((top, (0.0, 1.0, 0.0)), (bottom, (0.0, -1.0, 0.0))):
        face([(big[i][0], y, big[i][1]) for i in (0, 1, 2, 6)], n)
        face([(big[i][0], y, big[i][1]) for i in (5, 3, 4)], n)
    for i, a in enumerate(big):
        b = big[(i + 1) % len(big)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = (dx * dx + dz * dz) ** 0.5
        face([(a[0], top, a[1]), (b[0], top, b[1]), (b[0], bottom, b[1]), (a[0], bottom, a[1])], (dz / length, 0.0, -dx / length))
    return pos, nor, idx


def write_ground():
    """
    The arrow laid on the ground for the phone (founder, 23 Dec 2026): white on the snow, and on the
    pale red of a refused square at 1.9 to 1, it had no edge. The lettering's navy holds it on both.
    One file, two primitives, two materials.
    """
    prims = [build(), build_rim()]
    chunks, views, accessors, primitives = [], [], [], []
    offset = 0
    for m, (pos, nor, idx) in enumerate(prims):
        for data, target in ((b''.join(struct.pack('<3f', *p) for p in pos), 34962),
                             (b''.join(struct.pack('<3f', *n) for n in nor), 34962),
                             (b''.join(struct.pack('<H', i) for i in idx) + b'\0' * ((4 - len(idx) * 2 % 4) % 4), 34963)):
            views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(data), 'target': target})
            chunks.append(data)
            offset += len(data)
        a = len(accessors)
        accessors.extend([
            {'bufferView': a, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
             'min': [min(p[k] for p in pos) for k in range(3)], 'max': [max(p[k] for p in pos) for k in range(3)]},
            {'bufferView': a + 1, 'componentType': 5126, 'count': len(nor), 'type': 'VEC3'},
            {'bufferView': a + 2, 'componentType': 5123, 'count': len(idx), 'type': 'SCALAR'}])
        primitives.append({'attributes': {'POSITION': a, 'NORMAL': a + 1}, 'indices': a + 2, 'material': m})
    blob = b''.join(chunks)
    doc = {
        'asset': {'version': '2.0', 'generator': 'build-arrow.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'ground-arrow'}],
        'meshes': [{'primitives': primitives}],
        'materials': [
            {'name': 'arrow', 'emissiveFactor': [GLOW, GLOW, GLOW],
             'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.55}},
            {'name': 'rim', 'pbrMetallicRoughness': {'baseColorFactor': NAVY_LINEAR + [1], 'metallicFactor': 0, 'roughnessFactor': 0.8}}],
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]
    }
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * ((4 - len(j) % 4) % 4)
    with open(OUT_GROUND, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    print(f'ground-arrow.glb {os.path.getsize(OUT_GROUND) / 1024:.1f} KB, {sum(len(p[2]) for p in prims) // 3} triangles')


def main():
    write_ground()
    pos, nor, idx = build()
    parts = [b''.join(struct.pack('<3f', *p) for p in pos), b''.join(struct.pack('<3f', *n) for n in nor),
             b''.join(struct.pack('<H', i) for i in idx)]
    views, offset = [], 0
    for data, target in zip(parts, (34962, 34962, 34963)):
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(data), 'target': target})
        offset += len(data)
    blob = b''.join(parts)
    blob += b'\0' * ((4 - len(blob) % 4) % 4)
    doc = {
        'asset': {'version': '2.0', 'generator': 'build-arrow.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'arrow'}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1}, 'indices': 2, 'material': 0}]}],
        'materials': [{'name': 'arrow', 'emissiveFactor': [GLOW, GLOW, GLOW],
                       'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.55}}],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
             'min': [min(p[k] for p in pos) for k in range(3)], 'max': [max(p[k] for p in pos) for k in range(3)]},
            {'bufferView': 1, 'componentType': 5126, 'count': len(nor), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5123, 'count': len(idx), 'type': 'SCALAR'}],
        'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]
    }
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * ((4 - len(j) % 4) % 4)
    with open(OUT, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    print(f'head-arrow.glb {os.path.getsize(OUT) / 1024:.1f} KB, {len(idx) // 3} triangles')


if __name__ == '__main__':
    main()
