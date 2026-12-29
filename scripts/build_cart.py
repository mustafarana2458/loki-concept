"""The coffee cart, modelled from the two cart photos. python scripts/build_cart.py <off|on|ground|lines> <px per unit> <samples>
One unit is one screen height. off/on: cart with alpha. ground: only the light it throws on the wet road. lines: visible edges as line art for lib/cart.json."""
import bpy, bmesh, sys, os, json, random
from math import sin, cos, pi, radians, acos
from mathutils import Vector, Matrix
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); state, PX, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); random.seed(4)
S = json.load(open(R+'/lib/sets.json'))['cart']; bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene
lin = lambda h: tuple((c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (0, 2, 4)))+(1,)
def mat(n, h, rough=.6, metal=0, e=0, bump=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if e: b.inputs['Emission Color'].default_value = lin(h); b.inputs['Emission Strength'].default_value = e
    if bump:
        x = t.nodes.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = bump; x.inputs['Detail'].default_value = 6; c = t.nodes.new('ShaderNodeTexCoord'); t.links.new(c.outputs['Object'], x.inputs[0]); r = t.nodes.new('ShaderNodeValToRGB'); q = lin(h); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[0].color = tuple(v*.80 for v in q[:3])+(1,); r.color_ramp.elements[1].position = .7; r.color_ramp.elements[1].color = q; t.links.new(x.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color'])
    return m
on = state in ('on', 'ground')
CREAM = mat('cream', 'e8dcc9', .72, bump=5); WOOD = mat('wood', '6b4027', .38, bump=9); BRONZE = mat('bronze', '4a3021', .42, .5); BLACK = mat('black', '15120f', .38); CUP = mat('cup', 'ecdcc4', .8); GREEN = mat('green', '0f3d34', .7); GLASS = mat('glass', '3a2a20', .15); BEAN = mat('bean', '3a2013', .7); CLAY = mat('clay', 'cdb292', .85); PLANT = mat('plant', '8b8a52', .9); SIGN = mat('sign', '33231a', .5)
STRIP = mat('strip', 'ffb765', 1, 0, 5 if on else 0) if on else mat('strip', '7a6650'); LENS = mat('lens', 'ffcf8f', 1, 0, 14 if on else 0) if on else mat('lens', '6a5a48')
ROT = Matrix.Translation((S['x'], S['y'], 0)) @ Matrix.Rotation(radians(S['turn']), 4, 'Z'); OBJ = []
def add(me, m, M=None, smooth=False, line=True):
    if M: me.transform(M)
    me.transform(ROT); me.materials.append(m); o = bpy.data.objects.new('o', me); scn.collection.objects.link(o); o['line'] = line; OBJ.append(o)
    for p in me.polygons: p.use_smooth = smooth
    return o
def slab(w, d, z0, z1, rad, m, bev=.004, line=True, cy=0):       # rounded rectangle, extruded
    bm = bmesh.new(); n = 14; pts = []
    for cx, cc, a in ((w/2-rad, d/2-rad, 0), (-w/2+rad, d/2-rad, 90), (-w/2+rad, -d/2+rad, 180), (w/2-rad, -d/2+rad, 270)): pts += [(cx+rad*cos(radians(a+90*i/n)), cc+rad*sin(radians(a+90*i/n))+cy) for i in range(n+1)]
    lo = [bm.verts.new((x, y, z0)) for x, y in pts]; hi = [bm.verts.new((x, y, z1)) for x, y in pts]; N = len(pts); bm.faces.new(lo[::-1]); bm.faces.new(hi)
    for i in range(N): bm.faces.new((lo[i], lo[(i+1) % N], hi[(i+1) % N], hi[i]))
    if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z) < 1e-6], offset=bev, segments=2, profile=.5, affect='EDGES')
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); o = add(me, m, None, False, line)
    for p in me.polygons: p.use_smooth = abs(p.normal.z) < .5
    return o
def box(x0, x1, y0, y1, z0, z1, m, r=.006, line=True):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=Matrix.Translation(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)) @ Matrix.Diagonal((x1-x0, y1-y0, z1-z0, 1)), verts=bm.verts)
    if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=2, profile=.5, affect='EDGES')
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); return add(me, m, None, False, line)
def lathe(prof, x, y, z, m, n=28, line=True, tilt=None):
    bm = bmesh.new(); rings = [[bm.verts.new((r*cos(2*pi*i/n), r*sin(2*pi*i/n), h)) for i in range(n)] for r, h in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); me = bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free(); M = Matrix.Translation((x, y, z)); return add(me, m, M @ tilt if tilt else M, True, line)
W, D, H = 1.95, .78, .93
slab(W, D, .075, H, .20, CREAM, .006); slab(W-.06, D-.06, .0, .075, .18, BLACK, 0, False); slab(W-.015, D-.015, .052, .074, .195, STRIP, 0, False); slab(W+.05, D+.05, H, H+.038, .21, WOOD, .008)
for x in (-.02,): box(x-.0015, x+.0015, -D/2-.0012, -D/2+.01, .08, H-.004, BRONZE, 0)
T = H+.038; CZ = 2.13
for x, y in ((-W/2+.10, -D/2+.09), (W/2-.10, -D/2+.09), (-W/2+.10, D/2-.09), (W/2-.10, D/2-.09)): lathe([(.0145, T), (.0145, CZ)], x, y, 0, BRONZE, 14)
slab(W+.22, D+.26, CZ, CZ+.062, .20, WOOD, .012); slab(W+.226, D+.266, CZ+.008, CZ+.02, .203, STRIP, 0, False); box(-.72, .72, -.012, .012, CZ-.03, CZ-.004, BLACK, .003)
for x in (-.55, 0, .55): lathe([(.027, 0), (.027, .085)], x, -.02, CZ-.135, BLACK, 18); lathe([(.021, -.002), (.021, .002)], x, -.02, CZ-.136, LENS, 16, False)
# counter: only what the photos show
box(.10, .56, -.17, .20, T+.018, T+.33, BLACK, .012); box(.12, .54, -.15, .18, T, T+.02, BLACK, .002, False); box(.17, .49, -.176, -.168, T+.22, T+.245, BRONZE, .002)
for x in (.11, .55):
    for y in (-.16, .19): lathe([(.005, T+.33), (.005, T+.375)], x, y, 0, BRONZE, 8, False)
box(.108, .552, -.163, -.157, T+.372, T+.378, BRONZE, 0)
cup = [(.027, 0), (.036, .078), (.0375, .082), (.034, .082)]
for i in range(6):
    for j in range(2): lathe([(r*.98, h) for r, h in cup][::-1] if 0 else cup, .155+.072*i, -.09+.13*j, T+.332, CUP, 20, j == 0)
lathe([(.075, 0), (.075, .03), (.055, .05), (.055, .26), (.07, .28)], .70, .0, T, BLACK, 26); lathe([(.045, 0), (.085, .11), (.088, .19)], .70, 0, T+.28, GLASS, 26); lathe([(.09, 0), (.09, .014)], .70, 0, T+.47, BLACK, 26)
for i, (x, n) in enumerate(((-.17, 8), (-.075, 9), (.02, 7))):            # stacked cups
    for k in range(n): lathe([(.030, 0), (.039, .080), (.041, .086)], x, -.02+.02*(i % 2), T+k*.019, CUP if i < 2 else GREEN, 20, k in (0, n-1))
for x in (-.30, -.36): lathe([(.026, 0), (.026, .11), (.022, .118)], x, .06, T, GLASS, 18); lathe([(.027, .118), (.027, .13)], x, .06, T, WOOD, 18, False)
for x, s in ((-.80, 1), (-.52, .9)):                                       # clay vases with dried stems
    lathe([(.035, 0), (.052, .05), (.050, .13), (.026, .18), (.030, .20)], x, .08, T, CLAY, 24)
    for k in range(13):
        a, l = random.uniform(-.42, .42), random.uniform(.18, .32)*s; b = random.uniform(-.3, .3); d = Vector((sin(a), sin(b)*.6, cos(a))); o0 = Vector((x, .08, T+.19)); bm = bmesh.new()
        for j in range(9):
            q = o0+d*l*(.45+.55*j/8); r = .012*(1-j/11); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=Matrix.Translation(q+Vector((random.uniform(-.008, .008), 0, 0))) @ Matrix.Diagonal((.55, .55, 1.5, 1)))
        me = bpy.data.meshes.new('pl'); bm.to_mesh(me); bm.free(); add(me, PLANT, None, True, False)
        cu = bpy.data.curves.new('st', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0016; sp = cu.splines.new('POLY'); sp.points.add(1); sp.points[0].co = (*(o0-d*.03), 1); sp.points[1].co = (*(o0+d*l), 1); t = bpy.data.objects.new('t', cu); scn.collection.objects.link(t); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(t); bpy.data.objects.remove(t); add(me, PLANT); OBJ[-1]['stem'] = 1
# the short logo from the cart: the traced letters with a shorter bar
P = json.load(open(R+'/scripts/logo-poly.json')); sc = .84/360; cu = bpy.data.curves.new('sign', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = .010
for k, pts in P.items():
    kept = [pts[0]]
    for p in pts[1:]:
        if (p[0]-kept[-1][0])**2+(p[1]-kept[-1][1])**2 > 2: kept.append(p)
    if (kept[0][0]-kept[-1][0])**2+(kept[0][1]-kept[-1][1])**2 < .5: kept.pop()
    s = cu.splines.new('POLY'); s.points.add(len(kept)-1); s.use_cyclic_u = True
    for q, (x, y) in zip(s.points, kept): q.co = ((x+(171 if x < 30 else 0)-85.5)*sc, y*sc, 0, 1)
t = bpy.data.objects.new('t', cu); scn.collection.objects.link(t); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(t); bpy.data.objects.remove(t); add(me, SIGN, Matrix.Translation((.03, -D/2-.013, .56)) @ Matrix.Rotation(pi/2, 4, 'X'))
bpy.context.view_layer.update()
def lgt(kind, p, e, col, rot=(0, 0, 0), local=True, **k):
    l = bpy.data.lights.new('l', kind); l.energy = e; l.color = col
    for a, b in k.items(): setattr(l, a, b)
    o = bpy.data.objects.new('l', l); M = Matrix.Translation(p) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'); o.matrix_world = ROT @ M if local else M; o.visible_camera = False; scn.collection.objects.link(o)
A = (1, .66, .34)
if on:
    for x in (-.55, 0, .55): lgt('SPOT', (x, -.02, CZ-.15), 46, A, spot_size=radians(105), spot_blend=1, shadow_soft_size=.02)
    lgt('AREA', (0, 0, CZ-.006), 18, A, shape='RECTANGLE', size=1.8, size_y=.7)
    lgt('AREA', (0, -D/2-.62, 2.0), 44, A, (radians(28), 0, 0), shape='RECTANGLE', size=1.9, size_y=.10)
    for x, y, r, sx in ((0, -D/2-.02, 0, W-.3), (-W/2-.02, 0, pi/2, D-.25), (W/2+.02, 0, pi/2, D-.25)): lgt('AREA', (x, y, .055), 9*sx, A, (0, 0, r), shape='RECTANGLE', size=sx, size_y=.02)
lgt('AREA', (S['x']-4.5, S['y']-3.5, 4.2), 60 if state != 'on' else 45, (1, .70, .46), (radians(50), 0, radians(-52)), False, shape='RECTANGLE', size=2.5, size_y=1.5)
lgt('AREA', (S['x']+2.5, S['y']+3.6, 3.6), 70, (.42, .72, .70), (radians(-58), 0, radians(-30)), False, shape='RECTANGLE', size=3, size_y=1.5)
scn.world = bpy.data.worlds.new('w'); scn.world.use_nodes = True; bg = scn.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.10, .125, .115, 1); bg.inputs[1].default_value = .55
c0, c1, r0, r1 = S['box']; HZ, U = S['horizon'], S['unit']; Wc, Hc = c1-c0, r1-r0                # box in units from the cart's own screen column, rows from the top
cx = S['x']/S['y']*U; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scn.collection.objects.link(cam); scn.camera = cam; cam.location = (0, 0, S['eye']); cam.rotation_euler = (pi/2, 0, 0); m = max(Wc, Hc)
cam.data.sensor_fit = 'AUTO'; cam.data.sensor_width = 36; cam.data.lens = 36*U/m; cam.data.shift_x = (cx+(c0+c1)/2)/m; cam.data.shift_y = (HZ-(r0+r1)/2)/m
if state in ('off', 'on', 'ground'):
    me = bpy.data.meshes.new('g'); me.from_pydata([(-30, .5, 0), (30, .5, 0), (30, 40, 0), (-30, 40, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('g', me); me.materials.append(mat('road', '3a3936', .34, bump=14)); scn.collection.objects.link(g); g.visible_camera = state == 'ground'
    if state == 'ground':
        bg.inputs[1].default_value = 0
        for o in OBJ: o.visible_camera = False
        for l in bpy.data.objects:
            if l.type == 'LIGHT' and l.data.color[2] > .45: bpy.data.objects.remove(l)
    scn.render.engine = 'CYCLES'; c = scn.cycles; c.device = 'CPU'; c.samples = SPP; c.use_denoising = True; c.max_bounces = 6; c.sample_clamp_indirect = 3; c.caustics_reflective = False; scn.render.threads_mode = 'FIXED'; scn.render.threads = int(os.environ.get('THREADS', 20))
    scn.render.resolution_x = round(Wc*PX); scn.render.resolution_y = round(Hc*PX); scn.render.film_transparent = True; scn.view_settings.view_transform = 'AgX'; scn.view_settings.look = 'AgX - Medium High Contrast'; scn.view_settings.exposure = .3
    scn.render.image_settings.color_mode = 'RGBA'; scn.render.filepath = f'{R}/.cache/sets/cart-{state}.png'; bpy.ops.render.render(write_still=True); print('DONE', state)
else:
    dep = bpy.context.evaluated_depsgraph_get(); eye = Vector((0, 0, S['eye'])); lines = []
    pr = lambda p: ((p.x/p.y*U-cx-c0)/Wc, (HZ-(p.z-S['eye'])/p.y*U-r0)/Hc)
    def seen(p):
        d = p-eye; L = d.length; d.normalize(); hit, loc, *_ = scn.ray_cast(dep, eye, d, distance=L-.012); return not hit
    for o in OBJ:
        if not o.get('line'): continue
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.normal_update(); E = []
        for e in bm.edges:
            f = e.link_faces
            if len(f) != 2: E.append(e); continue
            s = [(eye-e.verts[0].co).dot(q.normal) for q in f]
            if (s[0] > 0) != (s[1] > 0) or f[0].normal.angle(f[1].normal, 0) > radians(38): E.append(e)
        adj = {}
        for e in E:
            for v in e.verts: adj.setdefault(v, []).append(e)
        left = set(E)
        while left:
            e = left.pop(); ch = list(e.verts)
            for end in (1, 0):
                while True:
                    v = ch[-1] if end else ch[0]; u = ch[-2] if end else ch[1]; dirn = (v.co-u.co).normalized(); best = None
                    for q in adj[v]:
                        if q in left:
                            w = q.other_vert(v); k = (w.co-v.co).normalized().dot(dirn)
                            if k > .62 and (best is None or k > best[0]): best = (k, q, w)
                    if not best: break
                    left.discard(best[1]); ch.append(best[2]) if end else ch.insert(0, best[2])
            run = []
            for a, b in zip(ch, ch[1:]):
                n = max(1, int((b.co-a.co).length/.02))
                for i in range(n+(b is ch[-1])):
                    p = a.co.lerp(b.co, i/n)
                    if seen(p): run.append(pr(p))
                    else: lines.append(run); run = []
            lines.append(run)
        bm.free()
    def simp(p, e=.0006):
        if len(p) < 3: return p
        a, b = p[0], p[-1]; dx, dy = b[0]-a[0], b[1]-a[1]; l = (dx*dx+dy*dy)**.5 or 1e-9; d = [abs((q[0]-a[0])*dy-(q[1]-a[1])*dx)/l if l > 1e-6 else ((q[0]-a[0])**2+(q[1]-a[1])**2)**.5 for q in p]; i = max(range(len(p)), key=d.__getitem__)
        return simp(p[:i+1], e)[:-1]+simp(p[i:], e) if d[i] > e else [a, b]
    out = []
    for r in lines:
        if len(r) < 2: continue
        L = sum(((a[0]-b[0])**2*(Wc/Hc)**2+(a[1]-b[1])**2)**.5 for a, b in zip(r, r[1:]))
        if L > .010: out.append((L, simp(r)))
    seenk, uniq = set(), []
    for L, r in sorted(out, key=lambda x: -x[0]):
        k = (round(r[0][0], 2), round(r[0][1], 2), round(r[-1][0], 2), round(r[-1][1], 2), len(r) > 2)
        if k in seenk or (k[2:4]+k[:2]+k[4:]) in seenk: continue
        seenk.add(k); uniq.append(r)
    json.dump([[round(v*1000, 1) for p in r for v in p] for r in uniq], open(R+'/lib/cart.json', 'w'), separators=(',', ':')); print('DONE lines', len(uniq), os.path.getsize(R+'/lib/cart.json')//1024, 'KB')
