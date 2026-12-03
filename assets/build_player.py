# Builds the visitor (the character every player walks around as) the way build_owner.py builds Jon-Luke:
# assets/kaykit-rogue.glb (KayKit Adventurers, CC0) supplies the body, proportions, rig and animations; this
# script restyles the clothes, replaces the head and adds a planter backpack. The look is the town's: something
# growing, something glowing. Materials named Glow* are drawn unlit by src/characters.js.
# Run in a background Blender (it wipes the scene):
#   Blender -b --factory-startup --python assets/build_player.py            writes assets/player.blend and public/models/player.glb
#   Blender -b --factory-startup --python assets/build_player.py -- --preview <dir>   also renders front, side, back and game-camera views
# Blender axes: +Z up, the character faces -Y, their left is +X. Feet at the origin.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

if not bpy.app.background: raise SystemExit('build_player.py wipes the scene: run it in a background Blender')
sin, cos, rad, pi = math.sin, math.cos, math.radians, math.pi
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

# ---------------------------------------------------------------- scene, base model, materials
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.scene.render.fps = 30  # KayKit's clips are 30 fps; importing at another rate lands keys between frames
bpy.ops.import_scene.gltf(filepath=HERE + '/kaykit-rogue.glb')
rig = bpy.data.objects['Rig']
for o in list(bpy.data.objects):  # a visitor, not an adventurer: no weapons, no cape
    if o.type == 'MESH' and not o.name.startswith(('Rogue_Arm', 'Rogue_Body', 'Rogue_Head', 'Rogue_Leg')): bpy.data.objects.remove(o, do_unlink=True)
for pb in rig.pose.bones: pb.custom_shape = None

def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def mat(name, hexcol):
    rgb = [lin(int(hexcol[i:i + 2], 16) / 255) for i in (1, 3, 5)] + [1]
    m = bpy.data.materials.new(name)
    if not m.node_tree or not m.node_tree.nodes.get('Principled BSDF'): m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb; b.inputs['Roughness'].default_value = 1; b.inputs['Metallic'].default_value = 0
    m.diffuse_color = rgb; m.roughness = 1
    return m
M = {k: mat(k, v) for k, v in dict(  # greens, terracotta and glows are the town's (assets/build_town.py COLORS)
    skin='#f0bd96', hair='#6a4530', brow='#4a2f20', pupil='#1a100c', iris='#7a5232', white='#fbf7f2', mouth='#6a2a22', blush='#f08f8a',
    moss='#3f9f72', moss_d='#236b55', jacket='#f1e9d6', pants='#2a2f45', sock='#f1e9d6', boot='#6b4a3a', leather='#5a3a2a', metal='#8a8f98',
    strap='#23232a', pot='#b0563f', soil='#3a2a3f', leaf='#2a8a6a', sprout='#9be37f',
    GlowCyan='#4fd1ff', GlowGreen='#39ff88',
).items()}

# ---------------------------------------------------------------- restyle the KayKit meshes piece by piece
img = bpy.data.images['rogue_texture']; IW, IH = img.size; PX = list(img.pixels)
def texel(uv):
    i = (min(IH - 1, max(0, int(uv.y % 1 * IH))) * IW + min(IW - 1, max(0, int(uv.x % 1 * IW)))) * 4
    return Vector(PX[i:i + 3])
def pieces(bm):
    """Connected pieces of a mesh, each with its average texture colour and bounding box."""
    uvl = bm.loops.layers.uv.active; seen = set()
    for f0 in bm.faces:
        if f0.index in seen: continue
        stack, comp = [f0], []; seen.add(f0.index)
        while stack:
            f = stack.pop(); comp.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); stack.append(g)
        col = sum((texel(sum((l[uvl].uv for l in f.loops), Vector((0, 0))) / len(f.loops)) for f in comp), Vector()) / len(comp)
        cos_ = [v.co for f in comp for v in f.verts]
        yield comp, col, Vector([min(c[i] for c in cos_) for i in range(3)]), Vector([max(c[i] for c in cos_) for i in range(3)])
def restyle(ob, rule):
    """rule(colour, lo, hi) names the material for a piece, or returns None to delete it."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table(); names, kill = [], []
    for comp, col, lo, hi in pieces(bm):
        key = rule(col, lo, hi)
        if key is None: kill += comp; continue
        if key not in names: names.append(key)
        for f in comp: f.material_index = names.index(key)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    ob.data.materials.clear()  # before writing the mesh: clearing slots resets every face to slot 0
    for n in names: ob.data.materials.append(M[n])
    bm.to_mesh(ob.data); bm.free()

green = lambda c: c[1] > c[0] * 1.2
grey = lambda c: max(c) - min(c) < 0.1 and c[0] > 0.4
def body_rule(c, lo, hi):
    pouch = hi.x - lo.x < 0.3 and lo.z >= 0.43 and hi.z <= 0.68 and ((hi.x < -0.15 and hi.y < -0.2) or (lo.x > 0.3 and lo.y > 0))
    if pouch: return 'metal' if grey(c) else 'leather'                                               # belt pouches and their clasps
    if abs(lo.x) <= 0.09 and abs(hi.x) <= 0.09 and 0.78 <= lo.z and hi.z <= 0.86: return 'GlowCyan'  # the chest strap's buckle: a status light
    if green(c): return 'moss' if lo.z >= 0.89 else 'jacket'                                         # cowl / tunic and its skirt
    if grey(c): return 'GlowGreen'                                                                   # belt buckle
    return 'pants' if hi.z <= 0.5 else 'leather' if lo.z >= 0.49 and hi.z <= 0.67 else 'jacket'
def arm_rule(c, lo, hi):
    x = min(abs(lo.x), abs(hi.x))  # shoulder, armband, sleeve, cuff, bracer, hand
    return 'jacket' if x < 0.265 else 'moss' if x < 0.375 else 'jacket' if x < 0.595 else 'moss' if x < 0.655 else 'leather' if x < 0.765 else 'skin'
def leg_rule(c, lo, hi):
    return 'GlowCyan' if hi.z <= 0.045 else 'boot' if hi.z <= 0.225 else 'sock' if hi.z <= 0.285 else 'moss' if hi.z - lo.z < 0.02 else 'pants'
def head_rule(c, lo, hi):  # only the nose stays; the head is rebuilt below
    return 'skin' if c[0] >= 0.85 and abs(lo.x) <= 0.09 and abs(hi.x) <= 0.09 and hi.y < -0.27 and lo.z >= 1.43 else None
body, head = bpy.data.objects['Rogue_Body'], bpy.data.objects['Rogue_Head']
restyle(body, body_rule); restyle(head, head_rule)
for n in ('Rogue_ArmLeft', 'Rogue_ArmRight'): restyle(bpy.data.objects[n], arm_rule)
for n in ('Rogue_LegLeft', 'Rogue_LegRight'): restyle(bpy.data.objects[n], leg_rule)
bpy.data.images.remove(img)
NOSE_TOP = Vector((0, -0.40, 1.64))  # a smaller nose, shrunk toward its bridge
for v in head.data.vertices: v.co = NOSE_TOP + (v.co - NOSE_TOP) * 0.7

# ---------------------------------------------------------------- helpers for new geometry
def finish(bm, name, material, weights, flip_from=None):
    """weights: bone name, or f(co) -> {bone: weight}. flip_from: make normals point away from this point."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if flip_from is not None and sum(f.normal.dot(f.calc_center_median() - flip_from) for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    for e in bm.edges:  # crisp rims and facets, smooth everywhere else
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(40): e.smooth = False
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    me.materials.append(M[material])
    for v in me.vertices:
        for bone, x in (weights(v.co) if callable(weights) else {weights: 1}).items():
            if x > 0: (ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)).add([v.index], x, 'REPLACE')
    return ob
def grid_mesh(point, us, vs, rim=(1, 1, 1, 1)):
    """Quad grid over point(u, v, sunk) -> Vector. rim = (u0, u1, v0, v1): which borders fold back under the surface."""
    U = ([us[0]] if rim[0] else []) + list(us) + ([us[-1]] if rim[1] else [])
    V = ([vs[0]] if rim[2] else []) + list(vs) + ([vs[-1]] if rim[3] else [])
    bm = bmesh.new()
    rows = [[bm.verts.new(point(u, v, (rim[0] and i == 0) or (rim[1] and i == len(U) - 1) or (rim[2] and j == 0) or (rim[3] and j == len(V) - 1)))
             for j, v in enumerate(V)] for i, u in enumerate(U)]
    for i in range(len(U) - 1):
        for j in range(len(V) - 1):
            quad = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]
            if len({tuple(round(c, 6) for c in v.co) for v in quad}) >= 3:
                try: bm.faces.new(quad)
                except ValueError: pass
    return bm
def linspace(a, b, n): return [a + (b - a) * i / (n - 1) for i in range(n)]
def smooth(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def shape(name, material, bone, make, matrix, flat=False):
    """A bmesh primitive: make(bm, matrix)."""
    bm = bmesh.new(); make(bm, matrix)
    return finish(bm, name, material, bone)
def cone(r1, r2, depth, seg=12): return lambda bm, m: bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=depth, matrix=m)
def blob(sub=2): return lambda bm, m: bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1, matrix=m)
def along(a, b, sx, sz):
    """Matrix placing a unit shape between a and b: its X runs a -> b, scaled to the distance; sx is ignored, sz/sy are the other half-sizes."""
    a, b = Vector(a), Vector(b); d = b - a
    return Matrix.Translation((a + b) / 2) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4() @ Matrix.Diagonal((d.length / 2, sx, sz, 1))

# ---------------------------------------------------------------- head: a round face in a moss hood
# The skull matches the KayKit head: round seen from above, squared off top and bottom.
HC, HR, HZ, HPOW = Vector((0, 0, 1.66)), 0.45, 0.45, 4.0
def hp(az, el, k=1.0):
    """A point on the head: az degrees from the front (+ = their left), el degrees above the middle, k = distance factor."""
    a, e = rad(az), rad(el); c, s = cos(e), sin(e)
    n = (abs(c) ** HPOW + abs(s) ** HPOW) ** (-1 / HPOW)
    return HC + Vector((k * HR * c * n * sin(a), -k * HR * c * n * cos(a), k * HZ * s * n))
def unit(az, el): a, e = rad(az), rad(el); return Vector((sin(a) * cos(e), -cos(a) * cos(e), sin(e)))
def angles(d): return math.degrees(math.atan2(d.x, -d.y)), math.degrees(math.asin(max(-1, min(1, d.z))))
new_head = []
def shell(name, material, fn, us, vs, k, rim=(1, 1, 1, 1), sink=0.97, bone='head'):
    """A layer lying on the head. fn(u, v) -> (az, el) or (az, el, k)."""
    def point(u, v, sunk):
        r = fn(u, v); return hp(r[0], r[1], sink if sunk else (r[2] if len(r) > 2 else k))
    new_head.append(finish(grid_mesh(point, us, vs, rim), name, material, bone, flip_from=HC))
def disc(name, material, az, el, da, de, k, n=20, sink=0.97):
    """An ellipse lying on the head, centered at (az, el), half-sizes (da, de) in degrees."""
    fn = lambda u, v: (az + da * v * cos(u) / cos(rad(el)), el + de * v * sin(u))
    shell(name, material, fn, linspace(0, 2 * pi, n + 1), [0, 0.5, 1], k, rim=(0, 0, 0, 1), sink=sink)

shell('skull', 'skin', lambda u, v: (u, v), linspace(-110, 110, 29), linspace(-90, 60, 21), 1.0, rim=(0, 0, 0, 0))  # the hood hides the rest

# the hood: its opening is a rounded square round the face; from there it wraps right round the head
FACE_W, FACE_UP, FACE_DOWN, FACE_MID = 62, 44, 46, -8
def opening(t):  # t: radians round the face, 0 at their left cheek, pi/2 at the forehead
    c, s = cos(t), sin(t); p = 2 / 3.2
    return FACE_W * math.copysign(abs(c) ** p, c), FACE_MID + (FACE_UP if s > 0 else FACE_DOWN) * math.copysign(abs(s) ** p, s)
BACK = unit(180, 12)
def hood(t, v):
    az, el = angles(unit(*opening(t)).lerp(BACK, v).normalized())
    return az, el, 1.035 + 0.035 * smooth(0, 0.12, v)
shell('hood', 'moss', hood, linspace(0, 2 * pi, 65), linspace(0, 1, 15), 1.07, rim=(0, 0, 1, 0), sink=0.99)
def tube(name, material, centre, r, n=64, sides=8):
    """A closed tube along centre(t) -> Vector, t in 0..2 pi."""
    def point(t, a, sunk):
        p = centre(t); tan = (centre(t + 0.01) - centre(t - 0.01)).normalized(); out = (p - HC).normalized(); side = tan.cross(out).normalized()
        return p + (out * cos(a) + side * sin(a)) * r
    new_head.append(finish(grid_mesh(point, linspace(0, 2 * pi, n + 1), linspace(0, 2 * pi, sides + 1), (0, 0, 0, 0)), name, material, 'head'))
tube('hood_rim', 'moss_d', lambda t: hp(*opening(t), 1.04), 0.036)

# a fringe showing under the hood
def fringe(u, v):
    low = 20 + 9 * abs(sin(pi * 2.5 * u)) + 6 * u * u  # locks
    return 50 * u, low + (FACE_MID + FACE_UP - low) * v
shell('fringe', 'hair', fringe, linspace(-1, 1, 41), linspace(0, 1, 4), 1.025, rim=(1, 1, 1, 0), sink=1.0)

for s in (-1, 1):
    # eyes in the KayKit manner (no whites): lash rim, iris, pupil, glint
    disc(f'lash{s}', 'pupil', s * 25, -6.2, 9.4, 11.4, 1.014)
    disc(f'iris{s}', 'iris', s * 25, -7, 8.0, 9.8, 1.03)
    disc(f'pupil{s}', 'pupil', s * 25, -7.6, 5.0, 6.4, 1.045)
    disc(f'glint{s}', 'white', s * 25 - 3.2, -3.2, 2.6, 2.8, 1.058, n=10)
    def brow(u, v, s=s): return s * (11 + 26 * u), 13.5 + 9 * u * (1 - u) - 2 * u + (v - 0.5) * 3.2
    shell(f'brow{s}', 'brow', brow, linspace(0, 1, 9), linspace(0, 1, 3), 1.04)
    disc(f'blush{s}', 'blush', s * 41, -24, 7.5, 4.2, 1.012, n=14)
def smile(u, v): return 11 * u, -33.5 - 3.6 * (1 - u * u) + (v - 0.5) * 2.6 * (1 - 0.6 * u * u)
shell('smile', 'mouth', smile, linspace(-1, 1, 13), linspace(0, 1, 3), 1.03, sink=1.0)

# goggles pushed up on the hood: a strap all the way round, two glowing lenses
shell('goggle_strap', 'strap', lambda u, v: (u, 44 + 9 * v), linspace(-180, 180, 49), linspace(0, 1, 3), 1.095, rim=(0, 0, 1, 1), sink=1.04)
for s in (-1, 1):
    disc(f'goggle{s}', 'metal', s * 20, 48.5, 15.5, 10.5, 1.135, n=16, sink=1.06)
    disc(f'lens{s}', 'GlowCyan', s * 20, 48.5, 11.5, 7.2, 1.15, n=16, sink=1.12)

# a circuit trace down the back of the hood: a glowing line, two branches, three nodes
for name, fn, us in (('trace', lambda u, v: (180 + 2.3 * u, 40 - 64 * v), [-1, 1]), ('trace_l', lambda u, v: (180 + 27 * v, 10 + 2 * u), [-1, 1]), ('trace_r', lambda u, v: (180 - 24 * v, -9 + 2 * u), [-1, 1])):
    shell(name, 'GlowCyan', fn, us, linspace(0, 1, 9), 1.082, sink=1.06)
for az, el in ((180, -27), (209, 10), (154, -9)): disc(f'node{az}', 'GlowCyan', az, el, 5.2, 4.8, 1.086, n=10, sink=1.06)

# a two-leaf sprout growing out of the top of the hood
TOP = hp(0, 90, 1.07)
def leaf(name, base, tip, width, bone, material='leaf', thick=0.018):
    return shape(name, material, bone, blob(), along(base, tip, width, thick))
new_head.append(shape('sprout_stem', 'sprout', 'head', cone(0.026, 0.018, 0.1, 6), Matrix.Translation(TOP + Vector((0, 0, 0.03)))))
for s in (-1, 1):
    b = TOP + Vector((0, 0, 0.075)); new_head.append(leaf(f'sprout_leaf{s}', b, b + Vector((s * 0.27, -0.03 * s, 0.075)), 0.105, 'head', 'sprout', 0.02))

# ---------------------------------------------------------------- planter backpack: a terracotta pot with a sensor band, fronds, two straps
kd = KDTree(len(body.data.vertices))
for v in body.data.vertices: kd.insert(v.co, v.index)
kd.balance()
def like_body(co):  # straps move with the nearest bit of the body
    v = body.data.vertices[kd.find(co)[1]]
    return {body.vertex_groups[g.group].name: g.weight for g in v.groups if g.weight > 0}
bm = bmesh.new(); bm.from_mesh(body.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); surface = BVHTree.FromBMesh(bm)
def front(x, z, lift=0.0): return Vector((x, surface.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0].y - lift, z))
new_body = []
ZS = linspace(0.67, 0.93, 6)
for s in (-1, 1):
    rows = [[front(s * 0.165, z, -0.004), front(s * 0.165, z, 0.014), front(s * 0.235, z, 0.014), front(s * 0.235, z, -0.004)] for z in ZS]
    sb = bmesh.new()
    for a, b in zip(rows, rows[1:]):
        for j in range(3): sb.faces.new([sb.verts.new(c) for c in (a[j], a[j + 1], b[j + 1], b[j])])
    new_body.append(finish(sb, f'strap{s}', 'strap', like_body, flip_from=Vector((0, 0, 0.8))))
bm.free()
PY, PZ = 0.47, 0.93  # the pot's centre, behind the chest and under the back of the head
T = lambda x, y, z: Matrix.Translation((x, y, z))
new_body += [
    shape('pot', 'pot', 'chest', cone(0.115, 0.165, 0.27), T(0, PY, PZ)),
    shape('pot_rim', 'pot', 'chest', cone(0.185, 0.185, 0.05), T(0, PY, PZ + 0.15)),
    shape('pot_band', 'GlowGreen', 'chest', cone(0.137, 0.149, 0.045), T(0, PY, PZ - 0.03)),
    shape('pot_soil', 'soil', 'chest', cone(0.16, 0.16, 0.012), T(0, PY, PZ + 0.176)),
    shape('pot_mount', 'strap', 'chest', lambda bm, m: bmesh.ops.create_cube(bm, size=1, matrix=m), T(0, PY - 0.16, PZ) @ Matrix.Diagonal((0.26, 0.1, 0.2, 1))),
]
BASE = Vector((0, PY + 0.02, PZ + 0.17))
for i, (dx, dy, dz, w) in enumerate([(0, 0.4, 0.2, 0.09), (-0.36, 0.22, 0.14, 0.08), (0.36, 0.22, 0.14, 0.08), (-0.2, 0.2, 0.3, 0.07), (0.2, 0.2, 0.3, 0.07)]):
    new_body.append(leaf(f'frond{i}', BASE, BASE + Vector((dx, dy, dz)), w, 'chest', 'sprout' if i > 2 else 'moss'))

# ---------------------------------------------------------------- join
def join(target, extra):
    bpy.ops.object.select_all(action='DESELECT')
    for o in extra: o.select_set(True)
    target.select_set(True); bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
join(head, new_head); join(body, new_body)
for o in list(bpy.data.objects):
    if o.name.startswith('Rogue_'): o.name = o.data.name = o.name.replace('Rogue_', 'Visitor_')

# ---------------------------------------------------------------- actions
KEEP = {'Idle': 'Idle', 'Walking_A': 'Walk', 'Running_A': 'Run', 'Sit_Chair_Idle': 'Sit', 'Lie_Idle': 'Lie'}  # the game matches clips by these names
ad = rig.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
ad.action = None
for a in list(bpy.data.actions):
    if a.name not in KEEP: bpy.data.actions.remove(a)
for a in list(bpy.data.actions): a.name = KEEP[a.name]; a.use_fake_user = True
for name in ('Walk', 'Run', 'Sit', 'Lie', 'Idle'):  # stashed, muted tracks: the glTF exporter writes one clip per action
    t = ad.nla_tracks.new(); t.name = name; t.strips.new(name, 0, bpy.data.actions[name]); t.mute = True
scene = bpy.context.scene
idle = bpy.data.actions['Idle']; ad.action = idle; ad.action_slot = idle.slots[0]
scene.frame_start, scene.frame_end = 0, int(idle.frame_range[1]); scene.frame_set(0)

# ---------------------------------------------------------------- save, export, preview
top = max((o.matrix_world @ v.co).z for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices)
print(f'visitor: {top:.3f} tall (the game scales every character to the same height, so a taller hat means a smaller body)')
bpy.ops.wm.save_as_mainfile(filepath=HERE + '/player.blend')
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects: o.select_set(o == rig or o.name.startswith('Visitor_'))
bpy.ops.export_scene.gltf(filepath=ROOT + '/public/models/player.glb', export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='ACTIONS',
                          export_yup=True, export_skins=True, export_materials='EXPORT', export_cameras=False, export_lights=False)
print('player.glb', os.path.getsize(ROOT + '/public/models/player.glb') // 1024, 'KB')

if '--preview' in ARGS:
    out = ARGS[ARGS.index('--preview') + 1]; os.makedirs(out, exist_ok=True)
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_object_outline = True; scene.render.resolution_x, scene.render.resolution_y = 700, 900
    scene.world = bpy.data.worlds.new('w'); scene.world.color = (0.02, 0.02, 0.04); scene.render.film_transparent = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.9
    for name, az, el in (('front', 0, 8), ('three-quarter', 35, 15), ('side', 90, 8), ('back', 180, 20), ('game', 0, 45), ('game-back', 180, 45)):
        d = Vector((sin(rad(az)) * cos(rad(el)), -cos(rad(az)) * cos(rad(el)), sin(rad(el))))
        cam.location = Vector((0, 0, 1.15)) + d * 8; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True)
