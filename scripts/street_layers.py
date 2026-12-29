"""Blur, haze, shade and encode the street. python scripts/street_layers.py <desktop|mobile>
Writes three layers for the page: back (opaque, with the soft light trails), ride (rickshaws), wire (wires and bulbs).
The quiet zone behind the key is baked in, so it costs nothing while scrolling."""
import numpy as np, sys, os
from PIL import Image
from scipy.ndimage import gaussian_filter
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); which = sys.argv[1]; CALM = len(sys.argv) > 2 and sys.argv[2] == 'calm'      # calm: one picture, no traffic, for the coffee cart
BLUR = dict(far=.0050, near=.0056, wire=.0032, ride=.0044); HAZE = dict(far=.34, near=.05, wire=.0, ride=.0)
enc = lambda x: np.where(x < .0031308, x*12.92, 1.055*np.maximum(x, 1e-9)**(1/2.4)-.055)
def tone(x, k=.62):                                      # shoulder on the brightest channel, so lamps stay amber
    m = x.max(-1, keepdims=True)*k; f = (1-np.exp(-m))/np.maximum(m, 1e-6); y = x*k*f
    return y+(y.max(-1, keepdims=True)-y)*np.clip((m-1.5)/14, 0, .35)
PORT = which == 'mobile'; ASPECT = 390/844 if PORT else 1.6
KEY = dict(at=(0, .125), size=(.150, .335)) if PORT else dict(at=(0, .115), size=(.63, .215))
SHADE = np.array([.0022, .0125, .0110])
def zones(h, w):                                         # picture units: height = 1, centre = 0, up is positive
    x, y = np.meshgrid((np.linspace(0, 1, w)-.5)*ASPECT, .5-np.linspace(0, 1, h)); step = lambda a, b, v: (lambda t: t*t*(3-2*t))(np.clip((v-a)/(b-a), 0, 1))
    q = np.hypot((x-KEY['at'][0])/KEY['size'][0], (y-KEY['at'][1])/KEY['size'][1]); key = np.exp(-q**3.2)
    page = np.maximum((.72 if PORT else .5)*step(-.10, -.50, y), .45*step(.36, .52, y))
    return x, y, key[..., None], page[..., None]
def trails(x, y):                                        # long-exposure light running down the road from the vanishing point
    out = np.zeros(x.shape+(3,)); W, Rd = np.array([1, .66, .32]), np.array([1, .13, .06])
    for foot, wd, c, g in ((-.62, .011, W, .5), (-.52, .008, W, .42), (-.30, .009, W, .26), (.30, .010, Rd, .5), (.40, .008, Rd, .44), (.64, .011, Rd, .34)):
        dx, dy = foot, -.47; k = np.clip((x*dx+(y+.15)*dy)/(dx*dx+dy*dy), 0, 1); d = np.hypot(x-dx*k, y+.15-dy*k); s = wd*(.12+k*1.5)
        out += c*(np.exp(-(d/s)**2)*np.clip(k/.1, 0, 1)*(1-np.clip((k-.55)/.45, 0, 1))*g*.62)[..., None]
    return out
base = None
def save(name, rgb, al):                                 # rgb is display-referred
    h, w = rgb.shape[:2]; im = np.concatenate([rgb, al], -1)*255+np.random.default_rng(1).uniform(0, 1, (h, w, 1)); im = np.clip(im, 0, 255).astype('uint8')
    o = Image.fromarray(im if name != 'back' else im[..., :3]); p = f'{R}/public/street/{which}-{name}.webp'; o.save(p, quality=95 if name == 'back' else 80, method=6); print(which, name, os.path.getsize(p)//1024, 'KB'); return Image.open(p).convert('RGBA')
prev = None
for lay in ('far', 'near', 'wire') if CALM else ('far', 'near', 'wire', 'ride'):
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
    rgb = enc(np.clip(rgb, 0, 1)); x, yy, key, page = zones(h, w); shade = enc(SHADE)
    if CALM: key = key*0; page = page*.55
    if lay == 'far': base = rgb; continue
    if lay == 'near':
        rgb = base*(1-ab)+rgb*ab; ab = np.ones_like(ab)
        soft = np.stack([gaussian_filter(rgb[..., i], .022*h, mode='nearest') for i in range(3)], -1); rgb = rgb*(1-key)+soft*key   # quieter detail behind the key
        rgb = np.clip(rgb+trails(x, yy)*(not CALM), 0, 1)
    if lay == 'wire': ab = ab*(1-.80*key)                # no bulbs or wires fighting the letters
    a = np.maximum(.66*key, page); rgb = rgb*(1-a)+shade*a
    if CALM:
        prev = np.concatenate([rgb, ab], -1) if prev is None else np.concatenate([prev[..., :3]*(1-ab)+rgb*ab, prev[..., 3:]], -1); continue
    f = save(dict(near='back', wire='wire', ride='ride')[lay], rgb, ab); prev = f if prev is None else Image.alpha_composite(prev, f)
if CALM:
    o = Image.fromarray((np.clip(prev[..., :3]*.92*255+np.random.default_rng(1).uniform(0, 1, prev.shape[:2]+(1,)), 0, 255)).astype('uint8')); p = f'{R}/public/street/{which}-calm.webp'; o.save(p, quality=90, method=6); print(which, 'calm', o.size, os.path.getsize(p)//1024, 'KB'); sys.exit()
prev.convert('RGB').save(f'{R}/.cache/street-{which}.png')
