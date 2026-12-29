"""One byte corpus for the CLI, API, SDK and optional offline Chromium import."""
import argparse
from contextlib import contextmanager
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import struct
import zlib
import surfaces
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo

from agents import API, CLI, ROOT, block_network, validators

MEDIA = ROOT/'site/media'
PROJECT = (ROOT/'site/agents/Project.json').read_bytes()
SDK = ['bun', '-e', """import {validate} from './site/agents/sdk.js';
console.log(JSON.stringify(await validate(Bun.file(Bun.argv.at(-1)))));"""]


def encode(doc):
    return json.dumps(doc, separators=(',', ':')).encode()


def digest(raw):
    return sha256(raw).hexdigest()


def archive(models=(), *, project=PROJECT, edit=None):
    """Independent ZIP writer with 3D Lab's original header profile."""
    items = [dict(path=f'models/{i:02}.glb', name='Pièce · 01', size=len(raw), sha256=digest(raw), pose=None)
             for i, raw in enumerate(models, 1)]
    doc = dict(format='3dlab.portable/1', projectSHA256=digest(project), selected=0 if items else None,
               showModel=False, models=items)
    if edit:
        edit(doc)
    buf = BytesIO()
    with ZipFile(buf, 'w') as z:
        for name, data in [('manifest.json', encode(doc)), ('project.json', project)] + [
                (f'models/{i:02}.glb', raw) for i, raw in enumerate(models, 1)]:
            entry = ZipInfo(name)
            entry.create_system = 0
            z.writestr(entry, data)
            entry.external_attr = 0
    return buf.getvalue()


def change(src, edit):
    end = 20+struct.unpack_from('<I', src, 12)[0]
    doc, data = json.loads(src[20:end]), bytearray(src[end+8:])
    edit(doc, data)
    head = encode(doc)
    head += b' ' * (-len(head) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, len(head)+len(data)+28, len(head), b'JSON')+head+
            struct.pack('<I4s', len(data), b'BIN\0')+data)


def replace_value(index, fmt, value, off=0):
    def write(doc, data):
        acc = doc['accessors'][index]
        part = doc['bufferViews'][acc['bufferView']]
        start = part.get('byteOffset', 0) + acc.get('byteOffset', 0)
        struct.pack_into('<'+fmt, data, start+off, value)
    return write


def textured_glb(model, damage=False):
    # Write one 1x1 RGBA pixel without an image library. Damage only the CRC
    # when requested. The surrounding GLB and ZIP metadata remain correct.
    def chunk(kind, body):
        return struct.pack('>I', len(body))+kind+body+struct.pack('>I', zlib.crc32(kind+body))
    image = (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 6, 0, 0, 0))+
             chunk(b'IDAT', zlib.compress(bytes([0, 66, 11, 255, 255])))+chunk(b'IEND', b''))
    if damage:
        image = image[:-13]+bytes([image[-13] ^ 1])+image[-12:]
    def paint(doc, data):
        doc['images'] = [dict(bufferView=len(doc['bufferViews']), mimeType='image/png')]
        doc['textures'] = [dict(source=0)]
        doc['materials'][0].setdefault('pbrMetallicRoughness', {})['baseColorTexture'] = dict(index=0)
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(image)))
        data.extend(image+b'\0'*(-len(image) % 4))
        doc['buffers'][0]['byteLength'] = len(data)
    return change(model, paint)


def sparse_triangle():
    data = bytes([1, 2, 0, 0])+struct.pack('<6f', 1, 0, 0, 0, 1, 0)
    doc = dict(asset={'version': '2.0'}, buffers=[dict(byteLength=len(data))],
               bufferViews=[dict(buffer=0, byteLength=2), dict(buffer=0, byteOffset=4, byteLength=24)],
               accessors=[dict(componentType=5126, type='VEC3', count=3, min=[0, 0, 0], max=[1, 1, 0],
                               sparse=dict(count=2, indices=dict(bufferView=0, componentType=5121),
                                           values=dict(bufferView=1)))],
               nodes=[dict(mesh=0)], meshes=[dict(primitives=[dict(attributes=dict(POSITION=0))])],
               scenes=[dict(nodes=[0])])
    head = encode(doc)
    head += b' ' * (-len(head) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, len(head)+len(data)+28, len(head), b'JSON')+head+
            struct.pack('<I4s', len(data), b'BIN\0')+data)


def cases(preexec):
    models = {p.stem: p.read_bytes() for p in sorted(MEDIA.glob('*.glb'))}
    for name, data in models.items():
        yield name, 'glb', data, True
    sample = subprocess.check_output(['bun', 'examples/portable.js'], cwd=ROOT, preexec_fn=preexec)
    assert digest(sample) == '19c736b02f922b1a4353d7146bd34e08cac73e6b09cd278d9f6c74886190f908'
    yield 'studio', 'zip', sample, True
    yield 'empty', 'zip', archive(), True
    # Freeze the eight-model geometry oracle as the example library grows.
    full = ('animation','draco','foundry','kite','meshopt','morph','skin','swift')
    yield 'full', 'zip', archive([models[name] for name in full]), True
    yield 'cutout-rig', 'zip', archive([models[name] for name in ('iris','lift','lift-packed')]), True
    yield 'duplicates', 'zip', archive([models['skin']]*2), True
    anim = models['animation']
    yield from surfaces.cases(change, sparse_triangle(), archive, models)
    yield 'sparse', 'glb', sparse_triangle(), True
    yield 'texture', 'glb', textured_glb(anim), True
    yield 'texture-crc', 'glb', textured_glb(anim, True), False
    yield 'nested-texture-crc', 'zip', archive([textured_glb(anim, True)]), False
    good = archive([anim])
    for name, offset in [('flags', 6), ('compression', 8), ('crc', 14), ('size', 18), ('name', 30),
                         ('directory', -40), ('count', -12), ('offset', -6)]:
        bad = bytearray(good)
        bad[offset] ^= 1
        yield name, 'zip', bytes(bad), False
    yield 'traversal', 'zip', good.replace(b'models/01.glb', b'../bad/01.glb'), False
    yield 'tail', 'zip', good+b'x', False
    yield 'truncated', 'zip', good[:-1], False
    yield 'ninth', 'zip', archive([models['draco']]*9), False
    yield 'invalid-map', 'zip', archive(project=encode(dict(json.loads(PROJECT), map={}))), False
    yield 'invalid-sound', 'zip', archive(project=encode(dict(json.loads(PROJECT), sounds={}))), False
    for name, edit in [
        ('version', lambda m: m.update(format='3dlab.portable/2')),
        ('selection', lambda m: m.update(selected=1)),
        ('visibility', lambda m: m.update(showModel=1)),
        ('project-hash', lambda m: m.update(projectSHA256='0'*64)),
        ('asset-hash', lambda m: m['models'][0].update(sha256='0'*64)),
        ('asset-path', lambda m: m['models'][0].update(path='models/02.glb')),
        ('asset-name', lambda m: m['models'][0].update(name='../model')),
        ('asset-size', lambda m: m['models'][0].update(size=1)),
        ('clip', lambda m: m['models'][0].update(pose=dict(clip=2, time=0, rate=1, weights=[]))),
        ('time', lambda m: m['models'][0].update(pose=dict(clip=1, time=2.1, rate=1, weights=[]))),
        ('rate', lambda m: m['models'][0].update(pose=dict(clip=0, time=1, rate=3, weights=[]))),
        ('weights', lambda m: m['models'][0].update(pose=dict(clip=-1, time=0, rate=1, weights=[0]))),
    ]:
        yield name, 'zip', archive([anim], edit=edit), False
    for name,blend in [('self',dict(clip=0,weight=.5)),('absent',dict(clip=2,weight=.5)),
                       ('weight',dict(clip=1,weight=1.1)),('null',None)]:
        def bad_blend(m):
            m['models'][0]['pose']=dict(clip=0,time=1,rate=1,weights=[],blend=blend)
        yield 'blend-'+name, 'zip', archive([anim],edit=bad_blend), False
    # Regenerate all CRCs and SHA-256 digests. Corruption of the *last* GLB
    # must cause rejection even if an earlier model was completely valid.
    for name, fixture, edit in [
        ('external', 'animation', lambda d,b: d['buffers'][0].update(uri='https://example.invalid/model')),
        ('url', 'animation', lambda d,b: d.update(extras={'url':'file:///missing'})),
        ('extension', 'animation', lambda d,b: d.update(extensionsUsed=['unsupported'])),
        ('transform', 'animation', lambda d,b: d['nodes'][0].update(translation=[0, 1])),
        ('material', 'animation', lambda d,b: d['meshes'][0]['primitives'][0].update(material=999)),
        ('texture-ref', 'animation', lambda d,b: d['materials'][0].update(normalTexture={'index':999})),
        ('cycle', 'animation', lambda d,b: d['nodes'][0].update(children=[0])),
        ('overflow', 'animation', lambda d,b: d['bufferViews'][0].update(byteOffset=2**32)),
        ('accessor', 'animation', lambda d,b: d['accessors'][0].update(count=3000001)),
        ('position', 'animation', replace_value(0, 'f', float('nan'))),
        ('index', 'animation', replace_value(3, 'H', 60000)),
        ('key-time', 'animation', replace_value(5, 'f', 0, 4)),
        ('key-value', 'animation', replace_value(4, 'f', float('inf'))),
        ('bone', 'skin', replace_value(4, 'H', 99)),
        ('skin-weight', 'skin', replace_value(5, 'f', -0.1)),
        ('morph', 'morph', lambda d,b: d['meshes'][0]['primitives'][0]['targets'][0].update(POSITION=3)),
        ('draco-count', 'draco', lambda d,b: d['accessors'][3].update(count=3)),
        ('draco-data', 'draco', lambda d,b: b.__setitem__(0,0)),
        ('meshopt-range', 'meshopt', lambda d,b: d['bufferViews'][0]['extensions']['EXT_meshopt_compression'].update(byteOffset=2**32)),
        ('meshopt-data', 'meshopt', lambda d,b: b.__setitem__(0,0))
    ]:
        bad = change(models[fixture], edit)
        yield name, 'glb', bad, False
        yield 'nested-'+name, 'zip', archive([models['meshopt'], bad]), False
    # Instancing a mesh increases the geometry budget without increasing file size.
    def instances(d, b):
        d.pop('animations')
        d['nodes'] = [dict(mesh=0) for _ in range(200)]
        d['scenes'][0]['nodes'] = list(range(200))
    large = change(anim, instances)
    yield 'aggregate', 'zip', archive([large]*3), False


def cli_and_agents(path, preexec=None, schemas=None):
    data = path.read_bytes()
    answers = []
    for command, body in [([CLI, 'validate', path], b''), ([CLI, 'validate', '-'], data),
                          (API, data), (SDK+[path], b'')]:
        proc = subprocess.run(command, cwd=ROOT, input=body, capture_output=True, timeout=50, preexec_fn=preexec)
        assert proc.returncode in (0, 2), (path.name, command, proc.stderr[:250])
        if proc.returncode and command[0] == CLI:
            assert not proc.stdout
            answer = json.loads(proc.stderr)
        else:
            assert not proc.stderr, (path.name, command, proc.stderr[:200])
            answer = json.loads(proc.stdout)
        if command[0] == CLI or command == API:
            assert proc.returncode == (0 if answer['ok'] else 2)
        if schemas:
            schemas['result' if answer['ok'] else 'error'].validate(answer)
        answers.append(answer)
    assert all(a == answers[0] for a in answers), (path.name, [str(a)[:180] for a in answers])
    return answers[0]


@contextmanager
def chromium(enabled):
    if not enabled:
        yield None
        return
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        page = browser.new_page()
        page.context.set_offline(True)
        external = []
        page.on('request', lambda r: external.append(r.url[:120]) if r.url.startswith(('http:', 'https:')) else None)
        page.goto((ROOT/'build/3DLab.html').as_uri())
        page.evaluate("""() => {
            const input=document.createElement('input');
            input.type='file';input.id='testBinary';document.body.append(input);
        }""")
        def compare(path, expected):
            page.locator('#testBinary').set_input_files(path)
            result = page.evaluate((ROOT/'tests/binary-browser.js').read_text())
            assert result['sdk'] == expected, (path.name, str(result['sdk'])[:160])
            assert result['opened'] == expected['ok'], (path.name, result.get('reason'))
            if expected['ok']:
                assert result['report'] == expected['result'], path.name
            if result.get('delta') is not None:
                print('Chromium image channel difference', path.name, result['delta'], flush=True)
                assert result['delta'] <= (2 if path.name=='jpeg.glb' else 0)
            assert not external, external
        compare.page = page
        yield compare
        browser.close()


def mutations(count, preexec, browser):
    """Flip one bit at each of N positions in a real single-Draco ZIP."""
    data = archive([(MEDIA/'draco.glb').read_bytes()])
    # The exact same iterator runs in Bun and in a network-disabled browser.
    body = """
        const {validateBinary}=await import(prefix+'agents/sdk.js');
        const {handle}=await import(prefix+'agents/api.js');
        const {unpackProject}=await import(prefix+'src/portable.js');
        await unpackProject(new Blob([raw]));
        for(let i=0;i<count;i++){
          const pos=2+(i*7919)%(raw.length-2), bit=1<<(i%8);
          raw[pos]^=bit;
          const api=await handle(raw), sdk=await validateBinary(raw,'zip');
          if(api.error?.code!=='PORTABLE'||sdk.error?.code!=='PORTABLE')throw Error('Accepted at '+pos);
          let opened=false;
          try{await unpackProject(new Blob([raw]));opened=true;}catch{}
          if(opened)throw Error('Studio accepted at '+pos);
          raw[pos]^=bit;
        }
    """
    script = "const prefix='./site/',raw=await Bun.stdin.bytes(),count="+str(count)+";"+body
    subprocess.run(['bun', '-e', script], input=data, cwd=ROOT, preexec_fn=preexec, timeout=90, check=True)
    if browser:
        browser.page.evaluate("""async ([raw,count])=>{
            const prefix='lab/';
            raw=Uint8Array.from(raw);
        """+body+'}', [list(data), count])
    damaged = bytearray(data)
    for i in range(count):
        pos, bit = 2+(i*7919) % (len(data)-2), 1 << (i % 8)
        damaged[pos] ^= bit
        proc = subprocess.run([CLI, 'validate'], input=damaged, capture_output=True,
                              preexec_fn=preexec, timeout=10)
        assert proc.returncode == 2 and not proc.stdout
        assert json.loads(proc.stderr)['error']['code'] == 'PORTABLE'
        damaged[pos] ^= bit
    print(count, 'single-bit ZIP mutations rejected across all enabled interfaces', flush=True)


def limits(folder, preexec):
    """Exercise the inclusive byte ceilings through both native input modes and Bun."""
    def expand(doc, data):
        doc['buffers'][0]['byteLength'] = 32*1024**2
        aligned = (len(encode(doc))+3)//4*4
        target = 32*1024**2-28-aligned
        doc['buffers'][0]['byteLength'] = target
        data.extend(bytes(target-len(data)))

    path = folder/'maximum.glb'
    model = change((MEDIA/'animation.glb').read_bytes(), expand)
    assert len(model) == 32*1024**2
    path.write_bytes(model)
    assert cli_and_agents(path, preexec)['ok']
    path.write_bytes(model+b'x')
    assert cli_and_agents(path, preexec)['error']['code'] == 'SIZE'
    path.unlink()
    path = folder/'maximum.zip'
    path.write_bytes(archive([model, model]))
    assert cli_and_agents(path, preexec)['result']['modelBytes'] == 64*1024**2
    path.write_bytes(archive([model, model, b'x']))
    assert cli_and_agents(path, preexec)['error']['code'] == 'PORTABLE'
    path.unlink()
    print('Native, API and SDK byte limits matched at 32 MiB, 64 MiB and one byte over', flush=True)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mutations', type=int, default=0)
    parser.add_argument('--limits', action='store_true')
    parser.add_argument('--browser', action='store_true')
    parser.add_argument('--offline', action='store_true')
    parser.add_argument('--schemas', action='store_true')
    args = parser.parse_args()
    preexec = block_network if args.offline else None
    schemas = validators(args.schemas)
    valid = rejected = 0
    with TemporaryDirectory() as temp, chromium(args.browser) as compare:
        for name, kind, data, ok in cases(preexec):
            path = Path(temp)/f'{name}.{kind}'
            path.write_bytes(data)
            answer = cli_and_agents(path, preexec, schemas)
            assert answer['ok'] == ok, (name, answer)
            if ok:
                valid += 1
                result = answer['result']
                surfaces.verify(name, result)
                if kind == 'glb':
                    assert result['sha256'] == digest(data) and result['size'] == len(data)
                if name == 'chart':
                    assert data == (ROOT/'site/agents/Surface.glb').read_bytes()
                if name == 'full':
                    assert len(result['models']) == 8 and result['triangles'] == 48488 and result['vertices'] == 76617
                if name == 'studio':
                    assert result['selected'] == 2 and result['models'][2]['pose']['weights'] == [.61]
            else:
                rejected += 1
                assert answer['error']['code'] == ('PORTABLE' if kind == 'zip' else 'GLB')
                assert 'result' not in answer
            if compare:
                compare(path, answer)
            assert path.read_bytes() == data
            path.unlink()
        if args.mutations:
            mutations(args.mutations, preexec, compare)
        if args.limits:
            limits(Path(temp), preexec)
        assert not list(Path(temp).iterdir())
    print('API, SDK, Rust file and stdin' + (', offline Chromium studio and SDK' if args.browser else ''),
          '· accepted', valid, '· rejected', rejected, '· sockets blocked', args.offline)


if __name__ == '__main__':
    run()
