"""The green shopfront in daylight and at night. python scripts/build_facade.py <base|light> <px high> <samples> [first last]
base: evenly lit boards, sharp. light: 44 small pictures of only the light, 9am to 2am, multiplied over the base in the browser."""
import bpy, bmesh, sys, os, random
from math import sin, cos, pi, radians
from mathutils import Vector, Matrix
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); mode, PXH, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(R+'/.cache/sets/light', exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene; rnd = random.Random(8); W = 1.3; N = 44
def mat(col, tex=False):
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .8
    if tex:
        c = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (60, 60, 2.2); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = 7; r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[0].color = (*[v*.80 for v in col], 1); r.color_ramp.elements[1].position = .7; r.color_ramp.elements[1].color = (*[min(1, v*1.12) for v in col], 1)
        t.links.new(c.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], n.inputs[0]); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color'])
    return m
PAINT = mat((.030, .118, .068), True) if mode == 'base' else mat((.8, .8, .8))
def box(x0, x1, y0, y1, z0, z1, r=.003):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=Matrix.Translation(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)) @ Matrix.Diagonal((x1-x0, y1-y0, z1-z0, 1)), verts=bm.verts); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=2, affect='EDGES')
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); me.materials.append(PAINT); scn.collection.objects.link(bpy.data.objects.new('b', me))
b = .118; x = -W+.05
while x < W: box(x, x+b-.0016, 0, .02, -.6, .6, .0032); x += b
PAINT_, PAINT = PAINT, mat((.004, .012, .008))
box(-W-.1, W+.1, .012, .03, -.7, .7)
PAINT = PAINT_
box(-W, -W+.05, -.018, .02, -.6, .6, .004)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2*W; co = bpy.data.objects.new('c', cam); co.location = (0, -9, 0); co.rotation_euler = (pi/2, 0, 0); scn.collection.objects.link(co); scn.camera = co
scn.world = bpy.data.worlds.new('w'); scn.world.use_nodes = True; bg = scn.world.node_tree.nodes['Background']
scn.render.engine = 'CYCLES'; c = scn.cycles; c.device = 'CPU'; c.samples = SPP; c.use_denoising = True; c.max_bounces = 3; scn.render.threads_mode = 'FIXED'; scn.render.threads = int(os.environ.get('THREADS', 20)); scn.render.resolution_x = round(PXH*2*W); scn.render.resolution_y = PXH; scn.view_settings.view_transform = 'Standard'; scn.render.image_settings.color_mode = 'RGB'
if mode == 'base':
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0; scn.render.filepath = R+'/.cache/sets/facade-base.png'; bpy.ops.render.render(write_still=True); print('DONE base'); sys.exit()
bm = bmesh.new()                                         # leaves of a tree beside the shop, only ever seen as shadow
for k in range(60):
    cx, cy, cz = rnd.uniform(-2.6, 2.2), rnd.uniform(-1.5, -.7), rnd.uniform(.25, 2.0)
    for j in range(rnd.randint(22, 46)):
        a = rnd.uniform(0, 2*pi); l = rnd.uniform(.035, .085); M = Matrix.Translation((cx+rnd.gauss(0, .13), cy+rnd.gauss(0, .12), cz+rnd.gauss(0, .09))) @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Rotation(rnd.uniform(-1, 1), 4, 'X')
        bm.faces.new([bm.verts.new(M @ Vector((l*u, 0, l*v*.42))) for u, v in ((-1, 0), (-.4, .8), (.3, .8), (1, 0), (.3, -.8), (-.4, -.8))])
me = bpy.data.meshes.new('leaf'); bm.to_mesh(me); bm.free(); lf = bpy.data.objects.new('leaf', me); lf.visible_camera = False; lf.visible_diffuse = False; scn.collection.objects.link(lf)
s = bpy.data.lights.new('sun', 'SUN'); s.angle = radians(2.4); so = bpy.data.objects.new('sun', s); scn.collection.objects.link(so)
lamps = []
for x in (-.78, 0, .78):
    l = bpy.data.lights.new('l', 'SPOT'); l.color = (1, .60, .30); l.spot_size = radians(96); l.spot_blend = 1; l.shadow_soft_size = .03; o = bpy.data.objects.new('l', l); o.location = (x, -.30, .80); o.rotation_euler = (radians(14), 0, 0); scn.collection.objects.link(o); lamps.append(l)
def key(tab, h):
    for (a, *u), (b, *v) in zip(tab, tab[1:]):
        if h <= b: t = max(0, (h-a)/(b-a)); return [p+(q-p)*t for p, q in zip(u, v)]
    return tab[-1][1:]
SKY = [(9, .52, .55, .56, .55), (12, .62, .66, .70, .70), (16, .60, .56, .50, .58), (17.3, .70, .42, .28, .42), (18.4, .36, .28, .42, .26), (19.5, .09, .15, .27, .16), (22, .06, .12, .17, .10), (26, .05, .10, .14, .075)]
SUN = [(9, 1.0, .80, .56, 2.6), (11, 1, .92, .78, 3.0), (14, 1, .93, .80, 2.9), (16, 1, .74, .44, 2.7), (17.4, 1, .46, .20, 1.9), (18.2, 1, .34, .16, 0), (26, 1, .3, .1, 0)]
a, b = (int(v) for v in sys.argv[4:6]) if len(sys.argv) > 5 else (0, N)
for i in range(a, b):
    h = 9+17*i/(N-1); r, g, bl, e = key(SKY, h); bg.inputs[0].default_value = (r, g, bl, 1); bg.inputs[1].default_value = e; r, g, bl, e = key(SUN, h); s.color = (r, g, bl); s.energy = e
    t = min(1, (h-9)/9.2); az = radians(-52+104*t); el = radians(24+34*sin(pi*t)); d = Vector((sin(az)*cos(el)*1.0, -cos(az)*cos(el), sin(el))); so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    n = max(0, min(1, (h-17.6)/1.4)); late = max(0, min(1, (h-23.5)/2)); 
    for l in lamps: l.energy = 17*n*(1-.3*late)
    scn.render.filepath = f'{R}/.cache/sets/light/{i:02d}.png'; bpy.ops.render.render(write_still=True)
print('DONE light', a, b)
