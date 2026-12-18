"""Folded props for the First Flame world: homes, trees, lanterns and bridge pieces."""
import math

import numpy as np

from fold import X, Y, Z, TAU, unit, mix
from fold import vec as v

CORE = 'e9e1fb'
TRIM = '2c2350'
WARM = [(1, .72, .36, 1), (1, .8, .48, 1), (1, .66, .3, 1), (1, .86, .58, 1)]
EMBER = (1, .62, .26, 1)


# ---------------------------------------------------------------- small pieces
def obox(m, c, right, up, size, color, shades=(1.0, .86, .74, .5)):
    """Card block along arbitrary axes. size = (along right, along up, along right x up)."""
    c = np.asarray(c, dtype=float)
    right, up = unit(np.asarray(right, dtype=float)), unit(np.asarray(up, dtype=float))
    out = np.cross(right, up)
    a, b, d = right * size[0] * .5, up * size[1] * .5, out * size[2] * .5
    p = lambda i, j, k: c + a * i + b * j + d * k
    m.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), color, up, shades[0])
    m.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), color, -up, shades[3])
    for i in (-1, 1):
        m.quad(p(i, -1, -1), p(i, -1, 1), p(i, 1, 1), p(i, 1, -1), color, right * i, shades[1])
        m.quad(p(-1, -1, i), p(1, -1, i), p(1, 1, i), p(-1, 1, i), color, out * i, shades[2])


def pane(m, rng, lights, p, n, w, h, kind='square', group=0, tint=None):
    normal = m.direction(n)
    up = m.direction(Y)
    right = unit(np.cross(up, normal))
    up = np.cross(normal, right)
    lights.append(dict(kind=kind, pos=m.world(p), normal=normal, right=right, up=up, w=w, h=h,
                       tint=tint or rng.choice(WARM), group=group))


def lamp_head(m, rng, lights, c, size, group, tint=None):
    """Small caged lantern. The glowing heart is drawn by the world script."""
    c = np.asarray(c, dtype=float)
    s = size
    m.box(c - Y * s * .78, (s * 1.5, s * .16, s * 1.5), '342a5e')
    for i in (-1, 1):
        for k in (-1, 1):
            m.box(c + v(i * s * .62, 0, k * s * .62), (s * .12, s * 1.5, s * .12), '342a5e')
    top = c + Y * s * .74
    ring = [top + v(i * s * .92, 0, k * s * .92) for i, k in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        m.tri(ring[i - 1], ring[i], top + Y * s * .8, '463a78', ring[i] + ring[i - 1] - 2 * top + Y, .8 + .08 * i)
        m.tri(ring[i - 1], ring[i], top, '2a2150', -Y, .5)
    lights.append(dict(kind='lamp', pos=m.world(c), size=s * 1.05, tint=tint or rng.choice(WARM), group=group))


def window(m, rng, lights, c, n, w, h, kind='square', group=0, shutters=True, tint=None, frame=CORE):
    """Framed window on a wall whose outward normal is n (local, axis aligned)."""
    c = np.asarray(c, dtype=float)
    n = np.asarray(n, dtype=float)
    right = np.cross(Y, n)
    t = .1
    for sx in (-1, 1):
        obox(m, c + right * sx * (w * .5 + t * .5) + n * .05, right, Y, (t, h + 2 * t, .12), frame)
    obox(m, c + Y * (h * .5 + t * .5) + n * .05, right, Y, (w + 2 * t, t, .12), frame)
    obox(m, c - Y * (h * .5 + t * .7) + n * .1, right, Y, (w + 2 * t + .16, t * 1.3, .24), frame)
    if shutters:
        tone = rng.choice(['5a4f96', '4b5a9a', '6a4f8e', '3f6a8a'])
        for sx in (-1, 1):
            hinge = c + right * sx * (w * .5 + t + .26) + n * .05
            obox(m, hinge + right * sx * .04, right * math.cos(.25) + n * sx * math.sin(.25) * sx, Y, (.46, h + .1, .05), tone)
    pane(m, rng, lights, c + n * .012, n, w, h, kind, group, tint)


def post(m, base, height, tone, cap=None, thick=.3):
    x, y, z = base
    m.box((x, y + height * .5, z), (thick, height, thick), tone, shades=(1, .86, .74, .5), edge=mix(tone, CORE, .3))
    if cap:
        m.box((x, y + height + .05, z), (thick + .16, .1, thick + .16), cap)


def bunting(m, rng, a, b, sag, tones):
    n = int(np.linalg.norm(b - a) / .85)
    pts = [a + (b - a) * (i / n) - Y * sag * math.sin(math.pi * i / n) for i in range(n + 1)]
    m.path(pts, [.035] * len(pts), 'cdbfe8', 4, Z)
    along = unit(b - a)
    for i in range(n):
        p, q = pts[i], pts[i + 1]
        mid = (p + q) * .5
        tip = mid - Y * rng.uniform(.5, .72) + along * rng.uniform(-.06, .06)
        old = m.sway
        top = m.world(mid)[1]
        m.sway = lambda w, top=top: min(1.0, max(0.0, (top - w[1]) / .6)) * .8
        m.tri(p + along * .06 - Y * .03, q - along * .06 - Y * .03, tip, tones[i % len(tones)], Z, rng.uniform(.85, 1.08))
        m.sway = old


def fence(m, rng, a, b, height):
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    length = np.linalg.norm(b - a)
    if length < .3:
        return
    along = (b - a) / length
    face = np.cross(Y, along)
    n = max(2, int(length / .44))
    for level in (.32, .74):
        m.quad(a + Y * height * level, b + Y * height * level, b + Y * (height * level + .08), a + Y * (height * level + .08),
               'a59bd2', face, .8)
    for i in range(n + 1):
        if rng.random() < .08:
            continue
        p = a + along * length * i / n + face * .03
        lean = along * rng.uniform(-.05, .05)
        h = height * rng.uniform(.88, 1.06)
        w = .11
        tone = rng.choice(['c3b9e6', 'b3a9da', 'd1c8ee', 'a79ed2'])
        m.quad(p - along * w, p + along * w, p + along * w + Y * h + lean, p - along * w + Y * h + lean, tone, face,
               rng.uniform(.86, 1.05))
        m.tri(p - along * w + Y * h + lean, p + along * w + Y * h + lean, p + Y * (h + .14) + lean, tone, face, 1.05)


def tuft(m, rng, p, h, tones):
    old = m.sway
    base = m.world(p)[1]
    m.sway = lambda w: min(1.0, max(0.0, (w[1] - base) / max(h, .05))) * .7
    for j in range(4):
        tip = p + v(rng.uniform(-.65, .65), rng.uniform(.5, 1.1), rng.uniform(-.45, .45)) * h
        m.plume(p, tip, h * .24, rng.choice(tones), split=False)
    m.sway = old


def curl(m, rng, base, tall, tone):
    """A quilled paper frond: a stem that rolls over into a spiral."""
    a = rng.uniform(0, TAU)
    side = v(math.cos(a), 0, math.sin(a))
    across = v(-math.sin(a), 0, math.cos(a)) * tall * rng.uniform(.05, .08)
    lean = rng.uniform(.05, .3)
    pts = []
    for i in range(5):
        t = i / 5
        pts.append(base + Y * tall * .8 * t + side * lean * tall * t * t)
    top = base + Y * tall * .8 + side * lean * tall
    r0 = tall * rng.uniform(.17, .26)
    centre = top + side * r0
    turns = rng.uniform(1.1, 1.6) * TAU
    for i in range(11):
        t = i / 10
        r = r0 * (1 - .82 * t)
        pts.append(centre + (-side * math.cos(turns * t) + Y * math.sin(turns * t)) * r)
    old = m.sway
    floor = m.world(base)[1]
    m.sway = lambda w: min(1.0, max(0.0, (w[1] - floor) / max(tall, .05))) * .9
    for i in range(len(pts) - 1):
        w0 = 1 - .55 * i / len(pts)
        w1 = 1 - .55 * (i + 1) / len(pts)
        p, q = pts[i], pts[i + 1]
        n = np.cross(q - p, across)
        m.quad(p - across * w0, p + across * w0, q + across * w1, q - across * w1, tone, n,
               .78 + .34 * i / len(pts) + rng.uniform(-.04, .04))
    m.sway = old


def strip(m, rng, top, length, width, tone, facing, twist=.6, stiff=False):
    """A torn strip of paper hanging from top."""
    n = max(4, int(length / .75))
    facing = unit(np.asarray(facing, dtype=float))
    across0 = np.cross(Y, facing)
    turn = rng.uniform(-twist, twist)
    drift = v(rng.uniform(-.2, .2), 0, rng.uniform(-.2, .2))
    old = m.sway
    start = m.world(top)[1]
    amount = .45 if stiff else 1.0
    m.sway = lambda w: min(1.0, max(0.0, (start - w[1]) / max(length, .1))) ** 1.4 * amount
    last = None
    for i in range(n + 1):
        t = i / n
        ang = turn * t
        across = (across0 * math.cos(ang) + facing * math.sin(ang)) * width * .5 * (1 - .25 * t) * rng.uniform(.9, 1.06)
        mid = top - Y * length * t + drift * t * t
        row = (mid - across, mid + across)
        if last:
            m.quad(last[0], last[1], row[1], row[0], tone, facing, rng.uniform(.8, 1.08))
        last = row
    tip = top - Y * (length + rng.uniform(.15, .5)) + drift + across0 * rng.uniform(-.2, .2) * width
    m.tri(last[0], last[1], tip, tone, facing, .9)
    m.sway = old


def fruit(m, kind, scale=1.0):
    """Folded fruit hanging below the local origin."""
    s = scale
    m.path([v(0, 0, 0), v(0, -.13 * s, 0)], [.02 * s, .02 * s], '5a4670', 4)
    if kind == 'pear':
        ys = [-.1, -.2, -.31, -.43, -.54, -.62, -.67]
        rs = [.03, .09, .13, .2, .235, .17, .04]
        m.path([v(0, y * s, 0) for y in ys], [r * s for r in rs], ['c6c96a', 'd0d172', 'd9d77a', 'e2df86', 'cfd070', 'b9bd60'], 6)
        m.plume(v(0, -.05 * s, 0), v(.2 * s, .06 * s, .05 * s), .09 * s, '4a9a8c', Y, split=False)
    else:
        ys = [-.1, -.17, -.3, -.42, -.5, -.54]
        rs = [.03, .13, .2, .19, .12, .02]
        m.path([v(0, y * s, 0) for y in ys], [r * s for r in rs], ['7f6acb', '8f79d8', '9b86e2', '8773d2', '6f5cb8'], 6)
        m.plume(v(0, -.05 * s, 0), v(-.18 * s, .05 * s, .06 * s), .08 * s, '4a9a8c', Y, split=False)


# ---------------------------------------------------------------- village pieces
def street_lamp(m, rng, lights, base, height, group):
    x, y, z = base
    s = -1 if x > 0 else 1
    m.path([v(x, y, z), v(x, y + height * .7, z), v(x + s * .1, y + height, z), v(x + s * .62, y + height + .22, z),
            v(x + s * 1.0, y + height + .05, z)], [.11, .085, .07, .055, .04], '342a5e', 5, Z)
    m.box((x, y + .12, z), (.42, .24, .42), '4a3f7c')
    m.path([v(x + s * 1.0, y + height + .05, z), v(x + s * 1.0, y + height - .22, z)], [.02, .02], 'cdbfe8', 4, Z)
    lamp_head(m, rng, lights, v(x + s * 1.0, y + height - .62, z), .3, group)


def gate_post(m, rng, lights, base, height, group):
    x, y, z = base
    m.box((x, y + height * .5, z), (.8, height, .8), '3f3270', shades=(1, .88, .74, .5), edge=mix('3f3270', CORE, .35))
    m.box((x, y + .25, z), (1.1, .5, 1.1), '4a3f7c')
    m.box((x, y + height + .08, z), (1.05, .16, 1.05), 'cfc4e6')
    lamp_head(m, rng, lights, v(x, y + height + .62, z), .42, group)


def well(m, rng):
    m.path([v(0, 0, 0), v(0, .5, 0), v(0, 1.0, 0)], [1.0, 1.02, .98], ['5a548f', '6a63a0'], 9, X, cap=False)
    m.path([v(0, .94, 0), v(0, 1.02, 0)], [1.08, 1.08], CORE, 9, X)
    m.path([v(0, .5, 0), v(0, .96, 0)], [.8, .8], '1a1640', 9, X)
    for s in (-1, 1):
        m.box((s * .82, 1.8, 0), (.14, 1.7, .14), '3f3270')
    for s in (-1, 1):
        m.quad(v(-1.15, 3.1, 0), v(1.15, 3.1, 0), v(1.15, 2.5, s * .85), v(-1.15, 2.5, s * .85), '4b3f7a', v(0, .7, s), 1 if s > 0 else .8)
        m.quad(v(-1.15, 2.5, s * .85), v(1.15, 2.5, s * .85), v(1.15, 2.42, s * .85), v(-1.15, 2.42, s * .85), CORE, Z * s, .9)
    m.path([v(0, 2.9, 0), v(0, 1.75, 0)], [.02, .02], 'cdbfe8', 4, X)
    m.path([v(0, 1.75, 0), v(0, 1.4, 0)], [.2, .16], ['8a80c0'], 6, X)


def cart(m, rng):
    m.box((0, .8, 0), (1.4, .16, 2.3), '6b5a8c', edge=mix('6b5a8c', CORE, .5))
    for s in (-1, 1):
        m.box((s * .68, 1.08, 0), (.08, .46, 2.3), '7a6896')
        m.path([v(s * .82, .55, .25), v(s * .98, .55, .25)], [.55, .55], ['3f3270'], 8, Y)
        m.path([v(s * .5, .86, -1.1), v(s * .56, .62, -2.3)], [.05, .04], '4a3f7c', 4, X)
    m.box((0, 1.08, 1.13), (1.4, .46, .08), '7a6896')
    for i in range(3):
        m.box((rng.uniform(-.3, .3), 1.05 + i * .02, rng.uniform(-.6, .6)), (.5, .34, .5), rng.choice(['8a80c0', '9d93cf', '7a70b2']))


def crates(m, rng):
    m.box((0, .36, 0), (.92, .72, .92), '7a6896', edge=mix('7a6896', CORE, .45))
    m.box((.08, .97, -.05), (.62, .5, .62), '8a78a6', edge=mix('8a78a6', CORE, .45))
    m.path([v(.72, 0, .5), v(.72, .7, .5)], [.3, .26], ['5f4f80'], 7, X)


def basket(m, rng, fruit_tone):
    m.path([v(0, 0, 0), v(0, .34, 0), v(0, .62, 0)], [.42, .56, .62], ['9a86c6', 'b3a0da'], 8, X, cap=False)
    m.path([v(0, .06, 0), v(0, .5, 0)], [.4, .56], ['3a2f66'], 8, X)
    for i in range(7):
        a = TAU * i / 7
        m.oval(v(math.cos(a) * .3, .58 + .05 * (i % 2), math.sin(a) * .3), (.16, .18, .16), fruit_tone, 6)
    m.oval(v(0, .68, 0), (.17, .2, .17), fruit_tone, 6)


def roof(m, rng, hw, hd, wall, rise, tone, over=.55, gable=.5, rows=4, thick=.18):
    """Two folded slopes with a pale cut edge and rows of scalloped paper shingles."""
    slope = rise / hw
    ridge_f = wall + rise + rng.uniform(-.12, .12)
    ridge_b = wall + rise + rng.uniform(-.12, .12)
    zf, zb = hd + gable, -hd - gable

    def ridge(z):
        t = (z - zb) / (zf - zb)
        return ridge_b + (ridge_f - ridge_b) * t

    for sx in (-1, 1):
        n = unit(v(sx * rise, hw, 0))
        ex, ey = sx * (hw + over), wall - over * slope

        def point(s, z, lift=0.0, sx=sx, n=n, ex=ex, ey=ey):
            return v(0, ridge(z), z) + (v(ex, ey, z) - v(0, ridge(z), z)) * s + n * lift

        r0, r1, e0, e1 = point(0, zb), point(0, zf), point(1, zb), point(1, zf)
        up = n * thick
        m.quad(r0 + up, r1 + up, e1 + up, e0 + up, tone, n, .9)
        m.quad(r0, r1, e1, e0, mix(tone, '120c24', .4), -n, .6)
        m.quad(e0, e1, e1 + up, e0 + up, CORE, v(sx, -.3, 0), .92)
        for (r, e, dz) in ((r0, e0, -1), (r1, e1, 1)):
            m.quad(r, e, e + up, r + up, CORE, Z * dz, .85)
        segs = max(3, round((zf - zb) / .82))
        for j in range(rows):
            s0, s1 = j / rows - .02, (j + 1) / rows + .05
            lift0, lift1 = thick + .025, thick + .085
            for k in range(segs):
                z0 = zb + (zf - zb) * k / segs
                z1 = zb + (zf - zb) * (k + 1) / segs
                shade = rng.uniform(.8, 1.12)
                col = tone if (j + k) % 2 else mix(tone, '8a7fc8', .16)
                t0, t1 = point(max(s0, 0), z0, lift0), point(max(s0, 0), z1, lift0)
                b0, b1 = point(s1, z0, lift1), point(s1, z1, lift1)
                tip = point(s1 + .06, (z0 + z1) * .5, lift1 + .01)
                m.quad(t0, t1, b1, b0, col, n, shade)
                m.tri(b0, b1, tip, col, n, shade)
                for p, q in ((b0, tip), (tip, b1)):
                    m.quad(p, q, q - n * .05, p - n * .05, mix(col, CORE, .62), v(sx, -.4, 0), .95)
    m.box((0, (ridge_f + ridge_b) * .5 + thick * .9, 0), (.5, .16, zf - zb + .1), mix(tone, CORE, .25))
    return ridge_f, ridge_b


def chimney(m, rng, base, height, crook=.35, tone='5d5390'):
    b = np.asarray(base, dtype=float)
    pts = [b, b + v(crook * .5, height * .42, .04), b + v(-crook * .35, height * .78, -.05), b + v(crook * .25, height, .03)]
    m.path(pts, [(.52, .52), (.48, .48), (.44, .44), (.44, .44)], [tone, mix(tone, CORE, .12), tone], 4, X)
    top = pts[-1]
    m.box(top + Y * .08, (.96, .18, .96), CORE)
    m.box(top + Y * .32, (.56, .32, .56), mix(tone, '120c24', .35))
    return top + Y * .5


def hearth_glow(m, rng, lights, top, group=0):
    """A relit hearth shows in the mouth of its chimney, above the trees."""
    lights.append(dict(kind='lamp', pos=m.world(np.asarray(top, dtype=float) - Y * .03), size=.4,
                       tint=rng.choice(WARM), group=group))


def door(m, rng, x, z, width, height, tone, frame=CORE):
    hw = width * .5
    pts = [v(x - hw, .4, z), v(x + hw, .4, z), v(x + hw, .4 + height * .8, z), v(x + hw * .5, .4 + height, z),
           v(x - hw * .5, .4 + height, z), v(x - hw, .4 + height * .8, z)]
    centre = v(x, .4 + height * .5, z + .02)
    for i in range(6):
        m.tri(pts[i - 1], pts[i], centre, tone, Z, .86 + .05 * (i % 3))
    for a, b in ((pts[1], pts[2]), (pts[2], pts[3]), (pts[3], pts[4]), (pts[4], pts[5]), (pts[5], pts[0])):
        d = unit(b - a)
        side = np.cross(d, Z)
        if side.dot(((a + b) * .5 - centre)) < 0:
            side = -side
        obox(m, (a + b) * .5 + side * .07 + Z * .03, d, side, (np.linalg.norm(b - a) + .14, .14, .14), frame)
    m.box((x + hw * .55, .4 + height * .45, z + .06), (.12, .12, .1), 'f1d98a')
    m.box((x, .2, z + .5), (width + .6, .22, .9), '5a548f', edge=mix('5a548f', CORE, .5))


def cottage(m, rng, lights, w, d, wall, rise, wall_tone, roof_tone, with_chimney=True, stories=1, reflect=False):
    U = rng.uniform
    hw, hd = w * .5, d * .5
    m.box((0, .2, 0), (w + .34, .44, d + .34), mix(wall_tone, '3a3360', .72), shades=(1, .85, .72, .5))
    for sx in (-1, 1):
        m.quad(v(sx * hw, .4, -hd), v(sx * hw, .4, hd), v(sx * hw, wall, hd), v(sx * hw, wall, -hd), wall_tone, X * sx, .86)
    for sz in (-1, 1):
        m.quad(v(-hw, .4, sz * hd), v(hw, .4, sz * hd), v(hw, wall, sz * hd), v(-hw, wall, sz * hd), wall_tone, Z * sz,
               1.0 if sz > 0 else .8)
        gable = mix(wall_tone, roof_tone, .2)
        m.tri(v(-hw, wall, sz * hd), v(hw, wall, sz * hd), v(0, wall + rise, sz * hd), gable, Z * sz, .95 if sz > 0 else .78)
    # Timber frame.
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box((sx * (hw + .02), wall * .5 + .2, sz * (hd + .02)), (.24, wall - .4, .24), TRIM)
        m.box((sx * (hw + .05), wall - .1, 0), (.14, .26, d + .3), TRIM)
        m.box((0, wall - .1, sx * (hd + .05)), (w + .3, .26, .14), TRIM)
        if stories == 2:
            m.box((sx * (hw + .05), wall * .5, 0), (.12, .2, d + .3), TRIM)
            m.box((0, wall * .5, sx * (hd + .05)), (w + .3, .2, .12), TRIM)
    ridge_f, ridge_b = roof(m, rng, hw, hd, wall, rise, roof_tone)
    if with_chimney:
        sx = rng.choice((-1, 1))
        zc = U(-.4, .4) * hd
        top = chimney(m, rng, v(sx * hw * .46, wall + rise * .45, zc), U(2.2, 3.0), U(.2, .4) * rng.choice((-1, 1)))
        hearth_glow(m, rng, lights, top)
    door_x = U(-.25, .25) * hw
    door(m, rng, door_x, hd + .04, 1.5, 2.55, rng.choice(['3b2f5e', '4a3a78', '2f3a66']))
    rows = [wall * .55] if stories == 1 else [wall * .29 + .2, wall * .76]
    group = 1 if reflect else 0
    for y in rows:
        for x in (-hw * .62, hw * .62):
            if abs(x - door_x) < 1.55 and y < 3.0:
                continue
            window(m, rng, lights, v(x, y, hd), Z, .95, 1.05, group=group)
        for sx in (-1, 1):
            for z in ((-hd * .45, hd * .45) if d > 5.9 else (0.0,)):
                if rng.random() < .22:
                    continue
                window(m, rng, lights, v(sx * hw, y, z), X * sx, .9, 1.0, shutters=rng.random() < .6)
        for x in (-hw * .5, hw * .5):
            if rng.random() < .3:
                continue
            window(m, rng, lights, v(x, y, -hd), -Z, .9, 1.0, shutters=False)
    for sz in (-1, 1):
        window(m, rng, lights, v(0, wall + rise * .36, sz * hd), Z * sz, .8, 1.0, kind='arch', shutters=False)


def home(m, rng, lights):
    """Red Scarf's cottage. Front faces local +Z."""
    U = rng.uniform
    w, d, wall, rise = 8.4, 7.4, 4.3, 5.3
    hw, hd = w * .5, d * .5
    wall_tone, roof_tone = 'e4d8ef', '584a92'
    m.box((0, .22, 0), (w + .4, .48, d + .4), '6a63a0', shades=(1, .85, .72, .5), edge=mix('6a63a0', CORE, .4))
    for sx in (-1, 1):
        m.quad(v(sx * hw, .4, -hd), v(sx * hw, .4, hd), v(sx * hw, wall, hd), v(sx * hw, wall, -hd), wall_tone, X * sx, .86)
    for sz in (-1, 1):
        m.quad(v(-hw, .4, sz * hd), v(hw, .4, sz * hd), v(hw, wall, sz * hd), v(-hw, wall, sz * hd), wall_tone, Z * sz,
               1.0 if sz > 0 else .8)
        m.tri(v(-hw, wall, sz * hd), v(hw, wall, sz * hd), v(0, wall + rise, sz * hd), mix(wall_tone, roof_tone, .12), Z * sz,
              .97 if sz > 0 else .78)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box((sx * (hw + .02), wall * .5 + .2, sz * (hd + .02)), (.3, wall - .4, .3), TRIM)
        m.box((sx * (hw + .05), wall - .1, 0), (.16, .3, d + .34), TRIM)
        m.box((0, wall - .1, sx * (hd + .05)), (w + .34, .3, .16), TRIM)
        # Diagonal braces give the front its own face.
        a, b = v(sx * hw * .98, wall - .3, hd + .04), v(sx * hw * .5, .7, hd + .04)
        obox(m, (a + b) * .5, unit(b - a), Z, (np.linalg.norm(b - a), .08, .16), TRIM)
    ridge_f, ridge_b = roof(m, rng, hw, hd, wall, rise, roof_tone, over=.7, gable=.62, rows=5, thick=.22)
    # The crooked chimney.
    top = chimney(m, rng, v(-hw * .5, wall + rise * .46, -hd * .1), 4.3, .78, '6a5fa6')
    hearth_glow(m, rng, lights, top, group=9)
    m.path([top - Y * .1, top + v(.12, .32, 0)], [.2, .15], ['3a3066'], 5, X)
    # Door with a small lantern beside it.
    door(m, rng, 0.0, hd + .04, 1.9, 3.1, 'f0c96a', frame=CORE)
    for i in range(3):
        y = .95 + i * .8
        m.box((0, y, hd + .07), (1.5, .06, .05), 'd9ad4e')
    m.path([v(1.75, 3.2, hd + .05), v(1.75, 3.3, hd + .6)], [.04, .03], TRIM, 4, X)
    lamp_head(m, rng, lights, v(1.75, 2.82, hd + .6), .26, 9, tint=(1, .84, .5, 1))
    # Flanking windows and the one little round window in the gable.
    for sx in (-1, 1):
        window(m, rng, lights, v(sx * 2.75, 2.35, hd), Z, 1.15, 1.3, group=9, tint=(1, .8, .46, 1))
        window(m, rng, lights, v(sx * hw, 2.3, 0), X * sx, 1.05, 1.2, group=9)
    window(m, rng, lights, v(0, 2.3, -hd), -Z, 1.05, 1.2, group=9, shutters=False)
    c = v(0, wall + rise * .37, hd)
    radius = 1.0
    for i in range(16):
        a0, a1 = TAU * i / 16, TAU * (i + 1) / 16
        p = c + v(math.cos((a0 + a1) * .5), math.sin((a0 + a1) * .5), 0) * (radius + .09) + Z * .08
        tangent = v(-math.sin((a0 + a1) * .5), math.cos((a0 + a1) * .5), 0)
        obox(m, p, tangent, np.cross(Z, tangent), (TAU * (radius + .12) / 16 + .03, .2, .2), CORE)
    pane(m, rng, lights, c + Z * .014, Z, radius * 2, radius * 2, 'round', 9, (1, .86, .55, 1))
    # Mailbox, mat and flower pots.
    m.box((-2.9, .55, hd + 1.3), (.1, 1.1, .1), TRIM)
    m.box((-2.9, 1.22, hd + 1.3), (.46, .34, .62), 'b7aede', edge=CORE)
    m.box((-2.62, 1.36, hd + 1.42), (.04, .26, .16), 'f0c96a')
    m.box((0, .44, hd + 1.15), (1.6, .05, .8), 'c9bfe6', edge=CORE)
    for sx in (-1, 1):
        m.path([v(sx * 1.55, .4, hd + .7), v(sx * 1.55, .78, hd + .7)], [.24, .3], ['8a80c0'], 6, X)
        tuft(m, rng, v(sx * 1.55, .76, hd + .7), .55, ['4c8291', '5fb0a4', '3f6f86'])
    # Wind vane at the front of the ridge.
    foot = v(0, ridge_f + .26, hd + .3)
    m.path([foot, foot + Y * 1.75], [.05, .035], TRIM, 5, X)
    m.box(foot + Y * .12, (.3, .2, .3), CORE)
    for ax in (X, Z):
        obox(m, foot + Y * .95, ax, Y, (.9, .05, .05), TRIM)
    m.part('Vane', foot + Y * 1.78)
    hub = foot + Y * 1.78
    m.quad(hub + v(-.95, -.035, 0), hub + v(.75, -.035, 0), hub + v(.75, .035, 0), hub + v(-.95, .035, 0), TRIM, Z)
    m.tri(hub + v(.72, -.2, 0), hub + v(1.2, 0, 0), hub + v(.72, .2, 0), CORE, Z)
    m.tri(hub + v(-.95, 0, 0), hub + v(-1.3, .26, 0), hub + v(-1.3, -.26, 0), CORE, Z)
    # A little paper chicken rides the arrow.
    body = [(-.34, .05), (-.2, .36), (.08, .44), (.3, .34), (.38, .58), (.5, .74), (.6, .6), (.56, .42), (.42, .2), (.2, .05)]
    centre = hub + v(.1, .27, 0)
    pts = [hub + v(x, y, 0) for x, y in body]
    for i in range(len(pts)):
        m.tri(pts[i - 1], pts[i], centre, 'f3e6c8', Z, .95)
    m.tri(hub + v(-.3, .12, 0), hub + v(-.62, .5, 0), hub + v(-.18, .36, 0), 'f3e6c8', Z)
    m.into('Root')


# ---------------------------------------------------------------- orchard pieces
def leaf_blob(m, rng, c, size, tones, fringe=4):
    tone = rng.choice(tones)
    m.oval(c, size, tone, 7)
    for j in range(fringe):
        a = rng.uniform(0, TAU)
        out = v(math.cos(a), rng.uniform(-.5, .15), math.sin(a))
        root = c + v(out[0] * size[0] * .7, out[1] * size[1] * .5, out[2] * size[2] * .7)
        tipp = root + unit(out) * rng.uniform(.6, 1.0)
        m.plume(root, tipp, rng.uniform(.4, .6), rng.choice(tones), Y, curl=rng.uniform(-.2, .2), split=False)


def orchard_tree(m, rng, base, height, tones, bough, swing, kind='pear', lantern=None, simple=False):
    U = rng.uniform
    m.into('Root')
    near = abs(base[0]) < 13
    top = base + v(U(-.4, .4), height * .56, U(-.4, .4))
    mid = base + (top - base) * .5 + v(U(-.25, .25), 0, U(-.25, .25))
    m.path([base - Y * .4, mid, top], [(.44, .38), (.3, .27), (.2, .2)], ['3a2a52', '46335e'], 6, X)
    count = 3 if simple else 5
    for i in range(count):
        a = TAU * i / count + U(-.4, .4)
        r = 0 if i == 0 else U(1.0, 2.0)
        size = (U(1.5, 2.2), U(1.0, 1.4), U(1.5, 2.2))
        c = top + v(math.cos(a) * r, U(.5, 1.3) + (1.0 if i == 0 else 0), math.sin(a) * r)
        if near:
            c[1] = max(c[1], 3.5 + size[1])
        if not simple and i:
            m.path([top, c - Y * size[1] * .5], [.14, .07], '46335e', 5, X)
        leaf_blob(m, rng, c, size, tones, 0 if simple else 4)
    if simple:
        return bough
    inward = -1 if base[0] > 0 else 1
    for k in range(swing):
        name = 'Bough%d' % bough
        m.part(name, top)
        tip = top + v(inward * U(2.3, 3.5), U(.5, 1.1), (k - .5) * U(2.2, 3.4))
        bend = (top + tip) * .5 + Y * U(.2, .5)
        m.path([top, bend, tip], [.15, .1, .05], '46335e', 5, X)
        c = tip + Y * U(.5, .8)
        c[1] = max(c[1], 4.45)
        leaf_blob(m, rng, c, (U(1.1, 1.5), U(.8, 1.0), U(1.1, 1.5)), tones, 3)
        for j in range(3):
            t = .45 + .22 * j
            hang = top + (tip - top) * t + Y * (.38 * math.sin(math.pi * t) - .06)
            hang[1] = max(hang[1], 3.5)
            m.part('Fruit%d_%d' % (bough, j), hang, name)
            with m.at(hang):
                fruit(m, kind, U(.95, 1.25))
        bough += 1
        m.into('Root')
    if lantern is not None:
        hang = v(lantern[0], 4.3, lantern[2])
        bend = (top + hang) * .5 + Y * .75
        m.path([top, top + (bend - top) * .5 + Y * .3, bend, hang + (bend - hang) * .35 + Y * .12, hang],
               [.17, .14, .11, .08, .06], '46335e', 5, X)
        for t in (.3, .55, .8):
            p = top + (hang - top) * t + Y * (.75 * math.sin(math.pi * t) + .5)
            leaf_blob(m, rng, v(p[0], max(p[1], 4.9), p[2]), (U(.8, 1.1), U(.5, .7), U(.8, 1.1)), tones, 2)
    return bough


# ---------------------------------------------------------------- ascent pieces
def cairn_lamp(m, rng, lights, base):
    U = rng.uniform
    y = base[1] - .3
    for k in range(4):
        r = .62 - .1 * k
        ring = [(base[0] + r * U(.85, 1.1) * math.cos(TAU * j / 6 + k), base[2] + r * U(.85, 1.1) * math.sin(TAU * j / 6 + k))
                for j in range(6)]
        tone = rng.choice(['43305f', '4d3a6c', '3a2a55'])
        m.sheet(ring, y, y + U(.4, .52), tone, mix(tone, CORE, .4), rng=rng)
        y += .46
    lamp_head(m, rng, lights, v(base[0], y + .42, base[2]), .34, 0, tint=EMBER)


def arch(m, rng, z, y):
    """Two scorched slabs leaning into a pointed arch across the path."""
    U = rng.uniform
    steps = 12
    span, rise = 6.1, 9.6
    for s in (-1, 1):
        inner, outer = [], []
        for i in range(steps + 1):
            t = i / steps
            a = t * math.pi / 2
            jag = U(-.14, .14) if 0 < i < steps else 0
            inner.append(v(s * (span * math.cos(a) ** .85 + jag), y - 1.0 * (1 - t) + (rise + 1.0 * (1 - t)) * math.sin(a) ** .9, 0))
            thick = 2.7 - 1.5 * t
            outer.append(v(s * (span * math.cos(a * .96) ** .85 + thick), y - 2.2 * (1 - t) + (rise + 2.3 + 2.2 * (1 - t)) * math.sin(a) ** .96 + (.9 if i == steps else 0), 0))
        for i in range(steps):
            tone = mix(rng.choice(['3d2d5c', '352852', '43305f']), '0d0812', .25 + .5 * i / steps)
            for dz, face in ((.85, Z), (-.85, -Z)):
                m.quad(inner[i] + Z * (z + dz), outer[i] + Z * (z + dz), outer[i + 1] + Z * (z + dz), inner[i + 1] + Z * (z + dz),
                       tone, face, U(.82, 1.08))
            m.quad(inner[i] + Z * (z - .85), inner[i] + Z * (z + .85), inner[i + 1] + Z * (z + .85), inner[i + 1] + Z * (z - .85),
                   '120c18', -X * s + Y * -.2, U(.8, 1.1))
            m.quad(outer[i] + Z * (z - .85), outer[i] + Z * (z + .85), outer[i + 1] + Z * (z + .85), outer[i + 1] + Z * (z - .85),
                   tone, X * s + Y * .3, U(.7, .95))
        m.part('ArchGlow%s' % ('L' if s < 0 else 'R'), (s * 4, y + 6, z), glow=True)
        for i in range(steps):
            if rng.random() < .22:
                continue
            for dz in (.87, -.87):
                a, b = inner[i] + Z * (z + dz), inner[i + 1] + Z * (z + dz)
                out = unit(np.cross(b - a, Z)) * s
                m.quad(a, b, b + out * .09, a + out * .09, rng.choice(['ff8a2a', 'ffb648', 'ff6a1a', 'ffd27a']), Z * dz)
        m.into('Root')
        for i in range(6, steps):
            if rng.random() < .55:
                strip(m, rng, inner[i] + Z * (z + U(-.6, .6)) - Y * .1, U(.8, 2.6), U(.2, .4),
                      rng.choice(['241a2e', '32243c', '1b1322']), Z)


# ---------------------------------------------------------------- lanterns
def hearth_lantern(m, rng, c, hang_y):
    name = 'Hearth'
    m.part('Lantern' + name, (c[0], hang_y, c[2]))
    m.path([v(c[0], hang_y, c[2]), c + Y * .86], [.022, .022], 'cdbfe8', 4, X)
    m.path([c + Y * .92, c + Y * .8], [.07, .1], ['3a2f66'], 6, X)
    ring = [c + v(math.cos(TAU * (i + .5) / 6) * .6, .42, math.sin(TAU * (i + .5) / 6) * .6) for i in range(6)]
    apex = c + Y * .84
    for i in range(6):
        m.tri(ring[i - 1], ring[i], apex, '4b3f86', (ring[i] + ring[i - 1]) * .5 - c, .82 + .06 * (i % 3))
        m.tri(ring[i - 1], ring[i], c + Y * .44, '2a2150', -Y, .5)
        lip = (ring[i] - c) * .12 + Y * .07
        m.tri(ring[i - 1], ring[i], (ring[i] + ring[i - 1]) * .5 + lip, CORE, Y)
    base = [c + v(math.cos(TAU * (i + .5) / 6) * .5, -.46, math.sin(TAU * (i + .5) / 6) * .5) for i in range(6)]
    for i in range(6):
        m.tri(base[i - 1], base[i], c - Y * .46, '3a2f66', Y, .9)
        m.tri(base[i - 1], base[i], c - Y * .62, '2a2150', -Y, .6)
        p, q = base[i] * .86 + c * .14, ring[i] * .74 + c * .26
        m.path([p, q], [.035, .035], '2a2150', 4, X)
    strip(m, rng, c - Y * .6, .55, .12, 'cdbfe8', Z, twist=.2)
    m.part('Glow' + name, c, 'Lantern' + name, mat='Lamp')
    for i in range(6):
        a0, a1 = TAU * (i + .5) / 6, TAU * (i + 1.5) / 6
        lo0, lo1 = c + v(math.cos(a0) * .36, -.44, math.sin(a0) * .36), c + v(math.cos(a1) * .36, -.44, math.sin(a1) * .36)
        mid = c + v(math.cos((a0 + a1) * .5) * .42, 0, math.sin((a0 + a1) * .5) * .42)
        hi0, hi1 = c + v(math.cos(a0) * .4, .42, math.sin(a0) * .4), c + v(math.cos(a1) * .4, .42, math.sin(a1) * .4)
        out = mid - c
        m.tri(lo0, lo1, mid, 'f3e6c8', out, .96)
        m.tri(hi0, hi1, mid, 'f3e6c8', out, 1.0)
        m.tri(lo0, hi0, mid, 'f3e6c8', out, .9)
        m.tri(lo1, hi1, mid, 'f3e6c8', out, .93)
    m.into('Root')


def fruit_lantern(m, rng, c, name, hang_y):
    pear = name == 'Pear'
    crown = .66 if pear else .5
    m.part('Lantern' + name, (c[0], hang_y, c[2]))
    m.path([v(c[0], hang_y, c[2]), c + Y * (crown + .1)], [.022, .022], 'cdbfe8', 4, X)
    m.path([c + Y * (crown + .12), c + Y * (crown - .04)], [.05, .11], ['3a2f66'], 6, X)
    for s in (-1, 1):
        m.plume(c + Y * crown, c + v(s * .5, crown + .2, .1 * s), .26, '4a9a8c' if pear else '5a8cb0', Y, curl=.2 * s, split=False)
    foot = -.56 if pear else -.52
    m.path([c + Y * (foot + .03), c + Y * (foot - .1)], [.09, .03], ['3a2f66'], 6, X)
    strip(m, rng, c + Y * (foot - .08), .5, .1, 'cdbfe8', Z, twist=.2)
    m.part('Glow' + name, c, 'Lantern' + name, mat='Lamp')
    if pear:
        ys = [.64, .52, .32, .06, -.2, -.42, -.55]
        rs = [.08, .15, .21, .34, .43, .36, .1]
        tone = 'eef0c4'
    else:
        ys = [.5, .38, .12, -.14, -.36, -.52]
        rs = [.1, .31, .45, .43, .27, .05]
        tone = 'ddd0f6'
    m.path([c + Y * y for y in ys], rs, [mix(tone, '8a80c0', .08 * (i % 2)) for i in range(len(ys) - 1)], 8, X, cap=False)
    m.into('Root')
