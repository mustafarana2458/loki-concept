"""Turns the renders in .cache/sets into the pictures the page loads. python scripts/export_sets.py [name part ...]"""
import os, sys, json, glob, numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); I = R+'/.cache/sets/'; O = R+'/public/sets/'; os.makedirs(O+'light', exist_ok=True); S = json.load(open(R+'/lib/sets.json')); only = sys.argv[1:]
def put(im, name, q=84, size=None):
    if only and not any(name.startswith(o) for o in only): return
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(O+name+'.webp', quality=q, method=6, alpha_quality=92); print(name, im.size, os.path.getsize(O+name+'.webp')//1024, 'KB')
def src(n): return Image.open(I+n+'.png') if os.path.exists(I+n+'.png') else None
def grain(im, a=1.6):                                    # hides banding in soft light
    x = np.asarray(im, float); n = np.random.default_rng(2).normal(0, a, x.shape[:2]+(1,)); x[..., :3] += n; return Image.fromarray(np.clip(x+.5, 0, 255).astype('u1'))
for w in ('desktop', 'mobile'):
    for p in ('upper', 'lower', 'doors', 'drawer'):
        im = src(f'{w}-{p}')
        if im is None: continue
        if p == 'lower':                                 # in two parts, so no texture is wider than 4096
            im = grain(im); m = im.width//2; put(im.crop((0, 0, m, im.height)), f'{w}-lower-a'); put(im.crop((m, 0, im.width, im.height)), f'{w}-lower-b')
        else: put(im if p == 'drawer' else grain(im), f'{w}-{p}', 88 if p != 'upper' else 84)
N = S['night']; H = N['z1']-N['z0']; k = N['key']
def port(im): c = im.width/2; h = im.height; return im.crop((round(c-.42*h), 0, round(c+.42*h), h))
for n in ('lit', 'beam'):
    im = src('night-'+n)
    if im is None: continue
    im = grain(im.convert('RGB'), 1.3)
    if n == 'beam':                                      # the lit keyhole becomes a real opening
        s, u = 3, im.height/H; big = Image.new('L', (im.width*s, im.height*s), 255); d = ImageDraw.Draw(big); X = lambda x: (im.width/2+x*u)*s; Z = lambda z: (N['z1']-z)*u*s; g = .012
        d.ellipse((X(k['x']-k['r']-g), Z(k['z']+k['r']+g), X(k['x']+k['r']+g), Z(k['z']-k['r']-g)), fill=0)
        zn = k['z']-(k['r']**2-k['neck']**2)**.5; d.polygon([(X(-k['neck']-g), Z(zn+.05)), (X(k['neck']+g), Z(zn+.05)), (X(k['foot']+g), Z(k['bottom']-g)), (X(-k['foot']-g), Z(k['bottom']-g))], fill=0)
        a = big.resize(im.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(3.2)); x = np.asarray(im, float); al = np.asarray(a, float)[..., None]/255
        near = np.asarray(im.filter(ImageFilter.GaussianBlur(2)), float); lum = x.max(-1, keepdims=True); x = np.where(lum > 90, np.minimum(x, 64+np.array([10, 4, -6])), x) if True else x
        im = Image.fromarray(np.dstack([x, al*255]).astype('u1'))
        # nothing bright may survive outside the opening except the real spill below it
    put(im, 'desktop-night-'+n, 82); put(port(im), 'mobile-night-'+n, 82)
for n in ('on', 'off', 'ground'):
    im = src('cart-'+n)
    if im is None: continue
    if n == 'ground':                                    # light only: brightness becomes opacity
        x = np.asarray(im.convert('RGBA'), float)/255; c = x[..., :3]*x[..., 3:]; c = np.clip(c-.03, 0, 1); a = c.max(-1, keepdims=True); yy, xx = np.mgrid[0:1:x.shape[0]*1j, 0:1:x.shape[1]*1j]; e = np.clip(np.minimum(np.minimum(xx, 1-xx)/.12, (1-yy)/.08), 0, 1)[..., None]; im = Image.fromarray((np.dstack([c/np.maximum(a, 1e-3), a*e])*255).astype('u1'))
    put(im, 'cart-'+n, 86)
im = src('facade-base')
if im: im = grain(im.convert('RGB'), 1.2); put(im, 'desktop-facade', 80); c = im.width/2; h = im.height; put(im.crop((round(c-.52*h), 0, round(c+.52*h), h)), 'mobile-facade', 80)
if not only or 'light' in only:
    t = 0
    for f in sorted(glob.glob(I+'light/*.png')):
        i = int(os.path.basename(f)[:-4]); o = O+f'light/{i:02d}.webp'; e = 1+.75*min(1, max(0, (i-21)/6)); Image.fromarray(np.clip(np.asarray(Image.open(f).convert('RGB'), float)*np.array([e*1.06, e, e*.94] if i > 21 else [1, 1, 1]), 0, 255).astype('u1')).save(o, quality=80, method=6); t += os.path.getsize(o)
    print('light KB', t//1024)
