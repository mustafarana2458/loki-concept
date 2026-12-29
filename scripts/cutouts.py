"""Cuts the real drinks and pastries out of the Instagram screenshots in reference/. python scripts/cutouts.py
Hand-placed outline points snap to the nearest real edge. Glass above the liquid is un-mixed from its backdrop, so it is truly see-through."""
import os, sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, gaussian_filter1d
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); OUT = f'{R}/public/menu'; os.makedirs(OUT, exist_ok=True)
shot = lambda n: Image.open(f'{R}/reference/Screenshot 2026-12-29 {n}.png').convert('RGB')
B, C, D = '123742', '123821', '123857'
ITEMS = dict(
 taro=dict(src=C, box=(645, 1480, 900, 1885), pts=[(40.4,122),(36,160),(32,200),(27,251),(24,291),(23.3,320),(27,346),(40,364),(62,377),(127,382),(189,378.6),(218,369),(233,349),(239,324),(238.4,287.6),(233,240),(227.5,189),(222,146),(219.5,122),(204,120.5),(129,119),(58,120)],
   straw=[(15.6,31.7),(30,24.4),(70,121),(54.6,122)]),
 strawberry=dict(src=B, box=(1335, 780, 1600, 1125), gain=1/.3, pts=[(48.8,106.3),(61.5,95.4),(90.6,87.4),(133.6,84.5),(174.4,87.7),(205,95.4),(217,106.3),(222.4,138),(232,189),(237,233),(238.8,265.7),(234.4,287.6),(221.7,307.6),(196,318.5),(134,323.6),(76,319.6),(45,307.6),(28.8,284),(24,255),(27,218),(34,175),(41.5,138)],
   straw=[(170,17.5),(185,21.8),(165,119),(149,119)], surface=[(44,122),(48.8,118),(72,105.6),(109,99),(145,97.5),(181.6,100),(207,109),(218,118),(222,122)]),
 matcha=dict(src=C, box=(120, 140, 430, 500), pts=[(48.4,40),(60,30),(83.7,23),(127.4,19),(163.8,18.6),(207.5,23),(247.5,31),(266.8,40),(271,75.7),(278.5,119.4),(285.8,170),(291,228.6),(295,276),(295,299.6),(287.6,323),(273,341),(211,339.6),(109,338.5),(38,338.5),(22.6,323),(15.3,297.8),(15.3,276),(20,228.6),(29,163),(36.4,112),(43.7,75.7)],
   surface=[(38,92),(43,86),(91,72),(120,64),(153,57),(189,53),(233,65),(262,84),(276,95)]),
 iced=dict(src=C, box=(1118, 136, 1440, 500), pts=[(44.8,40),(57.5,30),(83,22.6),(130,18.2),(185,18.2),(228.6,21.8),(257.7,30),(271,39.3),(274,68.4),(281.4,115.8),(290.5,177.6),(297,243),(299.6,279.6),(299.6,305),(290.5,327),(274,343),(199.5,343),(119.4,339.6),(39.3,339.6),(23,327),(13.8,305),(13,279.6),(17.5,228.6),(26.6,170),(33.9,115.8),(40,72)],
   surface=[(32,98),(36,95),(76,72),(108,64),(132,57),(159,62),(214,59),(247,68),(279,94),(284,98)]),
 latte=dict(src=B, box=(85, 1045, 300, 1330), pts=[(15,71.7),(20,50),(40,30),(66.7,21.7),(106.7,19.3),(146.7,23.3),(180,38.3),(195,60),(196.7,73),(190,95),(185,123),(178,167),(171.7,213),(167.7,230),(163,247),(146.7,260),(123,267.7),(103,270),(80,266.7),(56.7,256.7),(46.7,243),(41.7,220),(35,173),(28,126.7),(22.7,96.7)]),
 croissants=dict(src=D, box=(17, 905, 385, 1240), food=1, pts=[(15.7,90),(21.7,68),(38,55),(68,51.7),(105,45),(145,43),(166.7,49),(180,63),(193,78),(211.7,68),(218,55),(235,36.7),(255,20),(271.7,16.7),(285,21.7),(296.7,36.7),(305,53),(316.7,65),(331.7,81.7),(338,96.7),(351.7,116.7),(351.7,133),(343,143),(326.7,166.7),(305,190),(285,213),(268,233),(246.7,246),(221.7,241.7),(208,230),(206.7,220),(185,221.7),(151.7,220),(118,223),(85,222.7),(68,226.7),(51.7,213),(35,196.7),(28,166.7),(20,126.7)]),
 topped=dict(src=C, box=(270, 1560, 528, 1810), food=1, cut=251.5, pts=[(20.7,145),(33,118),(38,91.7),(53,71.7),(76.7,56.7),(100,46.7),(126.7,31.7),(146.7,29),(173,35),(196.7,48),(213,51.7),(230,66.7),(241.7,76.7),(258,82),(258,156.7),(233,168),(213,181.7),(193,188),(173,197.7),(133,191.7),(120,196.7),(103,188),(73,185),(43,185),(28,171.7),(20.7,158)]),
)
def curve(P, n=16, closed=True):                        # centripetal-ish Catmull-Rom through the points
    P = np.array(P, float); N = len(P); o = []
    for i in range(N if closed else N-1):
        g = (lambda k: P[k % N]) if closed else (lambda k: P[min(max(k, 0), N-1)])
        a, b, c, d = g(i-1), g(i), g(i+1), g(i+2)
        for t in np.arange(n)/n: o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    if not closed: o.append(P[-1])
    return np.array(o)
def fill(poly, size, k=8):
    im = Image.new('L', (size[0]*k, size[1]*k)); ImageDraw.Draw(im).polygon([((x+.5)*k, (y+.5)*k) for x, y in poly], fill=255)
    return np.asarray(im.resize(size, Image.BOX), float)/255
for name, s in ITEMS.items():
    im = np.clip(np.asarray(shot(s['src']).crop(s['box']), float)*s.get('gain', 1)/255, 0, 1); H, W = im.shape[:2]
    if 'gain' in s: im = np.stack([gaussian_filter(im[..., c], .45) for c in range(3)], -1)
    c = curve(s['pts']); t = np.roll(c, -1, 0)-np.roll(c, 1, 0); nrm = np.stack([t[:, 1], -t[:, 0]], 1); nrm /= np.linalg.norm(nrm, axis=1)[:, None]+1e-9
    area = .5*np.sum(c[:, 0]*np.roll(c[:, 1], -1)-np.roll(c[:, 0], -1)*c[:, 1]); nrm *= np.sign(area)      # outwards
    r = np.arange(-4, 4.01, .5); q = c[:, None]+nrm[:, None]*r[None, :, None]
    prof = np.stack([map_coordinates(gaussian_filter(im[..., k], .7), [q[..., 1], q[..., 0]], order=1, mode='nearest') for k in range(3)], -1)
    grad = np.linalg.norm(np.gradient(prof, axis=1), axis=2)*np.exp(-(r/3.2)**2)
    off = gaussian_filter1d((grad**3*r).sum(1)/((grad**3).sum(1)+1e-9), 3 if s.get('food') else 9, mode='wrap')
    c = c+nrm*(off-(.9 if s.get('food') else 1.1))[:, None]
    A = fill(c, (W, H)); rgb = im.copy()
    if 'surface' in s:                                  # glass above the liquid
        outside = fill(c+nrm*5, (W, H)) < .01; yy, xx = np.mgrid[:H, :W]; u, v = xx/W-.5, yy/H-.5
        sel = outside & (yy < H*.82); M = lambda u, v: np.stack([np.ones_like(u), u, v, u*v, u*u, v*v, u**3, v**3], -1)
        if 'straw' in s: sel &= fill(curve(s['straw'], 4), (W, H)) < .01; sel &= yy > 12
        back = np.stack([M(u, v) @ np.linalg.lstsq(M(u[sel], v[sel]), im[..., k][sel], rcond=None)[0] for k in range(3)], -1)
        top = curve(s['surface'], 12, False); empty = gaussian_filter(fill(np.vstack([top, [(W+9, top[-1, 1]), (W+9, -9), (-9, -9), (-9, top[0, 1])]]), (W, H)), .8)
        diff = im-back; a = np.clip(np.abs(diff).max(-1)*2.4-.05, 0, 1); a = np.maximum(a, .10)
        F = np.clip(back+diff/a[..., None], 0, 1); g = F.mean(-1, keepdims=True); F = g+(F-g)*.35; F = F*np.array([1.0, .95, .87])
        A = A*(1-empty+empty*a); rgb = im*(1-empty[..., None])+F*empty[..., None]
    if 'straw' in s:
        st = fill(np.array(s['straw'])*1.0, (W, H)); st = gaussian_filter(st, .35)*(st > .02); new = st > A; A = np.maximum(A, st)
    if 'cut' in s: A[:, int(s['cut']):] = 0
    # edge pixels take their colour from just inside, so no backdrop colour is left as a halo
    if 'straw' in s: core = np.where((fill(c-nrm*2.2, (W, H)) > .99) | (fill(np.array(s['straw'])*.86+np.array(s['straw']).mean(0)*.14, (W, H)) > .9), 1., 0.)
    else: core = (fill(c-nrm*2.2, (W, H)) > .99)*1.
    if 'surface' in s: core = np.maximum(core, (empty > .4)*1.)
    num = np.stack([gaussian_filter(rgb[..., k]*core, 1.6) for k in range(3)], -1); den = gaussian_filter(core, 1.6)[..., None]; near = np.where(den > 1e-3, num/np.maximum(den, 1e-3), rgb)
    rgb = np.where(core[..., None] > 0, rgb, near)
    ys, xs = np.where(A > .02); x0, x1, y0, y1 = max(xs.min()-2, 0), min(xs.max()+3, W), max(ys.min()-2, 0), min(ys.max()+3, H)
    o = np.dstack([rgb*A[..., None], A])[y0:y1, x0:x1]
    up = np.stack([np.asarray(Image.fromarray(o[..., k].astype('f4')).resize(((x1-x0)*2, (y1-y0)*2), Image.LANCZOS)) for k in range(4)], -1)
    al = np.clip(up[..., 3:], 0, 1); col = np.where(al > .01, up[..., :3]/np.maximum(al, .01), 0); col = np.clip(col, 0, 1)
    col = np.clip(col+(col-np.stack([gaussian_filter(col[..., k], 1.5) for k in range(3)], -1))*.35*(al > .97), 0, 1)
    p = f'{OUT}/{name}.webp'; Image.fromarray((np.dstack([col, al])*255+.5).astype('u1')).save(p, quality=88, method=6, alpha_quality=95)
    print(name, 'source px', (x1-x0, y1-y0), 'file', up.shape[1::-1], os.path.getsize(p)//1024, 'KB', 'body', [round(v) for v in (c[:, 0].min()-x0, c[:, 0].max()-x0, c[:, 1].min()-y0, c[:, 1].max()-y0)])
