"""LOKI interior: model + light in Blender (bpy), then bake lighting into lightmaps for three.js.
  python scripts/build_interior.py preview [desktop|mobile] [w] [spp]
  python scripts/build_interior.py bake <wall|floor|bench|dim|furniture> <spp>
  python scripts/build_interior.py export
Units are metres. Wall is y=0, room extends to -y, camera looks to +y. Layout follows the two interior photos."""
import bpy, bmesh, sys, os, json, random
from math import sin, cos, pi, radians, atan, tan
from mathutils import Vector, Matrix, noise
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CACHE = R+'/.cache'; os.makedirs(CACHE, exist_ok=True)
random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
srgb = lambda h: tuple((c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (0, 2, 4)))+(1,)
ALB = dict(plaster='d6bd9c', ceiling='d9c3a4', floor='bda78a', olive='6f6a2c', cream='dccab0', walnut='6b4630', leg='4a2a1a', black='1b1815', plinth='3a281d', sign='17130f', ceramic='e6dccb', coffee='8a5a35', lamp='fff0d8')
MATS = {}
def mat(n):
    if n in MATS: return MATS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = srgb(ALB[n]); b.inputs['Roughness'].default_value = .85 if n not in ('walnut', 'ceramic', 'black') else .45
    if n == 'plaster':                    # hand trowelled stucco, picked out by the grazing strip light
        t = m.node_tree; g = t.nodes.new('ShaderNodeNewGeometry')
        def nz(scale, det, dist):
            q = t.nodes.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = det; q.inputs['Distortion'].default_value = dist
            t.links.new(g.outputs['Position'], q.inputs['Vector']); return q
        a, c = nz(42, 5, .5), nz(6, 2, .2)
        mx = t.nodes.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 1.6
        t.links.new(c.outputs[0], mx.inputs[0]); t.links.new(a.outputs[0], mx.inputs[2])
        u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .7; u.inputs['Distance'].default_value = .007
        t.links.new(mx.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
    MATS[n] = m; return m
OBJ = []
def add(name, me, m, atlas, M=None, smooth=True):
    o = bpy.data.objects.new(name, me); scn.collection.objects.link(o)
    if M is not None: me.transform(M)
    me.materials.clear(); me.materials.append(mat(m))
    for p in me.polygons: p.use_smooth = smooth
    o['atlas'] = atlas; OBJ.append(o); return o
def from_bm(bm, name):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return me
def rbox(x0, y0, z0, x1, y1, z1, r=.01, seg=3, cuts=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)) @ Matrix.Diagonal((x1-x0, y1-y0, z1-z0, 1)), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    return from_bm(bm, 'b')
def lathe(prof, n=48):
    bm = bmesh.new(); rings = []
    for r, z in prof:
        rings.append([bm.verts.new((0, 0, z))] if r < 1e-6 else [bm.verts.new((r*cos(2*pi*i/n), r*sin(2*pi*i/n), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i+1) % n
            f = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]; f = list(dict.fromkeys(f))
            if len(f) > 2: bm.faces.new(f)
    return from_bm(bm, 'l')
def sweep(path, up, sec, n=20, p=2.6):
    """superellipse section along path; sec(t)->(half thickness, half height)."""
    bm = bmesh.new(); rings = []; N = len(path)
    for k, c in enumerate(path):
        t = (path[min(k+1, N-1)]-path[max(k-1, 0)]).normalized(); s = t.cross(up).normalized(); u = s.cross(t).normalized(); a, b = sec(k/(N-1))
        rg = []
        for i in range(n):
            q = 2*pi*i/n; cx, cy = cos(q), sin(q)
            rg.append(bm.verts.new(c+s*(a*abs(cx)**(2/p)*(1 if cx >= 0 else -1))+u*(b*abs(cy)**(2/p)*(1 if cy >= 0 else -1))))
        rings.append(rg)
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    return from_bm(bm, 's')

W, D, H = 4.6, 7.4, 2.62
# ---- shell
def quad(vs):
    me = bpy.data.meshes.new('q'); me.from_pydata(vs, [], [(0, 1, 2, 3)]); return me
wall = add('wall', quad([(-W, 0, 0), (W, 0, 0), (W, 0, H), (-W, 0, H)]), 'plaster', 'wall', smooth=False)
floor = add('floor', quad([(-W, -D, 0), (W, -D, 0), (W, 0, 0), (-W, 0, 0)]), 'floor', 'floor', smooth=False)
add('ceiling', quad([(-W, 0, H), (W, 0, H), (W, -D, H), (-W, -D, H)]), 'ceiling', 'dim', smooth=False)
add('sideL', quad([(-W, -D, 0), (-W, 0, 0), (-W, 0, H), (-W, -D, H)]), 'plaster', 'dim', smooth=False)
add('sideR', quad([(W, 0, 0), (W, -D, 0), (W, -D, H), (W, 0, H)]), 'plaster', 'dim', smooth=False)
# ---- bench: one long upholstered back and seat over a dark recessed plinth
def soften(me, amp, sc):                  # very slight upholstery unevenness
    for v in me.vertices: v.co += Vector((0, 1, 1))*noise.noise(v.co*sc)*amp
    return me
def long_box(y0, z0, y1, z1, r):          # rounded section swept along x so it can carry unevenness
    pts = [Vector((-W+.002+(2*W-.004)*i/90, (y0+y1)/2, (z0+z1)/2)) for i in range(91)]
    return sweep(pts, Vector((0, 0, 1)), lambda t: ((y1-y0)/2, (z1-z0)/2), n=36, p=r)
add('bench_back', soften(long_box(-.20, .40, -.07, .94, 9), .004, 2.2), 'olive', 'bench')
add('bench_seat', soften(long_box(-.68, .345, -.17, .475, 7), .004, 2.6), 'olive', 'bench')
add('bench_plinth', rbox(-W, -.56, 0, W, -.08, .35, .004), 'plinth', 'bench', smooth=False)
# ---- ceiling track and spots
add('track', rbox(-W, -.86, H-.022, W, -.835, H+.01, .003), 'black', 'dim', smooth=False)
SPOTS = [-3.5, -1.75, 0, 1.75, 3.5]
def place(x, y, a=0, z=0): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z')
for x in SPOTS:
    tilt = Matrix.Translation((x, -.848, H-.075)) @ Matrix.Rotation(radians(-14), 4, 'X')
    add('spot', lathe([(0, .062), (.026, .062), (.030, .056), (.030, -.062), (.026, -.066), (.022, -.05), (0, -.05)], 28), 'black', 'dim', tilt.copy())
    add('lens', lathe([(0, -.056), (.0225, -.056)], 24), 'lamp', 'dim', tilt.copy())
# ---- furniture
ease = lambda t: .5-.5*cos(pi*t)          # packs rings towards both ends, where the arms round off
def arcpath(rad, a0, a1, z, n, sq=1.0, dz=lambda t: 0):
    return [Vector((rad*sin(a)*sq, -rad*cos(a), z+dz(t))) for t, a in ((ease(i/(n-1)), a0+(a1-a0)*ease(i/(n-1))) for i in range(n))]
def chair(x, y, a):
    """barrel chair: sitter faces +y before rotation, back towards -y."""
    M = place(x, y, a); A = radians(118)
    end = lambda t: min(1, (1-abs(2*t-1))/.085)       # rounded ends
    rnd = lambda t: max(.03, (1-(1-end(t))**2)**.5)
    cen = lambda t: 1-abs(2*t-1)                       # 1 at the back, 0 at arm tips
    band = arcpath(.262, -A, A, .69, 72, 1.06, lambda t: -.018+.03*cen(t))
    add('chair_band', sweep(band, Vector((0, 0, 1)), lambda q: (lambda t: (.036*rnd(t), (.055+.034*min(1, cen(t)*1.7))*rnd(t)))(ease(q)), n=32, p=2.8), 'cream', 'furniture', M.copy())
    rail = arcpath(.268, -A*.965, A*.965, .598, 48, 1.06, lambda t: -.002+.006*cen(t))
    add('chair_rail', sweep(rail, Vector((0, 0, 1)), lambda t: (.021, .014), n=10, p=4), 'leg', 'furniture', M.copy())
    prof = [(0, .37), (.20, .37), (.222, .3715), (.238, .379), (.2475, .391), (.2515, .407), (.252, .425), (.2495, .441), (.243, .454), (.232, .463), (.217, .4685), (.20, .4715), (.12, .476), (0, .478)]
    add('chair_seat', lathe(prof, 80), 'cream', 'furniture', M @ Matrix.Diagonal((1.02, 1, 1, 1)))
    add('chair_frame', lathe([(0, .345), (.218, .345), (.224, .35), (.224, .372), (0, .372)], 72), 'leg', 'furniture', M.copy())
    for sx, an in ((-1, 42), (1, 42), (-1, 108), (1, 108)):
        q = radians(an); top = Vector((sx*.268*1.06*sin(q), -.268*cos(q), .60)); bot = Vector((top.x*1.07, top.y*1.16, 0))
        pts = [bot.lerp(top, i/8) for i in range(9)]
        add('chair_leg', sweep(pts, Vector((0, 1, 0)), lambda t: (.0135+.0075*t, .0135+.0075*t), n=12, p=3.4), 'leg', 'furniture', M.copy())
def table(x, y, a=0, rnd=0):
    M = place(x, y, a)
    if rnd: add('table_top', lathe([(0, .716), (rnd-.012, .716), (rnd-.004, .72), (rnd, .728), (rnd, .738), (rnd-.003, .746), (rnd-.01, .75), (0, .75)], 72), 'walnut', 'furniture', M.copy())
    else: add('table_top', rbox(-.36, -.31, .715, .36, .31, .75, .006, 3), 'walnut', 'furniture', M.copy())
    add('table_post', lathe([(.03, .018), (.03, .70), (.10, .705), (.10, .716), (0, .716)], 24), 'black', 'furniture', M.copy())
    add('table_base', lathe([(0, .026), (.05, .026), (.19, .015), (.215, .010), (.22, .004), (.22, 0)], 48), 'black', 'furniture', M.copy())
def cup(x, y, a, z=.75):
    M = place(x, y, a, z)
    add('saucer', lathe([(0, .006), (.035, .006), (.045, .004), (.066, .012), (.075, .018), (.0755, .021), (.073, .021), (.05, .0105), (.03, .009), (0, .009)], 40), 'ceramic', 'furniture', M.copy())
    add('cup', lathe([(0, .012), (.022, .012), (.026, .014), (.037, .034), (.043, .056), (.045, .072), (.0445, .0745), (.042, .073), (.040, .066), (0, .066)], 40), 'ceramic', 'furniture', M.copy())
    add('coffee', lathe([(.0412, .0668), (.02, .0668), (0, .0668)], 32), 'coffee', 'furniture', M.copy())
    h = [Vector((.040+.021*sin(pi*t)*1.05, 0, .063-.034*t)) for t in [i/12 for i in range(13)]]
    add('cup_handle', sweep(h, Vector((0, 1, 0)), lambda t: (.0045, .0035), n=8, p=2), 'ceramic', 'furniture', M.copy())
XS = [-2.76, -1.38, 0, 1.38, 2.76]
JIT = [(.05, .04, -8), (-.03, .03, 6), (.04, .02, -7), (.02, .16, 27), (.03, -.02, -5)]
for x, (jx, jy, ja) in zip(XS, JIT):
    table(x, -.95, radians(random.uniform(-1, 1)))
    chair(x+jx, -1.52-jy, radians(ja))
table(-1.22, -3.62, 0, .37)              # round table, as in the cap photo
chair(-.57, -3.74, radians(70)); chair(-1.50, -4.28, radians(-14))
cup(.12, -.86, radians(-40)); cup(-1.55, -1.02, radians(200)); cup(-1.06, -3.52, radians(30))
# ---- wall sign from the traced logo
P = json.load(open(R+'/scripts/logo-poly.json')); SW = 1.16; sc = SW/531.1
cu = bpy.data.curves.new('sign', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = .011; cu.bevel_depth = .0012; cu.bevel_resolution = 1; cu.offset = -.0012
for k, pts in P.items():
    kept = [pts[0]]                      # thin out dense arc points, measured from the last kept one
    for p in pts[1:]:
        if (p[0]-kept[-1][0])**2+(p[1]-kept[-1][1])**2 > .8: kept.append(p)
    pts = kept
    if (pts[0][0]-pts[-1][0])**2+(pts[0][1]-pts[-1][1])**2 < .2: pts.pop()
    s = cu.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u = True
    for q, p in zip(s.points, pts): q.co = (p[0]*sc, p[1]*sc, 0, 1)
tmp = bpy.data.objects.new('t', cu); scn.collection.objects.link(tmp); bpy.context.view_layer.update()
me = bpy.data.meshes.new_from_object(tmp); bpy.data.objects.remove(tmp)
add('sign', me, 'sign', 'bench', Matrix.Translation((0, -.026, 1.62)) @ Matrix.Rotation(pi/2, 4, 'X'), smooth=False)

# ---- light
def light(kind, name, loc, col, e, rot=(0, 0, 0), **k):
    l = bpy.data.lights.new(name, kind); l.color = col; l.energy = e
    for a, b in k.items(): setattr(l, a, b)
    o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = rot; scn.collection.objects.link(o); return o
AMBER = (1, .68, .36); WARM = (1, .77, .53); SOFT = (1, .82, .63)
light('AREA', 'wash', (0, -2.6, H-.02), SOFT, 42, (radians(28), 0, 0), shape='RECTANGLE', size=2*W, size_y=.5)
light('AREA', 'strip', (0, -.045, .90), AMBER, 18, (radians(180-7), 0, 0), shape='RECTANGLE', size=2*W, size_y=.02)
for x in SPOTS: light('SPOT', 'sp', (x, -.86, H-.15), WARM, 105, (radians(13), 0, 0), spot_size=radians(98), spot_blend=1, shadow_soft_size=.05)
for x, y in ((-2.2, -2.6), (0, -2.7), (2.2, -2.6), (-1.1, -4.4), (1.3, -4.4)): light('SPOT', 'dn', (x, y, H-.05), WARM, 95, (0, 0, 0), spot_size=radians(88), spot_blend=1, shadow_soft_size=.09)
light('AREA', 'fill', (.8, -7.1, 1.9), SOFT, 58, (radians(82), 0, 0), shape='RECTANGLE', size=5, size_y=1.6)
scn.world = bpy.data.worlds.new('w'); scn.world.use_nodes = True; scn.world.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
scn.render.engine = 'CYCLES'; C = scn.cycles; C.device = 'CPU'; C.max_bounces = 8; C.diffuse_bounces = 6; C.sample_clamp_indirect = 4; C.caustics_reflective = False
scn.render.threads_mode = 'FIXED'; scn.render.threads = int(os.environ.get('THREADS', 22))

CAMS = dict(desktop=dict(pos=(.0, -6.3, 1.42), look=(0, 0, 1.13), fov=33.5, asp=1.6), mobile=dict(pos=(-.05, -6.3, 1.45), look=(-.05, 0, 1.08), fov=42, asp=390/844))
mode = sys.argv[1]
if mode == 'preview':
    which = sys.argv[2]; w = int(sys.argv[3]); spp = int(sys.argv[4]); c = CAMS[which]
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scn.collection.objects.link(cam); scn.camera = cam
    cam.location = c['pos']; cam.rotation_euler = (Vector(c['look'])-Vector(c['pos'])).to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle_y = radians(c['fov'])
    scn.render.resolution_x = w; scn.render.resolution_y = round(w/c['asp']); C.samples = spp; C.use_denoising = True
    scn.view_settings.view_transform = 'AgX'; scn.view_settings.look = 'AgX - Medium High Contrast'
    scn.render.filepath = CACHE+f'/preview-{which}.png'; bpy.ops.render.render(write_still=True)
else:
    exec(open(R+'/scripts/bake.py').read())
