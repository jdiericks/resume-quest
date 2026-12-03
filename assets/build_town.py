# Builds every building, prop and piece of room dressing for Portfolio Quest, saves assets/town.blend and
# exports one .glb per model to public/models/props/. Run it in a background Blender, never in a session
# with other work open (it starts from an empty file):
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python assets/build_town.py
#   ... -- --preview <dir>   also renders contact sheets from the game's camera angle
#   ... -- --only sofa,rug   export just these (the .blend still gets everything)
#   ... -- --show dog,rug    with --preview: render only the sheets holding these
#
# Models are written in GAME coordinates: x right, y up, +z toward the camera (the front), 1 unit = 1 tile,
# origin at floor centre. Materials are flat colours; a material whose name starts with "Glow" is drawn
# unlit by the game, and "Tint" takes the colour of the item that uses the model (src/models.js).
import bpy, bmesh, math, os, random, sys
from contextlib import contextmanager
from mathutils import Matrix, Vector

if bpy.data.filepath and os.path.basename(bpy.data.filepath) != 'town.blend':
    raise SystemExit('build_town.py wipes the scene: run it in a background Blender, not in ' + bpy.data.filepath)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'public', 'models', 'props'))
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
arg = lambda k: ARGS[ARGS.index(k) + 1] if k in ARGS else None
pi = math.pi

COLORS = dict(
    Wood='#6b4a3a', WoodDark='#5a3a2a', WoodLight='#8a6248', Dark='#1b2230', Steel='#8a8f98', SteelDark='#565b66',
    Navy='#2a2f45', Plum='#3b3660', Mauve='#5a4a5e', Cream='#fbf7f2', Paper='#e9e6f5', Ice='#cfd8ff', Ink='#15121c',
    Black='#23232a', Charcoal='#41414e', Pink='#ff4fa3', Cyan='#4fd1ff', Green='#39ff88', Yellow='#ffd166', Purple='#c084fc',
    Leaf='#2a8a6a', LeafDark='#1f6b5a', Bark='#3a2a3f', Teal='#1f3b4a', Terracotta='#b0563f', Caramel='#d9a05b', Stone='#5a4a5e',
    HouseWall='#3d3360', HouseWall2='#4a3f73', HouseTrim='#7b6aa8', HouseRoof='#4b2a6b', HouseRoofDark='#3a1f55',
    OfficeWall='#243044', OfficeDark='#161d2a', OfficeRoof='#0f3b33', CafeWall='#4a3434', CafeDark='#3a2a2a', CafeRoof='#7a3b2e',
    Tint='#3a3f6b',
    GlowPink='#ff4fa3', GlowCyan='#4fd1ff', GlowGreen='#39ff88', GlowYellow='#ffd166', GlowWarm='#ffe9a8', GlowSky='#8fd3ff',
    GlowTint='#4fd1ff', GlowScreen='#06100c', GlowMirror='#9ff0ff', GlowWhite='#ffffff', GlowRed='#ff2d6f',
)

def G(x, y, z):  # game (y up, +z front) -> Blender (z up, -y front)
    return Vector((x, -z, y))

def linear(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    col = linear(COLORS[name])
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = col
    bsdf.inputs['Roughness'].default_value = 1
    if name.startswith('Glow'):
        bsdf.inputs['Emission Color'].default_value = col
        bsdf.inputs['Emission Strength'].default_value = 1
    m.diffuse_color = col
    return m

def xf(pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):  # three.js conventions: Euler XYZ, scale (x, y, z)
    R = Matrix.Rotation(rot[0], 4, G(1, 0, 0)) @ Matrix.Rotation(rot[1], 4, G(0, 1, 0)) @ Matrix.Rotation(rot[2], 4, G(0, 0, 1))
    return Matrix.Translation(G(*pos)) @ R @ Matrix.Diagonal((scale[0], scale[2], scale[1], 1))

MODELS = []

class Model:
    def __init__(s, name):
        s.name, s.bm, s.mats, s.stack = name, bmesh.new(), [], [Matrix.Identity(4)]
        MODELS.append(s)

    @contextmanager
    def at(s, pos=(0, 0, 0), rot=(0, 0, 0)):
        s.stack.append(s.stack[-1] @ xf(pos, rot)); yield; s.stack.pop()

    def _mi(s, mat):
        if mat not in s.mats: s.mats.append(mat)
        return s.mats.index(mat)

    def _done(s, verts, mat, M):
        faces = list({f for v in verts for f in v.link_faces})
        bmesh.ops.recalc_face_normals(s.bm, faces=faces)
        i = s._mi(mat)
        for f in faces: f.material_index = i; f.smooth = True  # edges sharper than 38 degrees are split in finish()
        bmesh.ops.transform(s.bm, matrix=s.stack[-1] @ M, verts=verts)

    def box(s, w, h, d, mat, x=0, y=0, z=0, rot=(0, 0, 0), taper=(1, 1)):  # taper: scale of the top face in x, z
        vs = bmesh.ops.create_cube(s.bm, size=1)['verts']
        for v in vs:
            if v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
        s._done(vs, mat, xf((x, y, z), rot, (w, h, d)))

    def lathe(s, profile, mat, x=0, y=0, z=0, seg=10, rot=(0, 0, 0), mats=None):  # profile: (radius, height) bottom to top
        bm, rings, sides = s.bm, [], []
        for r, py in profile:
            rings.append([bm.verts.new((0, 0, py))] if r < 1e-6 else [bm.verts.new((r * math.cos(k * 2 * pi / seg), r * math.sin(k * 2 * pi / seg), py)) for k in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for k in range(seg):
                k2 = (k + 1) % seg
                if len(a) == 1 and len(b) == 1: continue
                vs = (a[0], b[k], b[k2]) if len(a) == 1 else (a[k], b[0], a[k2]) if len(b) == 1 else (a[k], a[k2], b[k2], b[k])
                sides.append((bm.faces.new(vs), k))
        for ring in (rings[0], rings[-1]):
            if len(ring) > 1: bm.faces.new(ring)
        s._done([v for ring in rings for v in ring], mat, xf((x, y, z), rot))
        if mats:
            for f, k in sides: f.material_index = s._mi(mats[k % len(mats)])

    def cyl(s, r, h, mat, x=0, y=0, z=0, seg=10, r2=None, rot=(0, 0, 0), mats=None):  # r bottom, r2 top; centred like three.js
        s.lathe([(r, -h / 2), (r if r2 is None else r2, h / 2)], mat, x, y, z, seg, rot, mats)

    def prism(s, pts, depth, mat, x=0, y=0, z=0, rot=(0, 0, 0)):  # polygon in the x/y plane, extruded along z
        bm = s.bm
        f = [bm.verts.new(G(px, py, depth / 2)) for px, py in pts]; b = [bm.verts.new(G(px, py, -depth / 2)) for px, py in pts]
        bm.faces.new(f); bm.faces.new(b[::-1])
        for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((f[i], b[i], b[j], f[j]))
        s._done(f + b, mat, xf((x, y, z), rot))

    def ico(s, r, mat, x=0, y=0, z=0, scale=(1, 1, 1), sub=1, rot=(0, 0, 0)):
        vs = bmesh.ops.create_icosphere(s.bm, subdivisions=sub, radius=r)['verts']
        s._done(vs, mat, xf((x, y, z), rot, scale))

    def finish(s, collection):
        for e in s.bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.66: e.smooth = False
        me = bpy.data.meshes.new(s.name); s.bm.to_mesh(me); s.tris = sum(len(f.verts) - 2 for f in s.bm.faces); s.bm.free()
        for m in s.mats: me.materials.append(material(m))
        s.ob = bpy.data.objects.new(s.name, me); collection.objects.link(s.ob)
        return s.ob


# ---------- shared bits ----------
def win(m, x, y, z, w, h, glow='GlowWarm', trim='HouseTrim', sill=True, cross=True):
    m.box(w + 0.14, h + 0.14, 0.08, trim, x, y, z + 0.02)
    m.box(w, h, 0.03, glow, x, y, z + 0.055)
    if cross: m.box(0.05, h, 0.03, trim, x, y, z + 0.065); m.box(w, 0.05, 0.03, trim, x, y, z + 0.065)
    if sill: m.box(w + 0.26, 0.06, 0.16, trim, x, y - h / 2 - 0.09, z + 0.07)

def pot(m, x, y, z, r=0.2, h=0.3, mat='Terracotta'):
    m.cyl(r * 0.75, h, mat, x, y + h / 2, z, seg=8, r2=r)
    m.cyl(r * 1.1, h * 0.2, mat, x, y + h * 0.95, z, seg=8)
    m.cyl(r * 0.85, 0.02, 'WoodDark', x, y + h * 1.06, z, seg=8)
    m.cyl(r * 0.9, h * 0.12, 'GlowGreen', x, y + h * 0.5, z, seg=8)  # every pot in town has a glowing sensor band

# ---------- nature meets tech: things that grow on a model, things that glow in it ----------
def ivy(m, x, y, z, h, seed=1, lean=0.0, n=None):  # a creeper on a surface facing +z: stem from (x, y) up h, leaves either side
    r = random.Random(seed); n = n or max(3, int(h / 0.16))
    m.box(0.03, h, 0.02, 'LeafDark', x + lean * h / 2, y + h / 2, z + 0.01, (0, 0, -lean))
    for i in range(n):
        t = (i + 0.5) / n
        m.box(0.17, 0.12, 0.04, 'Leaf' if i % 3 else 'LeafDark', x + lean * h * t + r.uniform(-0.09, 0.09), y + h * t, z + 0.03, (0, 0, r.uniform(-0.8, 0.8)))

def trace(m, pts, glow='GlowCyan', t=0.03):  # a circuit trace through axis-aligned points, ending in a node
    for a, b in zip(pts, pts[1:]):
        m.box(abs(b[0] - a[0]) + t, abs(b[1] - a[1]) + t, abs(b[2] - a[2]) + t, glow, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    m.box(t * 2.4, t * 2.4, t * 2.4, glow, *pts[-1])

def moss(m, x, y, z, w, d, seed=1, n=4, s=1.0):  # low green pads on a top surface
    r = random.Random(seed)
    for i in range(n): m.box(r.uniform(0.14, 0.24) * s, 0.04, r.uniform(0.1, 0.18) * s, 'Leaf' if i % 2 else 'LeafDark', x + r.uniform(-w / 2, w / 2), y + 0.02, z + r.uniform(-d / 2, d / 2), (0, r.uniform(0, 3), 0))

def sprout(m, x, y, z, s=1.0):
    m.box(0.02 * s, 0.12 * s, 0.02 * s, 'LeafDark', x, y + 0.06 * s, z)
    for sx in (-1, 1): m.box(0.1 * s, 0.03 * s, 0.06 * s, 'Leaf', x + sx * 0.05 * s, y + 0.13 * s, z, (0, 0, sx * 0.5))

def shroom(m, x, y, z, glow='GlowPink', s=1.0):
    m.cyl(0.025 * s, 0.08 * s, 'Cream', x, y + 0.04 * s, z, 6)
    m.lathe([(0.08 * s, y + 0.07 * s), (0.05 * s, y + 0.11 * s), (0, y + 0.13 * s)], glow, x, 0, z, 6)

def bush(m, x, y, z, r=0.25, a='Leaf', b='LeafDark'):
    m.ico(r, a, x, y, z)
    m.ico(r * 0.7, b, x - r * 0.65, y - r * 0.3, z + r * 0.3)
    m.ico(r * 0.75, b, x + r * 0.65, y - r * 0.2, z - r * 0.2)
    m.ico(r * 0.6, a, x + r * 0.1, y + r * 0.75, z + r * 0.1)

def stool(m, x, z, seat='Terracotta', h=0.45):
    m.lathe([(0.16, 0), (0.16, 0.03), (0.04, 0.06)], 'SteelDark', x, 0, z, seg=8)
    m.cyl(0.03, h - 0.08, 'Steel', x, h / 2, z, seg=6)
    m.cyl(0.17, 0.07, seat, x, h, z, seg=10)

def table(m, x, z, top='WoodLight', r=0.45, h=0.72):
    m.lathe([(0.24, 0), (0.24, 0.03), (0.05, 0.08)], 'SteelDark', x, 0, z, seg=10)
    m.cyl(0.045, h - 0.06, 'Steel', x, h / 2, z, seg=6)
    m.cyl(r, 0.06, top, x, h, z, seg=12)

def cup(m, x, y, z, mat='Cream', r=0.06):
    m.cyl(r * 0.75, r * 1.7, mat, x, y + r * 0.85, z, seg=8, r2=r)


# ---------- furniture and exhibits (sizes match the code-built ones in src/props.js) ----------
def bookshelf():
    m = Model('bookshelf')
    m.box(1.4, 2.0, 0.06, 'WoodDark', 0, 1.0, -0.22)
    for x in (-0.66, 0.66): m.box(0.08, 2.0, 0.5, 'Wood', x, 1.0, 0)
    m.box(1.5, 0.08, 0.56, 'Wood', 0, 2.0, 0)
    m.box(1.4, 0.12, 0.5, 'WoodDark', 0, 0.06, 0)
    for y in (0.68, 1.3): m.box(1.26, 0.06, 0.44, 'Wood', 0, y, 0.01)
    rnd = random.Random(7)
    cols = ['Pink', 'Cyan', 'Green', 'Yellow', 'Purple', 'Cream', 'Plum', 'Terracotta']
    for row, y0 in enumerate((0.12, 0.71, 1.33)):
        x = -0.6
        while True:
            w, h = rnd.uniform(0.08, 0.16), rnd.uniform(0.32, 0.5)
            if x + w > (0.12 if row == 1 else 0.6): break
            m.box(w, h, 0.32, rnd.choice(cols), x + w / 2, y0 + h / 2, 0.04)
            x += w + 0.015
    m.box(0.36, 0.07, 0.28, 'Purple', 0.38, 0.745, 0.04); m.box(0.32, 0.06, 0.26, 'Cream', 0.39, 0.81, 0.04)
    m.ico(0.09, 'GlowCyan', 0.39, 0.93, 0.04)
    pot(m, -0.4, 2.04, 0, 0.13, 0.16); m.ico(0.2, 'Leaf', -0.4, 2.36, 0, (1, 0.8, 1))
    m.box(0.32, 0.07, 0.24, 'Cyan', 0.35, 2.075, 0, (0, 0.2, 0))

def laptop():
    m = Model('laptop')
    m.box(1.2, 0.06, 0.75, 'Wood', 0, 0.67, 0)
    for x in (-0.52, 0.52):
        for z in (-0.3, 0.3): m.box(0.07, 0.64, 0.07, 'WoodDark', x, 0.32, z)
    m.box(1.0, 0.05, 0.05, 'WoodDark', 0, 0.22, -0.3)
    m.box(0.9, 0.06, 0.6, 'Dark', 0, 0.73, 0)
    m.box(0.74, 0.012, 0.3, 'Navy', 0, 0.762, -0.02); m.box(0.26, 0.012, 0.14, 'SteelDark', 0, 0.762, 0.2)
    m.box(0.9, 0.6, 0.05, 'Dark', 0, 1.05, -0.3, (-0.25, 0, 0))
    m.box(0.8, 0.5, 0.01, 'GlowScreen', 0, 1.057, -0.272, (-0.25, 0, 0))
    cup(m, 0.53, 0.7, 0.2, 'Pink', 0.07)

def bed():  # the sleeper rests at y 0.545 (BED in src/characters.js): that is the top of the blanket
    m = Model('bed')
    m.box(1.5, 0.22, 2.3, 'WoodDark', 0, 0.19, 0)
    for x in (-0.68, 0.68):
        for z in (-1.08, 1.08): m.box(0.13, 0.3, 0.13, 'Wood', x, 0.15, z)
    m.box(1.4, 0.16, 2.2, 'Paper', 0, 0.38, 0)
    m.box(1.46, 0.25, 1.5, 'Tint', 0, 0.42, 0.37)
    m.box(1.46, 0.04, 0.22, 'Cream', 0, 0.53, -0.42)
    m.box(1.0, 0.12, 0.45, 'Cream', 0, 0.5, -0.8)
    m.box(1.5, 1.0, 0.1, 'Wood', 0, 0.5, -1.15); m.box(1.6, 0.08, 0.16, 'WoodDark', 0, 1.02, -1.15)
    m.box(1.3, 0.5, 0.03, 'WoodDark', 0, 0.7, -1.09)
    m.box(1.5, 0.5, 0.08, 'Wood', 0, 0.25, 1.15)

def window():
    m = Model('window')
    m.box(1.3, 1.1, 0.08, 'Paper', 0, 1.5, 0)
    m.box(1.1, 0.9, 0.02, 'GlowSky', 0, 1.5, 0.04)
    m.cyl(0.11, 0.01, 'GlowWhite', 0.3, 1.74, 0.052, 10, rot=(pi / 2, 0, 0))
    m.box(0.06, 0.9, 0.05, 'Paper', 0, 1.5, 0.06); m.box(1.1, 0.06, 0.05, 'Paper', 0, 1.5, 0.06)
    m.box(1.7, 0.06, 0.08, 'WoodDark', 0, 2.14, 0.05)
    for x in (-0.76, 0.76): m.box(0.22, 1.25, 0.06, 'Plum', x, 1.5, 0.05)
    m.box(1.4, 0.08, 0.35, 'Wood', 0, 0.92, 0.15)
    for x in (-0.55, 0.55): m.box(0.06, 0.2, 0.26, 'WoodDark', x, 0.8, 0.12)
    pot(m, -0.45, 0.96, 0.15, 0.12, 0.18); m.ico(0.17, 'Leaf', -0.45, 1.3, 0.15)
    pot(m, 0.0, 0.96, 0.18, 0.09, 0.13, 'Cream'); m.box(0.04, 0.28, 0.04, 'LeafDark', 0, 1.22, 0.18); m.ico(0.09, 'Pink', 0, 1.4, 0.18)
    pot(m, 0.45, 0.96, 0.15, 0.1, 0.15, 'Navy'); m.box(0.1, 0.3, 0.1, 'Leaf', 0.45, 1.27, 0.15); m.box(0.07, 0.12, 0.07, 'Leaf', 0.53, 1.3, 0.15)

def terminal():  # the owner sits on the chair: seat top 0.54 at z 0.9 (src/characters.js)
    m = Model('terminal')
    m.box(1.9, 0.08, 0.95, 'Dark', 0, 0.76, 0)
    m.box(1.9, 0.03, 0.03, 'GlowGreen', 0, 0.735, 0.47)
    m.box(0.08, 0.72, 0.8, 'Steel', -0.86, 0.36, 0)
    m.box(0.45, 0.72, 0.8, 'Navy', 0.68, 0.36, 0)
    for y in (0.58, 0.36, 0.14):
        m.box(0.39, 0.18, 0.02, 'Dark', 0.68, y, 0.41); m.box(0.14, 0.03, 0.03, 'Steel', 0.68, y + 0.03, 0.43)
    m.box(1.3, 0.4, 0.04, 'Navy', -0.18, 0.5, -0.42)
    m.box(0.26, 0.52, 0.6, 'Ink', -0.58, 0.28, -0.05); m.box(0.03, 0.4, 0.02, 'GlowGreen', -0.58, 0.3, 0.26); m.box(0.1, 0.03, 0.02, 'GlowPink', -0.52, 0.5, 0.26)
    m.box(0.5, 0.04, 0.3, 'Navy', 0, 0.82, -0.25); m.box(0.08, 0.3, 0.06, 'Steel', 0, 0.97, -0.3)
    m.box(1.14, 0.74, 0.07, 'Dark', 0, 1.45, -0.26); m.box(1.0, 0.6, 0.01, 'GlowScreen', 0, 1.45, -0.222)
    m.box(0.7, 0.03, 0.24, 'Navy', 0, 0.815, 0.15); m.box(0.62, 0.012, 0.17, 'Steel', 0, 0.835, 0.15)
    m.box(0.3, 0.01, 0.3, 'Plum', 0.54, 0.805, 0.14); m.box(0.1, 0.035, 0.16, 'Paper', 0.54, 0.825, 0.14)
    cup(m, -0.64, 0.8, 0.12, 'Pink', 0.07)
    m.box(0.28, 0.03, 0.36, 'Yellow', -0.62, 0.815, -0.24, (0, 0.3, 0))
    m.cyl(0.1, 0.03, 'Steel', 0.76, 0.815, -0.3, 8); m.box(0.03, 0.45, 0.03, 'Steel', 0.76, 1.04, -0.3)
    m.box(0.3, 0.05, 0.12, 'Steel', 0.64, 1.27, -0.3); m.box(0.22, 0.02, 0.08, 'GlowWarm', 0.64, 1.24, -0.3)
    m.lathe([(0.32, 0.02), (0.32, 0.06), (0.06, 0.12)], 'SteelDark', 0, 0, 0.9, 10)
    m.cyl(0.04, 0.34, 'Steel', 0, 0.28, 0.9, 6)
    m.box(0.56, 0.1, 0.52, 'Plum', 0, 0.49, 0.9)
    m.box(0.08, 0.3, 0.05, 'SteelDark', 0, 0.62, 1.18); m.box(0.52, 0.56, 0.08, 'Plum', 0, 0.88, 1.16, (0.08, 0, 0))

def poster():  # the project sheet is Tint; the game hangs the neon title on the dark strip
    m = Model('poster')
    for x, rz in ((-0.4, -0.06), (0.4, 0.06)): m.box(0.06, 1.75, 0.06, 'Wood', x, 0.87, 0.12, (0, 0, rz))
    m.box(0.06, 1.75, 0.06, 'Wood', 0, 0.85, -0.22, (0.25, 0, 0))
    m.box(1.0, 0.05, 0.12, 'WoodDark', 0, 0.66, 0.17); m.box(0.7, 0.05, 0.05, 'WoodDark', 0, 1.6, 0.1)
    m.box(1.1, 0.8, 0.05, 'Cream', 0, 1.1, 0.1)
    m.box(1.0, 0.2, 0.02, 'Ink', 0, 0.8, 0.13)
    m.box(0.84, 0.5, 0.02, 'Tint', 0, 1.2, 0.135)
    m.box(0.7, 0.07, 0.01, 'Ink', 0, 1.38, 0.148); m.box(0.3, 0.22, 0.01, 'Cream', -0.2, 1.17, 0.148)
    for i in range(3): m.box(0.3 - i * 0.06, 0.04, 0.01, 'Ink', 0.2 - i * 0.03, 1.25 - i * 0.08, 0.148)
    m.box(0.04, 0.04, 0.14, 'SteelDark', 0, 1.64, 0.14); m.box(0.5, 0.03, 0.03, 'GlowWarm', 0, 1.66, 0.2)

def menu():  # the game draws "MENU" and the chalk lines on the board, tilted the same -0.12
    m = Model('menu')
    m.box(1.0, 1.3, 0.06, 'Wood', 0, 0.75, 0.08, (-0.12, 0, 0))
    m.box(0.86, 1.14, 0.02, 'Ink', 0, 0.754, 0.115, (-0.12, 0, 0))
    m.box(1.0, 1.3, 0.06, 'WoodDark', 0, 0.74, -0.2, (0.14, 0, 0))
    m.box(1.04, 0.08, 0.14, 'WoodDark', 0, 1.42, -0.04)
    pot(m, 0.62, 0, 0.2, 0.12, 0.16); m.ico(0.15, 'Leaf', 0.62, 0.3, 0.2)

def form():  # order counter: register screen and the ORDER sign are drawn by the game
    m = Model('form')
    m.box(2.2, 0.1, 0.86, 'Ink', 0, 0.05, 0)
    m.box(2.2, 0.8, 0.9, 'Wood', 0, 0.5, 0)
    m.box(2.0, 0.56, 0.03, 'WoodDark', 0, 0.5, 0.455)
    m.box(2.3, 0.08, 1.0, 'CafeDark', 0, 0.93, 0)
    m.box(2.3, 0.03, 0.03, 'GlowCyan', 0, 0.875, 0.5)
    m.box(0.56, 0.06, 0.46, 'Navy', 0.7, 1.0, 0); m.box(0.5, 0.3, 0.4, 'Dark', 0.7, 1.17, 0)
    m.box(0.4, 0.25, 0.01, 'GlowScreen', 0.7, 1.2, 0.203)
    m.box(0.1, 0.14, 0.01, 'Cream', 0.7, 1.38, -0.1); m.box(0.14, 0.03, 0.06, 'Navy', 0.7, 1.33, -0.1)
    m.box(0.36, 0.03, 0.46, 'WoodLight', -0.55, 0.985, 0.1, (0, 0.15, 0)); m.box(0.3, 0.02, 0.38, 'Cream', -0.55, 1.005, 0.1, (0, 0.15, 0))
    m.box(0.03, 0.03, 0.25, 'Pink', -0.28, 0.99, 0.15, (0, -0.4, 0))
    m.lathe([(0.09, 0.97), (0.08, 1.02), (0.0, 1.05)], 'Yellow', 0.15, 0, 0.25, 8); m.ico(0.02, 'Ink', 0.15, 1.06, 0.25)
    m.cyl(0.08, 0.2, 'Ice', -1.0, 1.07, -0.15, 8); m.cyl(0.07, 0.03, 'Yellow', -1.0, 1.12, -0.15, 8)

def tracker():  # old CRT on a stand; the game draws the screen lines
    m = Model('tracker')
    m.box(0.8, 0.5, 0.66, 'Navy', 0, 0.25, 0)
    m.box(0.66, 0.16, 0.02, 'Dark', 0, 0.34, 0.335); m.box(0.2, 0.03, 0.03, 'Steel', 0, 0.34, 0.35); m.box(0.66, 0.08, 0.02, 'Dark', 0, 0.13, 0.335)
    m.box(0.9, 0.9, 0.3, 'Plum', 0, 0.95, 0.25)
    m.box(0.78, 0.78, 0.5, 'Mauve', 0, 0.93, -0.14, (-pi / 2, 0, 0), (0.7, 0.7))
    m.box(0.72, 0.52, 0.01, 'GlowScreen', 0, 0.98, 0.402)
    for x in (0.2, 0.33): m.cyl(0.04, 0.03, 'Steel', x, 0.62, 0.41, 8, rot=(pi / 2, 0, 0))
    m.box(0.05, 0.05, 0.02, 'GlowPink', -0.33, 0.62, 0.405); m.box(0.2, 0.03, 0.01, 'Mauve', -0.1, 0.62, 0.403)
    m.ico(0.07, 'SteelDark', 0, 1.42, 0)
    for sx in (-1, 1): m.cyl(0.015, 0.6, 'Steel', sx * 0.17, 1.66, 0, 6, rot=(0, 0, -sx * 0.5)); m.ico(0.03, 'GlowPink', sx * 0.31, 1.93, 0)

def espresso():
    m = Model('espresso')
    m.box(1.1, 0.08, 0.7, 'Ink', 0, 0.04, 0); m.box(1.1, 0.8, 0.74, 'Wood', 0, 0.48, 0)
    for sx in (-1, 1): m.box(0.48, 0.6, 0.02, 'WoodDark', sx * 0.27, 0.47, 0.375); m.box(0.03, 0.14, 0.03, 'Steel', sx * 0.08, 0.5, 0.39)
    m.box(1.2, 0.06, 0.8, 'CafeDark', 0, 0.91, 0)
    with m.at((0.12, 0.94, 0)):
        m.box(0.8, 0.1, 0.5, 'SteelDark', 0, 0.05, 0); m.box(0.66, 0.02, 0.22, 'Ink', 0, 0.105, 0.12)
        m.box(0.8, 0.4, 0.28, 'Steel', 0, 0.3, -0.11); m.box(0.8, 0.16, 0.5, 'Steel', 0, 0.5, 0)
        m.box(0.84, 0.04, 0.54, 'Terracotta', 0, 0.6, 0)
        for i, c in enumerate(('GlowPink', 'GlowCyan', 'GlowYellow')): m.box(0.06, 0.06, 0.02, c, 0.1 + i * 0.1, 0.5, 0.255)
        m.cyl(0.06, 0.02, 'Cream', -0.25, 0.5, 0.255, 8, rot=(pi / 2, 0, 0)); m.box(0.01, 0.05, 0.01, 'Ink', -0.24, 0.51, 0.268, (0, 0, -0.6))
        for x in (-0.18, 0.18):
            m.cyl(0.07, 0.08, 'SteelDark', x, 0.38, 0.12, 8); m.box(0.04, 0.04, 0.2, 'Ink', x, 0.35, 0.26)
            cup(m, x, 0.115, 0.12, 'Cream', 0.06)
        m.box(0.02, 0.25, 0.02, 'Steel', 0.37, 0.28, 0.2, (0, 0, 0.2))
        for x in (-0.25, -0.08, 0.09): cup(m, x, 0.62, -0.08, 'Cream', 0.06)
    m.cyl(0.08, 0.22, 'Ice', -0.46, 1.05, 0.1, 8); m.cyl(0.085, 0.03, 'Wood', -0.46, 1.17, 0.1, 8)
    m.box(0.14, 0.16, 0.14, 'Pink', -0.44, 1.02, -0.2)

def book():  # guest book on a lectern
    m = Model('book')
    m.box(0.5, 0.06, 0.5, 'WoodDark', 0, 0.03, 0); m.box(0.16, 0.86, 0.16, 'Wood', 0, 0.48, 0)
    with m.at((0, 0.95, 0), (0.3, 0, 0)):
        m.box(0.8, 0.05, 0.6, 'WoodDark'); m.box(0.8, 0.06, 0.04, 'Wood', 0, 0.04, 0.3)
        m.box(0.37, 0.04, 0.5, 'Cream', -0.185, 0.05, 0, (0, 0, 0.1)); m.box(0.37, 0.04, 0.5, 'Cream', 0.185, 0.05, 0, (0, 0, -0.1))
        m.box(0.03, 0.05, 0.56, 'Pink', 0, 0.045, 0.02)
        for i in range(3): m.box(0.24, 0.006, 0.03, 'Ink', -0.19, 0.068, -0.14 + i * 0.1, (0, 0, 0.1))
        m.box(0.03, 0.03, 0.3, 'Ink', 0.3, 0.085, 0.05, (0, 0.3, 0))

def link():  # station clock on a pole, with a booking plate
    m = Model('link')
    m.lathe([(0.22, 0), (0.22, 0.05), (0.07, 0.1)], 'SteelDark', seg=10)
    m.cyl(0.04, 1.1, 'Steel', 0, 0.6, 0, 8)
    m.box(0.5, 0.16, 0.04, 'Yellow', 0, 0.86, 0.04); m.box(0.36, 0.03, 0.01, 'Ink', 0, 0.86, 0.062)
    with m.at((0, 1.55, 0), (pi / 2, 0, 0)):  # local +y is the front, local -z is up
        m.cyl(0.5, 0.12, 'Navy', seg=16); m.cyl(0.43, 0.02, 'Cream', 0, 0.065, 0, 16)
        for z in (-0.35, 0.35): m.box(0.03, 0.01, 0.09, 'Ink', 0, 0.078, z)
        for x in (-0.35, 0.35): m.box(0.09, 0.01, 0.03, 'Ink', x, 0.078, 0)
        m.box(0.045, 0.012, 0.26, 'Ink', 0, 0.082, -0.11); m.box(0.3, 0.012, 0.035, 'Pink', 0.13, 0.088, 0)
        m.cyl(0.04, 0.02, 'GlowPink', 0, 0.095, 0, 8)
    m.ico(0.07, 'Steel', 0, 2.09, 0)

def rack():
    m = Model('rack')
    m.box(0.9, 2.0, 0.7, 'Dark', 0, 1.0, 0)
    m.box(0.96, 0.06, 0.76, 'Ink', 0, 0.03, 0); m.box(0.96, 0.06, 0.76, 'Navy', 0, 2.0, 0)
    for i in range(6):
        y = 0.3 + i * 0.29
        m.box(0.78, 0.22, 0.04, 'Navy', 0, y, 0.355)
        for dy in (0.04, -0.03): m.box(0.3, 0.03, 0.01, 'Ink', -0.14, y + dy, 0.378)
        m.box(0.05, 0.05, 0.02, 'GlowGreen' if i % 2 else 'GlowPink', 0.3, y, 0.38); m.box(0.05, 0.05, 0.02, 'GlowCyan', 0.2, y, 0.38)
        m.box(0.03, 0.16, 0.03, 'Steel', -0.34, y, 0.385)
    m.cyl(0.22, 0.04, 'SteelDark', 0, 2.05, 0, 10); m.box(0.34, 0.02, 0.04, 'Ink', 0, 2.075, 0); m.box(0.04, 0.02, 0.34, 'Ink', 0, 2.075, 0)
    m.box(0.05, 1.7, 0.05, 'Pink', -0.48, 0.9, -0.2); m.box(0.05, 1.4, 0.05, 'Cyan', -0.48, 0.75, -0.1)

def database():
    m = Model('database')
    m.cyl(0.74, 0.12, 'Ink', 0, 0.06, 0, 14)
    for i in range(3):
        y = 0.38 + i * 0.62
        m.cyl(0.7, 0.52, 'Teal', 0, y, 0, 14)
        m.cyl(0.73, 0.1, 'GlowCyan' if i % 2 else 'GlowGreen', 0, y + 0.31, 0, 14)
        m.box(0.3, 0.14, 0.04, 'Dark', 0, y, 0.69); m.box(0.06, 0.06, 0.02, 'GlowPink', -0.08, y, 0.715); m.box(0.1, 0.03, 0.02, 'GlowGreen', 0.06, y, 0.715)
    m.lathe([(0.7, 1.98), (0.55, 2.07), (0, 2.1)], 'Teal', seg=14)

def dish():
    m = Model('dish')
    m.box(0.6, 0.4, 0.6, 'Dark', 0, 0.2, 0, taper=(0.75, 0.75)); m.box(0.5, 0.04, 0.5, 'Navy', 0, 0.42, 0)
    m.box(0.12, 0.04, 0.02, 'GlowGreen', 0, 0.12, 0.3)
    m.cyl(0.07, 1.3, 'Steel', 0, 1.05, 0, 8); m.ico(0.13, 'SteelDark', 0, 1.72, 0)
    with m.at((0, 1.75, 0.05), (1.047, 0, 0)):  # the bowl opens up and toward the camera
        m.lathe([(0, 0), (0.55, 0.08), (0.9, 0.34), (0.9, 0.38), (0.5, 0.14), (0, 0.07)], 'Ice', seg=12)
        m.cyl(0.02, 0.62, 'Steel', 0, 0.38, 0, 6); m.ico(0.08, 'GlowPink', 0, 0.72, 0)

def sign():
    m = Model('sign')
    m.box(0.4, 0.08, 0.3, 'WoodDark', 0, 0.04, 0); m.box(0.12, 1.1, 0.1, 'Wood', 0, 0.55, 0)
    m.box(1.3, 0.7, 0.08, 'WoodLight', 0, 1.3, 0.02)
    m.box(1.14, 0.54, 0.02, 'Cream', 0, 1.3, 0.07)
    for i, w in enumerate((0.9, 0.7, 0.95, 0.55)): m.box(w, 0.05, 0.01, 'Ink', -0.5 + w / 2, 1.48 - i * 0.12, 0.083)
    m.box(0.06, 0.06, 0.02, 'Pink', 0, 1.6, 0.085)
    m.ico(0.14, 'Leaf', 0.24, 0.08, 0.1, (1, 0.7, 1)); m.ico(0.1, 'LeafDark', -0.22, 0.06, 0.08, (1, 0.7, 1))

def scroll():
    m = Model('scroll')
    m.box(0.5, 0.08, 0.4, 'WoodDark', 0, 0.04, -0.1); m.box(0.1, 1.7, 0.1, 'Wood', 0, 0.87, -0.15)
    m.box(1.1, 0.08, 0.08, 'Wood', 0, 1.74, -0.15)
    for x in (-0.5, 0.5): m.box(0.06, 0.06, 0.2, 'Wood', x, 1.74, -0.06)
    for y in (1.68, 0.62): m.cyl(0.07, 1.0, 'WoodDark', 0, y, 0.02, 8, rot=(0, 0, pi / 2))
    m.box(0.8, 1.04, 0.02, 'Cream', 0, 1.15, 0.02)
    for i, w in enumerate((0.6, 0.5, 0.62, 0.44, 0.56, 0.3)): m.box(w, 0.045, 0.01, 'Ink', -0.32 + w / 2, 1.5 - i * 0.13, 0.035)
    m.cyl(0.07, 0.02, 'Pink', 0.22, 0.8, 0.035, 8, rot=(pi / 2, 0, 0))

def interview():  # benches where the code-built ones were: x +-0.7, along z
    m = Model('interview')
    for sx in (-1, 1):
        x = sx * 0.72
        m.box(0.5, 0.4, 1.6, 'Wood', x, 0.2, 0); m.box(0.5, 0.1, 1.56, 'Purple', x, 0.45, 0)
        m.box(0.12, 1.2, 1.6, 'Wood', x + sx * 0.31, 0.6, 0); m.box(0.08, 0.6, 1.5, 'Purple', x + sx * 0.22, 0.85, 0)
    m.box(2.18, 1.2, 0.1, 'WoodDark', 0, 0.6, -0.85)
    m.box(0.7, 0.06, 1.2, 'WoodDark', 0, 0.75, 0); m.box(0.12, 0.72, 0.12, 'Steel', 0, 0.36, 0); m.box(0.4, 0.04, 0.4, 'SteelDark', 0, 0.02, 0)
    m.cyl(0.09, 0.02, 'Ink', 0, 0.79, 0.1, 8); m.cyl(0.02, 0.3, 'Steel', 0, 0.94, 0.1, 6); m.ico(0.085, 'Ink', 0, 1.14, 0.1); m.box(0.05, 0.05, 0.05, 'GlowPink', 0.07, 1.21, 0.15)
    m.box(0.6, 0.18, 0.08, 'Dark', 0, 1.32, -0.85); m.box(0.5, 0.1, 0.02, 'GlowPink', 0, 1.32, -0.8)
    m.box(0.2, 0.02, 0.28, 'Cream', -0.16, 0.79, -0.3, (0, 0.2, 0))

def dog():  # Mochi, a black terrier: long bearded muzzle, bushy brows, pricked ears, short legs, carrot tail. One good eye glows, the other is shut for good.
    m = Model('dog'); K, C = 'Black', 'Charcoal'
    m.box(0.46, 0.34, 0.86, K, 0, 0.37, -0.04)
    m.box(0.5, 0.14, 0.8, C, 0, 0.2, -0.04, taper=(0.92, 1))             # the skirt of wiry coat
    m.box(0.36, 0.26, 0.14, C, 0, 0.36, 0.42)                            # chest tuft
    for x, z in ((-0.16, 0.24), (0.16, 0.24), (-0.16, -0.34), (0.16, -0.34)):
        m.box(0.14, 0.2, 0.14, K, x, 0.1, z); m.box(0.17, 0.07, 0.19, C, x, 0.035, z + 0.02)
    m.box(0.3, 0.3, 0.26, K, 0, 0.6, 0.36, (-0.3, 0, 0))                 # neck
    m.box(0.34, 0.07, 0.3, 'Pink', 0, 0.63, 0.37, (-0.3, 0, 0))          # collar
    m.box(0.07, 0.09, 0.02, 'Yellow', 0, 0.52, 0.52); m.box(0.03, 0.03, 0.02, 'GlowPink', 0, 0.5, 0.535)
    m.box(0.36, 0.32, 0.36, K, 0, 0.8, 0.5)                              # head
    m.box(0.22, 0.2, 0.34, K, 0, 0.74, 0.82)                             # the long muzzle
    m.box(0.27, 0.2, 0.3, C, 0, 0.6, 0.84, (0.1, 0, 0), (0.75, 0.9))     # beard
    for sx in (-1, 1):
        m.box(0.08, 0.17, 0.22, C, sx * 0.15, 0.66, 0.84, (0, 0, sx * 0.25))  # whiskers flaring out
        m.box(0.14, 0.08, 0.1, C, sx * 0.1, 0.93, 0.66, (0, 0, -sx * 0.25))   # brows
        m.prism([(-0.075, 0), (0.075, 0), (0, 0.24)], 0.06, K, sx * 0.12, 0.95, 0.42, (0, 0, -sx * 0.12))
        m.prism([(-0.035, 0), (0.035, 0), (0, 0.13)], 0.02, 'Pink', sx * 0.12, 0.97, 0.455, (0, 0, -sx * 0.12))
    m.box(0.1, 0.08, 0.06, 'Ink', 0, 0.81, 1.0)                          # nose
    m.box(0.08, 0.08, 0.02, 'GlowGreen', -0.1, 0.83, 0.685); m.box(0.03, 0.03, 0.01, 'GlowWhite', -0.085, 0.85, 0.697)
    m.box(0.1, 0.025, 0.02, 'Mauve', 0.1, 0.82, 0.685); m.box(0.02, 0.15, 0.015, 'Mauve', 0.12, 0.83, 0.683, (0, 0, 0.3))
    m.box(0.11, 0.36, 0.11, K, 0, 0.7, -0.46, (-0.15, 0, 0), (0.35, 0.35))  # carrot tail, up
    for i, z in enumerate((-0.3, -0.05, 0.15)): m.box(0.1, 0.05, 0.14, C, (i % 2 - 0.5) * 0.1, 0.555, z, (0, 0.4, 0))  # scruff along the back

def mirror():
    m = Model('mirror')
    m.box(0.9, 1.9, 0.08, 'Plum', 0, 1.02, 0); m.box(0.72, 1.7, 0.02, 'GlowMirror', 0, 1.02, 0.035)
    m.box(0.1, 1.5, 0.01, 'GlowWhite', -0.18, 1.02, 0.048, (0, 0, 0.25)); m.box(0.05, 1.0, 0.01, 'GlowWhite', 0.04, 0.95, 0.048, (0, 0, 0.25))
    m.box(1.0, 0.1, 0.14, 'Navy', 0, 2.0, 0); m.ico(0.08, 'Pink', 0, 2.1, 0)
    for x in (-0.36, 0.36): m.box(0.1, 0.08, 0.5, 'Navy', x, 0.04, 0)

def record():
    m = Model('record')
    for x in (-0.38, 0.38):
        for z in (-0.22, 0.22): m.box(0.06, 0.2, 0.06, 'WoodDark', x, 0.1, z)
    m.box(0.95, 0.44, 0.6, 'Wood', 0, 0.4, 0)
    m.box(0.5, 0.3, 0.02, 'Dark', -0.17, 0.4, 0.305)
    for i in range(4): m.box(0.44, 0.025, 0.01, 'Mauve', -0.17, 0.3 + i * 0.065, 0.318)
    m.cyl(0.05, 0.03, 'GlowYellow', 0.27, 0.47, 0.31, 8, rot=(pi / 2, 0, 0)); m.cyl(0.05, 0.03, 'Steel', 0.27, 0.33, 0.31, 8, rot=(pi / 2, 0, 0))
    m.box(0.86, 0.06, 0.56, 'Dark', 0, 0.65, 0)
    m.cyl(0.25, 0.02, 'SteelDark', -0.12, 0.69, 0, 14); m.cyl(0.23, 0.015, 'Ink', -0.12, 0.705, 0, 14); m.cyl(0.08, 0.02, 'GlowPink', -0.12, 0.71, 0, 10)
    m.cyl(0.035, 0.07, 'Steel', 0.3, 0.715, -0.18, 8); m.box(0.035, 0.03, 0.42, 'Steel', 0.15, 0.745, -0.04, (0, -0.82, 0))
    m.box(0.03, 0.4, 0.4, 'Pink', 0.53, 0.2, 0, (0, 0, -0.15)); m.box(0.03, 0.4, 0.4, 'Cyan', 0.59, 0.2, 0.03, (0, 0, -0.22))


# ---------- room dressing (new) ----------
def sofa():
    m = Model('sofa')
    for x in (-0.9, 0.9):
        for z in (-0.36, 0.36): m.box(0.1, 0.12, 0.1, 'WoodDark', x, 0.06, z)
    m.box(2.0, 0.28, 0.9, 'Plum', 0, 0.26, 0)
    for x in (-0.39, 0.39):
        m.box(0.76, 0.16, 0.68, 'Tint', x, 0.47, 0.1); m.box(0.74, 0.4, 0.14, 'Tint', x, 0.72, -0.2, (-0.12, 0, 0))
    m.box(2.0, 0.55, 0.24, 'Plum', 0, 0.67, -0.33)
    for sx in (-1, 1): m.box(0.22, 0.36, 0.9, 'Plum', sx * 0.89, 0.58, 0)
    m.box(0.3, 0.3, 0.12, 'Pink', -0.56, 0.72, 0.02, (-0.2, 0, 0.2)); m.box(0.28, 0.28, 0.12, 'Cyan', 0.5, 0.7, 0.04, (-0.2, 0, -0.15))

def rug():
    m = Model('rug')
    for x in (-1.33, 1.33): m.box(0.06, 0.012, 1.7, 'Cream', x, 0.006, 0)
    m.box(2.6, 0.02, 1.8, 'Tint', 0, 0.01, 0); m.box(2.3, 0.024, 1.5, 'Mauve', 0, 0.012, 0)
    m.box(2.1, 0.028, 1.3, 'Tint', 0, 0.014, 0)
    m.box(0.7, 0.032, 0.7, 'Pink', 0, 0.016, 0, (0, pi / 4, 0)); m.box(0.4, 0.036, 0.4, 'Cream', 0, 0.018, 0, (0, pi / 4, 0))
    for x in (-0.8, 0.8):
        for z in (-0.42, 0.42): m.box(0.22, 0.032, 0.22, 'Cyan', x, 0.016, z, (0, pi / 4, 0))

def lamp():
    m = Model('lamp')
    m.lathe([(0.2, 0), (0.2, 0.04), (0.05, 0.08)], 'SteelDark', seg=10)
    m.cyl(0.025, 1.5, 'Steel', 0, 0.8, 0, 6)
    m.cyl(0.28, 0.36, 'GlowWarm', 0, 1.6, 0, 10, r2=0.17)
    m.cyl(0.29, 0.03, 'Cream', 0, 1.42, 0, 10); m.cyl(0.18, 0.03, 'Cream', 0, 1.78, 0, 10)

def plant():
    m = Model('plant')
    pot(m, 0, 0, 0, 0.22, 0.34)
    bush(m, 0, 0.66, 0, 0.27)

def plant_tall():
    m = Model('plant-tall')
    pot(m, 0, 0, 0, 0.2, 0.36, 'Navy')
    m.box(0.06, 1.0, 0.06, 'WoodDark', 0, 0.86, 0)
    for i in range(7):
        a = i * 2.4; y = 0.85 + i * 0.13; r = 0.3 - i * 0.012
        with m.at((0, y, 0), (0, a, 0)): m.ico(0.26, 'Leaf' if i % 2 else 'LeafDark', 0, 0.06, r, (0.55, 0.22, 1), rot=(-0.5, 0, 0))
    m.ico(0.16, 'Leaf', 0, 1.76, 0, (0.6, 1.2, 0.6))

def shelf():  # wall shelf: back of the board on the wall plane (z 0), board at y 1.5
    m = Model('shelf')
    m.box(1.3, 0.06, 0.3, 'Wood', 0, 1.5, 0.15)
    for x in (-0.5, 0.5): m.box(0.05, 0.18, 0.22, 'WoodDark', x, 1.39, 0.12)
    x = -0.58
    for w, h, c in ((0.08, 0.3, 'Pink'), (0.1, 0.36, 'Cyan'), (0.07, 0.28, 'Cream'), (0.1, 0.33, 'Purple')):
        m.box(w, h, 0.2, c, x + w / 2, 1.53 + h / 2, 0.14); x += w + 0.012
    pot(m, 0.02, 1.53, 0.16, 0.09, 0.12, 'Cream'); m.ico(0.13, 'Leaf', 0.02, 1.78, 0.16)
    m.box(0.3, 0.36, 0.03, 'Cream', 0.42, 1.71, 0.1, (-0.15, 0, 0)); m.box(0.22, 0.28, 0.02, 'Cyan', 0.42, 1.712, 0.118, (-0.15, 0, 0))
    m.box(0.1, 0.1, 0.1, 'GlowPink', 0.2, 1.58, 0.22)

def whiteboard():
    m = Model('whiteboard')
    for x in (-0.85, 0.85): m.box(0.06, 0.06, 0.6, 'SteelDark', x, 0.03, 0); m.box(0.05, 1.9, 0.05, 'Steel', x, 0.95, 0)
    m.box(1.8, 1.1, 0.06, 'Steel', 0, 1.35, 0); m.box(1.68, 0.98, 0.02, 'Cream', 0, 1.35, 0.03)
    m.box(1.2, 0.04, 0.1, 'Steel', 0, 0.8, 0.06)
    for i, c in enumerate(('Pink', 'Cyan', 'Green')): m.box(0.16, 0.035, 0.035, c, -0.3 + i * 0.22, 0.835, 0.07)
    z = 0.045
    for i, x in enumerate((-0.56, 0, 0.56)):
        m.box(0.42, 0.04, 0.01, 'Ink', x, 1.74, z)
        for j in range((3, 2, 1)[i]): m.box(0.17, 0.17, 0.012, ('Yellow', 'Pink', 'Cyan', 'Green')[(i + j) % 4], x - 0.1 + (j % 2) * 0.2, 1.56 - (j // 2) * 0.22, z)
    for x in (-0.28, 0.28): m.box(0.015, 0.7, 0.01, 'Ink', x, 1.42, z)
    m.box(0.5, 0.03, 0.01, 'Pink', 0.5, 1.02, z, (0, 0, 0.35)); m.box(0.3, 0.03, 0.01, 'Pink', 0.22, 0.96, z, (0, 0, -0.25))

def cabinet():
    m = Model('cabinet')
    m.box(0.6, 0.06, 0.58, 'Ink', 0, 0.03, 0); m.box(0.6, 1.24, 0.6, 'SteelDark', 0, 0.68, 0)
    for i in range(3):
        y, out = 0.27 + i * 0.4, 0.1 if i == 2 else 0
        m.box(0.52, 0.34, 0.03 + out, 'Steel', 0, y, 0.31 + out / 2); m.box(0.2, 0.04, 0.04, 'Ink', 0, y + 0.06, 0.34 + out); m.box(0.16, 0.07, 0.01, 'Cream', 0, y - 0.06, 0.33 + out)
    for i, c in enumerate(('Yellow', 'Cream', 'Pink')): m.box(0.4, 0.06, 0.02, c, 0, 1.24, 0.33 + i * 0.03)
    m.box(0.3, 0.05, 0.4, 'Cream', -0.1, 1.325, 0, (0, 0.2, 0)); m.box(0.3, 0.04, 0.4, 'Paper', -0.08, 1.37, 0.02, (0, -0.1, 0))
    cup(m, 0.2, 1.3, -0.15, 'Cyan', 0.06)

def cafe_table():
    m = Model('cafe-table')
    table(m, 0, 0)
    for x in (-0.74, 0.74): stool(m, x, 0.05)
    cup(m, -0.18, 0.75, 0.1); cup(m, 0.2, 0.75, -0.08, 'Pink')
    m.cyl(0.05, 0.12, 'Ice', 0, 0.81, 0.22, 6); m.ico(0.06, 'Pink', 0, 0.94, 0.22)

def pendant():  # hangs from y 3 (the top of the room walls)
    m = Model('pendant')
    m.cyl(0.07, 0.03, 'Ink', 0, 2.985, 0, 8); m.box(0.02, 0.75, 0.02, 'Ink', 0, 2.62, 0)
    m.cyl(0.09, 0.08, 'Navy', 0, 2.24, 0, 8, r2=0.05)
    m.ico(0.2, 'GlowWarm', 0, 2.03, 0, sub=2)

def pastry_case():  # open tiers, no lid: the camera looks down on the pastries
    m = Model('pastry-case')
    m.box(1.2, 0.08, 0.66, 'Ink', 0, 0.04, 0); m.box(1.2, 0.8, 0.7, 'Wood', 0, 0.48, 0); m.box(1.04, 0.56, 0.03, 'WoodDark', 0, 0.48, 0.355)
    m.box(1.26, 0.06, 0.76, 'CafeDark', 0, 0.91, 0)
    m.box(1.1, 0.03, 0.3, 'Cream', 0, 0.955, 0.18)
    m.box(1.1, 0.2, 0.3, 'WoodLight', 0, 1.04, -0.16); m.box(1.14, 0.03, 0.32, 'Cream', 0, 1.155, -0.16)
    m.box(1.2, 0.56, 0.04, 'Ice', 0, 1.22, -0.34); m.box(1.1, 0.04, 0.04, 'GlowWarm', 0, 1.46, -0.31)
    for i, c in enumerate(('Pink', 'Caramel', 'WoodDark', 'Cream')):  # donuts in front
        x = -0.4 + i * 0.27
        m.cyl(0.1, 0.06, 'Caramel', x, 1.0, 0.18, 8); m.cyl(0.08, 0.02, c, x, 1.035, 0.18, 8)
    for i, c in enumerate(('Pink', 'Cyan', 'Yellow')):  # cupcakes behind
        x = -0.42 + i * 0.2
        m.cyl(0.055, 0.08, 'Terracotta', x, 1.21, -0.16, 8, r2=0.075); m.ico(0.085, c, x, 1.29, -0.16)
    m.cyl(0.05, 0.08, 'Steel', 0.3, 1.21, -0.16, 8); m.cyl(0.17, 0.02, 'Steel', 0.3, 1.26, -0.16, 10)  # cake stand
    m.cyl(0.14, 0.12, 'Cream', 0.3, 1.33, -0.16, 10); m.cyl(0.145, 0.03, 'Pink', 0.3, 1.4, -0.16, 10); m.ico(0.035, 'GlowRed', 0.3, 1.44, -0.16)
    for x in (-0.4, 0.14): m.box(0.14, 0.09, 0.01, 'Cream', x, 0.99, 0.36, (-0.3, 0, 0))


# ---------- the street: trees, lamp, the sign at spawn. Half grown, half wired. ----------
def tree_pine():
    m = Model('tree-pine')
    m.cyl(0.15, 0.5, 'Bark', 0, 0.25, 0, 6, r2=0.11)
    m.cyl(0.16, 0.05, 'GlowCyan', 0, 0.32, 0, 6)
    for i, (r, y0, y1) in enumerate(((0.75, 0.42, 1.25), (0.6, 0.92, 1.72), (0.42, 1.42, 2.15))):
        m.lathe([(r, y0), (r, y0 + 0.05), (0, y1)], 'Leaf' if i % 2 else 'LeafDark', seg=7)
        for k in range(3): a = k * 2.09 + i; m.box(0.06, 0.06, 0.06, 'GlowCyan', r * 0.93 * math.sin(a), y0 + 0.04, r * 0.93 * math.cos(a))
    m.ico(0.07, 'GlowCyan', 0, 2.2, 0)

def tree_bulb():
    m = Model('tree-bulb')
    m.cyl(0.14, 0.9, 'Bark', 0, 0.45, 0, 6, r2=0.09)
    m.cyl(0.15, 0.05, 'GlowPink', 0, 0.3, 0, 6); m.box(0.025, 0.5, 0.025, 'GlowPink', 0, 0.58, 0.115)
    m.box(0.07, 0.4, 0.07, 'Bark', 0.16, 0.95, 0, (0, 0, -0.7)); m.box(0.07, 0.36, 0.07, 'Bark', -0.14, 1.0, 0.05, (0, 0, 0.6))
    for x, y, z, r, c in ((0, 1.6, 0, 0.55, 'Leaf'), (-0.38, 1.3, 0.1, 0.38, 'LeafDark'), (0.4, 1.35, -0.1, 0.4, 'LeafDark'), (0.05, 1.95, 0.05, 0.34, 'Leaf')):
        m.ico(r, c, x, y, z, (1, 0.85, 1))
    for x, y, z in ((-0.35, 0.92, 0.3), (0.42, 0.98, 0.2), (0.05, 1.1, 0.5)):  # lantern fruit
        m.box(0.012, 0.16, 0.012, 'Bark', x, y + 0.12, z); m.ico(0.075, 'GlowPink', x, y, z)

def street_lamp():  # a flower with a bulb in it; GlowTint takes the lamp colour the game gives it. Bulb centre at y 2.25, where the game puts the light.
    m = Model('street-lamp')
    m.lathe([(0.26, 0), (0.3, 0.2), (0.22, 0.22)], 'Stone', seg=6)
    moss(m, 0, 0.21, 0, 0.3, 0.3, 4, 4); sprout(m, 0.2, 0.2, 0.12, 1.2)
    m.cyl(0.055, 1.85, 'Navy', 0, 1.12, 0, 6)
    m.box(0.02, 1.3, 0.02, 'GlowTint', 0, 1.1, 0.06)
    for i in range(7):  # a creeper winding up the post
        a = i * 1.7
        with m.at((0, 0.45 + i * 0.22, 0), (0, a, 0)): m.box(0.13, 0.1, 0.04, 'Leaf' if i % 2 else 'LeafDark', 0, 0, 0.08, (0, 0, 0.5))
    for k in range(4):  # the calyx holding the bulb
        with m.at((0, 2.0, 0), (0, k * pi / 2 + 0.4, 0)): m.box(0.2, 0.34, 0.04, 'Leaf', 0, 0.12, 0.15, (0.55, 0, 0), (0.25, 1))
    m.cyl(0.09, 0.08, 'Navy', 0, 2.06, 0, 6)
    m.ico(0.17, 'GlowTint', 0, 2.25, 0, sub=2)
    m.box(0.015, 0.16, 0.015, 'Steel', 0, 2.5, 0); m.ico(0.03, 'GlowTint', 0, 2.6, 0)

def signpost():  # the "who goes there?" sign at spawn: old wood, an e-ink panel, a solar leaf
    m = Model('signpost')
    m.box(0.1, 0.9, 0.1, 'Wood', 0, 0.45, 0)
    m.box(1.0, 0.5, 0.08, 'WoodLight', 0, 0.95, 0)
    m.box(0.84, 0.36, 0.02, 'Ink', 0, 0.95, 0.045)
    for i, w in enumerate((0.6, 0.44, 0.52)): m.box(w, 0.04, 0.01, 'GlowCyan', -0.34 + w / 2, 1.05 - i * 0.1, 0.058)
    m.box(0.05, 0.05, 0.02, 'GlowPink', 0.36, 0.83, 0.058)
    m.box(0.02, 0.16, 0.02, 'Steel', 0.4, 1.28, 0); m.box(0.34, 0.02, 0.22, 'Navy', 0.4, 1.36, 0, (0.4, 0, 0)); m.box(0.34, 0.012, 0.02, 'GlowCyan', 0.4, 1.372, 0, (0.4, 0, 0))
    ivy(m, -0.03, 0.05, 0.05, 0.65, 6); moss(m, -0.3, 1.2, 0, 0.3, 0.04, 2, 3)
    m.ico(0.13, 'Leaf', 0.22, 0.07, 0.1, (1, 0.7, 1)); shroom(m, -0.2, 0, 0.14, 'GlowPink', 1.3); shroom(m, -0.3, 0, 0.02, 'GlowCyan', 0.9)


# ---------- every model gets something growing on it and something glowing in it ----------
def touch_house(m):
    f = 2.0
    ivy(m, -2.42, 0.25, f + 0.04, 2.7, 3, 0.0, 15); ivy(m, 2.15, 1.85, f, 1.1, 5, -0.12)
    with m.at((-1.6, 3.54, 1.41), (0.505, 0, 0)): moss(m, 0, 0, 0, 1.3, 1.2, 2, 9, 1.8)
    with m.at((0.9, 3.95, 0.63), (0.505, 0, 0)): moss(m, 0, 0, 0, 1.6, 0.4, 4, 6, 1.6)
    for x, sd in ((-2.3, 6), (-0.2, 7), (2.4, 8)): ivy(m, x, 2.45, 2.385, 0.55, sd)  # creepers hanging off the eave
    with m.at((1.55, 3.55, 1.38), (0.505, 0, 0)):  # solar panel on the south slope
        m.box(1.1, 0.05, 0.7, 'Navy', 0, 0.03, 0); m.box(1.1, 0.012, 0.02, 'GlowCyan', 0, 0.06, 0)
        for x in (-0.18, 0.18): m.box(0.02, 0.012, 0.7, 'GlowCyan', x, 0.06, 0)
    trace(m, [(-2.7, 2.97, 2.385), (2.7, 2.97, 2.385)], 'GlowPink'); trace(m, [(2.46, 2.9, f + 0.05), (2.46, 1.95, f + 0.05)], 'GlowPink')
    ivy(m, 1.6, 3.5, -0.34, 0.9, 8)

def touch_office(m):
    f, h = 2.5, 4.2
    m.box(3.0, 0.22, 0.4, 'WoodDark', -0.6, h + 0.13, 2.05)  # roof garden along the front
    for i in range(6): m.ico(0.2 if i % 2 else 0.24, 'Leaf' if i % 2 else 'LeafDark', -1.85 + i * 0.5, h + 0.36, 2.05)
    pot(m, 1.95, h + 0.04, 1.9, 0.24, 0.3, 'Navy'); bush(m, 1.95, h + 0.78, 1.9, 0.32)
    for x, s in ((-2.05, 1), (-0.5, 2), (0.9, 3)): ivy(m, x, h - 0.6, f + 0.16, 0.75, s)  # creepers over the parapet
    m.box(0.36, 2.4, 0.06, 'LeafDark', 1.42, 2.9, f + 0.03); ivy(m, 1.42, 1.72, f + 0.06, 2.36, 9, 0, 16)  # living wall beside the sign
    trace(m, [(-2.4, 0.2, f + 0.07), (-0.8, 0.2, f + 0.07)], 'GlowGreen'); trace(m, [(2.4, 0.2, f + 0.07), (0.8, 0.2, f + 0.07)], 'GlowGreen')
    m.box(1.0, 0.04, 0.8, 'Navy', -1.1, h + 1.04, -1.1); m.box(1.0, 0.012, 0.02, 'GlowCyan', -1.1, h + 1.065, -1.1); m.box(0.02, 0.012, 0.8, 'GlowCyan', -1.1, h + 1.065, -1.1)

def touch_cafe(m):
    f, h = 2.0, 2.0
    for sx in (-1, 1): ivy(m, sx * 2.0, 1.3, f + 0.21, 0.8, 4 + sx)  # creepers off the roof edge
    m.box(1.2, 0.2, 0.4, 'WoodDark', 0.9, h + 0.44, 0.9)  # herb bed on the roof, with an irrigation line
    for i in range(3): m.ico(0.18, 'LeafDark' if i % 2 else 'Leaf', 0.5 + i * 0.4, h + 0.64, 0.9)
    trace(m, [(0.3, h + 0.44, 1.12), (1.5, h + 0.44, 1.12)], 'GlowCyan')
    moss(m, -0.2, h + 0.34, -1.4, 1.6, 0.6, 6, 8, 1.6)
    m.box(1.4, 0.2, 0.4, 'WoodDark', 0.3, h + 0.44, -0.25)
    for i in range(4): m.ico(0.2, 'Leaf' if i % 2 else 'LeafDark', -0.25 + i * 0.37, h + 0.66, -0.25)
    pot(m, -1.5, h + 0.34, 1.3, 0.2, 0.26, 'Navy'); bush(m, -1.5, h + 0.98, 1.3, 0.28)
    trace(m, [(-1.9, 0.2, f + 0.07), (-0.7, 0.2, f + 0.07)], 'GlowCyan'); trace(m, [(1.9, 0.2, f + 0.07), (0.7, 0.2, f + 0.07)], 'GlowCyan')

def touch_interview(m):
    for x in (-0.68, 0.68):
        m.box(0.6, 0.12, 0.14, 'Dark', x, 1.26, -0.85)
        for i in range(3): m.ico(0.1, 'Leaf' if i % 2 else 'LeafDark', x - 0.2 + i * 0.2, 1.38, -0.85)

def touch_pendant(m):
    for k in range(5):
        with m.at((0, 2.22, 0), (0, k * 1.257, 0)): m.box(0.13, 0.04, 0.09, 'Leaf' if k % 2 else 'LeafDark', 0, 0, 0.13, (0.6, 0, 0))

def touch_rug(m):
    trace(m, [(-1.15, 0.03, -0.75), (-1.15, 0.03, -0.3), (-0.6, 0.03, -0.3)], 'GlowCyan'); trace(m, [(1.15, 0.03, 0.75), (1.15, 0.03, 0.3), (0.6, 0.03, 0.3)], 'GlowCyan')
    for z in (-0.48, 0.48): m.box(0.34, 0.034, 0.14, 'Leaf', 0, 0.017, z)

def bass():  # electric bass leaning back on a floor stand; body and headstock are Tint, so they take the item's colour
    m = Model('bass')
    m.box(0.55, 0.06, 0.42, 'Dark', 0, 0.03, 0)
    m.cyl(0.025, 1.0, 'Steel', 0, 0.56, -0.17, 8)
    m.box(0.16, 0.03, 0.03, 'Steel', 0, 1.05, -0.17); m.box(0.24, 0.03, 0.03, 'Steel', 0, 0.215, -0.17)
    for sx in (-1, 1):
        m.box(0.03, 0.03, 0.1, 'Black', sx * 0.065, 1.05, -0.125)                                                        # yoke round the neck
        m.box(0.03, 0.03, 0.24, 'Black', sx * 0.1, 0.215, -0.055); m.box(0.03, 0.07, 0.03, 'Black', sx * 0.1, 0.25, 0.05)  # rests under the body
    with m.at((0, 0.08, 0), (-0.12, 0, 0)):
        m.prism([(-0.10, 0.16), (0.10, 0.16), (0.20, 0.22), (0.23, 0.34), (0.19, 0.46), (0.17, 0.56), (0.21, 0.66), (0.20, 0.78), (0.15, 0.84), (0.10, 0.80), (0.07, 0.72),
                 (-0.07, 0.72), (-0.08, 0.80), (-0.12, 0.90), (-0.18, 0.93), (-0.22, 0.86), (-0.19, 0.72), (-0.17, 0.58), (-0.21, 0.46), (-0.23, 0.32), (-0.19, 0.21)], 0.09, 'Tint')
        m.prism([(0.02, 0.30), (0.17, 0.30), (0.19, 0.42), (0.15, 0.56), (0.17, 0.66), (0.08, 0.70), (0.0, 0.62), (-0.05, 0.45)], 0.012, 'Cream', 0, 0, 0.047)
        for y in (0.52, 0.38): m.box(0.15, 0.045, 0.016, 'Black', 0, y, 0.058)                                             # two pickups
        m.box(0.13, 0.05, 0.02, 'Steel', 0, 0.25, 0.055)
        for x, y in ((0.125, 0.33), (0.15, 0.4)): m.cyl(0.02, 0.025, 'Steel', x, y, 0.06, 8, rot=(pi / 2, 0, 0))
        m.box(0.075, 1.02, 0.04, 'Caramel', 0, 1.22, 0); m.box(0.07, 1.0, 0.012, 'WoodDark', 0, 1.22, 0.026)
        for i in range(9): m.box(0.07, 0.008, 0.005, 'Steel', 0, 1.72 - (1 - 0.5 ** ((i + 1) / 7)), 0.034)
        m.prism([(-0.045, 1.72), (0.045, 1.72), (0.085, 1.80), (0.08, 1.93), (0.02, 1.96), (-0.075, 1.90), (-0.085, 1.80)], 0.04, 'Tint')
        m.box(0.078, 0.014, 0.02, 'Cream', 0, 1.722, 0.03)
        for i in range(4):
            side, y = (-1 if i < 2 else 1), 1.79 + (i % 2) * 0.085
            m.cyl(0.012, 0.03, 'Steel', side * 0.04, y, 0.03, 6, rot=(pi / 2, 0, 0))                                     # string post
            m.cyl(0.012, 0.05, 'Steel', side * 0.105, y, 0, 6, rot=(0, 0, pi / 2)); m.box(0.02, 0.045, 0.03, 'Steel', side * 0.135, y, 0)  # tuning peg
            m.box(0.006, 1.5, 0.006, 'Paper', -0.027 + i * 0.018, 1.0, 0.07)                                             # string
        m.box(0.07, 0.045, 0.03, 'Black', 0, 1.935, 0.035); m.box(0.05, 0.026, 0.006, 'GlowGreen', 0, 1.935, 0.052)        # clip-on tuner


def tv():  # flat TV on a low media stand, console and two controllers. The game lays its lit screen over the dark panel face (z -0.035)
    m = Model('tv')
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(0.07, 0.08, 0.07, 'Dark', sx * 0.7, 0.04, sz * 0.16)
    m.box(1.6, 0.04, 0.45, 'Wood', 0, 0.10, 0); m.box(1.6, 0.05, 0.45, 'Wood', 0, 0.375, 0)
    for x in (-0.775, 0, 0.775): m.box(0.05, 0.24, 0.43, 'Wood', x, 0.235, 0)
    m.box(1.56, 0.24, 0.03, 'WoodDark', 0, 0.235, -0.2)
    for i, col in enumerate(('Pink', 'Cyan', 'Cream', 'Purple', 'Green', 'Yellow', 'Cyan', 'Terracotta', 'Pink')):       # left bay: game cases
        m.box(0.035, 0.19, 0.27, col, -0.72 + i * 0.042, 0.215, 0.04)
    m.box(0.27, 0.035, 0.19, 'Purple', -0.18, 0.1375, 0.06); m.box(0.27, 0.035, 0.19, 'Cream', -0.17, 0.1725, 0.06, (0, 0.2, 0))
    m.box(0.71, 0.23, 0.025, 'WoodLight', 0.3875, 0.235, 0.2); m.box(0.025, 0.1, 0.02, 'Steel', 0.09, 0.235, 0.22)        # right bay: a sliding door
    m.box(0.5, 0.02, 0.24, 'SteelDark', 0, 0.41, -0.08); m.box(0.12, 0.11, 0.05, 'SteelDark', 0, 0.475, -0.11)
    m.box(1.5, 0.86, 0.06, 'Black', 0, 0.96, -0.07); m.box(0.9, 0.5, 0.05, 'SteelDark', 0, 0.9, -0.12)
    for y in (0.565, 1.355): m.box(1.5, 0.07, 0.02, 'Charcoal', 0, y, -0.035)
    for x in (-0.715, 0.715): m.box(0.07, 0.72, 0.02, 'Charcoal', x, 0.96, -0.035)
    m.box(0.025, 0.012, 0.006, 'GlowCyan', 0.66, 0.565, -0.023)
    m.box(0.42, 0.09, 0.28, 'Cream', -0.48, 0.445, 0.04)                                                                  # the console; the game adds its light strip on the front
    m.box(0.36, 0.006, 0.05, 'Charcoal', -0.48, 0.492, -0.06); m.box(0.2, 0.008, 0.004, 'Black', -0.52, 0.474, 0.181)
    m.box(0.03, 0.006, 0.03, 'GlowCyan', -0.31, 0.492, 0.13)
    for x, z, ry, col, stick in ((0.28, 0.1, 0.3, 'Black', 'Charcoal'), (0.56, 0.06, -0.25, 'Pink', 'Black')):
        with m.at((x, 0.4, z), (0, ry, 0)):
            m.box(0.15, 0.04, 0.085, col, 0, 0.022, -0.01)
            for sx in (-1, 1):
                m.box(0.06, 0.045, 0.11, col, sx * 0.085, 0.024, 0.01, (0, -sx * 0.3, 0))
                m.cyl(0.016, 0.02, stick, sx * 0.045, 0.05, sx * 0.012, 8)
            m.box(0.012, 0.006, 0.012, 'GlowCyan', 0, 0.044, -0.03)
    pot(m, 0.73, 0.4, 0.12, 0.07, 0.1); m.ico(0.085, 'Leaf', 0.73, 0.57, 0.12, (1, 0.85, 1)); m.ico(0.05, 'LeafDark', 0.69, 0.53, 0.16)


def manga():  # low bookcase packed with same-sized volumes shelved by series, three left out on top
    m = Model('manga')
    m.box(1.2, 0.1, 0.38, 'WoodDark', 0, 0.05, 0)
    for x in (-0.575, 0.575): m.box(0.05, 0.95, 0.4, 'Wood', x, 0.575, 0)
    m.box(1.2, 0.05, 0.4, 'Wood', 0, 1.075, 0); m.box(1.1, 0.95, 0.03, 'WoodDark', 0, 0.575, -0.185); m.box(1.1, 0.04, 0.36, 'Wood', 0, 0.58, 0.01)
    series = ([('Pink', 5), ('Black', 4), ('Cyan', 3), ('Yellow', 5)], [('Cream', 4), ('Purple', 5), ('Green', 3), ('Terracotta', 5)])
    for y0, run in zip((0.10, 0.60), series):
        i = 0
        for col, n in run:
            for _ in range(n):
                x = -0.5 + i * 0.0625; i += 1
                m.box(0.055, 0.34, 0.26, col, x, y0 + 0.17, 0.05)
                m.box(0.057, 0.05, 0.02, 'Ink' if col in ('Cream', 'Yellow', 'Green', 'Cyan') else 'Cream', x, y0 + 0.265, 0.172)  # the band on the spine
    for i, col in enumerate(('Pink', 'Cyan', 'Yellow')): m.box(0.34, 0.055, 0.26, col, 0.3, 1.1275 + i * 0.055, 0, (0, i * 0.25, 0))
    pot(m, -0.38, 1.1, -0.02, 0.1, 0.13); m.ico(0.14, 'Leaf', -0.38, 1.37, -0.02, (1, 0.85, 1)); m.ico(0.08, 'LeafDark', -0.46, 1.31, 0.05)


TOUCH = {
    'building-house': touch_house, 'building-office': touch_office, 'building-cafe': touch_cafe,
    'bookshelf': lambda m: (ivy(m, -0.66, 1.2, 0.25, 0.8, 2), trace(m, [(0.66, 0.2, 0.26), (0.66, 1.8, 0.26)], 'GlowCyan', 0.025)),
    'laptop': lambda m: (sprout(m, -0.52, 0.7, 0.26), trace(m, [(0.52, 0.6, 0.345), (0.52, 0.1, 0.345)], 'GlowGreen', 0.025)),
    'bed': lambda m: (ivy(m, -0.7, 0.3, -1.1, 0.7, 3), trace(m, [(-0.6, 0.99, -1.085), (0.6, 0.99, -1.085)], 'GlowPink', 0.025)),
    'window': lambda m: trace(m, [(-0.6, 0.92, 0.335), (0.6, 0.92, 0.335)], 'GlowCyan', 0.025),
    'terminal': lambda m: ivy(m, -0.5, 1.3, -0.225, 0.52, 4),
    'poster': lambda m: ivy(m, -0.42, 0.08, 0.15, 0.56, 5, 0.03),
    'form': lambda m: (ivy(m, 0.85, 0.25, 0.47, 0.5, 6), pot(m, 0.2, 0.97, -0.28, 0.1, 0.13, 'Cream'), m.ico(0.13, 'Leaf', 0.2, 1.22, -0.28)),
    'tracker': lambda m: (moss(m, 0, 1.4, 0.25, 0.6, 0.2, 7), ivy(m, -0.4, 0.92, 0.4, 0.48, 7)),
    'espresso': lambda m: (ivy(m, -0.5, 0.12, 0.385, 0.5, 8), trace(m, [(-0.5, 0.84, 0.385), (0.5, 0.84, 0.385)], 'GlowCyan', 0.025)),
    'book': lambda m: (ivy(m, 0, 0.08, 0.08, 0.7, 9, 0, 4), trace(m, [(-0.2, 0.07, 0.2), (0.2, 0.07, 0.2)], 'GlowPink', 0.025)),
    'link': lambda m: (ivy(m, 0, 0.12, 0.04, 0.62, 10, 0, 4), moss(m, 0, 0.05, 0.12, 0.3, 0.1, 10, 3)),
    'rack': lambda m: (moss(m, 0, 2.03, -0.22, 0.6, 0.2, 11), ivy(m, -0.42, 1.15, 0.375, 0.85, 11)),
    'database': lambda m: (ivy(m, 0.45, 0.12, 0.54, 1.0, 12), ivy(m, -0.5, 0.9, 0.5, 0.8, 13), moss(m, 0, 2.05, 0, 0.4, 0.4, 12, 3)),
    'dish': lambda m: (ivy(m, 0, 0.45, 0.07, 0.9, 14, 0, 5), moss(m, 0, 0.44, 0.1, 0.36, 0.2, 14, 3)),
    'sign': lambda m: trace(m, [(-0.5, 0.92, 0.065), (0.5, 0.92, 0.065)], 'GlowCyan', 0.025),
    'scroll': lambda m: (ivy(m, -0.5, 1.2, -0.02, 0.5, 15), trace(m, [(-0.2, 0.085, 0.1), (0.2, 0.085, 0.1)], 'GlowPink', 0.025)),
    'interview': touch_interview,
    'mirror': lambda m: ivy(m, 0.4, 0.2, 0.04, 1.2, 16),
    'record': lambda m: ivy(m, -0.45, 0.2, 0.305, 0.4, 17),
    'sofa': lambda m: (trace(m, [(-0.98, 0.14, 0.46), (0.98, 0.14, 0.46)], 'GlowPink', 0.025), moss(m, -0.6, 0.945, -0.33, 0.5, 0.12, 18)),
    'rug': touch_rug,
    'lamp': lambda m: ivy(m, 0, 0.15, 0.03, 0.9, 19, 0, 5),
    'shelf': lambda m: ivy(m, 0.05, 1.12, 0.3, 0.36, 20),
    'whiteboard': lambda m: (ivy(m, -0.85, 0.1, 0.03, 0.7, 21, 0, 4), trace(m, [(-0.8, 1.86, 0.045), (0.8, 1.86, 0.045)], 'GlowCyan', 0.025)),
    'cabinet': lambda m: (ivy(m, 0.27, 0.1, 0.3, 0.6, 22), m.box(0.05, 0.05, 0.02, 'GlowGreen', 0.2, 1.13, 0.435)),
    'cafe-table': lambda m: m.cyl(0.47, 0.02, 'GlowCyan', 0, 0.68, 0, 12),
    'pendant': touch_pendant,
    'bass': lambda m: (trace(m, [(-0.2, 0.035, 0.213), (0.2, 0.035, 0.213)], 'GlowPink', 0.02), sprout(m, 0.2, 0.06, -0.13), moss(m, -0.17, 0.06, 0.13, 0.16, 0.08, 31, 2, 0.7)),
    'tv': lambda m: trace(m, [(-0.74, 0.1, 0.228), (0.74, 0.1, 0.228)], 'GlowPink', 0.02),
    'manga': lambda m: (ivy(m, -0.575, 0.5, 0.2, 0.5, 34), trace(m, [(-0.5, 1.04, 0.19), (0.5, 1.04, 0.19)], 'GlowPink', 0.02)),
    'pastry-case': lambda m: ivy(m, -0.5, 0.12, 0.37, 0.5, 23),
}


# ---------- buildings: footprint centred on the origin, door (0.9 x 1.3, drawn by the game) on the +z wall ----------
def building_house():
    m = Model('building-house'); f = 2.0
    m.box(5.1, 0.25, 4.1, 'Stone', 0, 0.125, 0)
    m.box(5, 1.6, 4, 'HouseWall', 0, 1.0, 0)
    m.box(5.1, 0.1, 4.1, 'HouseTrim', 0, 1.8, 0)
    m.box(5, 1.2, 4, 'HouseWall2', 0, 2.4, 0)
    for sx in (-1, 1): m.box(0.16, 3.0, 0.16, 'HouseTrim', sx * 2.46, 1.5, f - 0.04)
    # main roof: ridge east-west, so the camera sees the whole south slope
    m.prism([(-2.35, 0), (2.35, 0), (0, 1.3)], 5.6, 'HouseRoof', 0, 3.0, 0, (0, pi / 2, 0))
    for t in (0.25, 0.5, 0.75): m.box(5.6, 0.04, 0.1, 'HouseRoofDark', 0, 3.02 + 1.3 * t, 2.35 * (1 - t), (0.505, 0, 0))
    m.box(5.7, 0.1, 0.24, 'HouseRoofDark', 0, 4.3, 0); m.box(5.6, 0.1, 0.1, 'HouseRoofDark', 0, 3.0, 2.32)
    # cross gable over the door: the second level
    m.prism([(-1.15, 0), (1.15, 0), (0, 0.95)], 1.75, 'HouseRoof', 0, 3.0, 1.33)
    m.prism([(-0.9, 0), (0.9, 0), (0, 0.74)], 0.04, 'HouseWall2', 0, 3.05, 2.215)
    m.cyl(0.26, 0.03, 'HouseTrim', 0, 3.33, 2.235, 10, rot=(pi / 2, 0, 0)); m.cyl(0.2, 0.03, 'GlowWarm', 0, 3.33, 2.245, 10, rot=(pi / 2, 0, 0))
    m.box(0.5, 1.5, 0.5, 'Stone', 1.6, 3.9, -0.6); m.box(0.62, 0.1, 0.62, 'HouseRoofDark', 1.6, 4.68, -0.6); m.box(0.3, 0.12, 0.3, 'Ink', 1.6, 4.76, -0.6)
    # windows: two up, two down with shutters and flower boxes; one on each side wall
    for sx in (-1, 1):
        win(m, sx * 1.6, 2.42, f, 0.7, 0.66)
        win(m, sx * 1.65, 1.08, f, 0.8, 0.7, sill=False)
        for dx in (-0.57, 0.57): m.box(0.16, 0.8, 0.04, 'HouseRoof', sx * 1.65 + dx, 1.08, f + 0.03)
        m.box(0.96, 0.16, 0.2, 'WoodDark', sx * 1.65, 0.6, f + 0.11)
        for i in range(3): m.ico(0.13, 'Leaf' if i != 1 else 'LeafDark', sx * 1.65 - 0.3 + i * 0.3, 0.74, f + 0.12); m.ico(0.05, 'Pink' if i % 2 else 'Yellow', sx * 1.65 - 0.3 + i * 0.3, 0.86, f + 0.16)
        with m.at((sx * 2.5, 0, 0), (0, sx * pi / 2, 0)): win(m, 0.2, 2.42, 0, 0.7, 0.66); win(m, -0.4, 1.08, 0, 0.8, 0.7)
    # door frame, porch, lantern
    for sx in (-1, 1): m.box(0.1, 1.4, 0.1, 'HouseTrim', sx * 0.5, 0.7, f + 0.03)
    m.box(1.1, 0.1, 0.1, 'HouseTrim', 0, 1.4, f + 0.03)
    m.box(2.3, 0.06, 1.15, 'Stone', 0, 0.03, f + 0.575)
    for sx in (-1, 1): m.box(0.12, 1.6, 0.12, 'HouseTrim', sx * 0.95, 0.8, f + 1.0)
    m.box(2.1, 0.1, 0.1, 'HouseTrim', 0, 1.56, f + 1.0)
    m.box(2.4, 0.1, 1.25, 'HouseRoof', 0, 1.68, f + 0.56, (0.14, 0, 0))
    m.box(2.5, 0.5, 0.08, 'Ink', 0, 2.02, f + 0.6)  # the game hangs the neon name on this board
    for sx in (-1, 1): m.box(0.06, 0.2, 0.06, 'HouseRoofDark', sx * 1.0, 1.8, f + 0.6)
    m.box(0.12, 0.04, 0.12, 'Ink', 0.78, 1.36, f + 0.1); m.box(0.1, 0.16, 0.1, 'GlowYellow', 0.78, 1.26, f + 0.1)
    m.box(0.06, 0.6, 0.06, 'WoodDark', -2.25, 0.3, f + 0.2); m.box(0.2, 0.16, 0.3, 'Pink', -2.25, 0.66, f + 0.2)

def building_office():
    m = Model('building-office'); f = 2.5; h = 4.2
    m.box(5.1, 0.3, 5.1, 'OfficeDark', 0, 0.15, 0)
    m.box(5, h, 5, 'OfficeWall', 0, h / 2, 0)
    for sx in (-1, 1): m.box(0.14, h, 0.14, 'OfficeDark', sx * 2.44, h / 2, f)
    # window grid: four columns, four floors; the right bay is left for the blade sign
    cols, rows = (-1.95, -1.05, -0.15, 0.75), (2.0, 2.6, 3.2, 3.8)
    lit = ('MMWD', 'WMDM', 'MDMM', 'DMMW')
    m.box(3.6, 2.44, 0.04, 'OfficeDark', -0.6, 2.9, f)
    for r, y in enumerate(rows):
        for c, x in enumerate(cols): m.box(0.72, 0.44, 0.04, {'M': 'GlowMirror', 'W': 'GlowWarm', 'D': 'Dark'}[lit[r][c]], x, y, f + 0.02)
    for sx in (-1, 1):  # side walls, seen on the tour
        with m.at((sx * 2.5, 0, 0), (0, sx * pi / 2, 0)):
            for r, y in enumerate(rows):
                for c, x in enumerate((-1.4, 0, 1.4)): m.box(0.9, 0.44, 0.04, {'M': 'GlowMirror', 'W': 'GlowWarm', 'D': 'Dark'}[lit[c][r]], x, y, 0.01)
    m.box(0.7, 3.3, 0.1, 'Ink', 2.0, h - 1.6, f + 0.06)  # blade sign: the game draws the neon name on it
    for dx in (-0.365, 0.365): m.box(0.03, 3.3, 0.03, 'GlowGreen', 2.0 + dx, h - 1.6, f + 0.1)
    # lobby
    m.box(1.4, 1.0, 0.04, 'GlowWarm', -1.5, 0.85, f + 0.01); m.box(0.05, 1.0, 0.05, 'OfficeDark', -1.5, 0.85, f + 0.03)
    m.box(1.0, 1.0, 0.04, 'GlowWarm', 1.25, 0.85, f + 0.01)
    for sx in (-1, 1): m.box(0.1, 1.4, 0.1, 'Steel', sx * 0.5, 0.7, f + 0.03)
    m.box(1.1, 0.1, 0.1, 'Steel', 0, 1.4, f + 0.03)
    m.box(1.9, 0.12, 0.9, 'OfficeDark', 0, 1.58, f + 0.45); m.box(1.9, 0.04, 0.04, 'GlowGreen', 0, 1.53, f + 0.9)
    for sx in (-1, 1):
        m.box(0.03, 0.5, 0.03, 'Steel', sx * 0.85, 1.85, f + 0.4, (0.6, 0, 0))
        m.box(0.4, 0.4, 0.28, 'OfficeDark', sx * 0.95, 0.2, f + 0.15); m.ico(0.2, 'Leaf', sx * 0.95, 0.52, f + 0.15)
    # roof: parapet, neon edge, plant, stair hut, skylight, water tank, mast
    m.box(4.9, 0.04, 4.9, 'OfficeDark', 0, h + 0.02, 0)
    for s in (-1, 1): m.box(5.3, 0.3, 0.2, 'OfficeRoof', 0, h + 0.1, s * (f + 0.05)); m.box(0.2, 0.3, 5.3, 'OfficeRoof', s * (f + 0.05), h + 0.1, 0)
    m.box(5.3, 0.06, 0.06, 'GlowGreen', 0, h + 0.28, f + 0.17)
    for x, z, w in ((0.9, 0.7, 1.1), (1.4, -0.9, 0.8)):
        m.box(w, 0.5, w * 0.75, 'Steel', x, h + 0.29, z); m.cyl(w * 0.26, 0.04, 'SteelDark', x, h + 0.56, z, 10)
        m.box(w * 0.5, 0.02, 0.04, 'Ink', x, h + 0.585, z); m.box(0.04, 0.02, w * 0.5, 'Ink', x, h + 0.585, z)
    m.box(1.2, 0.9, 1.0, 'Navy', -1.1, h + 0.49, -1.1); m.box(1.3, 0.08, 1.1, 'OfficeDark', -1.1, h + 0.98, -1.1); m.box(0.3, 0.6, 0.02, 'GlowWarm', -1.1, h + 0.36, -0.59)
    m.box(1.0, 0.12, 0.8, 'Steel', -1.1, h + 0.1, 1.0); m.box(0.86, 0.02, 0.66, 'GlowMirror', -1.1, h + 0.17, 1.0)
    for dx, dz in ((-0.3, -0.3), (0.3, -0.3), (-0.3, 0.3), (0.3, 0.3)): m.box(0.06, 0.4, 0.06, 'SteelDark', 0.3 + dx, h + 0.2, -1.6 + dz)
    m.cyl(0.48, 0.6, 'Teal', 0.3, h + 0.7, -1.6, 10); m.lathe([(0.5, h + 1.0), (0, h + 1.25)], 'OfficeRoof', 0.3, 0, -1.6, 10)
    m.box(0.3, 0.1, 0.3, 'SteelDark', -1.9, h + 0.09, -1.9); m.cyl(0.05, 1.8, 'Steel', -1.9, h + 0.9, -1.9, 6)  # the game blinks a beacon on top
    for y, w in ((1.3, 0.6), (1.55, 0.4)): m.box(w, 0.03, 0.03, 'Steel', -1.9, h + y, -1.9)

def building_cafe():
    m = Model('building-cafe'); f = 2.0; h = 2.0
    m.box(4.1, 0.3, 4.1, 'CafeDark', 0, 0.15, 0)
    m.box(4, h, 4, 'CafeWall', 0, h / 2, 0)
    m.box(4.4, 0.3, 4.4, 'CafeRoof', 0, h + 0.15, 0); m.box(3.9, 0.04, 3.9, 'CafeDark', 0, h + 0.32, 0)
    for s in (-1, 1): m.box(4.4, 0.14, 0.14, 'CafeRoof', 0, h + 0.37, s * 2.13); m.box(0.14, 0.14, 4.4, 'CafeRoof', s * 2.13, h + 0.37, 0)
    # the big front window, a smaller one, door frame
    win(m, -1.2, 0.98, f, 1.3, 0.9, trim='Cream'); m.box(0.05, 0.9, 0.03, 'Cream', -1.52, 0.98, f + 0.065)
    win(m, 1.25, 1.05, f, 0.8, 0.7, trim='Cream')
    for sx in (-1, 1): m.box(0.1, 1.4, 0.1, 'Cream', sx * 0.5, 0.7, f + 0.03)
    m.box(1.1, 0.1, 0.1, 'Cream', 0, 1.4, f + 0.03)
    with m.at((0, 1.6, f + 0.55), (0.18, 0, 0)):  # striped awning with a valance
        for i in range(9):
            c = 'Cream' if i % 2 else 'Pink'
            m.box(0.4, 0.08, 1.1, c, -1.6 + i * 0.4, 0, 0); m.box(0.4, 0.16, 0.04, c, -1.6 + i * 0.4, -0.1, 0.55)
    # round sign on the roof edge (the game writes the name on the plate) and string lights under the eave
    m.box(1.0, 0.1, 0.2, 'CafeDark', 0, h + 0.45, f + 0.1)
    m.cyl(0.92, 0.06, 'CafeDark', 0, h + 1.3, f + 0.1, 16, rot=(pi / 2, 0, 0)); m.cyl(0.86, 0.06, 'GlowCyan', 0, h + 1.3, f + 0.13, 16, rot=(pi / 2, 0, 0))
    m.cyl(0.8, 0.1, 'Ink', 0, h + 1.3, f + 0.14, 16, rot=(pi / 2, 0, 0))  # dark, so the neon name reads
    m.box(4.0, 0.015, 0.015, 'Ink', 0, 1.97, f + 0.26)
    for i in range(7): m.ico(0.06, 'GlowYellow' if i % 2 else 'GlowCyan', -1.8 + i * 0.6, 1.9, f + 0.26)
    for sx in (-1, 1):
        m.box(0.5, 0.35, 0.28, 'WoodDark', sx * 1.72, 0.175, f + 0.16)
        for i in range(2): m.ico(0.15, 'Leaf' if i else 'LeafDark', sx * 1.72 - 0.12 + i * 0.24, 0.42, f + 0.16); m.ico(0.05, 'Pink', sx * 1.72 - 0.12 + i * 0.24, 0.55, f + 0.2)
    # roof clutter the camera looks down on
    m.box(0.7, 0.35, 0.7, 'Steel', 1.0, h + 0.5, -0.9); m.cyl(0.2, 0.04, 'SteelDark', 1.0, h + 0.7, -0.9, 10)
    m.cyl(0.1, 0.7, 'SteelDark', -1.3, h + 0.67, -1.2, 8); m.lathe([(0.18, h + 1.02), (0, h + 1.16)], 'CafeRoof', -1.3, 0, -1.2, 8)
    m.box(0.9, 0.1, 0.7, 'Cream', -0.7, h + 0.38, 0.4); m.box(0.76, 0.02, 0.56, 'GlowWarm', -0.7, h + 0.44, 0.4)
    # terrace: two umbrella tables (colliders in src/main.js)
    for x in (-1.4, 1.4):
        with m.at((x, 0, f + 1.6)):
            table(m, 0, 0, 'WoodDark', 0.45, 0.7)
            m.cyl(0.03, 1.4, 'Navy', 0, 1.4, 0, 6)
            m.lathe([(0.85, 1.9), (0.85, 1.94), (0, 2.3)], 'Cyan', seg=8, mats=['Cyan', 'Cream']); m.ico(0.05, 'Navy', 0, 2.32, 0)
            for sx in (-1, 1): stool(m, sx * 0.6, 0, 'Terracotta', 0.42)
            cup(m, 0.15, 0.73, 0.15)


BUILD = [building_house, building_office, building_cafe,
         bookshelf, laptop, bed, window, terminal, poster, menu, form, tracker, espresso, book, link,
         rack, database, dish, sign, scroll, interview, dog, mirror, record,
         sofa, rug, lamp, plant, plant_tall, shelf, whiteboard, cabinet, cafe_table, pendant, pastry_case,
         tree_pine, tree_bulb, street_lamp, signpost, bass, tv, manga]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    col = bpy.data.collections.new('Town'); scene.collection.children.link(col)
    for fn in BUILD:
        fn()
        if MODELS[-1].name in TOUCH: TOUCH[MODELS[-1].name](MODELS[-1])
    # lay the models out for people opening the file: buildings on the back row, props in rows of six
    rows = [MODELS[:3]] + [MODELS[i:i + 6] for i in range(3, len(MODELS), 6)]
    for r, row in enumerate(rows):
        for c, m in enumerate(row):
            m.finish(col).location = ((c - (len(row) - 1) / 2) * (8 if r == 0 else 3.4), 0 if r == 0 else -6 - r * 5, 0)
    os.makedirs(OUT, exist_ok=True)
    only = arg('--only')
    report = []
    for m in MODELS:
        if only and m.name not in only.split(','): continue
        loc = m.ob.location.copy(); m.ob.location = (0, 0, 0)
        for o in scene.objects: o.select_set(o == m.ob)
        bpy.context.view_layer.objects.active = m.ob
        path = os.path.join(OUT, m.name + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_texcoords=False,
                                  export_normals=True, export_materials='EXPORT', export_animations=False, export_cameras=False, export_lights=False)
        m.ob.location = loc
        report.append((m.name, m.tris, os.path.getsize(path)))
    for o in scene.objects: o.select_set(False)
    if arg('--preview'): preview(scene, rows, arg('--preview'))
    bpy.context.preferences.filepaths.save_version = 0  # no town.blend1 next to it
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'town.blend'))
    for name, tris, size in report: print(f'MODEL {name:18} {tris:5} tris {size / 1024:6.1f} KB')
    print(f'TOTAL {len(report)} files {sum(r[2] for r in report) / 1024:.0f} KB')


def preview(scene, rows, out):  # contact sheets from the game's angle: 45 degrees down, from the south
    cam = bpy.data.objects.new('Preview', bpy.data.cameras.new('Preview')); scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.data.clip_end = 300; cam.rotation_euler = (pi / 4, 0, 0); scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.view_settings.view_transform = 'Standard'
    sh = scene.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_object_outline = True; sh.show_cavity = True; sh.show_specular_highlight = False
    scene.world = bpy.data.worlds.new('Dusk'); scene.world.color = (0.12, 0.1, 0.2)
    os.makedirs(out, exist_ok=True)
    shots = [[m] for m in rows[0]] + [row[i:i + 3] for row in rows[1:] for i in range(0, len(row), 3)]
    show = arg('--show')
    for n, shot in enumerate(shots):
        if show and not any(m.name in show.split(',') for m in shot): continue
        for o in scene.objects: o.hide_render = o.type == 'MESH' and o not in [m.ob for m in shot]
        big = n < 3
        x = sum(m.ob.location.x for m in shot) / len(shot); y = shot[0].ob.location.y
        cam.data.ortho_scale = 9.5 if big else 10.4
        scene.render.resolution_x, scene.render.resolution_y = (900, 900) if big else (1500, 560)
        cam.location = (x, y - 60 + (1.0 if big else 0.3), 60 + (2.6 if big else 1.1))
        scene.render.filepath = os.path.join(out, f'shot{n:02}.png')
        bpy.ops.render.render(write_still=True)
    for o in scene.objects: o.hide_render = False
    bpy.data.objects.remove(cam)

main()
