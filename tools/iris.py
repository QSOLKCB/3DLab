"""Generate the original Iris cutout shadow fixture using only Python's standard library."""
import json
import math
from pathlib import Path
import struct
import zlib


def chunk(tag, data):
    return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))


def screen():
    size=256
    raw=bytearray()
    for row in range(size):
        raw.append(0)
        for col in range(size):
            x,y=col-127.5,row-127.5
            r=math.hypot(x,y)
            angle=math.atan2(y,x)+r*.004
            vane=abs(math.sin(6*angle))<.36
            opaque=r<125 and (r<26 or r>112 or vane or 63<r<70)
            rgb=(255,179,72) if 115<r<121 or r<17 or 64<r<68 else (211,79,32)
            raw.extend((*rgb,255 if opaque else 0))
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,6,0,0,0))+
            chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))


def build():
    payload=bytearray()
    views=[]
    accessors=[]

    def view(data):
        views.append(dict(buffer=0,byteOffset=len(payload),byteLength=len(data)))
        payload.extend(data)
        payload.extend(bytes(-len(data)%4))
        return len(views)-1

    def attribute(rows,kind):
        flat=[v for row in rows for v in row]
        accessors.append(dict(bufferView=view(struct.pack('<'+'f'*len(flat),*flat)),componentType=5126,
                              count=len(rows),type=kind,min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows)))))
        return len(accessors)-1

    meshes=[]
    nodes=[]
    def part(name,vertices,material,uv=None):
        attrs=dict(POSITION=attribute(vertices,'VEC3'))
        if uv:
            attrs['TEXCOORD_0']=attribute(uv,'VEC2')
        nodes.append(dict(mesh=len(meshes),name=name))
        meshes.append(dict(name=name,primitives=[dict(attributes=attrs,material=material)]))

    part('Iris',[(x-.5,0,y-.5) for x,y in [(0,0),(0,1),(1,1),(0,0),(1,1),(1,0)]],0,
         [(0,0),(0,1),(1,1),(0,0),(1,1),(1,0)])
    # Centre the local pivot and slide it towards the key light.
    nodes[0]['translation']=[-.22,.62,0]
    for name,r,h,mat in [('Ceramic',1.08,.09,1),('Spindle',.065,.7,2)]:
        vertices=[]
        cx=-.22 if mat==2 else 0
        for i in range(64):
            a,b=math.tau*i/64,math.tau*(i+1)/64
            p=(cx+r*math.cos(a),0,r*math.sin(a))
            q=(cx+r*math.cos(b),0,r*math.sin(b))
            u,v=(p[0],h,p[2]),(q[0],h,q[2])
            vertices.extend([(cx,h,0),v,u,p,u,v,p,v,q,(cx,0,0),p,q])
        part(name,vertices,mat)

    def material(name,rgb):
        return dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=[*rgb,1],metallicFactor=0,roughnessFactor=.8))

    mask=material('Copper grille',[1,1,1])
    mask.update(alphaMode='MASK',alphaCutoff=.5,doubleSided=True)
    mask['pbrMetallicRoughness']['baseColorTexture']=dict(index=0)
    image=view(screen())
    times=attribute([(0,),(1,),(2,)],'SCALAR')
    angles=attribute([(0,0,0,1),(0,.38268343,0,.92387953),(0,0,0,1)],'VEC4')
    doc=dict(asset=dict(version='2.0',generator='QSOL-IMC Iris'),scene=0,scenes=[dict(nodes=[0,1,2])],
             meshes=meshes,nodes=nodes,accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(payload))],
             images=[dict(bufferView=image,mimeType='image/png')],textures=[dict(source=0,sampler=0)],
             samplers=[dict(magFilter=9729,minFilter=9729,wrapS=33071,wrapT=33071)],
             materials=[mask,material('Ivory',[.82,.84,.78]),material('Steel',[.095,.145,.2])],
             animations=[dict(name='Sweep',channels=[dict(sampler=0,target=dict(node=0,path='rotation'))],
                              samplers=[dict(input=times,output=angles)])])
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    return (struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(payload),len(header),b'JSON')+
            header+struct.pack('<I4s',len(payload),b'BIN\0')+payload)


if __name__=='__main__':
    (Path(__file__).resolve().parents[1]/'site/media/iris.glb').write_bytes(build())
