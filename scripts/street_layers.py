"""Blur, haze and encode the street layers. python scripts/street_layers.py <desktop|mobile>"""
import numpy as np, sys, os
from PIL import Image
from scipy.ndimage import gaussian_filter
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); which = sys.argv[1]
BLUR = dict(far=.0050, near=.0056, wire=.0032, ride=.0044); HAZE = dict(far=.34, near=.05, wire=.0, ride=.0)
enc = lambda x: np.where(x < .0031308, x*12.92, 1.055*np.maximum(x, 1e-9)**(1/2.4)-.055)
def tone(x, k=.62):                                      # shoulder on the brightest channel, so lamps stay amber
    m = x.max(-1, keepdims=True)*k; f = (1-np.exp(-m))/np.maximum(m, 1e-6); y = x*k*f
    return y+(y.max(-1, keepdims=True)-y)*np.clip((m-1.5)/14, 0, .35)
prev = None
for lay in ('far', 'near', 'wire', 'ride'):
    a = np.load(f'{R}/.cache/st_{which}_{lay}.npy'); h, w = a.shape[:2]; y = np.linspace(0, 1, h)[:, None, None]
    s = BLUR[lay]*h; c = a[..., :3]; al = np.clip(a[..., 3:], 0, 1)
    glow = c*np.minimum(1, 16/np.maximum(c.max(-1, keepdims=True), 1e-6))
    b = np.stack([gaussian_filter(glow[..., i], s)*.86+gaussian_filter(glow[..., i], s*4.5)*.14 for i in range(3)], -1); ab = gaussian_filter(al[..., 0], s)[..., None]
    if lay == 'far':                                     # sky and warm haze sit behind everything
        g = np.exp(-((y-.60)/.20)**2); x = np.linspace(-1, 1, w)[None, :, None]
        sky = np.array([.0040, .0150, .0142])*(1-.35*(1-y))+np.array([.120, .062, .025])*g*(.35+.65*np.exp(-(x/.55)**2))+np.array([.135, .092, .050])*np.exp(-((y-.36)/.24)**2)*(.55+.45*np.exp(-(x/.7)**2))
        b = b*(1-HAZE[lay])+sky*(1-ab)+sky*ab*HAZE[lay]*1.1; ab = np.ones_like(ab)
    # glows may exceed coverage, so widen alpha to carry them
    lum = tone(b).max(-1, keepdims=True); ab = np.clip(np.maximum(ab, lum), 0, 1)
    rgb = tone(b)/np.maximum(ab, 1e-3)
    im = np.concatenate([enc(np.clip(rgb, 0, 1)), ab], -1)*255+np.random.default_rng(1).uniform(0, 1, (h, w, 1))
    im = np.clip(im, 0, 255).astype('uint8'); o = Image.fromarray(im if lay != 'far' else im[..., :3])
    p = f'{R}/public/street/{which}-{lay}.webp'; o.save(p, quality=80, method=6); print(which, lay, os.path.getsize(p)//1024, 'KB')
    f = Image.open(p).convert('RGBA'); prev = f if prev is None else Image.alpha_composite(prev, f)
prev.convert('RGB').save(f'{R}/.cache/street-{which}.png')
