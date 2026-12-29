"""One continuous pen stroke round the approved logo outline -> lib/pen.json. python scripts/pen_path.py
Lines are kept exact, arcs are split finely; short hops join the loose letters."""
import json, re, os, numpy as np
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); P = json.load(open(R+'/lib/logo.json'))['paths']
def arc(a, b, r, large, sweep):
    a, b = np.array(a), np.array(b); d = b-a; L = np.hypot(*d); r = max(r, L/2); h = np.sqrt(max(0, r*r-L*L/4)); n = np.array([-d[1], d[0]])/L
    c = (a+b)/2+n*h*(-1 if large == sweep else 1)
    t0, t1 = np.arctan2(*(a-c)[::-1]), np.arctan2(*(b-c)[::-1]); dt = (t1-t0) % (2*np.pi) if sweep else -((t0-t1) % (2*np.pi))
    k = max(2, int(abs(dt)*r/1.6)); return [tuple(c+r*np.array([np.cos(t), np.sin(t)])) for t in t0+dt*np.arange(1, k+1)/k]
def pts(d):
    out = []
    for cmd, args in re.findall(r'([MLAZ])([^MLAZ]*)', d):
        v = [float(x) for x in re.findall(r'-?[\d.]+(?:e-?\d+)?', args)]
        if cmd in 'ML': out += [tuple(v[i:i+2]) for i in range(0, len(v), 2)]
        elif cmd == 'A':
            for i in range(0, len(v), 7): out += arc(out[-1], v[i+5:i+7], v[i], v[i+3], v[i+4])
    if np.hypot(out[0][0]-out[-1][0], out[0][1]-out[-1][1]) < .01: out.pop()
    return out
def near(a, b):                                           # closest pair of corners or arc points
    D = np.hypot(*(np.array(a)[:, None]-np.array(b)[None]).transpose(2, 0, 1)); return np.unravel_index(D.argmin(), D.shape)
turn = lambda a, i: a[i:]+a[:i]
L, K, O, I = (pts(P[k]) for k in ('L', 'key', 'hole', 'I'))
l0, k0 = near(L, K); K = turn(K, k0); i0, k1 = near(I, K); o0, _ = near(O, K[:1]); L, I, O = turn(L, l0), turn(I, i0), turn(O, o0)
S = [(0, L+L[:1]), (1, [L[0], K[0]]), (0, K[:k1+1]), (1, [K[k1], I[0]]), (0, I+I[:1]), (1, [I[0], K[k1]]), (0, K[k1:]+K[:1]), (1, [K[0], O[0]]), (0, O+O[:1])]
json.dump([dict(hop=bool(h), pts=[round(float(c), 2) for p in q for c in p]) for h, q in S], open(R+'/lib/pen.json', 'w'), separators=(',', ':'))
print(sum(len(q) for _, q in S), 'points; range', np.min([p for _, q in S for p in q], 0).round(1), np.max([p for _, q in S for p in q], 0).round(1))
