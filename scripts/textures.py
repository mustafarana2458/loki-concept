"""Tileable material detail + lightmap encoding (denoise, range-compress, WebP)."""
import numpy as np, json, os, sys
from PIL import Image
from scipy.ndimage import gaussian_filter as G, median_filter
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); T = R+'/public/interior'; os.makedirs(T, exist_ok=True)
rng = np.random.default_rng(3)
def n(s, sh=(512, 512)): a = G(rng.standard_normal(sh), s, mode='wrap'); return a/a.std()
def hexc(h): return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], float)
def save(name, a, q=86): Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(f'{T}/{name}.webp', quality=q, method=6)
def tint(h, v): return hexc(h)*(1+v[..., None])
if 'tex' in sys.argv:
    y, x = np.mgrid[0:512, 0:512]/512*2*np.pi
    # walnut: long grain along u, two tones, fine pores
    warp = n((14, 90))*.5; g = np.sin(y*14+warp*4+n((3, 110))*1.3); pore = np.clip(n((.7, 14))-1.1, 0, 3)
    save('walnut', tint('634b38', .055*g+.06*n((2, 70))-.13*pore+.05*n(50)))
    # upholstery: boucle-like cream, short pile olive velvet
    weave = n(1.1)*.5+n(2.4)*.5
    save('cream', tint('e0d8c8', .034*weave+.008*n(40)))
    v = n((1.6, .8)); save('olive', tint('514f27', .045*v+.014*n((60, 30))+.012*n(12)))
    save('floor', tint('b5ada0', .014*n(60)+.014*n(18)+.015*n(4)+.012*n(.8)))
    # fine plaster: a quarter of the first version's relief, on a tile large enough not to read as a pattern
    q = (1024, 1024); r = n(1.1, q)+.6*n(2.2, q); e = np.roll(r, 1, 0)-np.roll(r, -1, 0); e /= e.std()
    save('plaster', tint('ddd3c1', .008*e), 92)
if 'lm' in sys.argv:
    # optional atlas names after 'lm' limit the work, so atlases can run side by side
    import time
    for a in (sys.argv[sys.argv.index('lm')+1:] or ['wall', 'floor', 'bench', 'dim', 'furniture']):
        t0 = time.time()
        d = np.load(f'{R}/.cache/lm_{a}.npy').astype(np.float32); c, m = d[..., :3], (d[..., 3] > 0)
        # edge-aware denoise in log space, inside islands only
        L = np.log(c+1e-3); s = dict(wall=.7, floor=1.4, bench=1.2, dim=3.2, furniture=1.1)[a]
        for _ in range(2):
            lum = L.mean(-1); gl = G(lum, 1); out = np.zeros_like(L); W = np.zeros(lum.shape, np.float32); r = 3
            for dy in range(-r, r+1):
                for dx in range(-r, r+1):
                    q = np.roll(L, (dy, dx), (0, 1)); w = np.float32(np.exp(-(dx*dx+dy*dy)/(2*(s*1.6)**2)))*np.exp(-((np.roll(gl, (dy, dx), (0, 1))-gl)/.16)**2)*np.roll(m, (dy, dx), (0, 1))
                    out += q*w[..., None]; W += w
            L = np.where(m[..., None], out/np.maximum(W, 1e-6)[..., None], L)
        c = np.exp(L)-1e-3
        for _ in range(4):                # dilate island borders so filtering never picks up black
            f = m[..., None].astype(np.float32); sf = sum(np.roll(f, k, i) for i in (0, 1) for k in (1, -1)); sc = sum(np.roll(c*f, k, i) for i in (0, 1) for k in (1, -1))
            c = np.where((~m[..., None]) & (sf > 0), sc/np.maximum(sf, 1), c); m |= sf[..., 0] > 0
        lum = c.mean(-1, keepdims=True); c = c*(np.maximum(lum, 1e-4)/.5)**.2   # grade: deeper falloff, as in the photos
        rg = float(np.percentile(c[m], 99.9)*1.05); e = np.clip(c/rg, 0, 1); e = np.where(e < .0031308, e*12.92, 1.055*np.maximum(e, 1e-9)**(1/2.4)-.055)
        save('lm_'+a, e*255+rng.uniform(0, 1, e.shape), 88); meta = {a: round(rg, 4)}; json.dump(meta, open(f'{R}/.cache/range_{a}.json', 'w'))
        print(a, meta[a], os.path.getsize(f'{T}/lm_{a}.webp')//1024, 'KB', round(time.time()-t0, 1), 's', flush=True)
    f = {a: f'{R}/.cache/range_{a}.json' for a in ('wall', 'floor', 'bench', 'dim', 'furniture')}
    if all(map(os.path.exists, f.values())): json.dump({a: json.load(open(p))[a] for a, p in f.items()}, open(R+'/lib/interior.json', 'w'))
