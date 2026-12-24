#!/usr/bin/env python3
"""Stacks the storey models into blocks of 2, 4 and 8 storeys for the bases drawn far away.

Why: a far base drew four models per storey (shell, glass, accent, climb), so a twelve storey
tower cost 47 draw calls for its structure alone, and the street's draw budget was spent on a
dozen bases (18 Dec 2026: 12 of 188 on the street). The client cannot batch scene models: only
meshes joined in the file draw as one (Decentraland's optimize-scene guide, "Repeated Models").
A block is that join, done here: one material, K storeys in one mesh.

What a far base wears is lighter too. The phone warns at a million triangles for the whole scene
and a storey is 2,912 since the detail pass of 17 Dec. The accent and the climb are stacked from
their far variant (`build-storey.js --far`): the same boxes at the same size under the same
pictures, without the cut edges, the treads and the posts, which are 1 to 5 cm deep. A storey
is then 1,082 triangles. Shell and glass are stacked as they are. The far
accent and climb also exist alone (`-x1`), for the storey a height leaves outside its blocks.

What keeps the weight down: a block's bytes are split into buffers shared between colours.
Positions, normals and indices are one file for every model that has the same shape; the UVs
are one file per UV layout; the images are one file per picture. A colour variant is then a
small .gltf that names them, so a phone downloads a shape once however many colours wear it.

Reads assets/Models/{storey-*,glass*}.glb, builds the far accents and climbs in a temporary
folder, writes assets/Models/far/. Run it after tools/model/build-storey.js.

    python3 tools/model/build-far-blocks.py
"""
import glob
import hashlib
import json
import math
import os
import re
import struct
import subprocess
import sys
import tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SRC = os.path.join(ROOT, 'assets', 'Models')
OUT = os.path.join(SRC, 'far')
SIZES = (2, 4, 8)


def constant(name):
    """A numeric constant read from the game's own source, so the tool cannot drift from it."""
    text = open(os.path.join(ROOT, 'src', 'shared', 'schemas.ts')).read()
    m = re.search(r'export const %s = ([0-9.]+)\s*$' % name, text, re.M)
    assert m, name
    return float(m.group(1))


FLOOR_HEIGHT = constant('FLOOR_HEIGHT')
BASE_SIDE = constant('BASE_SIDE')
STAIRWELL_WIDTH = constant('STAIRWELL_WIDTH')
RAMP_ANGLE = constant('RAMP_ANGLE')


def read_glb(path):
    data = open(path, 'rb').read()
    assert data[:4] == b'glTF', path
    json_len = struct.unpack('<I', data[12:16])[0]
    js = json.loads(data[20:20 + json_len])
    off = 20 + json_len
    bin_len = struct.unpack('<I', data[off:off + 4])[0]
    assert data[off + 4:off + 8] == b'BIN\x00', path
    return js, data[off + 8:off + 8 + bin_len]


def view(js, binb, index):
    v = js['bufferViews'][index]
    start = v.get('byteOffset', 0)
    return binb[start:start + v['byteLength']]


def load(name, folder=SRC):
    """One storey model: its four attribute arrays, its material and its images."""
    js, binb = read_glb(os.path.join(folder, name))
    assert len(js['meshes']) == 1 and len(js['meshes'][0]['primitives']) == 1, name
    assert all('matrix' not in n and 'rotation' not in n and 'translation' not in n and 'scale' not in n for n in js['nodes']), name
    prim = js['meshes'][0]['primitives'][0]
    acc = js['accessors']

    def floats(a):
        raw = view(js, binb, acc[a]['bufferView'])
        return list(struct.unpack('<%df' % (len(raw) // 4), raw))

    raw_idx = view(js, binb, acc[prim['indices']]['bufferView'])
    assert acc[prim['indices']]['componentType'] == 5123, name
    return {
        'pos': floats(prim['attributes']['POSITION']),
        'nor': floats(prim['attributes']['NORMAL']),
        'uv': floats(prim['attributes']['TEXCOORD_0']),
        'idx': list(struct.unpack('<%dH' % (len(raw_idx) // 2), raw_idx)),
        'material': js['materials'][0],
        'textures': js['textures'],
        'samplers': js['samplers'],
        'images': [view(js, binb, im['bufferView']) for im in js['images']],
    }


def placed(model, x, y, z, angle_x=0.0):
    """The model as the scene places it, in the file's own axes.

    The storey builder writes X mirrored (glTF is right-handed, the engine left-handed), so a
    move of +x in the scene is -x here. A turn about X is the same turn on both sides of that
    mirror, which is why the ramp's slope needs no correction.
    """
    c, s = math.cos(math.radians(angle_x)), math.sin(math.radians(angle_x))
    pos, nor = [], []
    for i in range(0, len(model['pos']), 3):
        px, py, pz = model['pos'][i:i + 3]
        nx, ny, nz = model['nor'][i:i + 3]
        pos += [px - x, py * c - pz * s + y, py * s + pz * c + z]
        nor += [nx, ny * c - nz * s, ny * s + nz * c]
    return pos, nor


def stack(storeys):
    """Joins placed storeys into one mesh: [(model, pos, nor)] from the bottom up."""
    pos, nor, uv, idx = [], [], [], []
    for model, p, n in storeys:
        base = len(pos) // 3
        pos += p
        nor += n
        uv += model['uv']
        idx += [i + base for i in model['idx']]
    assert len(pos) // 3 <= 65535, 'a block must stay within 16-bit indices'
    return pos, nor, uv, idx


written = {}


def put(name, data):
    """Writes a file once; a second writer must bring the same bytes."""
    if name in written:
        assert written[name] == hashlib.md5(data).hexdigest(), name
        return
    written[name] = hashlib.md5(data).hexdigest()
    with open(os.path.join(OUT, name), 'wb') as h:
        h.write(data)


def write_block(name, top, pos, nor, uv, idx):
    """One .gltf naming a shape buffer, a UV buffer and the images, all shared by content."""
    shape = struct.pack('<%df' % len(pos), *pos) + struct.pack('<%df' % len(nor), *nor) + struct.pack('<%dH' % len(idx), *idx)
    shape += b'\x00' * ((4 - len(shape) % 4) % 4)
    uvs = struct.pack('<%df' % len(uv), *uv)
    shape_name = 'shape-%s.bin' % hashlib.md5(shape).hexdigest()[:10]
    uv_name = 'uv-%s.bin' % hashlib.md5(uvs).hexdigest()[:10]
    put(shape_name, shape)
    put(uv_name, uvs)
    images = []
    for png in top['images']:
        image_name = 'tex-%s.png' % hashlib.md5(png).hexdigest()[:10]
        put(image_name, png)
        images.append({'uri': image_name})
    count = len(pos) // 3
    lo = [min(pos[k::3]) for k in range(3)]
    hi = [max(pos[k::3]) for k in range(3)]
    js = {
        'asset': {'version': '2.0', 'generator': 'base-war far block builder'},
        'scene': 0, 'scenes': [{'name': 'Scene', 'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': name}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'images': images, 'samplers': top['samplers'], 'textures': top['textures'], 'materials': [top['material']],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': count, 'type': 'VEC3', 'min': lo, 'max': hi},
            {'bufferView': 1, 'componentType': 5126, 'count': count, 'type': 'VEC3'},
            {'bufferView': 3, 'componentType': 5126, 'count': count, 'type': 'VEC2'},
            {'bufferView': 2, 'componentType': 5123, 'count': len(idx), 'type': 'SCALAR'},
        ],
        'bufferViews': [
            {'buffer': 0, 'byteOffset': 0, 'byteLength': len(pos) * 4, 'target': 34962},
            {'buffer': 0, 'byteOffset': len(pos) * 4, 'byteLength': len(nor) * 4, 'target': 34962},
            {'buffer': 0, 'byteOffset': len(pos) * 4 + len(nor) * 4, 'byteLength': len(idx) * 2, 'target': 34963},
            {'buffer': 1, 'byteOffset': 0, 'byteLength': len(uvs), 'target': 34962},
        ],
        'buffers': [{'uri': shape_name, 'byteLength': len(shape)}, {'uri': uv_name, 'byteLength': len(uvs)}],
    }
    put(name + '.gltf', json.dumps(js, separators=(',', ':')).encode())


def main():
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*')):
        os.remove(old)

    ground, upper = load('storey-ground.glb'), load('storey-upper.glb')
    # One mesh means one material: the two shells must already share theirs.
    assert ground['material'] == upper['material'] and ground['images'] == upper['images'], 'the two shells no longer share a material'
    # Where the scene puts a ramp inside its storey (`rampPosition` and `buildFloor`).
    ramp = (BASE_SIDE / 2 - STAIRWELL_WIDTH / 2, FLOOR_HEIGHT / 2, 0.0)

    names = sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(SRC, '*.glb')))
    stacked = [n for n in names if re.match(r'(glass(-skin-\d+|-super)?|accent-(skin-\d+(-super)?|\d+|super))$', n)]
    climbs = [n for n in names if re.match(r'climb-(skin-\d+(-super)?|\d+|super)$', n)]
    with tempfile.TemporaryDirectory() as lite:
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'model', 'build-storey.js'), '--far', lite], check=True, stdout=subprocess.DEVNULL)
        assert sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(lite, '*.glb'))) == sorted(n for n in stacked + climbs if not n.startswith('glass')), 'the far build and assets/Models name different colours'
        for k in SIZES:
            for first, label in ((ground, 'storey-ground'), (upper, 'storey-upper')):
                parts = [(m, *placed(m, 0, i * FLOOR_HEIGHT, 0)) for i, m in enumerate([first] + [upper] * (k - 1))]
                write_block('%s-x%d' % (label, k), first, *stack(parts))
            for n in stacked:
                if n.startswith('glass'):
                    m = load(n + '.glb')
                    write_block('%s-x%d' % (n, k), m, *stack([(m, *placed(m, 0, i * FLOOR_HEIGHT, 0)) for i in range(k)]))
        for k in (1,) + SIZES:
            for n in stacked:
                if not n.startswith('glass'):
                    m = load(n + '.glb', lite)
                    write_block('%s-x%d' % (n, k), m, *stack([(m, *placed(m, 0, i * FLOOR_HEIGHT, 0)) for i in range(k)]))
            for n in climbs:
                m = load(n + '.glb', lite)
                write_block('%s-x%d' % (n, k), m, *stack([(m, *placed(m, ramp[0], i * FLOOR_HEIGHT + ramp[1], ramp[2], -RAMP_ANGLE)) for i in range(k)]))

    kinds = {}
    for name in written:
        kind = 'models (.gltf)' if name.endswith('.gltf') else 'shapes' if name.startswith('shape-') else 'UV layouts' if name.startswith('uv-') else 'images'
        size = os.path.getsize(os.path.join(OUT, name))
        n, total = kinds.get(kind, (0, 0))
        kinds[kind] = (n + 1, total + size)
    for kind, (n, total) in sorted(kinds.items()):
        print('%-16s %4d files %8.1f kB' % (kind, n, total / 1024))
    print('%-16s %4d files %8.1f kB' % ('total', sum(n for n, _ in kinds.values()), sum(t for _, t in kinds.values()) / 1024))


if __name__ == '__main__':
    sys.exit(main())
