# executed by build_interior.py (shares its namespace)
import numpy as np, time
SIZE = dict(wall=(2048, 1024), floor=(1536, 1536), bench=(2048, 2048), dim=(1024, 1024), furniture=(2048, 2048))
def sel(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def join(atlas):
    os_ = GROUPS[atlas]
    for o in os_:                         # uv0: box projection in metres, grain along the longest side
        me = o.data; uv = me.uv_layers.new(name='UVMap'); off = random.Random(o.name).random()*3
        ext = [max(v.co[i] for v in me.vertices)-min(v.co[i] for v in me.vertices) for i in range(3)]
        if o.name.startswith('table_top'):
            for l in me.loops:
                c = me.vertices[l.vertex_index].co; uv.data[l.index].uv = (c.x+off, c.y+c.z+off*.7)
            me.uv_layers.new(name='LM'); continue
        for p in me.polygons:
            ax = max(range(3), key=lambda i: abs(p.normal[i])); a, b = [i for i in range(3) if i != ax]
            if ext[b] > ext[a]: a, b = b, a
            for l in p.loop_indices:
                c = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (c[a]+off, c[b]+off*.7)
        me.uv_layers.new(name='LM')
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = atlas; me = o.data
    me.uv_layers.active = me.uv_layers['LM']
    if atlas in ('wall', 'floor'):
        for p in me.polygons:
            for l in p.loop_indices:
                c = me.vertices[me.loops[l].vertex_index].co
                me.uv_layers['LM'].data[l].uv = (min(1, max(0, (c.x+W)/(2*W))), min(1, c.z/H) if atlas == 'wall' else (c.y+D)/D)
    else:
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=radians(70), island_margin=.0016, area_weight=.4, correct_aspect=True)
        bpy.ops.object.mode_set(mode='OBJECT')
    return o
bpy.context.view_layer.update()
GROUPS = {a: [o for o in OBJ if o['atlas'] == a] for a in SIZE}
J = {a: join(a) for a in SIZE}
if mode == 'bake':
    for a, spp in zip(sys.argv[2::2], sys.argv[3::2]):
        t0 = time.time(); w, h = SIZE[a]; o = J[a]
        k = float(os.environ.get('SCALE', 1)); w, h = int(w*k), int(h*k)
        img = bpy.data.images.new('LM_'+a, w, h, float_buffer=True, alpha=True); img.generated_color = (0, 0, 0, 0)
        for s in o.data.materials:
            nt = s.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; nt.nodes.active = n
        C.samples = int(spp); C.use_denoising = False; C.use_adaptive_sampling = False
        b = scn.render.bake; b.use_pass_direct = b.use_pass_indirect = True; b.use_pass_color = False; b.margin = 6; b.margin_type = 'EXTEND'
        sel(o); bpy.ops.object.bake(type='DIFFUSE')
        px = np.empty(w*h*4, np.float32); img.pixels.foreach_get(px); np.save(CACHE+f'/lm_{a}.npy', px.reshape(h, w, 4)[::-1])
        print('BAKED', a, spp, round(time.time()-t0, 1), 's', flush=True)
elif mode == 'export':
    for o in J.values(): o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in J.values(): o.select_set(True)
    os.makedirs(R+'/public/interior', exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=CACHE+'/interior.glb', use_selection=True, export_apply=True, export_materials='EXPORT', export_image_format='NONE', export_lights=False, export_cameras=False)
    print('TRIS', {k: sum(len(p.vertices)-2 for p in o.data.polygons) for k, o in J.items()})
