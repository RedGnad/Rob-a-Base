"""
The festive pistol, a fantasy toy: the snow blaster (founder, 10 Dec 2026).

History. A candy cane (2 Dec), then a blaster of boxes and tubes (9 Dec), turned down as too simple and
reading as anything but a weapon; then the game's revolver repainted, turned down as too plain: "j'aimais
bien le cote fantasy c'est juste que c'etait trop simple". So the fantasy toy, built with care. Each part
has a reason:
  - a flared bell muzzle with a gold rim, a blunderbuss's: the open mouth of a weapon, never a rounded tip
    (the tube with a ball on its end was what read wrong);
  - a gold basket of snowballs on top: the ammunition in plain sight;
  - a gold wind-up key at the back, its bow lying flat: the toy cue, and the part the eye meets in first
    person, where the weapon is seen from behind and above;
  - a candy-striped grip with a gold pommel, a gold trigger guard, a Christmas star for a front sight,
    snowflakes on both flanks, gold bands on a white barrel.

Drawn in the hand's frame, in the game's coordinates (x, y up, z along the barrel), with the bore's centre
on BOUCHE (client/combat.ts) so the flash and the snowball leave the bell. Then moved into the revolver's
own model frame, the inverse of the PIVOT and MODEL_ROT that client/combat.ts applies to both, so the
toy sits in the hand exactly where the revolver does and nothing in the code changes.

Like gun.glb it is two shells: the body, and a dark hull 2 mm out with its faces turned inward, the toon
outline seen in third person. tools/model/build-gun-view.py cuts the hull off for first person.

    Blender -b --python tools/model/blender/build-snow-blaster.py -- <out.glb>
"""
import bpy, bmesh, math, sys, random
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)

# client/combat.ts
BOUCHE = (-0.0232, 0.0884, 0.2485)
PIVOT = (0.0297, -0.640, -0.4491)
MODEL_YAW_DEG = -5.06

C, BY, MOUTH = BOUCHE          # the centre line, the bore's height, the bell's mouth
OUTLINE_MM = 2.0


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)


PAL = {'RED': '#d42a3a', 'GOLD': '#f2c14e', 'WHITE': '#f7fbff', 'GREEN': '#2f9e55', 'HOLE': '#2a1830', 'INK': '#15121c'}
MAT = {}
for k, h in PAL.items():
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(h)
    b.inputs['Roughness'].default_value = 0.6
    m.use_backface_culling = (k == 'INK')     # the body is two-sided, the hull is not: two primitives
    MAT[k] = m


def G(x, y, z):
    """Game coordinates to Blender's; the glTF export (+Y up) gives back (x, y, z)."""
    return Vector((x, -z, y))


parts = []


def finish(o, mat, bevel=0.0, smooth=False):
    o.data.materials.clear()
    o.data.materials.append(MAT[mat])
    if bevel > 0:
        md = o.modifiers.new('b', 'BEVEL')
        md.width, md.segments, md.limit_method = bevel, 2, 'ANGLE'
    for p in o.data.polygons:
        p.use_smooth = smooth
    parts.append(o)
    return o


def place(o, at, rot=(0.0, 0.0, 0.0), scale=None):
    if scale:
        o.scale = scale
    o.rotation_euler = rot
    o.location = G(*at)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def box(size, at, mat, bevel=0.004, lean=0.0):
    """A box; lean (degrees) tips its top towards the muzzle and its foot backwards."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = place(bpy.context.object, at, (math.radians(lean), 0, 0), (size[0], size[2], size[1]))
    return finish(o, mat, bevel)


def along_z(r, z0, z1, mat, y=BY, x=C, verts=24, r_front=None, open_front=False):
    """A cylinder, or a cone if r_front is given, on the barrel's axis from z0 to z1."""
    fill = 'NOTHING' if open_front else 'NGON'
    if r_front is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=z1 - z0, end_fill_type=fill)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r_front, depth=z1 - z0, end_fill_type=fill)
    o = place(bpy.context.object, (x, y, (z0 + z1) / 2), (math.radians(90), 0, 0))
    return finish(o, mat, smooth=True)


def ring(major, minor, at, mat, facing, seg=(28, 8)):
    """A torus. facing: 'z' a ring seen down the barrel, 'x' seen from the side, 'y' lying flat."""
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=seg[0], minor_segments=seg[1])
    rot = {'z': (math.radians(90), 0, 0), 'x': (0, math.radians(90), 0), 'y': (0, 0, 0)}[facing]
    return finish(place(bpy.context.object, at, rot), mat, smooth=True)


def upright_cylinder(r, h, at, mat, verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h)
    return finish(place(bpy.context.object, at), mat, smooth=True)


def snowball(r, at):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r)
    o = bpy.context.object
    for v in o.data.vertices:
        v.co *= 1 + random.uniform(-0.06, 0.06)
    return finish(place(o, at), 'WHITE', smooth=True)


def ball(r, at, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=r)
    return finish(place(bpy.context.object, at), mat, smooth=True)


def star(at, r_out, r_in, thick, mat, points=5):
    """A flat star standing upright across the barrel's plane (seen whole from the side), one point up."""
    bm = bmesh.new()
    outline = []
    for i in range(points * 2):
        a = math.pi / 2 + i * math.pi / points
        rr = r_out if i % 2 == 0 else r_in
        outline.append((math.cos(a) * rr, math.sin(a) * rr))
    right = [bm.verts.new(G(at[0] + thick / 2, at[1] + v, at[2] + u)) for u, v in outline]
    left = [bm.verts.new(G(at[0] - thick / 2, at[1] + v, at[2] + u)) for u, v in outline]
    bm.faces.new(right)
    bm.faces.new(list(reversed(left)))
    n = len(outline)
    for i in range(n):
        bm.faces.new((right[i], left[i], left[(i + 1) % n], right[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('star')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('star', me)
    bpy.context.collection.objects.link(o)
    return finish(o, mat)


def bar(x, y, z, length, width, angle):
    """A thin bar flat on a flank at x; angle 0 is upright, turning towards the muzzle."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    finish(place(bpy.context.object, (x, y, z), (math.radians(angle), 0, 0), (0.003, width, length)), 'WHITE')


def snowflake(x, y, z, size):
    """Six arms, each with a pair of branches, flat on a flank at x: three bars alone read as an asterisk."""
    for k in range(3):
        bar(x, y, z, size, 0.0040, k * 60)
    twig = size * 0.24
    for k in range(6):
        a = math.radians(k * 60)
        py, pz = y + math.cos(a) * size * 0.30, z + math.sin(a) * size * 0.30
        for turn in (-45, 45):
            b = a + math.radians(turn)
            bar(x, py + math.cos(b) * twig / 2, pz + math.sin(b) * twig / 2, twig, 0.0032, math.degrees(b))


# Receiver: a red block with a gold rail on top and a gold seam along its belly.
REC_Y, REC_H = 0.082, 0.062
box((0.050, REC_H, 0.150), (C, REC_Y, 0.030), 'RED', bevel=0.010)
box((0.020, 0.008, 0.124), (C, REC_Y + REC_H / 2 + 0.003, 0.030), 'GOLD', bevel=0.002)
box((0.054, 0.007, 0.154), (C, REC_Y - REC_H / 2 + 0.004, 0.030), 'GOLD', bevel=0.002)
along_z(0.030, 0.104, 0.114, 'GOLD')           # front collar, where the barrel leaves
along_z(0.030, -0.054, -0.044, 'GOLD')         # back collar, where the key enters

# Barrel and bell.
along_z(0.0165, 0.110, 0.212, 'WHITE')
for z in (0.150, 0.207):     # the second band hides where the barrel enters the bell
    along_z(0.0205, z - 0.005, z + 0.005, 'GOLD')
along_z(0.019, 0.205, MOUTH, 'RED', r_front=0.041, open_front=True)
ring(0.0408, 0.0048, (C, BY, MOUTH), 'GOLD', 'z', seg=(32, 8))
along_z(0.0205, 0.212, 0.216, 'HOLE')         # the throat, dark: a muzzle reads by its hole
star((C, BY + 0.0165 + 0.0115, 0.192), 0.0135, 0.006, 0.006, 'GOLD')   # standing on the barrel

# The basket of snowballs, sunk into the top of the receiver, one layer: first person sees the weapon from
# behind, along the aim, and a heap of two layers rose to the reticle (Explorer, 10 Dec 2026).
TOP = REC_Y + REC_H / 2 - 0.001
upright_cylinder(0.029, 0.014, (C, TOP + 0.007, 0.028), 'GOLD')
ring(0.029, 0.0035, (C, TOP + 0.014, 0.028), 'GOLD', 'y', seg=(28, 6))
for dx, dz in ((-0.013, -0.008), (0.013, -0.008), (0.0, 0.015)):
    snowball(0.0135, (C + dx, TOP + 0.020, 0.028 + dz))

# The wind-up key at the back: a short shaft and a bow of two loops lying flat.
along_z(0.0060, -0.084, -0.050, 'GOLD', y=0.086, verts=12)
for s in (-1, 1):
    ring(0.0170, 0.0048, (C + s * 0.0215, 0.086, -0.094), 'GOLD', 'y', seg=(20, 6))
ball(0.0085, (C, 0.086, -0.094), 'GOLD')

# Grip: green and white stripes, leaning back, with a gold pommel.
#
# It runs up INTO the receiver, its whole section joined to it. It used to stop 1.5 cm short, and
# the thin trigger guard was all that held it: "le joint entre la crosse et le canon est hyper fin"
# (founder, 10 Dec 2026). Lengthened at the top only, so the hand, the stripes and the pommel stay
# where they were; GRIP_UP is how far its top now reaches past the old top, inside the receiver.
LEAN = 18
a = math.radians(LEAN)
up = Vector((0.0, math.cos(a), math.sin(a)))           # the grip's own up, in (x, y, z)
gc = Vector((C, -0.016, 0.004))
GRIP_H, GRIP_UP = 0.100, 0.040
box((0.034, GRIP_H + GRIP_UP, 0.044), tuple(gc + up * (GRIP_UP / 2)), 'GREEN', bevel=0.009, lean=LEAN)
for off in (-0.030, -0.004, 0.022):
    p = gc + up * off
    box((0.0362, 0.010, 0.0462), tuple(p), 'WHITE', bevel=0.003, lean=LEAN)
p = gc + up * -0.054
box((0.040, 0.012, 0.050), tuple(p), 'GOLD', bevel=0.004, lean=LEAN)

# Trigger and guard, in front of the grip as on a real pistol: the guard's back end meets the grip's
# front face, the trigger hangs free inside the loop. Moved forward with the grip's new top, which
# would otherwise have swallowed the trigger.
GUARD_Z = 0.066
ring(0.021, 0.0034, (C, 0.047, GUARD_Z), 'GOLD', 'x', seg=(24, 6))
box((0.006, 0.020, 0.007), (C, 0.042, GUARD_Z - 0.004), 'WHITE', bevel=0.002, lean=-15)

# Snowflakes on both flanks.
for s in (-1, 1):
    snowflake(C + s * 0.0262, REC_Y, 0.030, 0.034)

# Join the body.
for o in parts:
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = bpy.context.object
body.name = 'snow-blaster'

# The outline hull: the body pushed 2 mm out along its normals, faces turned inward, one dark material.
bm = bmesh.new()
bm.from_mesh(body.data)
bm.normal_update()
for v in bm.verts:
    v.co += v.normal * (OUTLINE_MM / 1000)
bmesh.ops.reverse_faces(bm, faces=bm.faces)
for f in bm.faces:
    f.material_index = 0
    f.smooth = True
hull_me = bpy.data.meshes.new('outline')
bm.to_mesh(hull_me)
bm.free()
hull_me.materials.append(MAT['INK'])
hull = bpy.data.objects.new('outline', hull_me)
bpy.context.collection.objects.link(hull)

# Into the revolver's model frame: P = Ry(-MODEL_YAW_DEG) (Q - PIVOT), with the engine's Ry.
th = math.radians(-MODEL_YAW_DEG)
c, s = math.cos(th), math.sin(th)
for ob in (body, hull):
    for v in ob.data.vertices:
        qx, qy, qz = v.co.x - PIVOT[0], v.co.z - PIVOT[1], -v.co.y - PIVOT[2]
        v.co = G(c * qx + s * qz, qy, -s * qx + c * qz)
    ob.data.update()

tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
hull.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True,
                          export_yup=True, export_cameras=False, export_lights=False, export_animations=False)
print('BODY_TRIS', tris)
print('WROTE', OUT)
