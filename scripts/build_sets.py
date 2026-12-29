"""The wall after the interior: cabinet, chest with the dessert drawer, light switch. Path-traced, then moved as flat pictures.
  python scripts/build_sets.py <desktop|mobile> <upper|lower|doors|drawer> <px per unit> <samples>
One unit is one screen height. x right, z up, y into the wall. The camera is parallel, so moving along the wall is exact in 2D.
Positions the page needs are in lib/sets.json."""
import bpy, bmesh, sys, os, json, random
from math import radians, sin, cos, tan, pi
from mathutils import Vector, Matrix
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); os.makedirs(R+'/.cache/sets', exist_ok=True)
which, part, PX, SPP = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); L = json.load(open(R+'/lib/sets.json'))[which]; random.seed(3)
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene
lin = lambda h: tuple((c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (0, 2, 4)))+(1,)
def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; return m, t, t.nodes['Principled BSDF']
def wood(name, dark, light, axis='X', rough=.42, scale=1.0):
    m, t, b = nodes(name); N, K = t.nodes, t.links
    co = N.new('ShaderNodeTexCoord'); ob = N.new('ShaderNodeObjectInfo'); add = N.new('ShaderNodeVectorMath'); add.operation = 'ADD'; mul = N.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; mul.inputs[3].default_value = 37
    K.new(ob.outputs['Random'], mul.inputs[0]); K.new(co.outputs['Object'], add.inputs[0]); K.new(mul.outputs[0], add.inputs[1])
    mp = N.new('ShaderNodeMapping'); s = [26*scale]*3; s['XYZ'.index(axis)] = 1.5*scale; mp.inputs['Scale'].default_value = s; K.new(add.outputs[0], mp.inputs[0])
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 1; n1.inputs['Detail'].default_value = 9; n1.inputs['Roughness'].default_value = .62; n1.inputs['Distortion'].default_value = .9; K.new(mp.outputs[0], n1.inputs[0])
    mp2 = N.new('ShaderNodeMapping'); s = [190*scale]*3; s['XYZ'.index(axis)] = 4*scale; mp2.inputs['Scale'].default_value = s; K.new(add.outputs[0], mp2.inputs[0])
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 1; n2.inputs['Detail'].default_value = 4; K.new(mp2.outputs[0], n2.inputs[0])
    r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .30; r.color_ramp.elements[0].color = lin(dark); r.color_ramp.elements[1].position = .72; r.color_ramp.elements[1].color = lin(light); K.new(n1.outputs[0], r.inputs[0])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .55; K.new(r.outputs[0], mx.inputs[6]); r2 = N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position = .36; r2.color_ramp.elements[0].color = (.55, .50, .47, 1); r2.color_ramp.elements[1].position = .55; K.new(n2.outputs[0], r2.inputs[0]); K.new(r2.outputs[0], mx.inputs[7])
    K.new(mx.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .10; bp.inputs['Distance'].default_value = .002; K.new(n2.outputs[0], bp.inputs['Height']); K.new(bp.outputs[0], b.inputs['Normal']); return m
def plain(name, h, rough=.9, bump=0, scale=60, metal=0):
    m, t, b = nodes(name); b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if bump:
        N, K = t.nodes, t.links; co = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 7; n.inputs['Roughness'].default_value = .66; K.new(co.outputs['Object'], n.inputs[0]); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .01; K.new(n.outputs[0], bp.inputs['Height']); K.new(bp.outputs[0], b.inputs['Normal'])
        n3 = N.new('ShaderNodeTexNoise'); n3.inputs['Scale'].default_value = scale*.12; n3.inputs['Detail'].default_value = 5; K.new(co.outputs['Object'], n3.inputs[0]); r = N.new('ShaderNodeValToRGB'); c = lin(h); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[0].color = tuple(v*.955 for v in c[:3])+(1,); r.color_ramp.elements[1].position = .7; r.color_ramp.elements[1].color = tuple(min(1, v*1.02) for v in c[:3])+(1,); K.new(n3.outputs[0], r.inputs[0]); K.new(r.outputs[0], b.inputs['Base Color'])
    return m
WAL, WALV, WALD = wood('walnut', '5b3720', '9c6a42'), wood('walnutV', '5b3720', '9c6a42', 'Z'), wood('walnutIn', '6a4229', 'ad7a50', 'X', .5)
PLA = plain('plaster', 'ecd4b2', .92, .16, 46); PAPER = plain('paper', 'efe4d0', .95, .10, 30); BRASS = plain('brass', 'b98a45', .3, 0, 0, 1)
def box(x0, x1, y0, y1, z0, z1, m, r=.004, seg=3):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=Matrix.Diagonal((x1-x0, y1-y0, z1-z0, 1)), verts=bm.verts)
    if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, .45*min(x1-x0, y1-y0, z1-z0)), segments=seg, profile=.5, affect='EDGES')
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); me.materials.append(m); o = bpy.data.objects.new('b', me); o.location = ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2); scn.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = False
    return o
def area(x, y, z, sx, sy, e, col, rot=(0, 0, 0), spread=180):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = e; l.color = col; l.spread = radians(spread); o = bpy.data.objects.new('a', l); o.location = (x, y, z); o.rotation_euler = rot; o.visible_camera = False; scn.collection.objects.link(o); return o
def spot(x, y, z, e, col, rot, size=70, soft=.03):
    l = bpy.data.lights.new('s', 'SPOT'); l.energy = e; l.color = col; l.spot_size = radians(size); l.spot_blend = 1; l.shadow_soft_size = soft; o = bpy.data.objects.new('s', l); o.location = (x, y, z); o.rotation_euler = rot; scn.collection.objects.link(o)
WARM, SOFT = (1, .74, .48), (1, .90, .78)
C, K = L['cabinet'], L['chest']; x0, x1 = L['wall'][0], L['wall'][1]
def cabinet():
    a, b, z0, z1, f, d = C['x0'], C['x1'], C['z0'], C['z1'], C['frame'], C['depth']      # opening, frame width, depth
    for q in (box(a-f, b+f, -.03, d, z1, z1+f, WAL), box(a-f, b+f, -.03, d, z0-f, z0, WAL), box(a-f, a, -.03, d, z0, z1, WALV), box(b, b+f, -.03, d, z0, z1, WALV)): pass
    n = 7 if which == 'desktop' else 4                                                     # back boards
    for i in range(n): box(a+(b-a)*i/n+.0006, a+(b-a)*(i+1)/n-.0006, d-.012, d, z0, z1, WALV, .0015, 1)
    for s in C.get('shelves', []): box(a, b, .012, d-.012, s-.018, s, WALD, .003)
    for top in [z1]+[s-.018 for s in C.get('shelves', [])]:                                 # a warm strip under every top board
        area((a+b)/2, .035, top-.004, (b-a)*.94, .012, C['glow']*7, WARM, (radians(-18), 0, 0)); area((a+b)/2, d-.03, top-.004, (b-a)*.94, .01, C['glow']*3.6, WARM, (0, 0, 0))
def wall():                                                                                # plaster with real openings for cabinet and drawer
    holes = [(C['x0']-.004, C['x1']+.004, C['z0']-.004, C['z1']+.004)]; X = sorted({x0, x1, holes[0][0], holes[0][1]}); Z = sorted({-1.8, .8, holes[0][2], holes[0][3]})
    for i in range(3):
        for j in range(3):
            if (i, j) != (1, 1): me = bpy.data.meshes.new('w'); me.from_pydata([(X[i], 0, Z[j]), (X[i+1], 0, Z[j]), (X[i+1], 0, Z[j+1]), (X[i], 0, Z[j+1])], [], [(0, 1, 2, 3)]); me.materials.append(PLA); scn.collection.objects.link(bpy.data.objects.new('w', me))
    for x in (x0, x1): box(x-(.0 if x == x0 else .055), x+(.055 if x == x0 else 0), -.022, .30, -1.8, .8, WALV)     # finished ends of the wall
def chest():
    a, b, t, bot, D = K['x0'], K['x1'], K['top'], -1.8, .16
    box(a-.02, b+.02, -D-.018, 0, t, t+.028, WAL, .006)                                      # top board
    o0, o1, oz0, oz1 = K['d0'], K['d1'], K['dz0'], K['dz1']
    box(a, o0, -D, 0, bot, t, WALV); box(o1, b, -D, 0, bot, t, WALV); box(o0, o1, -D, 0, oz1, t, WAL, .002); box(o0, o1, -.02, 0, oz0, oz1, plain('dark', '120a06', 1), 0)
    z = oz0; h = .24
    while z > bot: box(o0, o1, -D, 0, z-.012, z, WAL, .002); box(o0+.003, o1-.003, -D-.004, -.03, z-.012-h+.003, z-.015, WAL, .003); z -= h+.012
def lights():
    for x in L['spots']: spot(x, -.42, .98, 27, WARM, (radians(20), 0, 0), 72, .03)
    area((x0+x1)/2, -3.2, 1.1, 4.2, 1.6, 36, SOFT, (radians(68), 0, 0)); area((x0+x1)/2, -2.4, -1.3, 4.2, 1.2, 17, SOFT, (radians(98), 0, 0))
    if K['spots']:
        for x in K['spots']: spot(x, -.62, -.16, 13, WARM, (radians(18), 0, 0), 92, .05)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); scn.collection.objects.link(co); scn.camera = co
def aim(cx, cz, w, h, tilt, y=0):                                                          # picture centre on the plane at depth y
    d = Vector((0, cos(tilt), -sin(tilt))); co.location = Vector((cx, y, cz))-d*6; co.rotation_euler = (pi/2-tilt, 0, 0); cam.ortho_scale = max(w, h); scn.render.resolution_x = round(w*PX); scn.render.resolution_y = round(h*PX)
T = radians(L['tilt']); file = f'{R}/.cache/sets/{which}-{part}'
if part in ('upper', 'lower'):
    wall(); cabinet(); chest(); lights(); z0, z1 = L[part]; w = L['wall'][1]-L['wall'][0]
    if part == 'upper': w = L['upperX'][1]-L['upperX'][0]; aim(sum(L['upperX'])/2, (z0+z1)/2, w, z1-z0, T)
    else: aim((x0+x1)/2, (z0+z1)/2, w, z1-z0, T)
elif part == 'doors':
    wall(); cabinet(); chest(); lights(); a, b, z0, z1 = C['x0'], C['x1'], C['z0'], C['z1']; m = (a+b)/2; f = .05*(1 if which == 'desktop' else .75)
    for u, v in ((a+.002, m-.0012), (m+.0012, b-.002)):
        box(u, v, -.026, -.006, z0+.002, z1-.002, WALV, .003); box(u+f, v-f, -.0285, -.02, z0+f, z1-f, wood('panel'+str(u), '52301b', '8f5f3a', 'Z'), .0045, 4)
        for q in ((u, u+f, z0+.002, z1-.002),(v-f, v, z0+.002, z1-.002)): box(q[0]+.0004, q[1], -.031, -.02, q[2], q[3], WALV, .003)
        for q in ((z0+.002, z0+f), (z1-f, z1-.002)): box(u+f, v-f, -.031, -.02, q[0], q[1], WAL, .003)
    aim(m, (z0+z1)/2, b-a, z1-z0, T, -.03)
else:                                                                                      # the drawer alone, seen from above
    E = radians(L['drawer']['tilt']); W, D, H = K['d1']-K['d0'], L['drawer']['depth']/sin(E), (K['dz1']-K['dz0'])/cos(E); t = .016
    box(-W/2, W/2, -t*1.3, 0, -H, 0, WAL, .004); box(-W/2+.014, -W/2+.014+t, 0, D, -.12, -.006, WALD, .003); box(W/2-.014-t, W/2-.014, 0, D, -.12, -.006, WALD, .003); box(-W/2+.014, W/2-.014, D-t, D, -.12, -.006, WALD, .003)
    box(-W/2+.02, W/2-.02, 0, D, -.13, -.112, WALD, .001)
    bm = bmesh.new(); n = 90; g = [[bm.verts.new((-W/2+.034+(W-.068)*i/n, .004+(D-.024)*j/n, -.107+.0016*sin(i*.21+j*.05)*sin(j*.17))) for i in range(n+1)] for j in range(n+1)]
    for j in range(n):
        for i in range(n): bm.faces.new((g[j][i], g[j][i+1], g[j+1][i+1], g[j+1][i]))
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.materials.append(PAPER); o = bpy.data.objects.new('p', me); scn.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    for v in L['drawer'].get('split', []): box(v-.005, v+.005, 0, D-t, -.112, -.022, WALD, .002)
    for v in L['drawer'].get('rows', []): box(-W/2+.03, W/2-.03, D*v-.005, D*v+.005, -.112, -.022, WALD, .002)
    area(-.5, -.2, 1.1, 1.0, .7, 11, WARM, (radians(-14), radians(-24), 0)); area(.9, -.9, 1.3, 2, 1, 9, SOFT, (radians(32), radians(26), 0)); scn.render.film_transparent = True
    w, h = W, D*sin(E)+H*cos(E)+t*1.3*sin(E); aim(0, 0, w, h, E); d = Vector((0, cos(E), -sin(E))); up = Vector((0, sin(E), cos(E))); co.location = up*(D*sin(E)-h/2)-d*6
scn.world = bpy.data.worlds.new('w'); scn.world.use_nodes = True; scn.world.node_tree.nodes['Background'].inputs[0].default_value = (.42, .34, .26, 1); scn.world.node_tree.nodes['Background'].inputs[1].default_value = .22 if part != 'drawer' else .7
scn.render.engine = 'CYCLES'; c = scn.cycles; c.device = 'CPU'; c.samples = SPP; c.use_denoising = True; c.max_bounces = 7; c.sample_clamp_indirect = 3; c.caustics_reflective = False
scn.render.threads_mode = 'FIXED'; scn.render.threads = int(os.environ.get('THREADS', 20))
scn.view_settings.view_transform = 'AgX'; scn.view_settings.look = 'AgX - Medium High Contrast'; scn.view_settings.exposure = L.get('exposure', 0)
scn.render.image_settings.color_mode = 'RGBA' if part == 'drawer' else 'RGB'; scn.render.filepath = file+'.png'; bpy.ops.render.render(write_still=True); print('DONE', file, scn.render.resolution_x, scn.render.resolution_y)
