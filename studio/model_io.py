"""Export a studio model with paths relative to the shared paper stock."""
from pathlib import Path
import struct
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'tools'))
import paper


def save_model(mesh, name):
    # The shared generator normally places meshes beside the paper stock.
    # Resolve the texture URIs relative to the studio subdirectory instead.
    paper.ART=HERE
    mesh.save(name)
    path=HERE/(name+'.glb')
    data=path.read_bytes()
    n=struct.unpack_from('<I',data,12)[0]
    doc=data[20:20+n].replace(b'"uri":"cardstock',b'"uri":"../art/cardstock')
    doc+=b' '*(-len(doc)%4)
    header=struct.pack('<4sIIII',b'glTF',2,len(data)+len(doc)-n,len(doc),0x4e4f534a)
    path.write_bytes(header+doc+data[20+n:])
