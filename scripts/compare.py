"""Before/after sheets: review/round-1 against review/round-2 -> review/round-2/compare-{key,interior}.png"""
from PIL import Image, ImageDraw, ImageFont
F = ImageFont.load_default(size=30)
for s in ('key', 'interior'):
    H, G, T = 900, 24, 64
    cols = [Image.open(f'review/{p}').convert('RGB') for d in ('desktop', 'mobile') for p in (f'round-1/still-{s}-{d}.png', f'round-2/{s}-{d}.png')]
    cols = [i.resize((round(i.width*H/i.height), H), Image.LANCZOS) for i in cols]
    rows = [(0, 2), (1, 3)]                       # before on top, after below
    w = cols[0].width + G + cols[2].width
    out = Image.new('RGB', (w + 2*G, 2*(H+T) + G), '#012b27'); d = ImageDraw.Draw(out)
    for r, (a, b) in enumerate(rows):
        y = r*(H+T)
        d.text((G, y+16), ('Before (round 1)', 'After (round 2)')[r], font=F, fill='#fdeedd')
        out.paste(cols[a], (G, y+T)); out.paste(cols[b], (2*G+cols[a].width, y+T))
    out.save(f'review/round-2/compare-{s}.png', optimize=True); print(s, out.size)
