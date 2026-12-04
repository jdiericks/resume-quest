# Builds Jon-Luke (the owner NPC) in Blender from the visitor's model, so the two share a style:
# assets/kaykit-rogue.glb (KayKit Adventurers, CC0) supplies the body, proportions, rig and animations;
# this script restyles the clothes and replaces the head with his likeness.
# Run inside Blender (it wipes the scene):  exec(open('/path/to/assets/build_owner.py').read())
# Then save assets/owner.blend and call export('/path/to/public/models/owner.glb').
# Blender axes: +Z up, the character faces -Y, his left is +X. Feet at the origin.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

sin, cos, rad, pi = math.sin, math.cos, math.radians, math.pi
ROOT = os.environ.get('OWNER_ROOT', '/Users/jlu/Desktop/apps/resume')

# ---------------------------------------------------------------- scene, base model, materials
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.actions, bpy.data.cameras, bpy.data.lights, bpy.data.images):
    for d in list(coll): coll.remove(d)
bpy.context.scene.render.fps = 30  # KayKit's clips are 30 fps; importing at another rate lands keys between frames
bpy.ops.import_scene.gltf(filepath=ROOT + '/assets/kaykit-rogue.glb')  # the KayKit Rogue; public/models/player.glb is now built from it too (build_player.py)
rig = bpy.data.objects['Rig']
for o in list(bpy.data.objects):  # a developer, not an adventurer: no weapons, no cape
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
M = {k: mat(k, v) for k, v in dict(
    skin='#efb98f', hair='#2b1e17', fade1='#3d2e26', fade2='#84695a', beard='#2a1c15', brow='#1d1410',
    white='#fbf7f2', iris='#4f9150', pupil='#120a06', mouth='#5a1d16', tongue='#e0766a',
    shirt='#17181e', shirt_l='#2e303b', button='#a9abb8', belt='#2b1d17', buckle='#b9bec8',
    jeans='#2c3554', jeans_l='#3b4670', shoe='#ecebe6', sole='#aeb2bd',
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
    if pouch or (abs(lo.x) <= 0.09 and abs(hi.x) <= 0.09 and 0.78 <= lo.z and hi.z <= 0.86): return None  # belt pouches, chest strap
    if green(c): return 'jeans' if hi.z <= 0.52 else None if lo.z >= 0.89 else 'shirt'               # tunic skirt / cowl / tunic
    if grey(c): return 'buckle'
    return 'jeans' if hi.z <= 0.5 else 'belt' if lo.z >= 0.49 and hi.z <= 0.67 else 'shirt'
def arm_rule(c, lo, hi):
    x = min(abs(lo.x), abs(hi.x))
    return 'shirt' if x < 0.59 else 'shirt_l' if x < 0.655 else 'skin'  # sleeve, turned-back cuff, wrist and hand
def leg_rule(c, lo, hi):
    return 'sole' if hi.z <= 0.045 else 'shoe' if hi.z <= 0.225 else 'jeans_l' if hi.z - lo.z < 0.02 else 'jeans'
def head_rule(c, lo, hi):
    if c[0] < 0.85: return None                                                                      # hair, eyes, brows, earrings
    ear = min(abs(lo.x), abs(hi.x)) >= 0.36
    nose = abs(lo.x) <= 0.09 and abs(hi.x) <= 0.09 and hi.y < -0.27 and lo.z >= 1.43
    return 'skin' if ear or nose else None                                                           # the face mask and mouth go too
body, head = bpy.data.objects['Rogue_Body'], bpy.data.objects['Rogue_Head']
restyle(body, body_rule); restyle(head, head_rule)
for n in ('Rogue_ArmLeft', 'Rogue_ArmRight'): restyle(bpy.data.objects[n], arm_rule)
for n in ('Rogue_LegLeft', 'Rogue_LegRight'): restyle(bpy.data.objects[n], leg_rule)
bpy.data.images.remove(img)
for n in ('Rogue_ArmLeft', 'Rogue_ArmRight'):  # smaller hands: shrink everything past the cuff toward the wrist
    for v in bpy.data.objects[n].data.vertices:
        if abs(v.co.x) >= 0.655: wrist = Vector((math.copysign(0.655, v.co.x), 0, 1.107)); v.co = wrist + (v.co - wrist) * 0.76
NOSE_TOP = Vector((0, -0.40, 1.64))  # shrink the nose toward its bridge: room for a moustache
for v in head.data.vertices:
    if abs(v.co.x) < 0.1 and v.co.y < -0.27: v.co = NOSE_TOP + (v.co - NOSE_TOP) * 0.72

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
def lerp_pts(pts, x):
    if x <= pts[0][0]: return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1: return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]
def curve(pts, x, soft=6):  # a rounded line through (x, y) points: linear, then averaged over +-soft
    return sum(lerp_pts(pts, x + soft * i / 4) for i in range(-4, 5)) / 9

# ---------------------------------------------------------------- head
# The skull matches the KayKit head: round seen from above, squared off top and bottom.
HC, HR, HZ, HPOW = Vector((0, 0, 1.66)), 0.45, 0.45, 4.0
def hp(az, el, k=1.0):
    """A point on the head: az degrees from the front (+ = his left), el degrees above the middle, k = distance factor."""
    a, e = rad(az), rad(el); c, s = cos(e), sin(e)
    n = (abs(c) ** HPOW + abs(s) ** HPOW) ** (-1 / HPOW)
    return HC + Vector((k * HR * c * n * sin(a), -k * HR * c * n * cos(a), k * HZ * s * n))
new_head = []
def shell(name, material, fn, us, vs, k, rim=(1, 1, 1, 1), sink=0.97, bone='head', shift=None):
    """A layer lying on the head. fn(u, v) -> (az, el) or (az, el, k)."""
    def point(u, v, sunk):
        r = fn(u, v); return hp(r[0], r[1], sink if sunk else (r[2] if len(r) > 2 else k))
    bm = grid_mesh(point, us, vs, rim)
    if shift: bmesh.ops.translate(bm, verts=bm.verts, vec=shift)
    new_head.append(finish(bm, name, material, bone, flip_from=HC + (shift or Vector())))
def disc(name, material, az, el, da, de, k, n=20, bone='head', shift=None, sink=0.97, edge=None):
    """An ellipse lying on the head, centered at (az, el), half-sizes (da, de) in degrees. edge: dome down to this k at the rim."""
    fn = lambda u, v: (az + da * v * cos(u) / cos(rad(el)), el + de * v * sin(u), k if edge is None else edge + (k - edge) * (1 - v ** 3))
    shell(name, material, fn, linspace(0, 2 * pi, n + 1), [0, 0.5, 1] if edge is None else [0, 0.35, 0.6, 0.8, 0.92, 1], k, rim=(0, 0, 0, 1), bone=bone, shift=shift, sink=sink)

shell('skull', 'skin', lambda u, v: (u, v), linspace(-180, 180, 41), linspace(-90, 90, 31), 1.0, rim=(0, 0, 0, 0))

# hair: short and faded on the sides and back, longer on top and slicked back at an angle toward his left, with a modest lift above the forehead
HAIRLINE = [(0, 35), (30, 34), (45, 26), (60, 18), (70, 15), (95, 11), (130, 5), (180, 3)]                              # where the dark hair stops
FADE_MID = [(50, 23), (60, 12), (75, 6), (100, -3), (130, -12), (180, -14)]                                   # dark fade stops
FADE_LOW = [(54, 23), (62, 5), (70, -7), (80, -7), (85, 5), (100, 5), (108, -20), (120, -36), (180, -40)]     # light fade stops: sideburn, over the ear, nape
def cap(u, v):
    line = curve(HAIRLINE, abs(u)); return u, line + (90 - line) * v
shell('hair_cap', 'hair', cap, linspace(-180, 180, 49), linspace(0, 1, 9), 1.04, rim=(0, 0, 1, 0))
def band(top, bottom, soft):
    def fn(u, v):
        t, b = curve(top, abs(u)) + 2, curve(bottom, abs(u), soft)
        return u, t + (min(b, t) - t) * v
    return fn
for side in (-1, 1):
    az = [side * a for a in linspace(48, 180, 45)]
    shell(f'hair_fade1_{side}', 'fade1', band(HAIRLINE, FADE_MID, 6), az, linspace(0, 1, 5), 1.036, rim=(1, 0, 0, 1))
    shell(f'hair_fade2_{side}', 'fade2', band(FADE_MID, FADE_LOW, 3), az, linspace(0, 1, 6), 1.018, rim=(1, 0, 0, 1))
def unit(az, el): a, e = rad(az), rad(el); return Vector((sin(a) * cos(e), -cos(a) * cos(e), sin(e)))
def top_hair(u, v):
    """u: -1 at the right edge of the top, 1 at the left. v: 0 at the forehead, 1 at the back of the crown."""
    d = unit(43 * u - 8, 32 - 6 * u * u).lerp(unit(145 - 50 * u, 24), v).normalized()  # each strand runs from the hairline back and across to his left
    rise = smooth(0, 0.12, v) * (1 - 0.94 * smooth(0.14, 0.85, v))                  # stands up off the forehead, lies flat by the crown
    width = (1 - 0.5 * (u + 0.2) ** 2) * (1 - 0.7 * smooth(0.75, 1, abs(u)))        # tallest just right of the middle, where it is combed from
    comb = 0.035 * (1 - abs(sin(pi * 4.5 * u))) ** 2 * smooth(0.03, 0.12, v)        # grooves left by the comb
    return math.degrees(math.atan2(d.x, -d.y)), math.degrees(math.asin(d.z)), 1.06 + 0.03 * smooth(0, 0.1, v) + 0.27 * rise * width - comb
shell('hair_top', 'hair', top_hair, linspace(-1, 1, 55), linspace(0, 1, 33), 1.07)

# beard: jaw to chin, up the cheeks to the sideburns, across the lip as a moustache
BEARD_TOP = [(0, -19), (14, -19.5), (24, -25), (36, -31), (48, -31), (60, -24), (70, -13), (76, -6), (80, -6)]
def beard(u, v):
    top = curve(BEARD_TOP, abs(u), 5); el = top + (-86 - top) * v
    return u, el, 1.045 + 0.04 * smooth(-30, -60, el) * max(0, cos(rad(u)))  # fuller at the chin
shell('beard', 'beard', beard, linspace(-80, 80, 41), linspace(0, 1, 9), 1.045)

# mouth: a wide open grin, upper teeth, tongue
MW, MTOP = 21, -27.5
def mouth_fn(v0, v1, w=1.0):
    def fn(u, v):
        top, bot = MTOP - 1.5 * (1 - u * u), MTOP - 15 * math.sqrt(max(0, 1 - u * u)) - 0.01
        return MW * w * u, top + (bot - top) * (v0 + (v1 - v0) * v)
    return fn
US = [sin(x) for x in linspace(-pi / 2, pi / 2, 21)]
shell('mouth', 'mouth', mouth_fn(0, 1), US, linspace(0, 1, 5), 1.085, sink=1.04)
shell('teeth', 'white', mouth_fn(0.03, 0.42, 0.93), US, linspace(0, 1, 3), 1.098, sink=1.075)
disc('tongue', 'tongue', 0, -38.5, 8, 2.6, 1.094, n=14, sink=1.075)

for s in (-1, 1):
    # eyes: big and green, in the KayKit manner (no whites): lash rim, iris, pupil, glint
    disc(f'lash{s}', 'pupil', s * 26, -6.2, 9.6, 11.6, 1.014)
    disc(f'iris{s}', 'iris', s * 26, -7, 8.2, 10.0, 1.03)
    disc(f'pupil{s}', 'pupil', s * 26, -7.6, 4.8, 6.2, 1.045)
    disc(f'glint{s}', 'white', s * 26 - 3.2, -3.2, 2.6, 2.8, 1.058, n=10)
    # brows: thick, dark, arched
    def brow(u, v, s=s): return s * (8 + 34 * u), 8.5 + 22 * u * (1 - u) - 2.5 * u + (v - 0.5) * (7.4 - 2.8 * u)
    shell(f'brow{s}', 'brow', brow, linspace(0, 1, 9), linspace(0, 1, 3), 1.055)
    # eyelids, modeled shut and then pushed back inside the head; the "lids" bone slides them out to blink or sleep
    back = Vector((0, 0.16, 0))
    disc(f'lid{s}', 'skin', s * 26, -6.4, 10.8, 13.0, 1.085, bone='lids', shift=back, edge=1.02)
    def lash(u, v, s=s): return s * 26 + 8.6 * u, -6.5 - 4.5 * (1 - u * u) + (v - 0.5) * 3.0
    shell(f'lidline{s}', 'pupil', lash, linspace(-1, 1, 11), linspace(0, 1, 3), 1.1, sink=1.08, bone='lids', shift=back)

# ---------------------------------------------------------------- shirt: bare neck, open collar, placket, buttons
# Deleting the cowl left the tunic open at the neck with a V in front: fill it with skin, lay a collar along its edge.
from mathutils.bvhtree import BVHTree
RAISE = {(0, -0.295, 0.896): (0, -0.255, 0.99), (0.09, -0.269, 0.958): (0.075, -0.235, 1.03), (-0.09, -0.269, 0.958): (-0.075, -0.235, 1.03)}
for v in body.data.vertices:  # a higher neckline: lift the three vertices at the foot of the V
    for old, new in RAISE.items():
        if (v.co - Vector(old)).length < 0.01: v.co = new
for v in body.data.vertices:  # a trimmer build than the KayKit barrel: full width at the shoulders, narrower from the ribs down
    slim = smooth(1.12, 0.78, v.co.z); v.co.x *= 1 - 0.18 * slim; v.co.y *= 1 - 0.22 * slim
from mathutils.kdtree import KDTree
kd = KDTree(len(body.data.vertices))
for v in body.data.vertices: kd.insert(v.co, v.index)
kd.balance()
def like_body(co):  # new shirt parts move with the nearest bit of the original body
    v = body.data.vertices[kd.find(co)[1]]
    return {body.vertex_groups[g.group].name: g.weight for g in v.groups if g.weight > 0}
bm = bmesh.new(); bm.from_mesh(body.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.normal_update()
def front(x, z, lift=0.0): return Vector((x, surface.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))[0].y - lift, z))
holes, seen = [], set()
for e0 in bm.edges:
    if not e0.is_boundary or e0 in seen: continue
    loop, cur = [e0.verts[0]], e0.verts[1]; seen.add(e0)
    while cur != loop[0]:
        loop.append(cur); e = next(e for e in cur.link_edges if e.is_boundary and e not in seen); seen.add(e); cur = e.other_vert(cur)
    holes.append([(v.co.copy(), v.normal.copy(), v) for v in loop])
neck = [h[:2] for h in max(holes, key=lambda h: max(p[0].z for p in h))]
slot = next(h for h in holes if all(0.78 < p[0].z < 0.86 for p in h))  # where the chest strap sat
bm.faces.new([p[2] for p in slot]); slot = [p[:2] for p in slot]
surface = BVHTree.FromBMesh(bm)  # with the strap's slot closed, so the placket and buttons can lie across it
bm.free()
new_body = []
def solid(name, material, faces, flip_from=None):
    """faces: lists of Vectors."""
    bm = bmesh.new()
    for f in faces:
        try: bm.faces.new([bm.verts.new(c) for c in f])
        except ValueError: pass
    new_body.append(finish(bm, name, material, like_body, flip_from=flip_from))
solid('slot_fill', 'shirt', [[p for p, n in slot]], flip_from=Vector((0, 0, 0.8)))
cloth = {l.vertex_index: body.data.corner_normals[l.index].vector.copy() for l in body.data.loops}
new_body[-1].data.normals_split_custom_set_from_vertices([cloth[kd.find(v.co)[1]] for v in new_body[-1].data.vertices])  # shade the patch like the cloth round it, or it reads as a badge
N = len(neck); C = sum((p for p, n in neck), Vector()) / N
ring = [Vector((0.16 * p.x / max(0.01, math.hypot(p.x, p.y - 0.01)), 0.01 + 0.14 * (p.y - 0.01) / max(0.01, math.hypot(p.x, p.y - 0.01)), 1.165)) for p, n in neck]
solid('neck', 'skin', [[neck[i][0], neck[(i + 1) % N][0], ring[(i + 1) % N], ring[i]] for i in range(N)]
      + [[ring[i], ring[(i + 1) % N], ring[(i + 1) % N] + Vector((0, 0, 0.14)), ring[i] + Vector((0, 0, 0.14))] for i in range(N)], flip_from=Vector((0, 0, 0.9)))
low = min(range(N), key=lambda i: neck[i][0].z); faces = []
def collar_ring(i):
    p, n = neck[i]; tan = (neck[(i + 1) % N][0] - neck[i - 1][0]).normalized(); out = tan.cross(n).normalized()
    if out.dot(p - C) < 0: out = -out
    w = 0.0 if i == low else 0.10 - 0.045 * smooth(1.0, 1.14, p.z)  # two points at the front, narrower round the back
    return [p - n * 0.012, p + n * 0.034, p + out * w + n * 0.03, p + out * w - n * 0.004]
rings = [collar_ring(i) for i in range(N)]
for i in range(N):
    a, b = rings[i], rings[(i + 1) % N]
    faces += [[a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4]] for j in range(4)]
solid('collar', 'shirt_l', faces)
ZS = linspace(0.655, 0.995, 9); PW = 0.036
rows = [[front(-PW, z, -0.006), front(-PW, z, 0.012), front(PW, z, 0.012), front(PW, z, -0.006)] for z in ZS]
solid('placket', 'shirt_l', [[a[j], a[j + 1], b[j + 1], b[j]] for a, b in zip(rows, rows[1:]) for j in range(3)] + [rows[-1]], flip_from=Vector((0, 0, 0.8)))
for z in (0.93, 0.85, 0.77, 0.69):  # collar to belt
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=4, radius=1, matrix=Matrix.Translation(front(0, z, 0.016)) @ Matrix.Diagonal((0.021, 0.011, 0.021, 1)))
    new_body.append(finish(bm, f'button{z}', 'button', like_body))

# ---------------------------------------------------------------- join
def join(target, extra):
    bpy.ops.object.select_all(action='DESELECT')
    for o in extra: o.select_set(True)
    target.select_set(True); bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
join(head, new_head); join(body, new_body)
for o in list(bpy.data.objects):
    if o.name.startswith('Rogue_'): o.name = o.data.name = o.name.replace('Rogue_', 'Owner_')

# ---------------------------------------------------------------- rig and actions
bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
eb = rig.data.edit_bones.new('lids'); eb.head, eb.tail, eb.parent = (0, -0.2, 1.6), (0, -0.2, 1.72), rig.data.edit_bones['head']
bpy.ops.object.mode_set(mode='OBJECT')

KEEP = {'Idle': 'Idle', 'Walking_A': 'Walk', 'Running_A': 'Run', 'Sit_Chair_Idle': 'Sit', 'Lie_Idle': 'Lie',  # the game matches clips by these names
        'Cheer': 'Wave', 'Spellcast_Shoot': 'Point', 'Sit_Floor_Idle': 'SitFloor'}  # the plain page's tour (src/plain.js)
ad = rig.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
ad.action = None
for a in list(bpy.data.actions):
    if a.name not in KEEP: bpy.data.actions.remove(a)
for a in list(bpy.data.actions): a.name = KEEP[a.name]; a.use_fake_user = True
scene = bpy.context.scene
def use(name):
    act = bpy.data.actions[name]; ad.action = act; ad.action_slot = act.slots[0]
    return act, int(act.frame_range[0]), int(act.frame_range[1])

# eyelids: a blink in Idle and Sit, shut for the whole of Lie
lids = rig.pose.bones['lids']; SHUT = rig.data.bones['lids'].matrix_local.to_3x3().inverted() @ Vector((0, -0.16, 0))
def lid_keys(name, shut_frames):
    act, f0, f1 = use(name)
    for f in range(f0, f1 + 1):
        lids.location = SHUT if shut_frames(f, f0, f1) else (0, 0, 0); lids.keyframe_insert('location', frame=f)
lid_keys('Idle', lambda f, f0, f1: f0 + (f1 - f0) * 0.7 <= f < f0 + (f1 - f0) * 0.7 + 3)
lid_keys('Sit', lambda f, f0, f1: f0 + (f1 - f0) * 0.4 <= f < f0 + (f1 - f0) * 0.4 + 3)
lid_keys('Lie', lambda f, f0, f1: True)

# Sit: the chair idle rests his hands in his lap; put the forearms out over a keyboard instead, fingers going
act, f0, f1 = use('Sit')
def aim(pb, direction):
    """Point a bone along direction (armature space), by the shortest turn from its rest pose."""
    rest = pb.bone.matrix_local.to_3x3(); q = (pb.bone.tail_local - pb.bone.head_local).normalized().rotation_difference(Vector(direction).normalized())
    pb.matrix = Matrix.Translation(pb.matrix.translation) @ (q.to_matrix() @ rest).to_4x4()
    bpy.context.view_layer.update(); pb.keyframe_insert('rotation_quaternion', frame=scene.frame_current)
for f in range(f0, f1 + 1):
    scene.frame_set(f); tap = 0.09 * sin(2 * pi * (f - f0) / (f1 - f0) * round((f1 - f0) / 8))  # a whole number of taps, so the loop closes
    for s, side in ((1, 'l'), (-1, 'r')):
        aim(rig.pose.bones[f'upperarm.{side}'], (s * 0.22, -0.34, -0.92))
        aim(rig.pose.bones[f'lowerarm.{side}'], (-s * 0.10, -0.97, 0.10 + s * tap))
        for n in (f'wrist.{side}', f'hand.{side}'):
            rig.pose.bones[n].rotation_quaternion = (1, 0, 0, 0); rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=f)

for name in KEEP.values():  # stashed, muted tracks: the glTF exporter writes one clip per action
    t = ad.nla_tracks.new(); t.name = name; t.strips.new(name, 0, bpy.data.actions[name]); t.mute = True
use('Idle'); scene.frame_start, scene.frame_end = 0, int(bpy.data.actions['Idle'].frame_range[1]); scene.frame_set(0)

def export(glb=ROOT + '/public/models/owner.glb'):
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects: o.select_set(o == rig or o.name.startswith('Owner_'))
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='ACTIONS',
                              export_yup=True, export_skins=True, export_materials='EXPORT', export_cameras=False, export_lights=False)
