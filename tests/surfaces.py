"""Small, independently specified images and world transforms for tests/binary.py."""
from base64 import b64decode
from hashlib import sha256
import struct
import zlib

# Original 3 x 2 test chart, encoded once as a progressive 4:4:4 JPEG.
JPEG = b64decode('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wgARCAACAAMDAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAABv/EABUBAQEAAAAAAAAAAAAAAAAAAAMH/9oADAMBAAIQAxAAAAFnKD//xAAWEAEBAQAAAAAAAAAAAAAAAAAFBAb/2gAIAQEAAQUCzJZlQX//xAAZEQADAAMAAAAAAAAAAAAAAAABAgMAQrL/2gAIAQMBAT8BtNGKkjVeRn//xAAfEQABBAAHAAAAAAAAAAAAAAABAgMFQQAEBhEhMWH/2gAIAQIBAT8B1TMSLEu+hrMLSN6UodgE3Z5PuP/EABsQAAICAwEAAAAAAAAAAAAAAAEDAgQAESEF/9oACAEBAAY/Aqb7XnVnMK+zmqMidHQ7n//EABgQAQEAAwAAAAAAAAAAAAAAAAERACFx/9oACAEBAAE/IYuLBklEXQBwz//aAAwDAQACAAMAAAAQf//EABYRAQEBAAAAAAAAAAAAAAAAAAEAQf/aAAgBAwEBPxAga6hf/8QAGBEBAQADAAAAAAAAAAAAAAAAAREAITH/2gAIAQIBAT8QjypglQQBUU6pXa5//8QAFxABAQEBAAAAAAAAAAAAAAAAASEAEf/aAAgBAQABPxDh1lshE0DhYAQN/9k=')
RGBA = bytes([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 64, 128, 192, 255])


def png(damaged=False, side=2):
    def chunk(kind, b):
        return struct.pack('>I', len(b))+kind+b+struct.pack('>I', zlib.crc32(kind+b))
    data = b'\0'+RGBA[:8]+b'\0'+RGBA[8:]
    if damaged:
        data = b'\x07'+data[1:]  # impossible PNG filter, correct zlib checksum and CRC
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB', side, side, 8, 6, 0, 0, 0))+
            chunk(b'IDAT', zlib.compress(data))+chunk(b'IEND', b''))


def paint(image, mime='image/png', unlit=False):
    def edit(doc, data):
        uv = struct.pack('<6f', 0,0,1,0,0,1)
        doc['meshes'][0]['primitives'][0]['attributes']['TEXCOORD_0'] = len(doc['accessors'])
        doc['accessors'].append(dict(bufferView=len(doc['bufferViews']), componentType=5126, type='VEC2', count=3))
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(uv)))
        data.extend(uv)
        doc['images'] = [dict(bufferView=len(doc['bufferViews']), mimeType=mime)]
        doc['textures'] = [dict(source=0, sampler=0)]
        doc['samplers'] = [dict(magFilter=9728, wrapS=33648, wrapT=33071)]
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(image)))
        data.extend(image+b'\0'*(-len(image) % 4))
        doc['buffers'][0]['byteLength'] = len(data)
        ext = 'KHR_materials_unlit' if unlit else 'KHR_materials_emissive_strength'
        doc['extensionsUsed'] = [ext, 'KHR_texture_transform']
        tex = dict(index=0)
        color = dict(index=0, extensions={'KHR_texture_transform': dict(offset=[0.125, 0.125], scale=[.25, .25])})
        doc['materials'] = [dict(name='Probe', doubleSided=True, alphaMode='MASK', alphaCutoff=.55,
            pbrMetallicRoughness=dict(baseColorFactor=[.6, .7, .8, .5], metallicFactor=.5, roughnessFactor=.75,
                                      baseColorTexture=color, metallicRoughnessTexture=tex),
            emissiveFactor=[.5, .5, .5], emissiveTexture=tex, normalTexture=dict(index=0, scale=.5),
            occlusionTexture=dict(index=0, strength=.25), extensions={ext: {} if unlit else dict(emissiveStrength=2)} )]
        doc['meshes'][0]['primitives'][0]['material'] = 0
    return edit


def cases(change, sparse, archive, models):
    def hierarchy(doc, _):
        doc['nodes'] = [dict(translation=[5, -2, 1], rotation=[0, 0, 2**-.5, 2**-.5], children=[1]),
                        dict(mesh=0, matrix=[-2,0,0,0,0,3,0,0,0,0,1,0,1,4,2,1])]
    base = change(sparse, hierarchy)
    # The baked Draco pose has a one-ulp homogeneous-coordinate residual.
    yield 'baked-affine', 'glb', change(base, lambda d,b: d['nodes'][1]['matrix'].__setitem__(15, .9999999999999999)), True
    yield 'hierarchy', 'glb', base, True
    chart = change(base, paint(png()))
    jpeg = change(base, paint(JPEG, 'image/jpeg'))
    yield 'chart', 'glb', chart, True
    yield 'unlit', 'glb', change(base, paint(png(), unlit=True)), True
    yield 'jpeg', 'glb', jpeg, True
    tagged = JPEG[:2]+bytes([255, 254, 0, 3, 65])+JPEG[2:]
    padded = tagged+bytes(-len(tagged)%4)
    assert len(padded)>len(tagged)
    yield 'aligned-jpeg', 'glb', change(base, paint(padded,'image/jpeg')), True
    aligned = png()+bytes(-len(png())%4)
    assert len(aligned)>len(png())
    yield 'aligned-png', 'glb', change(base, paint(aligned)), True
    yield 'surfaces', 'zip', archive([chart, jpeg]), True
    yield 'skin-world', 'glb', change(models['skin'], lambda d,b: d['nodes'][1].update(translation=[2, 1, 0])), True
    yield 'morph-weight', 'glb', change(models['morph'], lambda d,b: d['nodes'][0].update(weights=[.7])), True
    for name, model, edit in [
        ('png-junk', sparse, paint(aligned[:-1]+b'x')),
        ('png-trailing', sparse, paint(aligned+bytes(4))),
        ('jpeg-trailing', sparse, paint(padded+bytes(4),'image/jpeg')),
        ('png-filter', sparse, paint(png(True))),
        ('png-limit', sparse, paint(png(side=8192))),
        ('jpeg-entropy', sparse, paint(JPEG[:JPEG.index(b'\xff\xda')+12]+b'\xff\xd9','image/jpeg')),
        ('sampler', chart, lambda d,b: d['samplers'][0].update(wrapS=9)),
        ('color', chart, lambda d,b: d['materials'][0]['pbrMetallicRoughness'].update(baseColorFactor=[2,1,1,1])),
        ('alpha', chart, lambda d,b: d['materials'][0].update(alphaMode='CUT')),
        ('uv', chart, lambda d,b: d['materials'][0]['normalTexture'].update(texCoord=-1)),
        ('roughness', chart, lambda d,b: d['materials'][0]['pbrMetallicRoughness'].update(roughnessFactor=-.1)),
        ('collapsed', sparse, lambda d,b: d['nodes'][0].update(scale=[0,0,0])),
        ('quat', sparse, lambda d,b: d['nodes'][0].update(rotation=[0,0,0,0])),
        ('perspective', base, lambda d,b: d['nodes'][1]['matrix'].__setitem__(15, .999)),
        ('matrix-trs', base, lambda d,b: d['nodes'][1].update(scale=[2,2,2])),
        ('morph-count', models['morph'], lambda d,b: d['nodes'][0].update(weights=[.25,.5])),
    ]:
        bad = change(model, edit)
        yield name, 'glb', bad, False
        yield 'nested-'+name, 'zip', archive([chart, bad]), False


def verify(name, result):
    if name == 'hierarchy':
        assert result['info']['bounds'] == dict(min=[-2,-3,3], max=[1,-1,3], size=[3,2,0])
    if name in ('chart','unlit'):
        info = result['info']
        assert info['images'] == [dict(mimeType='image/png', width=2, height=2, rgbaSHA256=sha256(RGBA).hexdigest())]
        sample = info['materials'][0]['sample']
        assert sample['baseColor'] == [.6, 0, 0, .5] and sample['discard']
        if name == 'unlit':
            assert sample['lit'] is None
        else:
            lit = sample['lit']
            assert lit['metallic'] == round(.5*192/255, 6) and lit['roughness'] == round(.75*128/255, 6)
            assert lit['occlusion'] == round(.75+.25*64/255, 6)
            assert lit['emissive'] == [round(((x/255+.055)/1.055)**2.4,6) for x in (64,128,192)]
