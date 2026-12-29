"""Fit exact geometry (strokes, arcs, ring) to the anti-aliased pixels of the real logo.
Outputs public/brand/logo.svg, lib/logo.json and review/logo-trace.png."""
import json, os, numpy as np
from math import sin, cos, sqrt, radians, degrees
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, binary_dilation
from scipy.optimize import least_squares
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def alpha(path, seed, fgpt):
    a = np.asarray(Image.open(path).convert('RGB')).astype(float)
    fg = np.median(a[fgpt[1]-1:fgpt[1]+2, fgpt[0]-1:fgpt[0]+2].reshape(-1, 3), 0)
    m = binary_dilation(seed(a, fg), iterations=2)
    w = gaussian_filter((~m).astype(float), 5) + 1e-6
    bg = np.stack([gaussian_filter(np.where(m, 0, a[..., i]), 5)/w for i in range(3)], -1)
    d = fg-bg
    return np.clip(((a-bg)*d).sum(-1)/(d*d).sum(-1), 0, 1), a

box = lambda X, Y, x0, y0, x1, y1: np.maximum(np.maximum(x0-X, X-x1), np.maximum(y0-Y, Y-y1))
def ell(X, Y, x, y0, y1, x1, w, Rc):
    """L: vertical centre x, baseline centre y1-w/2, centreline corner radius Rc."""
    b = y1-w/2; cx, cy = x+Rc, b-Rc
    d = np.hypot(X-cx, Y-cy)-Rc
    in_arc = (X < cx) & (Y > cy)
    v = np.where(Y <= cy, np.abs(X-x), 1e9); h = np.where(X >= cx, np.abs(Y-b), 1e9)
    s = np.where(in_arc, np.abs(d), np.minimum(v, h))-w/2
    return np.maximum(np.maximum(s, y0-Y), X-x1)
def arm(X, Y, xb, yc, w, Rc, th, top, sgn, Rn, vn):
    """horizontal stroke bending by th towards the cap line, cut flat there."""
    V = (Y-yc)*sgn                       # up is positive after flip
    px, pv = X-xb, V-Rc                  # arc centre (xb, +Rc)
    ex, ev = Rc*sin(th), Rc-Rc*cos(th)   # arc end
    t = (X-xb-ex)*cos(th)+(V-ev)*sin(th)
    n = np.abs(-(X-xb-ex)*sin(th)+(V-ev)*cos(th))
    ang = np.arctan2(px, -pv)
    arc = np.where((ang >= 0) & (ang <= th), np.abs(np.hypot(px, pv)-Rc), 1e9)
    s = np.minimum(np.where(t >= 0, n, 1e9), arc)-w/2
    # softened inner notch: outer edge turns on its own radius Rn below height vn
    tx = xb+(Rc+w/2)*sin(th)+(vn-(Rc-(Rc+w/2)*cos(th)))/np.tan(th)
    cx, cv = tx-Rn*sin(th), vn+Rn*cos(th)
    below = (X-tx)*cos(th)+(V-vn)*sin(th) < 0
    s = np.where(below, np.maximum(s, np.hypot(X-cx, V-cv)-Rn), s)
    return np.maximum(s, V-top)

N = ['Lx','top','bot','Lr','LR','w','Ox','Oy','Ro','Ri','yc','bw','Kx','xb','KR','th','Ix','Rn','vn']
def sdf(p, X, Y):
    q = dict(zip(N, p)); w, bw = q['w'], q['bw']
    d = ell(X, Y, q['Lx'], q['top'], q['bot'], q['Lr'], w, q['LR'])
    r = np.hypot(X-q['Ox'], Y-q['Oy'])
    d = np.minimum(d, np.maximum(r-q['Ro'], q['Ri']-r))
    xl = q['Ox']+(q['Ro']+q['Ri'])/2
    d = np.minimum(d, box(X, Y, xl, q['yc']-bw/2, q['xb'], q['yc']+bw/2))
    d = np.minimum(d, box(X, Y, q['Kx']-w/2, q['top'], q['Kx']+w/2, q['bot']))
    d = np.minimum(d, arm(X, Y, q['xb'], q['yc'], bw, q['KR'], q['th'], q['yc']-q['top'], -1, q['Rn'], q['vn']))
    d = np.minimum(d, arm(X, Y, q['xb'], q['yc'], bw, q['KR'], q['th'], q['bot']-q['yc'], 1, q['Rn'], q['vn']))
    return np.minimum(d, box(X, Y, q['Ix']-w/2, q['top'], q['Ix']+w/2, q['bot']))
def cover(f, shape, s=2):
    y, x = np.mgrid[0:shape[0]*s, 0:shape[1]*s]
    c = np.clip(.5-f((x+.5)/s, (y+.5)/s)*s, 0, 1)
    return c.reshape(shape[0], s, shape[1], s).mean((1, 3))

A, rgb = alpha(R+'/scripts/logo-source-long.png', lambda a, f: np.abs(a-f).sum(-1) < 200, (100, 35))
A = A.copy(); A[:, 252:] = 0            # leave the small registered mark out
p0 = [18.3,13.5,57.5,43.5,7.5,7, 68.3,35.4,22.3,15.5, 35.4,7, 200.5,212,8,radians(62),243.5,11,5]
fit = least_squares(lambda p: (cover(lambda X, Y: sdf(p, X, Y), A.shape)-A).ravel(), p0, diff_step=1e-3, max_nfev=14, ftol=1e-5, xtol=1e-6)
p = fit.x; q = dict(zip(N, p)); C = cover(lambda X, Y: sdf(p, X, Y), A.shape)
print({k: round(degrees(v) if k == 'th' else v, 3) for k, v in q.items()})
E = np.abs(C-A); edge = (A > .02) & (A < .98) | (C > .02) & (C < .98)
print('long: IoU %.4f  mean edge error %.3f px  max pixel error %.2f' % (np.minimum(A, C).sum()/np.maximum(A, C).sum(), E[edge].mean(), E.max()))
print('worst pixels', [(int(i % A.shape[1]), int(i//A.shape[1]), round(float(E.flat[i]), 2)) for i in np.argsort(-E.ravel())[:8]])

# ---- vector outline, unit = cap height 1, origin at centre of the shaft line
H = q['bot']-q['top']; w, h = q['w'], q['bw']/2
def pieces():
    t, b, yc, th, xb, KR = q['top'], q['bot'], q['yc'], q['th'], q['xb'], q['KR']
    Lx, LR = q['Lx'], q['LR']; ri, ro = KR-h, KR+h
    L = [('M', Lx-w/2, t), ('L', Lx+w/2, t), ('L', Lx+w/2, b-w/2-LR), ('A', LR-w/2, 0, Lx+LR, b-w), ('L', q['Lr'], b-w), ('L', q['Lr'], b), ('L', Lx+LR, b), ('A', LR+w/2, 1, Lx-w/2, b-w/2-LR), ('Z',)]
    I = [('M', q['Ix']-w/2, t), ('L', q['Ix']+w/2, t), ('L', q['Ix']+w/2, b), ('L', q['Ix']-w/2, b), ('Z',)]
    # offsets along arm at its cap cut
    def side(rad, v):                    # point on arm edge (radius rad) at height v above yc
        ex, ev = xb+rad*sin(th), KR-rad*cos(th)
        return ex+(v-ev)/np.tan(th)
    ex_i, ev_i = xb+ri*sin(th), KR-ri*cos(th)
    ex_o, ev_o = xb+ro*sin(th), KR-ro*cos(th)
    T, B = yc-t, b-yc; Kl, Kr = q['Kx']-w/2, q['Kx']+w/2
    up = lambda v: yc-v
    dy = lambda s: q['Oy']-(yc+s*h)
    Ou = q['Ox']+sqrt(q['Ro']**2-dy(-1)**2); Od = q['Ox']+sqrt(q['Ro']**2-dy(1)**2)
    K = [('M', Ou, yc-h), ('L', Kl, yc-h), ('L', Kl, t), ('L', Kr, t), ('L', Kr, yc-h), ('L', xb, yc-h), ('A', ri, 0, ex_i, up(ev_i)), ('L', side(ri, T), t), ('L', side(ro, T), t)]
    vn, Rn = q['vn'], q['Rn']
    tx = side(ro, vn); cx, cv = tx-Rn*sin(th), vn+Rn*cos(th)
    K += [('L', tx, up(vn)), ('A', Rn, 1, cx+sqrt(Rn*Rn-cv*cv), yc), ('A', Rn, 1, tx, yc+vn)]
    K += [('L', side(ro, B), b), ('L', side(ri, B), b), ('L', ex_i, yc+ev_i), ('A', ri, 0, xb, yc+h), ('L', Kr, yc+h), ('L', Kr, b), ('L', Kl, b), ('L', Kl, yc+h), ('L', Od, yc+h), ('AL', q['Ro'], 1, Ou, yc-h), ('Z',)]
    r, ox, oy = q['Ri'], q['Ox'], q['Oy']
    O = [('M', ox+r, oy), ('A', r, 0, ox, oy-r), ('A', r, 0, ox-r, oy), ('A', r, 0, ox, oy+r), ('A', r, 0, ox+r, oy), ('Z',)]
    return dict(L=L, key=K, hole=O, I=I)
xm = (q['Lx']-w/2+q['Ix']+w/2)/2
def svg(cmds, f):
    o = []
    for c in cmds:
        if c[0] == 'Z': o.append('Z'); continue
        x, y = f(c[-2], c[-1])
        if c[0] in 'ML': o.append(f'{c[0]}{x:.5g} {y:.5g}')
        else: rr = c[1]*f.s; o.append(f'A{rr:.5g} {rr:.5g} 0 {int(c[0]=="AL")} {c[2]} {x:.5g} {y:.5g}')
    return ''.join(o)
class F:
    s = 100/H
    def __call__(s_, x, y): return (x-xm)*s_.s, (y-q['yc'])*s_.s
P = pieces(); f = F(); paths = {k: svg(v, f) for k, v in P.items()}
X1, Y0, Y1 = (q['Ix']+w/2-xm)*f.s, (min(q['top'], q['Oy']-q['Ro'])-q['yc'])*f.s, (max(q['bot'], q['Oy']+q['Ro'])-q['yc'])*f.s
vb = f'{-X1:.4g} {Y0:.4g} {2*X1:.4g} {Y1-Y0:.4g}'
os.makedirs(R+'/lib', exist_ok=True)
open(R+'/public/brand/logo.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" fill="#fae8d9"><path fill-rule="evenodd" d="{paths["L"]}{paths["key"]}{paths["hole"]}{paths["I"]}"/></svg>')
json.dump(dict(viewBox=vb, width=2*X1, stroke=w*f.s, O=dict(x=(q['Ox']-xm)*f.s, ro=q['Ro']*f.s, ri=q['Ri']*f.s), paths=paths), open(R+'/lib/logo.json', 'w'), indent=1)

# ---- polygon from the *exported path* so the overlay proves the real vector
def poly(cmds):
    pts = []
    for c in cmds:
        if c[0] == 'Z': break
        if c[0] in 'ML': pts.append(c[-2:]); continue
        x0, y0 = pts[-1]; x1, y1 = c[-2:]; r = c[1]; dx, dy = x1-x0, y1-y0; d = sqrt(dx*dx+dy*dy)
        k = sqrt(max(r*r-d*d/4, 0))*(1 if (c[2] == 1) != (c[0] == 'AL') else -1)
        cx, cy = (x0+x1)/2-dy/d*k, (y0+y1)/2+dx/d*k
        a0, a1 = np.arctan2(y0-cy, x0-cx), np.arctan2(y1-cy, x1-cx)
        if c[2] and a1 < a0: a1 += 2*np.pi
        if not c[2] and a1 > a0: a1 -= 2*np.pi
        pts += [(cx+r*cos(a), cy+r*sin(a)) for a in np.linspace(a0, a1, 64)[1:]]
    return pts
PL = {k: poly(v) for k, v in P.items()}
ss = 16; m = Image.new('L', (A.shape[1]*ss, A.shape[0]*ss)); d = ImageDraw.Draw(m)
for k in ('L', 'key', 'hole', 'I'): d.polygon([(x*ss-.5, y*ss-.5) for x, y in PL[k]], fill=0 if k == 'hole' else 255)
V = np.asarray(m).reshape(A.shape[0], ss, A.shape[1], ss).mean((1, 3))/255
print('exported vector: IoU %.4f, mean edge error %.3f px' % (np.minimum(A, V).sum()/np.maximum(A, V).sum(), np.abs(V-A)[edge].mean()))

# ---- cross-check K and L against the larger stacked logo (same model, only position/scale move)
B, _ = alpha(R+'/scripts/logo-source-stacked.png', lambda a, f: np.abs(a-f).sum(-1) < 150, (25, 60))
def stacked(p2):
    s, lx, ly, ox, oy, kx, ky = p2
    def g(X, Y):
        a = ell((X-lx)/s, (Y-ly)/s, q['Lx'], q['top'], q['bot'], q['Lr'], w, q['LR'])
        r = np.hypot((X-ox)/s, (Y-oy)/s); o = np.maximum(r-q['Ro'], q['Ri']-r)
        x, y = (X-kx)/s, (Y-ky)/s
        k = np.minimum(box(x, y, q['Kx']-w/2, q['top'], q['Kx']+w/2, q['bot']), box(x, y, q['Kx']-60, q['yc']-h, q['xb'], q['yc']+h))
        for sg, tp in ((-1, q['yc']-q['top']), (1, q['bot']-q['yc'])): k = np.minimum(k, arm(x, y, q['xb'], q['yc'], 2*h, q['KR'], q['th'], tp, sg, q['Rn'], q['vn']))
        return np.minimum(np.minimum(a, o), k)*s
    return cover(g, B.shape)
M = np.ones_like(B, bool); M[:, 157:] = 0; M[125:, :66] = 0; M[60:122, 175:] = 0; M[:122, 157:190] = 1
s0 = 104/H
f2 = least_squares(lambda z: ((stacked(z)-B)*M).ravel(), [s0, 25-q['Lx']*s0, 17-q['top']*s0, 143.4, 67.4, 77-q['Kx']*s0, 133-q["top"]*s0], diff_step=1e-3, max_nfev=12, ftol=1e-5)
S2 = stacked(f2.x); e2 = ((B > .02) & (B < .98) | (S2 > .02) & (S2 < .98)) & M
print('stacked cross-check: IoU %.4f mean edge error %.3f px at %.0f px cap height' % ((np.minimum(B, S2)*M).sum()/(np.maximum(B, S2)*M).sum(), np.abs(S2-B)[e2].mean(), H*f2.x[0]))

# ---- comparison sheet
Z = 12; font = None
from PIL import ImageFont
font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 26)
src = Image.fromarray(rgb.astype('uint8'))
def panel(b, z, mode):
    im = src.crop(b).resize(((b[2]-b[0])*z, (b[3]-b[1])*z), 0).convert('RGB')
    if mode == 'fill':
        im = Image.new('RGB', im.size, (6, 56, 49))
    dd = ImageDraw.Draw(im); aa = 1
    for k in ('L', 'key', 'hole', 'I'):
        pts = [((x-b[0])*z, (y-b[1])*z) for x, y in PL[k]]
        if mode == 'fill': dd.polygon(pts, fill=(6, 56, 49) if k == 'hole' else (250, 232, 217))
        else: dd.line(pts+[pts[0]], fill=(255, 0, 90), width=3)
    return im
full = (10, 8, 252, 63); rows = [('Source pixels (long logo from the 123857 screenshot), enlarged 8x', src.crop(full).resize((242*8, 55*8), 0)), ('Exported vector outline (pink) over the source', panel(full, 8, 'line')), ('Exported vector on its own', panel(full, 8, 'fill'))]
W = Image.new('RGB', (2016, 3*500+760), (24, 24, 24)); dd = ImageDraw.Draw(W); y = 10
for t, im in rows: dd.text((40, y), t, font=font, fill='white'); W.paste(im, (40, y+40)); y += 500
dd.text((40, y), 'Close-ups at 20x: L corner and O / O to shaft / K joint and I', font=font, fill='white')
for i, b in enumerate([(13, 33, 45, 65), (76, 12, 108, 44), (205, 18, 237, 50)]): W.paste(panel(b, 20, 'line'), (40+i*655, y+45))
W.save(R+'/review/logo-trace.png')
json.dump({k: [[(x-xm)*f.s, -(y-q['yc'])*f.s] for x, y in v] for k, v in PL.items()}, open(R+'/scripts/logo-poly.json', 'w'))
