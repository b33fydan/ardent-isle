"""Faceted cardstock with explicit crease lines, printed grain and named 3D pivots."""
import json
import math
from pathlib import Path
import struct
import numpy as np

ART = Path(__file__).resolve().parents[1] / 'art'
TAU = math.tau
def vec(*coords):
    return np.array(coords, dtype=float)
X, Y, Z = np.eye(3)

def unit(v):
    return v / max(1e-8, np.linalg.norm(v))

def ink(hex_code):
    return (np.frombuffer(bytes.fromhex(hex_code), dtype=np.uint8) / 255.0) ** 2.15

class Paper:
    def __init__(self):
        self.parts = {}
        self.part('Root')

    def part(self, name, pivot=(0,0,0), parent='Root', glow=False):
        self.parts[name] = dict(pivot=np.array(pivot), parent=parent, glow=glow, faces=[])
        self.faces = self.parts[name]['faces']

    def tri(self, a,b,c, color, outward=None, shade=1):
        a,b,c = map(np.asarray, (a,b,c))
        n = unit(np.cross(b-a,c-a))
        if n.dot(n) < .5:
            return
        if outward is not None and n.dot(outward)<0:
            b,c = c,b
            n = -n
        uv = [(2,1),(0,2),(0,1)][np.argmax(abs(n))]
        rgb = (ink(color) if isinstance(color,str) else color) * shade
        for p in (a,b,c):
            self.faces.append([*p,*n,*rgb,p[uv[0]]*.66,p[uv[1]]*.66])

    def quad(self, a,b,c,d, color, normal=None, shade=1):
        self.tri(a,b,c,color,normal,shade)
        self.tri(a,c,d,color,normal,shade)

    def path(self, points, radii, color, sides=7, across=X, cap=True):
        """Paper tube around a bent spine with elliptical sections."""
        pts = np.asarray(points)
        rows = []
        axis = across
        for i,p in enumerate(pts):
            direction = unit(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)])
            if abs(direction.dot(axis))>.98:
                axis = Z if abs(direction.dot(Z))<.9 else Y
            side = unit(np.cross(direction,axis))
            axis = np.cross(side,direction)
            r = radii[i]
            h,w = (r,r) if np.isscalar(r) else r
            rows.append([p + axis*h*math.cos(TAU*(j+.5)/sides) +
                         side*w*math.sin(TAU*(j+.5)/sides) for j in range(sides)])
        for k,(lo,hi) in enumerate(zip(rows,rows[1:])):
            col = color[k] if isinstance(color,list) else color
            for j in range(sides):
                prev = j-1
                self.quad(lo[prev],lo[j],hi[j],hi[prev],col,lo[j]-pts[k],1-.045*(j%2))
        if cap:
            for i,sign in ((0,-1),(-1,1)):
                col = color[i] if isinstance(color,list) else color
                for j in range(sides):
                    self.tri(pts[i],rows[i][j-1],rows[i][j],col,pts[i]-pts[i-sign])

    def oval(self, at, size, color, sides=9, up=Y, axis=X, square=False):
        rx,ry,rz = size
        rings = [(-1,.68),(-.72,1),(.62,1),(1,.64)] if square else [(-1,.32),(-.59,.84),(.08,1),(.68,.81),(1,.26)]
        self.path([np.asarray(at)+up*y*ry for y,r in rings],
                  [(rx*r,rz*r) for y,r in rings],color,sides,axis)

    def plate(self, rim, peak, color, normal, thickness=.016):
        """Faceted front and cut paper edge."""
        rgb = ink(color)
        for i,p in enumerate(rim):
            q = rim[i-1]
            self.tri(p,q,peak,rgb,normal,.94 if i%3==0 else 1)
            self.quad(p,q,q-normal*thickness,p-normal*thickness,rgb,None,.63)

    def plume(self, root, tip, width, color, normal=Z, curl=0, lift=.10, split=True):
        a,b = np.asarray(root),np.asarray(tip)
        d = b-a
        across = unit(np.cross(normal,d))
        face = unit(np.cross(d,across))
        rows = [(.0,.16),(.25,.47),(.54,.51),(.78,.37),(.94,.13),(1,.012)]
        # Taper both facets into a sharp tip. A slit breaks the outer vane.
        last = None
        for i,(t,w) in enumerate(rows):
            mid = a+d*t+across*curl*width*4*t*(1-t)
            seam = mid+face*width*lift*(.3+.7*math.sin(t*math.pi))
            row = [mid-across*width*w, seam, mid+across*width*w]
            if last:
                self.quad(last[0],row[0],row[1],last[1],color,face,.82)
                if split and i == 3:
                    nick = last[2]*.48+row[2]*.52-across*width*.17-d*.11
                    self.tri(last[1],row[1],nick,color,face,1.06)
                    self.tri(last[1],nick,last[2],color,face)
                    self.tri(row[1],row[2],nick,color,face,.95)
                else:
                    self.quad(last[1],row[1],row[2],last[2],color,face,1.06)
                if split:
                    for edge in (0,2):
                        p,q = last[edge],row[edge]
                        self.quad(p,q,q-face*.017,p-face*.017,color,None,.65)
            last = row

    def save(self, name):
        views, accessors, nodes, meshes = [],[],[],[]
        data = bytearray()
        index = {key:i for i,key in enumerate(self.parts)}
        for key, part in self.parts.items():
            pivot = part['pivot']
            children = [index[k] for k,p in self.parts.items() if k != key and p['parent']==key]
            node = dict(name=key, translation=(pivot-self.parts[part['parent']]['pivot']).tolist())
            if children:
                node['children']=children
            nodes.append(node)
            if not part['faces']:
                continue
            verts = np.array(part['faces'],dtype='<f4')
            verts[:,:3] -= pivot
            attrs = {}
            for field,lo,hi in [('POSITION',0,3),('NORMAL',3,6),('COLOR_0',6,9),('TEXCOORD_0',9,11)]:
                col = verts[:,lo:hi]
                acc = dict(bufferView=len(views),componentType=5126,count=len(verts),type='VEC'+str(hi-lo))
                if field=='POSITION':
                    acc.update(min=col.min(0).tolist(),max=col.max(0).tolist())
                views.append(dict(buffer=0,byteLength=col.nbytes,byteOffset=len(data)))
                data.extend(col.tobytes())
                attrs[field]=len(accessors)
                accessors.append(acc)
            node['mesh']=len(meshes)
            meshes.append(dict(primitives=[dict(attributes=attrs,material=int(part['glow']))]))
        mat = dict(name='Fibre',doubleSided=True,normalTexture=dict(index=1,scale=.57),
                   pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.94))
        lit = dict(name='Coal',doubleSided=True,emissiveFactor=[1,.38,.042],pbrMetallicRoughness=dict(metallicFactor=0))
        doc = dict(asset=dict(version='2.0',generator='Ardent Isle'),scene=0,scenes=[dict(nodes=[0])],
                   nodes=nodes,meshes=meshes,materials=[mat,lit],
                   textures=[dict(source=0),dict(source=1)],images=[dict(uri='cardstock.png'),dict(uri='cardstock-relief.png')],
                   bufferViews=views,accessors=accessors,buffers=[dict(byteLength=len(data))])
        js=json.dumps(doc,separators=(',',':')).encode()
        js+=b' '*(-len(js)%4)
        glb=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(data),len(js),0x4e4f534a)+js
        (ART/(name+'.glb')).write_bytes(glb+struct.pack('<II',len(data),0x004e4942)+data)
