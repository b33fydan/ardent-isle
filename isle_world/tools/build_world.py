"""Fold the First Flame world.

    python3 isle_world/tools/build_world.py
    godot --headless --path . --import

Writes the scenery GLBs to isle_world/art/ and the reusable scene to
isle_world/FirstFlameWorld.tscn. Everything is original to this project.
Metres, +Y up, the journey travels toward -Z.
"""
import math
import random

import numpy as np

import fold
from fold import Fold, Scene, WORLD, X, Y, Z, TAU, unit, mix, srgb, yaw_matrix
from fold import vec as v
import props

rng = random.Random(1218)
U = rng.uniform

MARKERS = [('Spawn', (0, 0, 0)), ('Hearth', (2, 1.4, -10)), ('Orchard', (0, 0, -32)),
           ('Pear', (-4, 1.4, -46)), ('Plum', (4, 1.4, -58)), ('Bridge', (0, 0, -76)),
           ('Wave', (0, 0, -88)), ('Pass', (0, 0, -105)), ('Ascent', (0, 0, -120)),
           ('Summit', (0, 12, -180)), ('Vista', (0, 15, -185))]
SOUTH, NORTH = 6.0, -190.0
# Boundary half width along the route as (z, half width) knots.
EDGE = [(SOUTH, 9.0), (-68.0, 9.0), (-78.0, 5.0), (-114.0, 5.0), (-118.0, 5.25), (NORTH, 5.25)]
RAVINE = (-79.0, -113.0)


def floor_y(z):
    if z >= -120:
        return 0.0
    return (-z - 120) / 5 if z >= -180 else 12.0


def half_width(z):
    for (z0, w0), (z1, w1) in zip(EDGE, EDGE[1:]):
        if z0 >= z >= z1:
            return w0 + (w1 - w0) * (z0 - z) / (z0 - z1)
    return EDGE[-1][1]


def noise(x, z, seed=0.0):
    return (math.sin(x * .31 + seed) * math.cos(z * .23 - seed * 1.7) +
            .5 * math.sin(x * .83 + z * .57 + seed * 2.3) + .25 * math.cos(x * 1.9 - z * 1.3))


def land(x, z):
    """Visual ground height away from the walkable route (village and orchard side)."""
    a = abs(x)
    rise = 6.5 * smooth(9.6, 34, a) + 9 * smooth(34, 80, a)
    bumps = (.55 * noise(x, z, 1.3) + .3 * noise(x * 2.1, z * 2.1, 4.0)) * smooth(9.6, 15, a)
    return rise + bumps


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- ground
PAL_VILLAGE = ['3d3769', '443e73', '383263', '4a4379']
PAL_ORCHARD = ['2a4259', '2f4b63', '26394f', '335470']
PAL_ROCK = ['2c2148', '352852', '3d2d5c', '2a1f45']
CORE = 'e9e1fb'


def ground_colour(x, z):
    if z > -27:
        pal = PAL_VILLAGE
    elif z > -74:
        pal = PAL_ORCHARD
    else:
        pal = PAL_ROCK
    return rng.choice(pal)


def build_ground():
    m = Fold()
    step = 3.0
    xs = np.arange(-84, 84.01, step)
    zs = np.arange(24, RAVINE[0] - .01, -step)
    zs[-1] = RAVINE[0]
    grid = {}
    for i, x in enumerate(xs):
        for j, z in enumerate(zs):
            jx = 0 if i in (0, len(xs) - 1) else U(-.9, .9)
            jz = 0 if j in (0, len(zs) - 1) else U(-.9, .9)
            px, pz = x + jx, z + jz
            inside = abs(px) < half_width(min(pz, SOUTH)) + .8
            grid[i, j] = v(px, -.035 if inside else land(px, pz) - .035, pz)
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            a, b, c, d = grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]
            mid = (a + b + c + d) / 4
            col = ground_colour(mid[0], mid[2])
            if (i + j) % 2:
                m.tri(a, b, c, col, Y, U(.86, 1.08))
                m.tri(a, c, d, col, Y, U(.86, 1.08))
            else:
                m.tri(a, b, d, col, Y, U(.86, 1.08))
                m.tri(b, c, d, col, Y, U(.86, 1.08))
    # The isle ends behind the village. Stacked sheets step down into the cloud sea.
    for k in range(7):
        ring = []
        for i in range(29):
            x = -84 + i * 6
            ring.append((x, 24 - k * .2 + 3.2 * k + 1.5 * noise(x, k * 7.0, 2.0)))
        left = [v(x, land(x, 24) - .04 - k * 4.5, z) for x, z in ring]
        back = [v(x, land(x, 24) - .04 - k * 4.5, z + 3.4) for x, z in ring]
        low = [p - Y * 4.5 for p in back]
        m.ribbon(left, back, PAL_VILLAGE[k % 4], rng=rng)
        m.ribbon(back, low, mix(PAL_VILLAGE[k % 4], '1c1838', .5), rng=rng, up=Z)
        lip = [p - Y * .22 for p in back]
        m.ribbon(back, lip, mix(PAL_VILLAGE[1], CORE, .55), up=Z)

    # Village square: thick hexagonal card tiles with a pale cut edge.
    r = 1.32
    for row in range(-3, 17):
        for col in range(-4, 5):
            x = col * r * 1.76 + (r * .88 if row % 2 else 0)
            z = 5.2 - row * r * 1.52
            if abs(x) > 8.3 or z > 5.6:
                continue
            fade = smooth(-14, -24, z) + .35 * smooth(5.5, 8.3, abs(x))
            if rng.random() < fade:
                continue
            tone = rng.choice(['5a548f', '625b98', '514b85', '6a63a0', '57518c'])
            pts = [(x + r * U(.93, .99) * math.cos(TAU * k / 6 + .5236),
                    z + r * U(.93, .99) * math.sin(TAU * k / 6 + .5236)) for k in range(6)]
            m.sheet(pts, -.03, U(.004, .02), tone, mix(tone, CORE, .6), crown=U(0, .012), rng=rng)

    # The pale path: a torn ribbon that forks round the grass island and rejoins.
    def lane(points, width, tone='9c94c6'):
        left, right = [], []
        for i, (x, z) in enumerate(points):
            ax, az = points[min(i + 1, len(points) - 1)]
            bx, bz = points[max(i - 1, 0)]
            d = unit(v(ax - bx, 0, az - bz))
            side = v(-d[2], 0, d[0])
            w = width * U(.86, 1.1)
            y = floor_y(z) + .03
            left.append(v(x, y, z) - side * w)
            right.append(v(x, y, z) + side * w)
        m.ribbon(left, right, tone, thickness=.02, edge=mix(tone, CORE, .6), rng=rng)

    lane([(0, z) for z in np.arange(-19, -37.1, -1.5)], 1.7)
    for s in (-1, 1):
        fork = [(s * 4.6 * math.sin(math.pi * t) ** .8, -37 - t * 33) for t in np.linspace(0, 1, 26)]
        lane(fork, 1.25, '9c94c6' if s < 0 else '948cc0')
    lane([(0, z) for z in np.arange(-69.5, -78.6, -1.5)], 1.9)
    # Scraps of pale paper mark the edges of the route.
    for i in range(170):
        z = U(-76, 4)
        x = U(-1, 1) * (half_width(z) - .4)
        p = v(x, .022, z)
        w = U(.05, .2)
        m.tri(p, p + Z * w + X * w * .4, p + X * w * 1.7, rng.choice(['b7aede', '8f86c0', 'd8d0f2', '6f67a8']), Y)
    return m


# ---------------------------------------------------------------- steps of stacked card
def terraces(m, samples, inner, height, base, layers, tone, mapper, outer, lip=.2, char=None):
    """Stepped cut-card banks. inner(k,u) is the cut edge of step k, height(k,u) its top."""
    for k in range(layers):
        for i in range(len(samples) - 1):
            u0, u1 = samples[i], samples[i + 1]
            h0, h1 = height(k, u0), height(k, u1)
            l0 = height(k - 1, u0) if k else base(u0)
            l1 = height(k - 1, u1) if k else base(u1)
            far0 = inner(k + 1, u0) if k + 1 < layers else outer(u0)
            far1 = inner(k + 1, u1) if k + 1 < layers else outer(u1)
            a0, a1 = mapper(u0, inner(k, u0), h0), mapper(u1, inner(k, u1), h1)
            b0, b1 = mapper(u0, far0, h0), mapper(u1, far1, h1)
            col = tone(k, (u0 + u1) * .5)
            m.tri(a0, a1, b1, col, Y, U(.84, 1.08))
            m.tri(a0, b1, b0, col, Y, U(.84, 1.08))
            c0, c1 = mapper(u0, inner(k, u0), l0), mapper(u1, inner(k, u1), l1)
            toward = 1.0 if far0 > inner(k, u0) else -1.0
            if h0 >= l0:
                toward = -toward
            face = mapper(u0, inner(k, u0) + toward, h0) - a0
            hi0, hi1, lo0, lo1 = (a0, a1, c0, c1) if h0 >= l0 else (c0, c1, a0, a1)
            dark = mix(col, '120c24', .52)
            edge = char(k, (u0 + u1) * .5) if char else mix(col, CORE, .55)
            mid0, mid1 = hi0 - Y * lip, hi1 - Y * lip
            m.quad(hi0, hi1, mid1, mid0, edge, face, U(.92, 1.05))
            m.quad(mid0, mid1, lo1, lo0, dark, face, U(.8, 1.05))


def spire(m, base, radius, height, tones, sides=7, lean=(0, 0), depth=12, tip=None):
    c = v(*base)
    top = c + v(lean[0], height, lean[1])
    spin = U(0, TAU)
    kink = U(.34, .56)
    ring0 = [c + v(math.cos(spin + TAU * i / sides) * radius * U(.82, 1.16), 0,
                   math.sin(spin + TAU * i / sides) * radius * U(.82, 1.16)) for i in range(sides)]
    centre = c + v(lean[0], height, lean[1]) * kink
    ring1 = [centre + v(math.cos(spin + TAU * (i + .5) / sides) * radius * U(.38, .6), U(-.06, .06) * height,
                        math.sin(spin + TAU * (i + .5) / sides) * radius * U(.38, .6)) for i in range(sides)]
    for i in range(sides):
        a, b, p, q = ring0[i - 1], ring0[i], ring1[i - 1], ring1[i]
        col = rng.choice(tones)
        out = (a + b) * .5 - c
        m.tri(a, b, p, col, out, U(.78, 1.1))
        m.tri(b, q, p, col, out, U(.78, 1.1))
        m.tri(p, q, top, tip or col, (p + q) * .5 - centre + Y * .2, U(.8, 1.12))
        m.quad(a, b, b - Y * depth, a - Y * depth, col, out, .6)
    return top


def pine(m, x, y, z, h, tone):
    p = v(x, y, z)
    m.path([p, p + Y * h * .93], [.03 * h, .01 * h], '1d1638', 5)
    for k in range(5):
        base = p + Y * h * (.2 + k * .152)
        radius = h * (.22 - k * .023) * U(.85, 1.06)
        peak = base + Y * h * (.34 - k * .03)
        ring = []
        for j in range(10):
            a = j * TAU / 10 + k * .53
            ring.append(base + v(math.cos(a), 0, math.sin(a)) * radius * (1 if j % 2 else .68) + Y * U(-.04, .012) * h)
        for j, a in enumerate(ring):
            m.tri(ring[j - 1], a, peak, tone, a - base, U(.75, 1.18))
            m.tri(ring[j - 1], a, base, tone, -Y, .55)


# ---------------------------------------------------------------- village
def build_village():
    m = Fold()
    lights = []
    solids = []
    walls = ['cfc4e6', 'b9aedb', 'd6c9e2', 'a9a1d3', 'c3b6dc', 'bfc3ea']
    roofs = ['4b3f7a', '5a3e75', '3e4a80', '6a4a82', '45396f', '355078']
    # (x, z, yaw, width, depth, wall, roof, tilt)
    plan = [(-13.6, -1.5, .5 * math.pi, 7.2, 6.4, 3.6, 4.2, .035),
            (-13.9, -12.5, .5 * math.pi, 6.4, 6.0, 4.4, 3.4, -.03),
            (-14.2, -23.0, .5 * math.pi + .12, 7.0, 6.2, 3.4, 4.6, .045),
            (13.8, -4.0, -.5 * math.pi, 6.6, 6.2, 4.0, 3.8, -.04),
            (14.1, -15.5, -.5 * math.pi - .1, 7.4, 6.6, 3.5, 4.4, .03),
            (13.6, -25.5, -.5 * math.pi, 6.0, 5.6, 4.3, 3.6, -.045),
            (-25.5, -7.0, .5 * math.pi - .2, 6.8, 6.0, 3.8, 4.4, .03),
            (-27.0, -19.5, .5 * math.pi + .1, 6.2, 5.8, 4.2, 4.0, -.035),
            (26.0, -10.5, -.5 * math.pi + .15, 6.6, 6.2, 3.8, 4.6, .04),
            (27.5, -22.0, -.5 * math.pi - .1, 6.2, 5.6, 4.4, 3.8, -.03),
            (-15.5, 12.5, math.pi - .25, 6.2, 5.6, 3.4, 3.6, .04),
            (16.0, 13.0, math.pi + .3, 6.0, 5.6, 3.6, 3.4, -.04),
            (-37.0, -1.0, .5 * math.pi, 6.0, 5.6, 3.8, 4.4, .03),
            (38.0, -15.0, -.5 * math.pi, 6.2, 5.8, 3.8, 4.2, -.03)]
    for i, (x, z, yaw, w, d, wall, roof, tilt) in enumerate(plan):
        y = land(x, z) if abs(x) > 12 else 0
        y = max(0.0, y - .25)
        # Level card plinth stepping out of the slope.
        for k in range(3):
            rr = max(w, d) * (.86 - .06 * k)
            ring = [(x + rr * U(.92, 1.08) * math.cos(TAU * j / 9), z + rr * U(.92, 1.08) * math.sin(TAU * j / 9))
                    for j in range(9)]
            tone = PAL_VILLAGE[(i + k) % 4]
            m.sheet(ring, y - 1.6 + k * .55, y - 1.05 + k * .55 + .5 * (k == 2), tone, mix(tone, CORE, .55), rng=rng)
        with m.at((x, y, z), yaw, tilt=(0, tilt)):
            props.cottage(m, rng, lights, w, d, wall, roof, walls[i % 6], roofs[i % 6],
                          with_chimney=i % 3 != 1, stories=2 if wall > 4 else 1, reflect=i in (1, 3, 4))

    # Bunting strung across the square. The Hearth lantern hangs from the first line.
    for name, z, sag, height in (('Hearth', -10.0, 1.15, 5.7), ('Market', -21.5, 1.0, 5.4)):
        for s in (-1, 1):
            props.post(m, (s * 9.7, 0, z), height + .25, '2f2752', cap='cfc4e6')
        # Each string can fade independently when a high camera passes through it.
        m.part('Bunting' + name, (0, height - sag, z))
        props.bunting(m, rng, v(-9.7, height, z), v(9.7, height, z), sag,
                      ['d9cdf3', 'a9a1d6', '8b83c4', 'e9e1fb', '7f79b8'])
        m.into('Root')
    # Dark street lamps on the edges of the square.
    for x, z, group in ((-8.75, -1.5, 0), (8.75, -6.5, 0), (-8.75, -16.5, 0), (8.75, -19.5, 0),
                        (-8.75, -27.5, 1), (8.75, -27.5, 1)):
        props.street_lamp(m, rng, lights, (x, 0, z), 3.5, group)
    # Low picket fences close the gaps between homes.
    for s in (-1, 1):
        for z0, z1 in ((5.6, 2.6), (-6.0, -8.6), (-17.2, -18.8), (-28.6, -30.0)):
            props.fence(m, rng, v(s * 9.25, 0, z0), v(s * 9.25, 0, z1), .95)
    # A well and a hand cart sit just inside the edge of the square.
    with m.at((-9.15, 0, -5.0)):
        props.well(m, rng)
    solids.append(('cyl', (-9.15, 1.0, -5.0), .95, 2.0))
    with m.at((9.1, 0, -12.2), yaw=.35):
        props.cart(m, rng)
    solids.append(('box', (9.1, .7, -12.2), (1.5, 1.4, 2.6), .35))
    for x, z in ((-8.9, -10.6), (8.95, -23.4), (-8.9, -21.0), (9.0, -2.6)):
        with m.at((x, 0, z), yaw=U(0, 3)):
            props.crates(m, rng)
        solids.append(('box', (x, .5, z), (1.1, 1.0, 1.1), 0.0))
    # Paper pond below the Hearth lantern, with a cut-paper reflection that wakes with it.
    pond = [(2.2 + 2.5 * math.cos(a) * (1 + .1 * math.sin(3 * a)), -6.6 + 1.7 * math.sin(a) * (1 + .12 * math.cos(2 * a)))
            for a in np.linspace(0, TAU, 15)[:-1]]
    m.into('Root')
    m.sheet(pond, -.02, .026, '241f55', '8c84c2', rng=rng)
    inner = [(2.2 + (x - 2.2) * .82, -6.6 + (z + 6.6) * .8) for x, z in pond]
    m.sheet(inner, .0, .034, '1a1746', '3a347a', rng=rng)
    m.part('PondGlint', (2.1, .04, -6.6), mat='Lamp')
    for k in range(7):
        w = (.62 - .07 * k) * (1.15 if k % 2 else .8)
        z0 = -7.75 + k * .36
        x0 = 2.06 + .1 * math.sin(k * 1.7)
        m.quad(v(x0 - w, .042, z0), v(x0 + w, .042, z0), v(x0 + w * .8, .042, z0 + .2), v(x0 - w * .8, .042, z0 + .2),
               'fff0cf', Y)
    m.into('Root')
    # Grass tufts and scraps around the edges.
    for i in range(110):
        z = U(-30, 5.5)
        s = rng.choice((-1, 1))
        x = s * U(8.4, 9.6)
        props.tuft(m, rng, v(x, 0, z), U(.25, .6), ['3f6f86', '4c8291', '356079'])
    return m, lights, solids


# ---------------------------------------------------------------- Red Scarf's home
def build_home():
    m = Fold()
    lights = []
    base = [(5.6 * math.cos(a) * U(.94, 1.06), 11.4 + 4.6 * math.sin(a) * U(.94, 1.06)) for a in np.linspace(0, TAU, 12)[:-1]]
    m.sheet(base, -1.2, .06, '4a4379', mix('4a4379', CORE, .6), rng=rng)
    with m.at((0, .06, 11.2), math.pi, tilt=(0, -.028)):
        props.home(m, rng, lights)
    # Doorstep path leading out to the square.
    for k in range(4):
        z = 6.9 - k * .1
        ring = [(U(-.5, .5) + (1.25 - .1 * k) * math.cos(a), z - k * .62 + .55 * math.sin(a)) for a in np.linspace(0, TAU, 8)[:-1]]
        m.sheet(ring, -.02, .03 + .012 * k, '6a63a0', mix('6a63a0', CORE, .6), rng=rng)
    return m, lights


# ---------------------------------------------------------------- orchard
def build_orchard():
    m = Fold()
    lights = []
    solids = []
    leaves = ['2f6474', '387684', '29566a', '418a8c', '2c5f78']
    trees = [(-10.4, -34.5), (10.6, -37.0), (-10.2, -46.6), (10.8, -49.5), (-10.9, -57.0), (10.2, -58.6),
             (-10.4, -66.5), (10.9, -67.5), (-11.2, -40.5), (11.4, -43.5), (-11.0, -52.0), (11.2, -63.0)]
    bough = 0
    for i, (x, z) in enumerate(trees):
        target = None
        if (x, z) == (-10.2, -46.6):
            target = v(-4, 1.4, -46)
        if (x, z) == (10.2, -58.6):
            target = v(4, 1.4, -58)
        swing = 2 if i < 8 else 0
        bough = props.orchard_tree(m, rng, v(x, 0, z), U(6.2, 7.0), leaves, bough, swing,
                                   kind='plum' if x > 0 else 'pear', lantern=target)
        solids.append(('cyl', (x, 1.5, z), .55, 3.0))
    # Deeper rows fade into the dark.
    for i in range(34):
        s = rng.choice((-1, 1))
        x = s * U(16, 44)
        z = U(-74, -30)
        props.orchard_tree(m, rng, v(x, land(x, z) - .1, z), U(5.4, 7.4), leaves, None, 0,
                           kind='plum' if s > 0 else 'pear', simple=True)
    # Gate posts at the mouth of the orchard. Their lamps answer the Hearth.
    for s in (-1, 1):
        props.gate_post(m, rng, lights, (s * 9.3, 0, -30.4), 3.4, 1)
    # Picket fence along both edges, opening only for the trees.
    for s in (-1, 1):
        z = -31.2
        while z > -67:
            z1 = z - U(2.6, 4.2)
            props.fence(m, rng, v(s * 9.3, 0, z), v(s * 9.3, 0, max(z1, -67.5)), .9)
            z = z1 - U(.3, .9)
        props.fence(m, rng, v(s * 9.3, 0, -68.2), v(s * 5.9, 0, -77.2), .9)
    # The island of curled paper grass that the path forks around.
    m.part('Curls', (0, 0, -52))
    for i in range(230):
        t = U(0, 1)
        z = -39.5 - t * 28
        halfw = 2.5 * math.sin(math.pi * t) ** .6
        x = U(-1, 1) * halfw
        tall = U(.45, 1.25) * (1 - .55 * abs(x) / max(halfw, .3))
        props.curl(m, rng, v(x, 0, z), tall, rng.choice(['3f8a8e', '4a9c98', '347684', '5fb0a4', '2d6a7c']))
    for i in range(70):
        s = rng.choice((-1, 1))
        z = U(-76, -31)
        x = s * U(7.2, min(9.0, half_width(z) - .2)) if z > -68 else s * U(.6, 1) * (half_width(z) - .3)
        props.curl(m, rng, v(x, 0, z), U(.3, .7), rng.choice(['3f8a8e', '347684', '2d6a7c']))
    m.into('Root')
    # Baskets and fallen fruit give the fork some life at chicken height.
    for x, z in ((-8.7, -44.2), (8.8, -56.2), (-8.6, -61.0)):
        with m.at((x, 0, z), yaw=U(0, 3)):
            props.basket(m, rng, 'd9d77a' if x < 0 else '9b84e0')
        solids.append(('cyl', (x, .4, z), .6, .8))
    for i in range(46):
        s = rng.choice((-1, 1))
        z = U(-68, -33)
        x = s * U(6.4, 9.0)
        with m.at((x, .13, z), yaw=U(0, 6), tilt=(U(-1.3, 1.3), U(-1.3, 1.3))):
            props.fruit(m, 'pear' if s < 0 else 'plum', .8)
    return m, lights, solids


# ---------------------------------------------------------------- crossing
def build_crossing():
    m = Fold()
    lights = []
    planks = ['6b5a8c', '7a6896', '5f4f80', '74628f', '655585']
    z = -78.0
    k = 0
    while z > -114.0:
        depth = min(U(.82, 1.0), z + 114.0)
        gap = .05
        wide = 5.36 + U(-.02, .1)
        tone = planks[k % 5]
        m.box((U(-.04, .04), -.12, z - depth * .5), (wide * 2, .24, depth - gap), tone,
              shades=(U(.92, 1.06), .8, .7, .45), edge=mix(tone, CORE, .5))
        z -= depth
        k += 1
    for x in (-5.0, -1.7, 1.7, 5.0):
        m.box((x, -.5, -96), (.46, .52, 36.4), '3e3264', shades=(.9, .8, .7, .5))
    # Rails: stout posts, sagging paper rope and a few broken stretches.
    posts = np.arange(-78.6, -113.9, -3.52)
    for s in (-1, 1):
        for i, pz in enumerate(posts):
            tall = i % 3 == 1
            h = 3.3 if tall else 1.55
            m.box((s * 5.16, h * .5, pz), (.32, h, .32), '4a3d73', shades=(1, .86, .74, .5), edge=mix('4a3d73', CORE, .35))
            m.box((s * 5.16, h + .06, pz), (.46, .12, .46), 'cfc4e6')
            if tall:
                props.lamp_head(m, rng, lights, v(s * 5.16, h + .5, pz), .34, 2)
        for i in range(len(posts) - 1):
            broken = (s, i) in ((1, 3), (-1, 6), (1, 8))
            a = v(s * 5.16, 1.32, posts[i])
            b = v(s * 5.16, 1.32, posts[i + 1])
            for level, sag in ((0, .2), (-.62, .14)):
                pts = []
                for t in np.linspace(0, 1, 7):
                    p = a + (b - a) * t + Y * (level - sag * math.sin(math.pi * t))
                    if broken and t > .34:
                        if level < 0:
                            break
                        p = a + (b - a) * .34 + Y * (level - sag) - Y * (t - .34) * 2.4 + X * s * (t - .34) * .7
                    pts.append(p)
                if len(pts) > 1:
                    m.path(pts, [.055] * len(pts), 'cdbfe8', 5, Z)
    # Torn strips hang below the deck and stir in the updraft.
    strips = ['b9a8e6', '8f7fd0', 'd8ccf5', '7667bd', 'a493dc']
    for s in (-1, 1):
        z = -78.6
        while z > -113.6:
            props.strip(m, rng, v(s * (5.36 + U(-.02, .05)), -.2, z), U(1.8, 8.5), U(.22, .5), rng.choice(strips), X * s)
            z -= U(.5, 1.25)
    for x in (-3.2, 0.0, 3.2):
        z = -79
        while z > -113:
            props.strip(m, rng, v(x + U(-.8, .8), -.75, z), U(2.5, 9), U(.25, .55), rng.choice(strips), Z)
            z -= U(1.2, 2.6)
    # Trestles drop into the mist.
    for pz in (-86.5, -96.0, -105.5):
        for s in (-1, 1):
            m.path([v(s * 4.6, -.6, pz), v(s * 6.4, -22, pz), v(s * 7.6, -46, pz)], [(.38, .38), (.34, .34), (.3, .3)], '34295c', 4, Z)
        for y0, y1 in ((-2, -12), (-12, -22), (-22, -34)):
            a0, a1 = 4.6 + (-y0 - .6) * .083, 4.6 + (-y1 - .6) * .083
            m.path([v(-a0, y0, pz), v(a1, y1, pz)], [.16, .16], '3e3264', 4, Z)
            m.path([v(a0, y0, pz), v(-a1, y1, pz)], [.16, .16], '3e3264', 4, Z)
    # The gate at the bridge head and its veil of sleeping strips.
    for s in (-1, 1):
        m.box((s * 5.75, 3.4, -77.6), (.7, 6.8, .7), '3f3270', shades=(1, .88, .74, .5), edge=mix('3f3270', CORE, .35))
        m.box((s * 5.75, 6.95, -77.6), (1.0, .3, 1.0), 'cfc4e6')
        props.lamp_head(m, rng, lights, v(s * 5.75, 7.55, -77.6), .42, 2)
    m.box((0, 6.2, -77.6), (12.6, .42, .5), '4a3d73', shades=(1, .86, .74, .5), edge=mix('4a3d73', CORE, .4))
    m.box((0, 6.48, -77.6), (13.2, .14, .7), 'cfc4e6')
    n = 22
    for i in range(n):
        x = -5.05 + 10.1 * (i + .5) / n
        m.part('Veil%d' % i, (x, 5.98, -77.6))
        props.strip(m, rng, v(x, 5.98, -77.6), U(5.35, 5.72), 10.1 / n * U(.86, 1.02), strips[i % 5], Z, twist=.25,
                    stiff=True)
    m.into('Root')

    # Ravine walls: stacked violet card stepping down on both rims.
    tones = ['3a2a66', '33245c', '2c1f52', '271b4a', '221743', '1e143d']
    xs = [x for x in np.arange(-126, -30, 6)] + [x for x in np.arange(-30, 30.1, 2.5)] + [x for x in np.arange(36, 127, 6)]

    def south_rim(x):
        return (land(x, RAVINE[0]) if abs(x) > half_width(RAVINE[0]) + .8 else 0.0) - .035

    def north_rim(x):
        a = abs(x)
        return -.04 if a < 5.72 else (min(int((a - 5.72) / 2.9), 8) + 1) * 1.5

    for rim, sign in ((RAVINE[0], -1), (RAVINE[1], 1)):
        seed = 3.0 if sign < 0 else 8.0

        def inner(k, x, rim=rim, sign=sign, seed=seed):
            return rim + sign * (k * 2.1 + .9 * noise(x * .8, k * 5.0, seed) + (.7 if k else 0))

        rim_height = south_rim if sign < 0 else north_rim

        def height(k, x, rim_height=rim_height):
            return min(rim_height(x), 0.0) - (k + 1) * 4.4 + .5 * noise(x * .5, k * 3.0, 5.0)

        terraces(m, xs, inner, height, rim_height, 9,
                 lambda k, x: tones[min(k, 5)], lambda x, z, y: v(x, y, z), lambda x: -96.0, lip=.28)
    # Bridge abutments.
    for z, s in ((-78.5, 1), (-113.5, -1)):
        m.box((0, -3.2, z + s * .2), (13.4, 6.0, 1.4), '3a2f63', shades=(1, .84, .7, .5), edge='5a4d8d')
    # Layers of luminous violet mist far below.
    m.part('Mist', (0, -30, -96), glow=True)
    m.heat = .12
    for k, (y, tone) in enumerate(((-22, '5b3fb0'), (-28, '7450cc'), (-35, '8f66e6'), (-43, 'a981f5'))):
        left, right = [], []
        for x in np.arange(-130, 131, 10):
            reach = 14.5 - k * 2.6 + 2.5 * noise(x * .3, k * 9.0, 1.0)
            left.append(v(x, y + .6 * noise(x * .2, k, 2.0), -96 + reach))
            right.append(v(x, y + .6 * noise(x * .2, k, 2.0), -96 - reach))
        m.ribbon(left, right, tone, rng=rng)
    m.heat = 1.0
    m.into('Root')
    return m, lights


# ---------------------------------------------------------------- ascent
def build_ascent():
    m = Fold()
    lights = []

    def heat(z):
        return smooth(-118, -178, z)

    # Landing and the climb: overlapping scorched sheets laid like a stair carpet.
    z = -113.0
    row = 0
    base = ['5a4a7c', '53446f', '4b3d68', '5f4d7a']
    m.part('Scorch', (0, 6, -150), glow=True)
    m.into('Root')
    while z > -180.0:
        depth = 2.1
        z1 = max(z - depth, -180.2)
        h = heat(z)
        tone = mix(rng.choice(base), '241a2e', .55 * h)
        w0, w1 = 5.7 + U(-.1, .2), 5.7 + U(-.1, .2)
        segs = 9
        front, back = [], []
        for i in range(segs + 1):
            x = -w0 + 2 * w0 * i / segs
            tear = U(-.12, .2) + (.16 if i % 2 else 0)
            front.append(v(x, floor_y(z + tear) + .05, z + tear + .32))
            back.append(v(-w1 + 2 * w1 * i / segs, floor_y(z1) + .012, z1))
        m.ribbon(back, front, tone, rng=rng)
        lipc = mix(mix(tone, CORE, .5), '0d0812', h)
        low = [p - Y * .07 for p in front]
        m.ribbon(front, low, lipc, up=Z)
        if h > .25 and row % 2 == 0:
            m.into('Scorch')
            for i in range(segs):
                if rng.random() < .25 + .5 * h:
                    a, b = front[i] - Y * .02 + Z * .012, front[i + 1] - Y * .02 + Z * .012
                    m.quad(a, b, b - Y * .045, a - Y * .045, rng.choice(['ff8a2a', 'ffb648', 'ff6a1a']), Z)
            m.into('Root')
        z = z1
        row += 1
    # Summit ledge: dark slate tiles like the ridge above.
    r = 1.05
    for j in range(8):
        for i in range(-4, 5):
            x = i * r * 1.76 + (r * .88 if j % 2 else 0)
            zz = -180.6 - j * r * 1.5
            if abs(x) > 6.2 or zz < -191.2:
                continue
            tone = rng.choice(['241e3b', '2a2140', '20193d', '2e2544', '271f43', '382a4a'])
            pts = [(x + r * U(.93, .99) * math.cos(TAU * k / 6 + .5236), zz + r * U(.93, .99) * math.sin(TAU * k / 6 + .5236))
                   for k in range(6)]
            m.sheet(pts, 11.4, 12.0 + U(.0, .018), tone, '382433', crown=U(0, .012), rng=rng)
    m.box((0, 9.5, -186), (13.4, 4.0, 12.6), '241b3c', shades=(.9, .8, .68, .5))
    # Canyon walls close in as the path climbs.
    zs = [zv for zv in np.arange(-113.2, -192.1, -2.6)]
    tones = ['352852', '3d2d5c', '2c2148', '43305f', '2a1f45']
    for s in (-1, 1):
        seed = 2.0 if s < 0 else 6.5

        def inner(k, zv, s=s, seed=seed):
            t = smooth(-114, -176, zv)
            step = 2.9 - 2.15 * t
            lookout = 1.6 * math.exp(-((zv + 150) / 5.0) ** 2) * (1 if s < 0 else .5)
            return 5.72 + lookout + k * step + .55 * noise(zv * .7, k * 4.0, seed) * (1 if k else .25)

        def height(k, zv, s=s):
            t = smooth(-114, -176, zv)
            return floor_y(zv) + (k + 1) * (1.5 + 1.5 * t) + .35 * noise(zv * .4, k * 2.0, 3.0)

        def char(k, zv):
            return mix(mix(tones[k % 5], CORE, .5), '0d0812', heat(zv))

        terraces(m, zs, inner, height, lambda zv: floor_y(zv) - .04, 9,
                 lambda k, zv: mix(tones[k % 5], '1a1226', .5 * heat(zv)),
                 lambda zv, a, y, s=s: v(s * a, y, zv), lambda zv, s=s: 46.0, lip=.2, char=char)
        # Glowing torn edges where the paper has burnt through.
        m.part('Cinders%s' % ('L' if s < 0 else 'R'), (s * 7, 6, -150), glow=True)
        for k in range(9):
            for i in range(len(zs) - 1):
                h = heat(zs[i])
                if rng.random() > .08 + .5 * h * h:
                    continue
                a = v(s * (inner(k, zs[i]) - .03), height(k, zs[i]) - .2, zs[i])
                b = v(s * (inner(k, zs[i + 1]) - .03), height(k, zs[i + 1]) - .2, zs[i + 1])
                m.quad(a, b, b - Y * .07, a - Y * .07, rng.choice(['ff8a2a', 'ffb648', 'ff6a1a', 'ffd27a']), -X * s)
        m.into('Root')
        # Stone lamps wait along the climb.
        for zv in (-124.0, -136.0, -148.0, -160.0, -171.0):
            props.cairn_lamp(m, rng, lights, v(s * 5.95, floor_y(zv), zv))
    # A ring of pale stones marks the place to stop and look back.
    for k in range(9):
        a = math.pi * (.15 + .7 * k / 8)
        x, zz = -5.9 + 1.5 * math.cos(a - math.pi / 2) - .6, -150 + 2.4 * math.sin(a - math.pi / 2)
        with m.at((x - .6, floor_y(zz) + .0, zz), yaw=U(0, 3)):
            m.box((0, .14, 0), (U(.4, .6), .28, U(.35, .5)), 'c9bfe6', shades=(1, .84, .72, .5))
    # The last arch: two burnt slabs leaning together.
    props.arch(m, rng, -175.0, floor_y(-175.0))
    return m, lights


# ---------------------------------------------------------------- skyline
def build_skyline():
    m = Fold()
    rock = ['2c2148', '352852', '3d2d5c', '2a1f45', '43305f']
    # The massif around the summit.
    for i in range(46):
        s = rng.choice((-1, 1))
        z = U(-236, -118)
        t = smooth(-118, -190, z)
        h = U(20, 36) + 44 * t * U(.6, 1.1)
        radius = U(7, 13) + .1 * h
        # Keep every spire behind the canyon terraces: the route and the view back from the summit stay open.
        x = s * (radius * 1.16 + U(10, 22) + 24 * (1 - t) * rng.random() + (0 if z > -196 else U(0, 30)))
        if z < -192 and abs(x) - radius * 1.16 < 22:
            x = s * (radius * 1.16 + U(22, 50))
        spire(m, (x, floor_y(max(z, -190)) - 4, z), radius, h, rock, sides=rng.choice((6, 7, 8)),
              lean=(U(-2, 2) - s * 1.0, U(-3, 3)), depth=30)
    # Far ranges ring the valley, leaving the sky open behind the village.
    for ring, (dist, tone) in enumerate(((150, ['3c2d6a', '45347a']), (215, ['54408c', '5f4a9a']), (290, ['6d58ac', '7862b8']))):
        for i in range(34 + ring * 6):
            a = TAU * (i + U(-.3, .3)) / (34 + ring * 6)
            x, z = math.sin(a) * dist * U(.9, 1.12), -95 - math.cos(a) * dist * U(.9, 1.12)
            if z > 30 and abs(x) < 110 + ring * 30:
                continue
            h = U(26, 60) + ring * 16 + (30 if z < -200 else 0)
            spire(m, (x, -22, z), U(20, 34) + ring * 6, h + 22, tone, sides=7, lean=(U(-5, 5), U(-5, 5)), depth=30)
    # Pine woods on the slopes.
    for i in range(210):
        s = rng.choice((-1, 1))
        z = U(-112, 20)
        if RAVINE[1] - 4 < z < RAVINE[0] + 4:
            continue
        x = s * U(30, 82)
        pine(m, x, land(x, z) - .4, z, U(7, 14), rng.choice(['1d2a4c', '22335a', '1a2444', '263c62']))
    for i in range(60):
        s = rng.choice((-1, 1))
        z = U(-74, 16)
        x = s * U(17, 30)
        if any(abs(x - cx) < 6 and abs(z - cz) < 6 for cx, cz in ((-25.5, -7), (-27, -19.5), (26, -10.5), (27.5, -22))):
            continue
        pine(m, x, land(x, z) - .3, z, U(5, 9), rng.choice(['1d2a4c', '22335a', '263c62']))
    # Cloud sea beyond the isle: pale cut sheets that catch the moon.
    m.part('Clouds', (0, -8, 80), glow=True)
    m.heat = .07
    for k in range(9):
        z = 44 + k * 22
        y = -15 + k * 1.3
        left, right = [], []
        for x in np.arange(-260, 261, 13):
            puff = 3.2 * abs(math.sin(x * .045 + k * 1.9)) + 1.6 * abs(math.sin(x * .13 + k))
            left.append(v(x, y + puff, z))
            right.append(v(x, y - 14, z + 3))
        m.ribbon(left, right, ['4b3f93', '5a4ca6', '6657b4', '7362c0'][k % 4], rng=rng, up=-Z)
    m.heat = 1.0
    m.into('Root')
    # The fire behind the mountain: fans of ember paper beyond the summit ledge.
    m.part('Corona', (0, 14, -214), glow=True)
    for i in range(38):
        a = math.pi * (i + .5) / 38
        reach = U(26, 44) * (1 + .3 * math.sin(a * 5))
        root = v(math.cos(a) * 9, 2 + math.sin(a) * 4, -214)
        tip = v(math.cos(a) * reach, 6 + math.sin(a) * reach * .85, -216 - U(0, 6))
        m.plume(root, tip, U(3.2, 5.5), rng.choice(['ff9a2e', 'ffb648', 'ff7a1e', 'ffcf6a', 'f0661a']), Z,
                curl=U(-.25, .25), lift=.2, split=False)
    m.into('Root')
    return m


# ---------------------------------------------------------------- lanterns
def build_lanterns():
    m = Fold()
    spots = dict(MARKERS)
    props.hearth_lantern(m, rng, v(*spots['Hearth']), 4.55)
    props.fruit_lantern(m, rng, v(*spots['Pear']), 'Pear', 4.25)
    props.fruit_lantern(m, rng, v(*spots['Plum']), 'Plum', 4.25)
    return m


# ---------------------------------------------------------------- scene
def order_of(z):
    return float(np.clip(.04 + .80 * (z + 176.0) / 188.0, .02, .86))


def build_scene(lights, solids, counts):
    s = Scene()
    script = s.resource('Script', 'res://isle_world/world.gd')
    panes = [l for l in lights if l['kind'] != 'lamp']
    lamps = [l for l in lights if l['kind'] == 'lamp']
    pane_x, pane_o, pane_k, pane_t, pane_g = [], [], [], [], []
    for p in panes:
        basis = np.stack([p['right'] * p['w'], p['up'] * p['h'], p['normal']], axis=1)
        pane_x.append(fold.xform(basis, p['pos'] + p['normal'] * .035))
        pane_o.append(.94 if p['kind'] == 'round' else order_of(p['pos'][2]) + U(-.012, .012))
        pane_k.append({'square': 0, 'round': 1, 'arch': 2}[p['kind']])
        pane_t.append(p['tint'])
        pane_g.append(p['group'])
    lamp_p, lamp_s, lamp_o, lamp_t, lamp_g = [], [], [], [], []
    for p in lamps:
        lamp_p.append(p['pos'])
        lamp_s.append(p['size'])
        lamp_o.append(.875 if p['group'] == 9 else order_of(p['pos'][2]))
        lamp_t.append(p['tint'])
        lamp_g.append(p['group'])
    root = s.node('FirstFlameWorld', 'Node3D', None, script=script,
                  pane_xforms=fold.xforms(pane_x), pane_order=fold.floats(pane_o), pane_kind=fold.ints(pane_k),
                  pane_tint=fold.colors(pane_t), pane_group=fold.ints(pane_g),
                  lamp_points=fold.points(lamp_p), lamp_size=fold.floats(lamp_s), lamp_order=fold.floats(lamp_o),
                  lamp_tint=fold.colors(lamp_t), lamp_group=fold.ints(lamp_g))
    s.node('Markers', 'Node3D', '.')
    for name, pos in MARKERS:
        s.node(name, 'Marker3D', 'Markers', transform=fold.xform(origin=pos))
    s.node('Scenery', 'Node3D', '.')
    for name in ('Ground', 'Village', 'Home', 'Orchard', 'Crossing', 'Ascent', 'Skyline', 'Lanterns'):
        s.node(name, None, 'Scenery', instance=s.resource('PackedScene', 'res://isle_world/art/%s.glb' % name.lower()))

    # Footing: thick overlapping slabs with flush tops. A body the size of the
    # hero dipped through a one-sided triangle floor for a frame when walking
    # downhill; solid slabs hold it, and their seams lie inside one another.
    s.node('Collision', 'Node3D', '.')
    s.node('Footing', 'StaticBody3D', 'Collision')
    deep = 2.0

    def slab(name, z0, z1, half, top=0.0):
        s.node(name, 'CollisionShape3D', 'Collision/Footing',
               transform=fold.xform(origin=(0, top - deep / 2, (z0 + z1) / 2)),
               shape=s.shape('BoxShape3D', size=fold.v3((half * 2, deep, abs(z0 - z1)))))

    slab('Village', 7.0, -70.5, 10.0)
    funnel = [(sx * w, y, z) for z, w in ((-70.0, 10.0), (-78.5, 5.36)) for sx in (-1, 1) for y in (0.0, -deep)]
    s.node('Funnel', 'CollisionShape3D', 'Collision/Footing',
           shape=s.shape('ConvexPolygonShape3D', points=fold.points(funnel)))
    slab('Deck', -78.0, -114.5, 5.36)
    slab('Landing', -114.0, -121.0, 6.2)
    run, rise = 60.0, 12.0
    length = math.hypot(run, rise)
    c, sn = run / length, rise / length
    pitch = np.array([[1, 0, 0], [0, c, -sn], [0, sn, c]])
    s.node('Ramp', 'CollisionShape3D', 'Collision/Footing',
           transform='Transform3D(%s)' % ', '.join('%.7f' % n for n in list(pitch.flatten()) + [0, rise / 2 - c * deep / 2, -150.0 - sn * deep / 2]),
           shape=s.shape('BoxShape3D', size=fold.v3((12.4, deep, length))))
    slab('Plateau', -180.0, -191.0, 6.2, 12.0)
    # Boundaries: tall unseen walls just behind fences, rails and rock.
    s.node('Boundaries', 'StaticBody3D', 'Collision')
    count = 0
    for side in (-1, 1):
        for (z0, w0), (z1, w1) in zip(EDGE, EDGE[1:]):
            a, b = np.array([side * w0, z0]), np.array([side * w1, z1])
            length = np.linalg.norm(b - a)
            mid = (a + b) / 2
            along = (b - a) / np.linalg.norm(b - a)
            out = np.array([-along[1], along[0]])
            if out[0] * side < 0:
                out = -out
            centre = mid + out * .5
            yaw = math.atan2(along[0], along[1])
            s.node('Wall%d' % count, 'CollisionShape3D', 'Collision/Boundaries',
                   transform=fold.xform(yaw_matrix(yaw), (centre[0], 10, centre[1])),
                   shape=s.shape('BoxShape3D', size=fold.v3((1.0, 30.0, length))))
            count += 1
    for name, z in (('South', SOUTH + .5), ('North', NORTH - .5)):
        s.node(name, 'CollisionShape3D', 'Collision/Boundaries', transform=fold.xform(origin=(0, 10, z)),
               shape=s.shape('BoxShape3D', size=fold.v3((24.0, 30.0, 1.0))))
    s.node('Obstacles', 'StaticBody3D', 'Collision')
    for i, solid in enumerate(solids):
        if solid[0] == 'cyl':
            _, centre, radius, height = solid
            s.node('Solid%d' % i, 'CollisionShape3D', 'Collision/Obstacles', transform=fold.xform(origin=centre),
                   shape=s.shape('CylinderShape3D', radius=fold.num(radius), height=fold.num(height)))
        else:
            _, centre, size, yaw = solid
            s.node('Solid%d' % i, 'CollisionShape3D', 'Collision/Obstacles',
                   transform=fold.xform(yaw_matrix(yaw), centre),
                   shape=s.shape('BoxShape3D', size=fold.v3(size)))
    # Optional cast targets on layer 2. They never block movement.
    s.node('Targets', 'Node3D', '.')
    ball = s.shape('SphereShape3D', radius='0.6')
    for name in ('Hearth', 'Pear', 'Plum'):
        s.node('Target' + name, 'Area3D', 'Targets', transform=fold.xform(origin=dict(MARKERS)[name]),
               collision_layer=2, collision_mask=0, monitoring='false')
        s.node('Shape', 'CollisionShape3D', 'Targets/Target' + name, shape=ball)
    # One small light per target lantern, dark until kindled.
    s.node('Glow', 'Node3D', '.')
    for name, tint in (('Hearth', 'Color(1, 0.72, 0.36, 1)'), ('Pear', 'Color(0.9, 1, 0.5, 1)'), ('Plum', 'Color(0.78, 0.62, 1, 1)')):
        x, y, z = dict(MARKERS)[name]
        s.node('Light' + name, 'OmniLight3D', 'Glow', transform=fold.xform(origin=(x, y + .25, z + .9)),
               light_color=tint, light_energy='0.0', omni_range='9.0', omni_attenuation='1.4', visible='false')
    s.write(WORLD / 'FirstFlameWorld.tscn')
    return len(panes), len(lamps)


LINKS = {'Fibre': 'paper', 'Coal': 'glow', 'Lamp': 'lamp'}


def link_materials():
    """Point every scenery import at the shared materials in isle_world/materials/."""
    block = '_subresources={\n"materials": {\n' + ',\n'.join(
        '"%s": {\n"use_external/enabled": true,\n"use_external/path": "res://isle_world/materials/%s.tres"\n}' % kv
        for kv in sorted(LINKS.items())) + '\n}\n}'
    missing = []
    for glb in sorted(p for p in fold.ART.glob('*.glb') if not p.name.startswith('._')):
        sidecar = glb.with_name(glb.name + '.import')
        if not sidecar.exists():
            missing.append(glb.name)
            continue
        text = sidecar.read_text()
        start = text.index('_subresources=')
        end = text.index('gltf/naming_version')
        fresh = text[:start] + block + '\n' + text[end:]
        if fresh != text:
            sidecar.write_text(fresh)
    if missing:
        print('Run the Godot import once, then this script again to link materials for:', ', '.join(missing))


def main():
    lights, solids, counts = [], [], {}
    m = build_ground()
    counts['ground'] = m.save('ground')
    m, l, so = build_village()
    counts['village'] = m.save('village')
    lights += l
    solids += so
    m, l = build_home()
    counts['home'] = m.save('home')
    lights += l
    m, l, so = build_orchard()
    counts['orchard'] = m.save('orchard')
    lights += l
    solids += so
    m, l = build_crossing()
    counts['crossing'] = m.save('crossing')
    lights += l
    m, l = build_ascent()
    counts['ascent'] = m.save('ascent')
    lights += l
    counts['skyline'] = build_skyline().save('skyline')
    counts['lanterns'] = build_lanterns().save('lanterns')
    panes, lamps = build_scene(lights, solids, counts)
    total = sum(counts.values())
    for name, n in counts.items():
        size = (fold.ART / (name + '.glb')).stat().st_size
        print('%-9s %7d triangles %8.1f KiB' % (name, n, size / 1024))
    print('total     %7d triangles, %d panes, %d lamps, %d solids' % (total, panes, lamps, len(solids)))
    link_materials()


if __name__ == '__main__':
    main()
