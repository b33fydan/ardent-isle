"""Folding helpers for the First Flame world.

Builds on the project's Paper class (tools/paper.py) and keeps every output inside
isle_world/. Adds a transform stack, sRGB vertex colour with a wind weight in alpha,
indexed GLB output with named materials, and a small writer for Godot text scenes.
"""
from contextlib import contextmanager
import json
import math
from pathlib import Path
import struct
import sys

import numpy as np

WORLD = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WORLD.parent / 'tools'))
from paper import Paper, X, Y, Z, TAU, unit, vec  # noqa: E402  (no side effects on import)

ART = WORLD / 'art'
MATERIALS = ['Fibre', 'Coal', 'Lamp']


def srgb(code):
    """Hex string or 0..1 triple, kept in sRGB. The paper shader decodes it."""
    if isinstance(code, str):
        return np.frombuffer(bytes.fromhex(code), dtype=np.uint8) / 255.0
    return np.asarray(code, dtype=float)


def mix(a, b, t):
    return srgb(a) * (1 - t) + srgb(b) * t


def yaw_matrix(angle):
    c, s = math.cos(angle), math.sin(angle)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


class Fold(Paper):
    def __init__(self):
        self.M = np.eye(4)
        self.sway = 0.0
        self.heat = 1.0
        self.current = 'Root'
        super().__init__()

    # ---- transform stack -------------------------------------------------
    @contextmanager
    def at(self, pos=(0, 0, 0), yaw=0.0, scale=1.0, tilt=(0.0, 0.0)):
        """Place what follows at pos, turned about +Y, optionally leaning (x, z radians)."""
        old = self.M
        local = np.eye(4)
        rx, rz = tilt
        lean = np.array([[1, 0, 0], [0, math.cos(rx), -math.sin(rx)], [0, math.sin(rx), math.cos(rx)]])
        roll = np.array([[math.cos(rz), -math.sin(rz), 0], [math.sin(rz), math.cos(rz), 0], [0, 0, 1]])
        local[:3, :3] = yaw_matrix(yaw) @ lean @ roll * scale
        local[:3, 3] = pos
        self.M = old @ local
        try:
            yield self
        finally:
            self.M = old

    def world(self, p):
        return self.M[:3, :3] @ np.asarray(p, dtype=float) + self.M[:3, 3]

    def direction(self, d):
        return unit(self.M[:3, :3] @ np.asarray(d, dtype=float))

    # ---- parts -----------------------------------------------------------
    def part(self, name, pivot=(0, 0, 0), parent='Root', glow=False, mat=None):
        """Named node. The pivot is given in the current local frame."""
        if mat is None:
            mat = 'Coal' if glow else 'Fibre'
        self.parts[name] = dict(pivot=self.world(pivot) if name != 'Root' else np.zeros(3),
                                parent=parent, glow=glow, mat=mat, faces=[])
        self.faces = self.parts[name]['faces']
        self.current = name

    def into(self, name):
        self.faces = self.parts[name]['faces']
        self.current = name

    # ---- faces -----------------------------------------------------------
    def tri(self, a, b, c, color, outward=None, shade=1):
        a, b, c = (self.world(p) for p in (a, b, c))
        n = np.cross(b - a, c - a)
        length = np.linalg.norm(n)
        if length < 1e-9:
            return
        n /= length
        if outward is not None:
            if n.dot(self.M[:3, :3] @ np.asarray(outward, dtype=float)) < 0:
                b, c = c, b
                n = -n
        # Paper shades in linear light. Keep that feel while storing sRGB bytes.
        rgb = np.clip(srgb(color) * max(shade, 0.0) ** (1 / 2.2), 0, 1)
        hot = self.parts[self.current]['mat'] == 'Coal'
        for p in (a, b, c):
            # Alpha is the wind weight on paper and the heat on ember parts.
            w = self.heat if hot else (self.sway(p) if callable(self.sway) else self.sway)
            self.faces.append([*p, *n, *rgb, w])

    def box(self, center, size, color, shades=(1.0, .86, .74, .5), edge=None):
        """Card block. shades = top, x sides, z sides, underside."""
        cx, cy, cz = center
        sx, sy, sz = (s * .5 for s in size)
        p = lambda i, j, k: vec(cx + i * sx, cy + j * sy, cz + k * sz)
        side = edge if edge is not None else color
        self.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), color, Y, shades[0])
        self.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), color, -Y, shades[3])
        for i in (-1, 1):
            self.quad(p(i, -1, -1), p(i, -1, 1), p(i, 1, 1), p(i, 1, -1), side, X * i, shades[1])
            self.quad(p(-1, -1, i), p(1, -1, i), p(1, 1, i), p(-1, 1, i), side, Z * i, shades[2])

    def sheet(self, outline, y0, y1, top, edge, crown=0.0, rng=None, under=False):
        """A cut sheet of card: faceted top fanned from the middle and a pale cut edge."""
        pts = [np.asarray(q, dtype=float) for q in outline]
        cx = sum(q[0] for q in pts) / len(pts)
        cz = sum(q[1] for q in pts) / len(pts)
        peak = vec(cx, y1 + crown, cz)
        for i, q in enumerate(pts):
            r = pts[i - 1]
            a, b = vec(q[0], y1, q[1]), vec(r[0], y1, r[1])
            jitter = 1.0 if rng is None else rng.uniform(.88, 1.08)
            self.tri(a, b, peak, top, Y, jitter)
            out = vec((q[0] + r[0]) * .5 - cx, 0, (q[1] + r[1]) * .5 - cz)
            self.quad(a, b, vec(r[0], y0, r[1]), vec(q[0], y0, q[1]), edge, out,
                      .82 if i % 2 else 1.0)
            if under:
                self.tri(vec(q[0], y0, q[1]), vec(r[0], y0, r[1]), vec(cx, y0, cz), top, -Y, .45)

    def ribbon(self, left, right, color, thickness=0.0, edge=None, rng=None, up=Y):
        """Strip of paper between two polylines of 3D points."""
        for i in range(len(left) - 1):
            a, b, c, d = left[i], left[i + 1], right[i + 1], right[i]
            j = 1.0 if rng is None else rng.uniform(.9, 1.07)
            self.tri(a, b, c, color, up, j)
            self.tri(a, c, d, color, up, j * (1.0 if rng is None else rng.uniform(.94, 1.04)))
            if thickness:
                side = edge if edge is not None else color
                for p, q, sign in ((a, b, -1), (d, c, 1)):
                    out = np.cross(np.asarray(q) - np.asarray(p), up) * -sign
                    self.quad(p, q, np.asarray(q) - up * thickness, np.asarray(p) - up * thickness,
                              side, out, .9)

    # ---- output ----------------------------------------------------------
    def triangles(self):
        return sum(len(p['faces']) for p in self.parts.values()) // 3

    def save(self, name):
        ART.mkdir(exist_ok=True)
        data = bytearray()
        views, accessors, nodes, meshes = [], [], [], []
        index = {key: i for i, key in enumerate(self.parts)}

        def view(array):
            data.extend(b'\0' * (-len(data) % 4))
            views.append(dict(buffer=0, byteOffset=len(data), byteLength=array.nbytes))
            data.extend(array.tobytes())
            return len(views) - 1

        for key, part in self.parts.items():
            pivot = part['pivot']
            children = [index[k] for k, p in self.parts.items() if k != key and p['parent'] == key]
            node = dict(name=key, translation=(pivot - self.parts[part['parent']]['pivot']).tolist())
            if children:
                node['children'] = children
            nodes.append(node)
            if not part['faces']:
                continue
            rows = np.array(part['faces'], dtype=np.float64)
            rows[:, :3] -= pivot
            pos = np.round(rows[:, :3], 4).astype('<f4')
            nrm = np.round(rows[:, 3:6], 3).astype('<f4')
            col = np.round(np.clip(rows[:, 6:10], 0, 1) * 255).astype(np.uint8)
            packed = np.concatenate([pos, nrm, col.astype('<f4')], axis=1)
            _, first, inverse = np.unique(packed, axis=0, return_index=True, return_inverse=True)
            pos, nrm, col = pos[first], nrm[first], col[first]
            inverse = inverse.reshape(-1)
            small = len(first) < 65536
            idx = inverse.astype('<u2' if small else '<u4')
            attrs = {}
            for field, arr, ctype, kind, norm in (('POSITION', pos, 5126, 'VEC3', False),
                                                  ('NORMAL', nrm, 5126, 'VEC3', False),
                                                  ('COLOR_0', col, 5121, 'VEC4', True)):
                acc = dict(bufferView=view(np.ascontiguousarray(arr)), componentType=ctype,
                           count=len(arr), type=kind)
                if norm:
                    acc['normalized'] = True
                if field == 'POSITION':
                    acc.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
                attrs[field] = len(accessors)
                accessors.append(acc)
            accessors.append(dict(bufferView=view(idx), componentType=5123 if small else 5125,
                                  count=len(idx), type='SCALAR'))
            node['mesh'] = len(meshes)
            meshes.append(dict(name=key, primitives=[dict(attributes=attrs, indices=len(accessors) - 1,
                                                          material=MATERIALS.index(part['mat']))]))
        mats = [dict(name=m, doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.94))
                for m in MATERIALS]
        mats[1]['emissiveFactor'] = [1, .5, .1]
        doc = dict(asset=dict(version='2.0', generator='Ardent Isle First Flame world'), scene=0,
                   scenes=[dict(nodes=[0])], nodes=nodes, meshes=meshes, materials=mats,
                   bufferViews=views, accessors=accessors, buffers=[dict(byteLength=len(data))])
        js = json.dumps(doc, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        data.extend(b'\0' * (-len(data) % 4))
        glb = struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(data), len(js), 0x4e4f534a) + js
        (ART / (name + '.glb')).write_bytes(glb + struct.pack('<II', len(data), 0x004e4942) + bytes(data))
        return self.triangles()


# ---- Godot text scene ---------------------------------------------------
def num(x):
    x = float(x)
    if abs(x) < 5e-5:
        return '0'
    text = ('%.4f' % x).rstrip('0').rstrip('.')
    return text


def v3(p):
    return 'Vector3(%s, %s, %s)' % tuple(num(c) for c in p)


def xform(basis=None, origin=(0, 0, 0)):
    basis = np.eye(3) if basis is None else np.asarray(basis, dtype=float)
    return 'Transform3D(%s)' % ', '.join(num(c) for c in list(basis.flatten()) + list(origin))


def floats(values):
    return 'PackedFloat32Array(%s)' % ', '.join(num(c) for c in values)


def ints(values):
    return 'PackedInt32Array(%s)' % ', '.join(str(int(c)) for c in values)


def points(values):
    return 'PackedVector3Array(%s)' % ', '.join(num(c) for p in values for c in p)


def colors(values):
    return 'PackedColorArray(%s)' % ', '.join(num(c) for p in values for c in p)


def xforms(values):
    return 'Array[Transform3D]([%s])' % ', '.join(values)


class Scene:
    """Just enough of the .tscn format for static nodes, shapes and instanced scenes."""

    def __init__(self):
        self.ext, self.sub, self.nodes = [], [], []

    def resource(self, kind, path):
        for i, (k, p) in enumerate(self.ext):
            if p == path:
                return 'ExtResource("%d")' % (i + 1)
        self.ext.append((kind, path))
        return 'ExtResource("%d")' % len(self.ext)

    def shape(self, kind, **props):
        self.sub.append((kind, props))
        return 'SubResource("s%d")' % len(self.sub)

    def node(self, name, kind=None, parent=None, instance=None, groups=None, **props):
        self.nodes.append((name, kind, parent, instance, groups, props))
        return name if parent in (None, '.') else parent + '/' + name

    def write(self, path):
        out = ['[gd_scene load_steps=%d format=3]\n' % (len(self.ext) + len(self.sub) + 1)]
        for i, (kind, p) in enumerate(self.ext):
            out.append('[ext_resource type="%s" path="%s" id="%d"]' % (kind, p, i + 1))
        out.append('')
        for i, (kind, props) in enumerate(self.sub):
            out.append('[sub_resource type="%s" id="s%d"]' % (kind, i + 1))
            out.extend('%s = %s' % kv for kv in props.items())
            out.append('')
        for name, kind, parent, instance, groups, props in self.nodes:
            head = '[node name="%s"' % name
            if kind:
                head += ' type="%s"' % kind
            if parent is not None:
                head += ' parent="%s"' % parent
            if instance:
                head += ' instance=%s' % instance
            if groups:
                head += ' groups=[%s]' % ', '.join('"%s"' % g for g in groups)
            out.append(head + ']')
            out.extend('%s = %s' % kv for kv in props.items())
            out.append('')
        Path(path).write_text('\n'.join(out))
