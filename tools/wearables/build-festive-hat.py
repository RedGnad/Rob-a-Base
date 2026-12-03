"""
The festive hat (founder, 2 Dec 2026: « pour le wearable go, tu peux le construire avec blender »):
the red hat the festive raid boss wears, for a player, as a scene wearable. It is a file of the
scene, worn through an AvatarShape written on the player's entity: nothing is published and nothing
is paid (docs.decentraland.org, creator/scenes-sdk7/interactivity/avatars/scene-wearables, read
2 Dec 2026; the same road our Alpha-01 scene takes for its suits).

How it is made:
- modelled here in Blender: a fur band round the head, tilted back, a felt cone that falls over to
  one side, a pompom at its tip;
- rigid: every vertex follows the head bone alone, so it rides every walk and emote with nothing to
  animate (the wearables skill: a rigid part is weighted wholly to one bone);
- written by this script as a GLB on the avatar's own skeleton, taken as it is from
  tools/wearables/source/avatar-skeleton.json: the 62 bones and their bind matrices in the order
  the Explorer expects, read out of an Alpha-01 suit that was exported from the official
  AvatarShape_B.blend (Decentraland Tools add-on). Blender's own exporter lists the bones in
  another order, and a head piece then follows an arm (Alpha-01, tools/wearables/official_joints.py);
- two flat materials and no texture, as the avatar's toon shading wants. Neither name holds "hair"
  or "skin", which the Explorer would tint with the player's own.
The file's name ends in _hat.glb: that ending is what makes it a hat. One file serves both body
shapes, the head bone being the same.

A scene's hat hides no hair (same page), so the band is wide and the cone roomy.

A second file, assets/Models/festive-hat.glb, is the same hat with no skeleton, written in the head
bone's own space: the phone client wears no scene wearable (client/festive-hat.ts), so there the
scene hangs this one on the head anchor, which is that bone (decentraland/godot-explorer,
avatars/avatar/anchors.rs, read 3 Dec 2026). The bone's bind matrix is a plain move, so the hat's
points are only lowered by the bone's height.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
        --python tools/wearables/build-festive-hat.py -- [preview.png]
"""
import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'wearables', 'festive-hat', 'festive_hat.glb')
PLAIN = os.path.join(ROOT, 'assets', 'Models', 'festive-hat.glb')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[0] if ARGS else None

# Avatar space, metres: X to the avatar's left, Y up, Z to its front. The head bone's own place is
# read from its bind matrix; the head it carries was measured in the game, on screenshots.
SKELETON = json.load(open(os.path.join(HERE, 'source', 'avatar-skeleton.json')))
HEAD_JOINT = [SKELETON['nodes'][j]['name'] for j in SKELETON['joints']].index('Avatar_Head')
HEAD_BONE = Vector((0.0, -SKELETON['inverseBindMatrices'][HEAD_JOINT][13] / 100.0, 0.0))
HEAD_CENTRE = HEAD_BONE + Vector((0.0, 0.050, 0.030))
HEAD_RADIUS = 0.150
# The band's plane: how far above the head's centre it cuts, and how far it leans back.
BAND_UP, BAND_LEAN = 0.075, math.radians(12)
BAND_TUBE, BAND_CLEAR = 0.034, 0.012
# The cone's spine from the band's centre: (along the band's axis, to the side, radius).
SPINE = [(0.000, 0.000, 1.00), (0.085, 0.000, 0.90), (0.165, 0.030, 0.72), (0.225, 0.090, 0.52),
         (0.245, 0.160, 0.36), (0.210, 0.215, 0.23), (0.150, 0.245, 0.11)]
POMPOM = (0.110, 0.255, 0.046)
SIDE = Vector((-0.94, 0.0, -0.34)).normalized()
SEG = 16
FELT = (0.76, 0.02, 0.045, 1.0)       # linear, the boss's hat red (#e2263b)
FUR = (0.90, 0.92, 0.95, 1.0)


def blender(v):
    """Avatar space (Y up, Z front) to Blender's (Z up, -Y front)."""
    return Vector((v.x, -v.z, v.y))


def avatar(v):
    return Vector((v.x, v.z, -v.y))


AXIS = Vector((0.0, math.cos(BAND_LEAN), -math.sin(BAND_LEAN)))
BAND_CENTRE = HEAD_CENTRE + Vector((0.0, BAND_UP, 0.0))
BAND_RADIUS = math.sqrt(HEAD_RADIUS ** 2 - BAND_UP ** 2) + BAND_CLEAR


def ring(bm, centre, axis, radius, seg, ref=None):
    """A ring of vertices round `axis` at `centre`; `ref` keeps successive rings from twisting."""
    axis = axis.normalized()
    u = (ref - axis * ref.dot(axis)).normalized() if ref is not None else axis.orthogonal().normalized()
    v = axis.cross(u)
    return [bm.verts.new(blender(centre + (u * math.cos(2 * math.pi * s / seg) + v * math.sin(2 * math.pi * s / seg)) * radius)) for s in range(seg)], u


def bridge(bm, a, b):
    n = len(a)
    return [bm.faces.new((a[s], a[(s + 1) % n], b[(s + 1) % n], b[s])) for s in range(n)]


def cone():
    bm = bmesh.new()
    points = [BAND_CENTRE + AXIS * up + SIDE * side for up, side, _ in SPINE]
    rings, ref = [], Vector((1.0, 0.0, 0.0))
    for k, point in enumerate(points):
        tangent = points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]
        verts, ref = ring(bm, point, tangent if k else AXIS, BAND_RADIUS * SPINE[k][2], SEG, ref)
        rings.append(verts)
    for a, b in zip(rings, rings[1:]):
        bridge(bm, a, b)
    tip = bm.verts.new(blender(points[-1] + (points[-1] - points[-2]).normalized() * 0.012))
    for s in range(SEG):
        bm.faces.new((rings[-1][s], rings[-1][(s + 1) % SEG], tip))
    return bm


def band():
    """The fur: a fat ring, every other section a little thinner so its edge is not a turned line."""
    bm = bmesh.new()
    sections, around = 20, 8
    rows = []
    for s in range(sections):
        t = 2 * math.pi * s / sections
        u = Vector((1.0, 0.0, 0.0))
        v = AXIS.cross(u).normalized()
        radial = u * math.cos(t) + v * math.sin(t)
        centre = BAND_CENTRE + radial * BAND_RADIUS
        fat = BAND_TUBE * (1.0 if s % 2 else 0.88)
        rows.append([bm.verts.new(blender(centre + (radial * math.cos(w) + AXIS * math.sin(w)) * fat)) for w in (2 * math.pi * k / around for k in range(around))])
    for s in range(sections):
        a, b = rows[s], rows[(s + 1) % sections]
        for k in range(around):
            bm.faces.new((a[k], b[k], b[(k + 1) % around], a[(k + 1) % around]))
    centre = BAND_CENTRE + AXIS * POMPOM[0] + SIDE * POMPOM[1]
    bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=7, radius=POMPOM[2], matrix=__import__('mathutils').Matrix.Translation(blender(centre)))
    return bm


def finish(bm, name, colour):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh); bm.free()
    for poly in mesh.polygons: poly.use_smooth = True
    material = bpy.data.materials.new(name + '_MAT')
    material.diffuse_color = colour
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def primitive(obj):
    mesh = obj.data
    positions = [avatar(v.co) for v in mesh.vertices]
    normals = [avatar(n.vector).normalized() for n in mesh.vertex_normals]
    indices = [i for poly in mesh.polygons for i in poly.vertices]
    return positions, normals, indices


def write(parts, out=OUT, skinned=True):
    """The hat on the avatar's skeleton, or (`skinned` false) alone in the head bone's space."""
    blob = bytearray()
    views, accessors = [], []

    def view(data, target=None):
        while len(blob) % 4: blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if target: v['target'] = target
        blob.extend(data); views.append(v)
        return len(views) - 1

    def accessor(v, ctype, count, kind, bounds=None):
        a = {'bufferView': v, 'componentType': ctype, 'count': count, 'type': kind}
        if bounds: a['min'], a['max'] = bounds
        accessors.append(a)
        return len(accessors) - 1

    primitives, materials, triangles = [], [], 0
    for name, colour, (positions, normals, indices) in parts:
        if not skinned: positions = [p - HEAD_BONE for p in positions]
        n = len(positions)
        bounds = ([min(p[k] for p in positions) for k in range(3)], [max(p[k] for p in positions) for k in range(3)])
        materials.append({'name': name + '_MAT', 'pbrMetallicRoughness': {'baseColorFactor': list(colour), 'metallicFactor': 0.0, 'roughnessFactor': 0.9}})
        attributes = {
            'POSITION': accessor(view(b''.join(struct.pack('<3f', *p) for p in positions), 34962), 5126, n, 'VEC3', bounds),
            'NORMAL': accessor(view(b''.join(struct.pack('<3f', *v) for v in normals), 34962), 5126, n, 'VEC3'),
            'TEXCOORD_0': accessor(view(struct.pack('<2f', 0.0, 0.0) * n, 34962), 5126, n, 'VEC2'),
        }
        if skinned:
            attributes['JOINTS_0'] = accessor(view(struct.pack('<4H', HEAD_JOINT, 0, 0, 0) * n, 34962), 5123, n, 'VEC4')
            attributes['WEIGHTS_0'] = accessor(view(struct.pack('<4f', 1.0, 0.0, 0.0, 0.0) * n, 34962), 5126, n, 'VEC4')
        primitives.append({'attributes': attributes, 'indices': accessor(view(b''.join(struct.pack('<H', i) for i in indices), 34963), 5123, len(indices), 'SCALAR'),
            'material': len(materials) - 1, 'mode': 4})
        triangles += len(indices) // 3
    if skinned:
        bind = accessor(view(b''.join(struct.pack('<16f', *m) for m in SKELETON['inverseBindMatrices'])), 5126, 62, 'MAT4')
        nodes = json.loads(json.dumps(SKELETON['nodes']))
        nodes.append({'name': 'festive_hat', 'mesh': 0, 'skin': 0})
        armature = nodes[SKELETON['roots'][0]]
        armature['children'] = armature.get('children', []) + [len(nodes) - 1]
        roots = SKELETON['roots']
    else:
        nodes, roots = [{'name': 'festive_hat', 'mesh': 0}], [0]
    while len(blob) % 4: blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'build-festive-hat.py'}, 'scene': 0, 'scenes': [{'nodes': roots}],
           'nodes': nodes, 'meshes': [{'name': 'festive_hat', 'primitives': primitives}], 'materials': materials}
    if skinned: doc['skins'] = [{'joints': SKELETON['joints'], 'inverseBindMatrices': bind}]
    doc.update({'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]})
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(bytes(blob))
    print('%s %.0f KB, %d triangles, %d nodes, %d materials' % (os.path.basename(out), os.path.getsize(out) / 1024, triangles, len(nodes), len(materials)))


def preview(path):
    """The hat on a ball the size of the head, from the front and from the side."""
    head = bpy.data.meshes.new('head')
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=HEAD_RADIUS, matrix=__import__('mathutils').Matrix.Translation(blender(HEAD_CENTRE)))
    bm.to_mesh(head); bm.free()
    for poly in head.polygons: poly.use_smooth = True
    skin = bpy.data.materials.new('preview'); skin.diffuse_color = (0.55, 0.38, 0.28, 1.0); head.materials.append(skin)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('head', head))
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'MATERIAL'
    scene.render.resolution_x, scene.render.resolution_y = 640, 640
    scene.render.film_transparent = False
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera); scene.camera = camera
    camera.data.lens = 70
    target = blender(HEAD_CENTRE + Vector((0.0, 0.09, 0.0)))
    for name, offset in (('front', Vector((0.25, -1.6, 0.15))), ('side', Vector((1.6, -0.2, 0.15))), ('back', Vector((-0.4, 1.6, 0.2)))):
        camera.location = target + offset
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = path.replace('.png', '-%s.png' % name)
        bpy.ops.render.render(write_still=True)


for obj in list(bpy.data.objects): bpy.data.objects.remove(obj, do_unlink=True)
felt = finish(cone(), 'FestiveHat_Felt', FELT)
fur = finish(band(), 'FestiveHat_Fur', FUR)
PARTS = [('FestiveHat_Felt', FELT, primitive(felt)), ('FestiveHat_Fur', FUR, primitive(fur))]
write(PARTS)
write(PARTS, PLAIN, skinned=False)
if PREVIEW: preview(PREVIEW)
