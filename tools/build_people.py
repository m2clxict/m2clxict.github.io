"""Builds public/models/people.json (base64 of a small binary): realistic-proportion human figures made from
signed distance functions (no third-party models). Facing +z, feet at y=0, metres.

Items: user (XR user, arms raised holding controllers), holo (point cloud of a
person waving), ped0..ped2 (low-poly pedestrians; alpha channel marks clothing
that the page tints per instance).
"""
import json, struct, sys
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification

OUT = sys.argv[1] if len(sys.argv) > 1 else 'people.json'


def v(*a):
    return np.array(a, dtype=np.float32)


# ---------------------------------------------------------------- SDF primitives
def sd_ellipsoid(p, c, r):
    q = (p - c) / r
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm((p - c) / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def sd_roundcone(p, a, b, r1, r2):
    # iq's round cone between points a and b
    ba = b - a
    l2 = float(ba @ ba)
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = p - a
    y = pa @ ba
    z = y - l2
    xv = pa * l2 - y[..., None] * ba
    x2 = np.einsum('...i,...i->...', xv, xv)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d1 = np.sqrt(x2 + z2) * il2 - r2
    d2 = np.sqrt(x2 + y2) * il2 - r1
    d3 = (np.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1
    out = np.where(np.sign(z) * a2 * z2 > k, d1, np.where(np.sign(y) * a2 * y2 < k, d2, d3))
    return out


def sd_box(p, c, half, r, tilt=0.0):
    d = p - c
    if tilt:
        ct, st = np.cos(tilt), np.sin(tilt)
        d = np.stack([d[..., 0], d[..., 1] * ct + d[..., 2] * st, -d[..., 1] * st + d[..., 2] * ct], -1)
    q = np.abs(d) - (half - r)
    return np.linalg.norm(np.maximum(q, 0.0), axis=-1) + np.minimum(np.max(q, axis=-1), 0.0) - r


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


# ---------------------------------------------------------------- figure
SRGB = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float64) / 255.0


def person(pose, palette):
    """Returns list of (group, material, kind, params, k_within)."""
    P = []
    def add(group, mat, fn, *args):
        P.append((group, mat, fn, args))

    s = pose
    # legs / pants
    for side in (-1, 1):
        hip, knee, ankle = s['hip'](side), s['knee'](side), s['ankle'](side)
        add('legs', 'pants', sd_roundcone, hip, knee, 0.079, 0.056)
        add('legs', 'pants', sd_roundcone, knee, ankle, 0.055, 0.041)
        # shoe: heel + toe + sole
        fx, fz = s['foot'](side)
        add('shoes', 'shoe', sd_ellipsoid, v(fx, 0.056, fz - 0.035), v(0.043, 0.05, 0.064))
        add('shoes', 'shoe', sd_ellipsoid, v(fx, 0.045, fz + 0.065), v(0.045, 0.037, 0.078))
        add('shoes', 'sole', sd_ellipsoid, v(fx, 0.016, fz + 0.018), v(0.048, 0.018, 0.135))
    add('legs', 'pants', sd_ellipsoid, v(0, 0.935, 0.0), v(0.165, 0.105, 0.112))
    # torso / jacket
    lean = s.get('lean', 0.0)
    add('torso', 'top', sd_ellipsoid, v(0, 1.30, 0.0 + lean), v(0.172, 0.17, 0.112))
    add('torso', 'top', sd_ellipsoid, v(0, 1.13, 0.0 + lean * 0.6), v(0.158, 0.15, 0.104))
    add('torso', 'top', sd_ellipsoid, v(0, 1.0, 0.0), v(0.163, 0.085, 0.112))
    add('torso', 'top', sd_roundcone, v(-0.165, 1.405, -0.012 + lean), v(0.165, 1.405, -0.012 + lean), 0.062, 0.062)
    # arms
    for side in (-1, 1):
        sh, el, wr, hd = s['shoulder'](side), s['elbow'](side), s['wrist'](side), s['hand'](side)
        add('arms', 'top', sd_roundcone, sh, el, 0.057, 0.046)
        add('arms', 'top', sd_roundcone, el, wr, 0.045, 0.036)
        add('hands', 'skin', sd_roundcone, wr, hd, 0.03, 0.038)
        add('hands', 'skin', sd_ellipsoid, hd, v(0.036, 0.046, 0.044))
    # neck, collar, head
    neck_top = v(0, 1.555, 0.0 + lean)
    add('neck', 'skin', sd_roundcone, v(0, 1.43, -0.008 + lean), neck_top, 0.052, 0.045)
    add('collar', 'shirt', sd_ellipsoid, v(0, 1.455, 0.012 + lean), v(0.078, 0.032, 0.07))
    hc = v(0, 1.655, -0.004 + lean) + s.get('look', v(0, 0, 0))
    add('head', 'skin', sd_ellipsoid, hc, v(0.077, 0.1, 0.097))
    add('head', 'skin', sd_ellipsoid, hc + v(0, -0.05, 0.034), v(0.062, 0.066, 0.074))
    add('head', 'skin', sd_ellipsoid, hc + v(0, -0.097, 0.058), v(0.034, 0.03, 0.034))
    add('head', 'skin', sd_ellipsoid, hc + v(0, -0.025, 0.103), v(0.0135, 0.024, 0.018))
    for side in (-1, 1):
        add('head', 'skin', sd_ellipsoid, hc + v(side * 0.078, -0.01, -0.004), v(0.012, 0.027, 0.019))
    P.append(('hair', 'hair', 'hair', (hc,)))
    if 'phone' in s:
        add('phone', 'phone', sd_box, s['phone'], v(0.036, 0.074, 0.006), 0.004, -0.75)
    return P


def eval_parts(P, p):
    """Evaluate each part -> list of (group, mat, d)."""
    out = []
    for group, mat, fn, args in P:
        if fn == 'hair':
            hc = args[0]
            d = sd_ellipsoid(p, hc + v(0, 0.022, -0.012), v(0.083, 0.096, 0.104))
            n = v(0, 0.89, -0.45); n = n / np.linalg.norm(n)
            plane = (p - (hc + v(0, -0.018, 0))) @ n
            d = np.maximum(d, -plane)
        else:
            d = fn(p, *args)
        out.append((group, mat, d))
    return out


K_IN = {'phone': 0.001, 'legs': 0.035, 'shoes': 0.02, 'torso': 0.05, 'arms': 0.03, 'hands': 0.02, 'neck': 0.03, 'collar': 0.01, 'head': 0.025, 'hair': 0.01}


def combine(parts):
    groups = {}
    for g, m, d in parts:
        groups[g] = d if g not in groups else smin(groups[g], d, K_IN[g])
    total = None
    for g, d in groups.items():
        total = d if total is None else smin(total, d, 0.012)
    return total


def mesh_sdf(fn, lo, hi, res, target_faces):
    n = np.ceil((hi - lo) / res).astype(int) + 1
    xs = [lo[i] + np.arange(n[i], dtype=np.float32) * res for i in range(3)]
    vol = np.empty((n[0], n[1], n[2]), dtype=np.float32)
    for i0 in range(0, n[0], 24):
        X, Yy, Z = np.meshgrid(xs[0][i0:i0 + 24], xs[1], xs[2], indexing='ij')
        vol[i0:i0 + 24] = fn(np.stack([X, Yy, Z], -1))
    if vol.min() >= 0:
        return None
    verts, faces, _, _ = marching_cubes(vol, 0.0, spacing=(res, res, res))
    verts = (verts + lo).astype(np.float32)
    if len(faces) > target_faces:
        verts, faces = fast_simplification.simplify(verts, faces.astype(np.int64), 1.0 - target_faces / len(faces))
    vn = np.zeros_like(verts)
    fnm = np.cross(verts[faces[:, 1]] - verts[faces[:, 0]], verts[faces[:, 2]] - verts[faces[:, 0]])
    for k in range(3):
        np.add.at(vn, faces[:, k], fnm)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
    e = 1e-3
    g = np.stack([fn(verts + v(*d)) - fn(verts - v(*d)) for d in ((e, 0, 0), (0, e, 0), (0, 0, e))], -1)
    if np.mean(np.sum(g * vn, 1)) < 0:
        faces = faces[:, ::-1].copy(); vn = -vn
    return verts, vn.astype(np.float32), faces.astype(np.int64)


def build_mesh(P, res, budget):
    """One closed mesh per material (garments intersect like real clothes)."""
    lo = v(-0.5, -0.02, -0.35); hi = v(0.5, 1.9, 0.6)
    mats = []
    for _, m, _, _ in P:
        if m not in mats: mats.append(m)
    V, N, F, M = [], [], [], []
    off = 0
    for m in mats:
        sub = [x for x in P if x[1] == m]
        def fn(p, sub=sub):
            return combine(eval_parts(sub, p))
        r = mesh_sdf(fn, lo, hi, res, budget.get(m, 400))
        if r is None: continue
        vv, nn, ff = r
        V.append(vv); N.append(nn); F.append(ff + off); M += [m] * len(vv); off += len(vv)
    return np.concatenate(V), np.concatenate(N), np.concatenate(F).astype(np.uint16), M


# ---------------------------------------------------------------- poses
def standing(arms='down', walk=0.0, lean=0.0):
    def hip(s): return v(s * 0.088, 0.925, 0.0)
    def knee(s):
        return v(s * 0.094, 0.5, 0.012 + walk * s * 0.13)
    def ankle(s):
        return v(s * 0.1, 0.09, -0.012 + walk * s * 0.24)
    def foot(s):
        return (s * 0.102, -0.0 + walk * s * 0.24)
    def shoulder(s): return v(s * 0.19, 1.425, -0.012 + lean)
    if arms == 'down':
        def elbow(s): return v(s * 0.235, 1.15, -0.03 - walk * s * 0.1)
        def wrist(s): return v(s * 0.245, 0.9, 0.0 - walk * s * 0.2)
        def hand(s): return v(s * 0.247, 0.83, 0.01 - walk * s * 0.22)
    elif arms == 'vr':
        def elbow(s): return v(s * 0.235, 1.175, 0.06 + lean)
        def wrist(s): return v(s * 0.175, 1.19, 0.3 + lean)
        def hand(s): return v(s * 0.165, 1.2, 0.345 + lean)
    elif arms == 'phone':  # both hands hold a phone in front of the chest, head tilted down
        def elbow(s): return v(s * 0.215, 1.13, 0.05)
        def wrist(s): return v(s * 0.075, 1.2, 0.26)
        def hand(s): return v(s * 0.05, 1.23, 0.29)
    else:  # wave with right hand (s=-1 is figure's right when facing +z)
        def elbow(s): return v(s * 0.235, 1.15, -0.02) if s > 0 else v(-0.36, 1.43, 0.03)
        def wrist(s): return v(s * 0.245, 0.9, 0.0) if s > 0 else v(-0.4, 1.68, 0.05)
        def hand(s): return v(s * 0.247, 0.83, 0.01) if s > 0 else v(-0.405, 1.76, 0.055)
    d = dict(hip=hip, knee=knee, ankle=ankle, foot=foot, shoulder=shoulder, elbow=elbow, wrist=wrist, hand=hand, lean=lean)
    if arms == 'phone':
        d['phone'] = v(0.0, 1.27, 0.305); d['look'] = v(0, -0.018, 0.03)
    return d


PAL = {'skin': '#c99a80', 'hair': '#1d1a18', 'top': '#46566b', 'shirt': '#ebe9e4', 'pants': '#2b2e34', 'shoe': '#eeeeeb', 'sole': '#cfcfca', 'phone': '#16181c'}


def colors(mats, cloth_flag):
    c = np.array([SRGB(PAL[m]) for m in mats]) ** 2.2
    a = np.array([255 if (cloth_flag and m == 'top') else 0 for m in mats], dtype=np.uint8)
    if not cloth_flag:
        a[:] = 255
    else:
        # clothing areas: white base so the instance colour shows true
        top = np.array([m == 'top' for m in mats])
        c[top] = 0.85
    return np.concatenate([np.clip(np.round(c * 255), 0, 255).astype(np.uint8), a[:, None]], 1)


items = []
print('user ...', flush=True)
vu, nu, fu, mu = build_mesh(person(standing('vr', lean=0.015), PAL), 0.004, dict(top=7000, pants=4200, skin=6000, hair=2400, shoe=2200, sole=900, shirt=500))
items.append(dict(name='user', pos=vu, nrm=nu, col=colors(mu, False), idx=fu,
                  anchors=dict(head=[0.0, 1.648, 0.022], headPitch=0.0, lhand=[0.165, 1.2, 0.345], rhand=[-0.165, 1.2, 0.345])))
print('holo ...', flush=True)
vh, nh, fh, mh = build_mesh(person(standing('wave'), PAL), 0.006, dict(top=12000, pants=8000, skin=8000, hair=2500, shoe=2000, sole=800, shirt=400))
rng = np.random.default_rng(3)
# area-weighted surface samples
tri = vh[fh.astype(np.int64)]
area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
ids = rng.choice(len(fh), 9000, p=area / area.sum())
uv = rng.random((9000, 2)); m = uv.sum(1) > 1; uv[m] = 1 - uv[m]
pts = tri[ids, 0] + uv[:, :1] * (tri[ids, 1] - tri[ids, 0]) + uv[:, 1:] * (tri[ids, 2] - tri[ids, 0])
pts += rng.normal(0, 0.003, pts.shape)
items.append(dict(name='holo', pos=pts.astype(np.float32)))
# 보행자: 서 있기, 걷기 2종, 휴대폰 보기. 예전(약 1,250면)보다 3배가량 세밀하게.
for k, pose in enumerate([standing('down'), standing('down', walk=1.0), standing('down', walk=-0.8), standing('phone', lean=0.01)]):
    print('ped', k, '...', flush=True)
    vp, np_, fp, mp = build_mesh(person(pose, PAL), 0.0065, dict(top=1300, pants=950, skin=1150, hair=320, shoe=300, sole=90, shirt=80, phone=40))
    items.append(dict(name=f'ped{k}', pos=vp, nrm=np_, col=colors(mp, True), idx=fp))

# ---------------------------------------------------------------- write
blobs = []; hdr = []; off = 0
def push(b):
    global off
    b = b.tobytes(); pad = (-len(b)) % 4
    o = off; blobs.append(b + b'\0' * pad); off += len(b) + pad; return o
meta = []
for it in items:
    e = dict(name=it['name'], n=int(len(it['pos'])))
    e['pos'] = push(it['pos'].astype(np.float32))
    if 'nrm' in it:
        e['nrm'] = push(np.clip(np.round(it['nrm'] * 127), -127, 127).astype(np.int8))
        e['col'] = push(it['col'].astype(np.uint8))
        e['idx'] = push(it['idx'].astype(np.uint16)); e['tris'] = int(len(it['idx']))
    if 'anchors' in it:
        e['anchors'] = it['anchors']
    meta.append(e)
rel = json.dumps(dict(items=meta)).encode()
hl = len(rel) + 96; hl += (-(hl + 4)) % 4
base = 4 + hl
for e in meta:
    for k in ('pos', 'nrm', 'col', 'idx'):
        if k in e: e[k] += base
js = json.dumps(dict(items=meta)).encode()
assert len(js) <= hl
js = js + b' ' * (hl - len(js))
data = struct.pack('<I', hl) + js + b''.join(blobs)
if OUT.endswith('.json'):
    import base64
    with open(OUT, 'w') as f:
        json.dump({'format': 'xict-people-1', 'b64': base64.b64encode(data).decode()}, f)
else:
    with open(OUT, 'wb') as f:
        f.write(data)
print('wrote', OUT, base + sum(len(b) for b in blobs), 'bytes;', [(e['name'], e['n'], e.get('tris')) for e in meta])
