"""The cafe for workshops and movie nights: the same room as the interior, seen level. python scripts/build_night.py <lit|dim|beam> <px high> <samples>
beam: a real lamp behind a keyhole-shaped mask lights the wall, so the glow on benches and tables is physical."""
import os, sys
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); state, PXH, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
src = open(R+'/scripts/build_interior.py').read().split('CAMS = dict')[0].replace("os.path.abspath(__file__)", "r'%s/scripts/x'" % R); exec(src)
for o in list(OBJ):
    if o.name.startswith('sign'): bpy.data.objects.remove(o)                    # another wall of the room: the projection needs it clear
S = json.load(open(R+'/lib/sets.json'))['night']; Z0, Z1, EYE, DIST = S['z0'], S['z1'], S['eye'], S['dist']; HH = Z1-Z0; ASP = S['aspect']
if state != 'lit':
    for l in bpy.data.lights: l.energy *= .05 if l.name.startswith('strip') else .028
    m = MATS.get('lamp')
    if m: m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.12, .10, .07, 1)
    scn.world.node_tree.nodes['Background'].inputs[0].default_value = (.020, .034, .040, 1); scn.world.node_tree.nodes['Background'].inputs[1].default_value = .5
if state == 'beam':
    kx, kz, r, zb, hw, tw = (S['key'][k] for k in ('x', 'z', 'r', 'bottom', 'foot', 'neck')); P = Vector((0, -5.6, 2.42)); t = .06
    a0 = math.asin(tw/r) if 'math' in globals() else __import__('math').asin(tw/r); out = [(kx-hw, zb), (kx+hw, zb)]+[(kx+r*sin(q), kz-r*cos(q)) for q in [a0+(2*pi-2*a0)*i/90 for i in range(91)]]
    hole = [P.lerp(Vector((x, 0, z)), t) for x, z in out]; bm = bmesh.new(); inner = [bm.verts.new(v) for v in hole]; c = P.lerp(Vector((kx, 0, 1.5)), t); outer = [bm.verts.new(c+(v-c)*9) for v in hole]; n = len(inner)
    for i in range(n): bm.faces.new((inner[i], inner[(i+1) % n], outer[(i+1) % n], outer[i]))
    me = bpy.data.meshes.new('mask'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('mask', me); me.materials.append(mat('black')); scn.collection.objects.link(o); o.visible_camera = False; o.visible_diffuse = False; o.visible_glossy = False
    l = light('SPOT', 'proj', P, (1, .90, .76), 1500, (Vector((kx, 0, 1.5))-P).to_track_quat('-Z', 'Y').to_euler(), spot_size=radians(24), spot_blend=0, shadow_soft_size=.0022)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scn.collection.objects.link(cam); scn.camera = cam; cam.location = (0, -DIST, EYE); cam.rotation_euler = (pi/2, 0, 0)
W_ = HH*ASP; cam.data.sensor_width = 36; cam.data.lens = 36*DIST/W_; cam.data.shift_y = ((Z0+Z1)/2-EYE)/W_
scn.render.resolution_x = round(PXH*ASP); scn.render.resolution_y = PXH; C.samples = SPP; C.use_denoising = True; scn.render.threads = int(os.environ.get('THREADS', 20))
scn.view_settings.view_transform = 'AgX'; scn.view_settings.look = 'AgX - Medium High Contrast'; scn.view_settings.exposure = .25
scn.render.filepath = f'{R}/.cache/sets/night-{state}.png'; bpy.ops.render.render(write_still=True); print('DONE', state)
