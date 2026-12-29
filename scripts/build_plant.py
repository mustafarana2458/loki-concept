"""Soft foreground plant from the second interior photo: a few long, broad leaves, out of focus. Alpha WebP."""
import bpy, sys, os, random, numpy as np
from math import sin, cos, pi, radians
from mathutils import Vector
from PIL import Image
from scipy.ndimage import gaussian_filter
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); rnd = random.Random(4)
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene
def mat(n, c):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .45; b.inputs['Transmission Weight'].default_value = 0; return m
G = [mat('g0', (.125, .165, .040)), mat('g1', (.19, .215, .055)), mat('g2', (.20, .225, .06))]
def leaf(base, az, lean, L, w, m):
    vs, fs = [], []; n = 22; d = Vector((cos(az), sin(az), 0)); s = Vector((-sin(az), cos(az), 0)); p = Vector(base); a = lean*.35
    for i in range(n+1):
        t = i/n; ww = 1.75*w*(sin(pi*min(1, t*.93+.07))**.75)*(1-.25*t); up = d*sin(a)+Vector((0, 0, cos(a))); nr = up.cross(s)
        for q in (-1, -.5, 0, .5, 1): vs.append(p+s*(q*ww)+nr*(-abs(q)*ww*.28))
        p = p+up*(L/n); a += lean/n*1.1
    for i in range(n):
        for j in range(4): k = i*5+j; fs.append((k, k+1, k+6, k+5))
    me = bpy.data.meshes.new('l'); me.from_pydata([v[:] for v in vs], [], fs); me.materials.append(m)
    for q in me.polygons: q.use_smooth = True
    scn.collection.objects.link(bpy.data.objects.new('l', me))
for az, lean, L, w, k in ((170, .25, 1.05, .085, 0), (20, .55, .92, .08, 1), (120, .7, .80, .075, 2), (60, .15, .82, .07, 1), (200, .95, .85, .08, 0), (-20, 1.05, .80, .075, 1), (95, .4, .98, .07, 0), (-60, .8, .66, .07, 2), (150, 1.2, .72, .07, 1)):
    leaf((rnd.uniform(-.06, .06), rnd.uniform(-.06, .06), 0), radians(az), lean, L, w, G[k])
def area(loc, e, c, s):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = c; l.size = s; o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector((0, 0, .5))-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); scn.collection.objects.link(o)
area((.9, 1.4, 1.9), 16, (1, .78, .5), .5); area((-1.2, -1.6, 1.2), 34, (1, .93, .82), 1.2)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scn.collection.objects.link(cam); scn.camera = cam; cam.location = (0, -3, .60); cam.rotation_euler = (radians(90), 0, 0); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.35
scn.render.engine = 'CYCLES'; scn.cycles.samples = 48; scn.cycles.use_denoising = True; scn.render.film_transparent = True; scn.render.resolution_x = scn.render.resolution_y = 512; scn.render.threads_mode = 'FIXED'; scn.render.threads = 6
scn.render.image_settings.file_format = 'OPEN_EXR'; scn.render.image_settings.color_mode = 'RGBA'; f = R+'/.cache/plant.exr'; scn.render.filepath = f; bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(f); px = np.empty(512*512*4, np.float32); im.pixels.foreach_get(px); a = px.reshape(512, 512, 4)[::-1]
b = np.stack([gaussian_filter(a[..., i], 6.5) for i in range(4)], -1); c = np.clip(b[..., :3]/np.maximum(b[..., 3:], 1e-3), 0, 1)
c = np.where(c < .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4)-.055)
Image.fromarray((np.concatenate([c, b[..., 3:]], -1)*255).astype('uint8')).save(R+'/public/interior/plant.webp', quality=82); print('plant', os.path.getsize(R+'/public/interior/plant.webp')//1024, 'KB')
