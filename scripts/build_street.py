"""Lahore walled-city street at night, rendered as separate blurred depth layers.
  python scripts/build_street.py <desktop|mobile> <width> <spp> [layer ...]
Generic architecture only: no religious buildings, no signs, no lettering, no plates. Units are metres; the road runs to +y."""
import bpy, bmesh, sys, os, random, numpy as np
from math import sin, cos, pi, radians, atan, tan
from mathutils import Vector, Matrix
from PIL import Image
from scipy.ndimage import gaussian_filter
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); T = R+'/public/street'; os.makedirs(T, exist_ok=True); os.makedirs(R+'/.cache', exist_ok=True)
which, width, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
rnd = random.Random(12)
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene
srgb = lambda h: tuple((c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (0, 2, 4)))+(1,)
M = {}
def mat(n, col, e=0, rough=.9):
    if n not in M:
        m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = srgb(col); b.inputs['Roughness'].default_value = rough
        if e: b.inputs['Emission Color'].default_value = srgb(col); b.inputs['Emission Strength'].default_value = e
        M[n] = m
    return M[n]
BRICK = [mat('b%d' % i, c) for i, c in enumerate(('7a4a35', '8a6a4c', '6b5544', '94785a', '5e4638'))]
WOOD = [mat('w%d' % i, c) for i, c in enumerate(('3f5a4c', '5a3f2c', '35504f'))]
DARK = mat('dark', '171614'); METAL = mat('metal', '4a4f4c', 0, .5); ROAD = mat('road', '2b2d2b', 0, .32)
WIN = [mat('e%d' % i, c, e) for i, (c, e) in enumerate((('ffa64a', 1.7), ('ffb968', 1.2), ('ff8f38', .9), ('a9c79a', .4)))]
BULB = mat('bulb', 'ffb765', 60); HEAD = mat('head', 'ffe0ae', 60); TAIL = mat('tail', 'ff2a12', 26); SHOP = mat('shop', 'ff9440', .75)
LAY = {}
def add(me, m, lay):
    o = bpy.data.objects.new('o', me); scn.collection.objects.link(o); me.materials.append(m); LAY.setdefault(lay, []).append(o); return o
def box(x0, y0, z0, x1, y1, z1, m, lay, X=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=Matrix.Translation(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)) @ Matrix.Diagonal((abs(x1-x0), abs(y1-y0), abs(z1-z0), 1)), verts=bm.verts)
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free()
    if X: me.transform(X)
    return add(me, m, lay)
def poly(pts, th, m, lay, X):             # flat outline in (u, z), extruded by th along local x
    bm = bmesh.new(); a = [bm.verts.new((0, u, z)) for u, z in pts]; b = [bm.verts.new((th, u, z)) for u, z in pts]; n = len(pts)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.transform(X); return add(me, m, lay)
def tube(pts, r, m, lay):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; s = cu.splines.new('POLY'); s.points.add(len(pts)-1)
    for q, p in zip(s.points, pts): q.co = (*p, 1)
    o = bpy.data.objects.new('t', cu); cu.materials.append(m); scn.collection.objects.link(o); LAY.setdefault(lay, []).append(o)
def ball(p, r, m, lay):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r); me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); me.transform(Matrix.Translation(p)); add(me, m, lay)
def lamp(p, e, col=(1, .62, .28), r=.15):
    l = bpy.data.lights.new('l', 'POINT'); l.energy = e; l.color = col; l.shadow_soft_size = r; o = bpy.data.objects.new('l', l); o.location = p; scn.collection.objects.link(o)

def arch(u, z, w, h, n=10):               # window outline with a shallow pointed-free round head
    return [(u-w/2, z), (u+w/2, z)]+[(u+w/2*cos(pi*i/n), z+h-w/2+w/2*sin(pi*i/n)) for i in range(n+1)]
def facade(side, y0, w, floors, lay, setback=0):
    """house front in local (depth towards street = x, along street = u)."""
    X = Matrix.Translation((side*(4.35+setback), y0, 0)) @ (Matrix.Rotation(pi, 4, 'Z') @ Matrix.Diagonal((1, -1, 1, 1)) if side > 0 else Matrix.Identity(4))
    b = rnd.choice(BRICK); fh = rnd.uniform(2.45, 2.8); H = fh*floors+.4
    box(-3, 0, 0, 0, w, H, b, lay, X)
    for f in range(1, floors+1): box(-.1, 0, f*fh+.1, .13, w, f*fh+.24, b, lay, X)      # string courses
    # ground floor: open shutter glow, plain awning, no sign
    n = max(1, int(w//2.3)); s = w/n
    for i in range(n):
        u = s*(i+.5)
        lit = rnd.random() < .72
        box(-.02, u-s*.36, .25, .03, u+s*.36, 2.35, SHOP if lit else METAL, lay, X)
        if rnd.random() < .75: box(0, u-s*.44, 2.45, rnd.uniform(.7, 1.1), u+s*.44, 2.52, rnd.choice(WOOD), lay, X @ Matrix.Translation((0, 0, .1)) @ Matrix.Rotation(radians(8), 4, 'Y'))
        if lit:                           # half-open front: shelves and hanging goods as plain shapes
            lamp(X @ Vector((.9, u, 1.9)), 15)
            box(.03, u-s*.36, .25, .3, u+s*.36, 1.0, rnd.choice(WOOD), lay, X)
            for zz in (1.35, 1.7, 2.05): box(.03, u-s*.36, zz, .1, u+s*.36, zz+.05, DARK, lay, X)
            for q in range(int(s*.72/.2)):
                if rnd.random() < .7: box(.03, u-s*.36+q*.2, rnd.choice((1.0, 1.4, 1.75)), .12, u-s*.36+q*.2+.14, rnd.choice((1.3, 1.62, 2.0)), rnd.choice((DARK, WOOD[1], BRICK[0])), lay, X)
    # upper floors: jharokha bays, balconies and arched windows
    for f in range(1, floors):
        z = f*fh+.24; kind = rnd.choice(('jh', 'jh', 'balc', 'win'))
        if kind == 'jh':
            u, bw, d = w/2+rnd.uniform(-.3, .3), min(w*.62, 2.5), .8; m = rnd.choice(WOOD); lit = rnd.random() < .7
            box(0, u-bw/2, z+.05, d, u+bw/2, z+.72, m, lay, X); box(0, u-bw/2, z+2.0, d, u+bw/2, z+2.35, m, lay, X)
            box(-.02, u-bw/2-.18, z+2.35, d+.3, u+bw/2+.18, z+2.43, m, lay, X)          # chajja
            k = 4
            for i in range(k+1): box(d-.09, u-bw/2+(bw-.09)*i/k, z+.7, d, u-bw/2+(bw-.09)*i/k+.09, z+2.02, m, lay, X)
            for i in range(k):
                uu = u-bw/2+bw*(i+.5)/k
                if lit or rnd.random() < .3: poly(arch(uu, z+.75, bw/k-.12, 1.2), .02, rnd.choice(WIN[:3]), lay, X @ Matrix.Translation((d-.16, 0, 0)))
            if lit: box(d-.5, u-bw/2-.004, z+.8, d-.12, u-bw/2+.01, z+1.9, WIN[1], lay, X); box(d-.5, u+bw/2-.01, z+.8, d-.12, u+bw/2+.004, z+1.9, WIN[1], lay, X)
            for q in (-1, 1): poly([(u+q*bw*.4-.05, z-.45), (u+q*bw*.4+.05, z-.45), (u+q*bw*.4+.05, z+.05), (u+q*bw*.4-.05, z+.05)], .35, m, lay, X)
        else:
            nn = max(1, int(w//1.5))
            for i in range(nn):
                u = w*(i+.5)/nn; lit = rnd.random() < .5
                poly(arch(u, z+.35, .82, 1.75), .1, WOOD[0], lay, X); poly(arch(u, z+.45, .62, 1.55), .12, rnd.choice(WIN) if lit else DARK, lay, X)
            if kind == 'balc':
                box(0, .25, z, .95, w-.25, z+.1, b, lay, X); box(.9, .25, z+.92, .95, w-.25, z+.98, METAL, lay, X)
                for i in range(int((w-.5)/.16)): box(.91, .25+i*.16, z+.1, .94, .28+i*.16, z+.94, METAL, lay, X)
                if rnd.random() < .6: box(.3, .5, z+.1, .62, 1.3, z+.65, METAL, lay, X)  # AC unit
    # parapet, water tank, stair hut
    for i in range(int(w/.42)): box(-.16, i*.42, H, .04, i*.42+.24, H+.62, b, lay, X)
    box(-.2, 0, H+.6, .1, w, H+.74, b, lay, X)
    if rnd.random() < .6:
        u = rnd.uniform(.8, max(.9, w-1)); box(-1.7, u-.6, H, -.5, u+.6, H+1.1, METAL, lay, X)
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=.55, radius2=.5, depth=1.15); me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); me.transform(X @ Matrix.Translation((-1.1, u, H+1.68))); add(me, DARK, lay)
    else: box(-2.6, w*.2, H, -.9, w*.75, H+2.1, b, lay, X)
    return H, w
TOP = {}
for side in (-1, 1):
    y = 3.2 if side < 0 else 2.4
    while y < 40:
        w = rnd.uniform(3.3, 5.2); lay = 'near' if y < 11 else 'far'
        h, _ = facade(side, y, w-.06, (2, 3, 2, 2, 3, 2, 3, 2, 3, 3, 3)[len(TOP) % 11], lay, rnd.uniform(-.15, .5)); TOP[(side, round(y+w/2, 1))] = h; y += w
# the street bends at the end, so houses close the view
for i, x in enumerate((-6.5, -2.2, 2.0, 6.0)):
    Xf = Matrix.Translation((x, 43+i % 2, 0)) @ Matrix.Rotation(-pi/2, 4, 'Z'); H = rnd.uniform(8.5, 13)
    box(-3, -2.2, 0, 0, 2.2, H, BRICK[i], 'far', Xf)
    for f in range(1, 4):
        for u in (-1.3, 0, 1.3): poly(arch(u, f*2.9+.3, .8, 1.6), .06, rnd.choice(WIN) if rnd.random() < .6 else DARK, 'far', Xf)
    for k in range(10): box(-.1, -2.2+k*.44, H, .1, -1.95+k*.44, H+.6, BRICK[i], 'far', Xf)
box(-9, 0, -.1, 9, 60, 0, ROAD, 'far')
# wires and bulb strings
def sag(a, b, s, n=26): return [a.lerp(b, i/n)-Vector((0, 0, s*4*(i/n)*(1-i/n))) for i in range(n+1)]
POLES = [(-3.7, 7.6), (3.7, 11.5), (-3.7, 17), (3.7, 23), (-3.7, 30)]
for x, y in POLES:
    tube([Vector((x, y, 0)), Vector((x, y, 8.1))], .075, DARK, 'wire'); box(x-.8, y-.05, 8.0, x+.8, y+.05, 8.12, DARK, 'wire'); box(x-.8, y-.05, 7.62, x+.8, y+.05, 7.72, DARK, 'wire')
    for q in (-.74, -.42, .42, .74): box(x+q-.05, y-.05, 7.62, x+q+.05, y+.05, 8.3, DARK, 'wire')   # flat-topped frame with insulators, never a cross
    box(x-.22, y-.2, 5.5, x+.22, y+.2, 6.2, METAL, 'wire')
for (x0, y0), (x1, y1) in zip(POLES, POLES[1:]):
    for k in range(7): tube(sag(Vector((x0+rnd.uniform(-.7, .7), y0, rnd.uniform(6.2, 7.6))), Vector((x1+rnd.uniform(-.7, .7), y1, rnd.uniform(6.2, 7.6))), rnd.uniform(.3, 1.1)), rnd.uniform(.009, .02), DARK, 'wire')
for (x, y) in POLES:                      # service drops to the houses, plus a loose coil
    for k in range(6):
        s = rnd.choice((-1, 1)); tube(sag(Vector((x, y, rnd.uniform(6, 7.4))), Vector((s*4.35, y+rnd.uniform(-3.5, 5), rnd.uniform(4, 8.5))), rnd.uniform(.2, .9)), rnd.uniform(.008, .016), DARK, 'wire')
    tube([Vector((x+.28*cos(a)*(1+.1*sin(5*a)), y-.12, 5.9+.34*sin(a))) for a in [i*pi/9 for i in range(55)]], .012, DARK, 'wire')
for y, z, s in ((7.2, 6.5, .8), (11.5, 7.4, 1.0), (16.5, 6.4, .9), (23, 6.4, .9), (29, 7.0, 1.0)):
    dy = rnd.uniform(-1.4, 1.4); pts = sag(Vector((-4.3, y-dy, z+rnd.uniform(-.4, .4))), Vector((4.3, y+dy, z+rnd.uniform(-.4, .4))), s, 22); tube(pts, .012, DARK, 'wire')
    for p in pts[1:-1]: ball(p-Vector((0, 0, .09)), .042, BULB, 'wire')
    for p in pts[3:-1:5]: lamp(p-Vector((0, 0, .3)), 17)
# auto-rickshaws: three wheels, bow-top canopy, open sides, single headlamp. No plates.
def rick(x, y, a, lay, front):
    X = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(a, 4, 'Z')      # local: travels along -y
    G = mat('rk', '2a5a40', 0, .4); C = mat('canopy', '1d1f1c', 0, .7)
    side = [(-1.25, .42), (-1.18, .95), (-.62, 1.08), (-.55, .55), (.1, .5), (.15, .95), (1.2, .98), (1.25, .42)]
    for sx in (-.62, .56): poly(side, .06, G, lay, X @ Matrix.Translation((sx, 0, 0)))
    box(-.6, -1.2, .4, .6, 1.2, .5, DARK, lay, X); box(-.6, 1.1, .42, .6, 1.24, 1.0, G, lay, X); box(-.55, .45, .55, .55, .95, .8, DARK, lay, X); box(-.55, .92, .8, .55, 1.02, 1.3, DARK, lay, X)
    nose = [(-.42, .42), (.42, .42), (.5, .9), (.3, 1.12), (-.3, 1.12), (-.5, .9)]
    poly(nose, .12, G, lay, X @ Matrix.Translation((0, -1.2, 0)) @ Matrix.Rotation(-pi/2, 4, 'Z'))
    roof = [(-.98, 1.66), (-.9, 1.78), (-.5, 1.87), (.6, 1.87), (1.1, 1.78), (1.24, 1.55), (1.26, 1.0), (1.18, 1.0), (1.12, 1.5), (.95, 1.68), (.4, 1.76), (-.5, 1.76)]
    poly(roof, 1.26, C, lay, X @ Matrix.Translation((-.63, 0, 0)))
    for sx in (-.58, .54):
        poly([(-1.12, 1.05), (-1.06, 1.05), (-.86, 1.7), (-.93, 1.7)], .05, C, lay, X @ Matrix.Translation((sx, 0, 0))); poly([(.12, .95), (.18, .95), (.18, 1.78), (.12, 1.78)], .04, C, lay, X @ Matrix.Translation((sx, 0, 0)))
    for wx, wy in ((0, -1.12), (-.52, .85), (.52, .85)):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=.24, radius2=.24, depth=.1); me = bpy.data.meshes.new('w'); bm.to_mesh(me); bm.free(); me.transform(X @ Matrix.Translation((wx, wy, .24)) @ Matrix.Rotation(pi/2, 4, 'Y')); add(me, DARK, lay)
    ball(X @ Vector((0, -1.36, .86)), .085, HEAD, lay)
    for q in (-.5, .5): ball(X @ Vector((q, 1.27, .72)), .05, TAIL, lay)
    for q in (-.42, .42): ball(X @ Vector((q, -1.3, .78)), .03, WIN[2], lay)
    if front: lamp(X @ Vector((0, -2.0, .8)), 26, (1, .8, .5))
    else: lamp(X @ Vector((0, 1.9, .7)), 9, (1, .12, .05))
    lamp(X @ Vector((0, .3, 1.5)), 2.5)
if which == 'desktop': rick(-2.7, 8.2, radians(24), 'ride', True); rick(2.5, 10.4, radians(180-20), 'ride', False)
else: rick(-1.05, 8.6, radians(12), 'ride', True); rick(1.15, 12.5, radians(180-6), 'ride', False)
rick(.75, 17, radians(180), 'far', False); rick(-.9, 21, 0, 'far', True)

scn.world = bpy.data.worlds.new('w'); scn.world.use_nodes = True; bg = scn.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.055, .17, .155, 1); bg.inputs[1].default_value = .11
C = dict(desktop=(45, 7.5, 1.6), mobile=(60, 10.5, 390/844))[which]
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scn.collection.objects.link(cam); scn.camera = cam
OVER = 1.08
cam.location = (0, 0, 1.55); cam.rotation_euler = (radians(90+C[1]), 0, 0); cam.data.sensor_fit = 'VERTICAL'; cam.data.angle_y = 2*atan(tan(radians(C[0]/2))*OVER)
scn.render.engine = 'CYCLES'; c = scn.cycles; c.device = 'CPU'; c.samples = spp; c.use_denoising = True; c.max_bounces = 4; c.sample_clamp_indirect = 3
scn.render.threads_mode = 'FIXED'; scn.render.threads = int(os.environ.get('THREADS', 10)); scn.render.film_transparent = True
W, Hh = width, round(width/C[2]); scn.render.resolution_x, scn.render.resolution_y = W, Hh; scn.render.image_settings.file_format = 'OPEN_EXR'; scn.render.image_settings.color_mode = 'RGBA'; scn.render.image_settings.color_depth = '32'
BLUR = dict(far=.0042, near=.0050, wire=.0026, ride=.0048)      # sigma as a share of image height
out = {}
for lay in (sys.argv[4:] or ('far', 'near', 'wire', 'ride')):
    for k, os_ in LAY.items():
        for o in os_: o.visible_camera = k == lay
    f = f'{R}/.cache/st_{which}_{lay}.exr'; scn.render.filepath = f; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f, check_existing=False); px = np.empty(W*Hh*4, np.float32); im.pixels.foreach_get(px); a = px.reshape(Hh, W, 4)[::-1].copy()
    np.save(f'{R}/.cache/st_{which}_{lay}.npy', a)
    print('LAYER', which, lay, flush=True)
