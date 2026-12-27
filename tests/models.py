"""Offline GLB regression checks shared by both modes in browser.py."""
import json
import math
from pathlib import Path
import struct

MEDIA = Path(__file__).resolve().parents[1] / 'site/media'


def unpack(raw):
    assert struct.unpack_from('<4sII', raw) == (b'glTF', 2, len(raw))
    end = 20 + struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:end]), raw[end+8:]


def with_reference(raw):
    doc, binary = unpack(raw)
    doc['images'] = [{'uri': 'https://example.invalid/private/texture.png'}]
    manifest = json.dumps(doc).encode()
    manifest += b' ' * (-len(manifest) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(manifest)+len(binary), len(manifest), b'JSON')
            + manifest + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


def check_pose(kind, raw):
    doc, _ = unpack(raw)
    assert not doc.get('skins') and not doc.get('animations')
    assert not {'KHR_draco_mesh_compression', 'EXT_meshopt_compression'}.intersection(doc.get('extensionsUsed', []))
    prim = doc['meshes'][0]['primitives'][0]
    assert not prim.get('targets') and 'JOINTS_0' not in prim['attributes']
    pos = doc['accessors'][prim['attributes']['POSITION']]
    span = [hi-lo for hi, lo in zip(pos['max'], pos['min'])]
    if kind == 'animation':
        matrix = next(node['matrix'] for node in doc['nodes'] if 'mesh' in node)
        assert abs(matrix[0]) < .001 and abs(matrix[1]-1) < .001, matrix
    elif kind == 'skin':
        # The lower flange stays in place, the upper one swings left.
        assert pos['min'][0] < -1.25 and abs(pos['max'][0]-.47) < .001, pos
        assert abs(pos['min'][1]+1.46) < .001
    elif kind == 'morph':
        assert abs(span[1]-2.92*.46) < .001, span
    else:
        assert all(abs(a-b) < .001 for a, b in zip(span, (2.976, 2.976, .71))), span
    count = doc['accessors'][prim['indices']]['count']
    assert count == 3*(6432 if kind in ('skin', 'morph') else 2776)
    assert all(math.isfinite(x) for x in span)


def check_models(page, export, ready, slider):
    el = page.locator
    el('#example').select_option('meshopt')
    page.wait_for_function("document.querySelector('#modelInfo').textContent.includes('Meshopt')")
    ready()
    page.context.set_offline(True)
    requests = []
    page.context.on('request', lambda r: requests.append(r.url[:128]) if not r.url.startswith(('blob:', 'data:')) else None)

    def pixels():
        page.evaluate('''()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))''')
        return el('#screen').evaluate('c=>c.toDataURL()')

    def load(path):
        el('#importGLB').set_input_files(path)
        page.wait_for_function('''name=>document.querySelector('#title').textContent===name
            || !document.querySelector('#error').hidden''', arg=path.stem)
        assert not el('#error').is_visible(), el('#error').inner_text()
        ready()

    for kind in ['animation', 'skin', 'morph', 'draco', 'meshopt']:
        path = MEDIA / (kind+'.glb')
        load(path)
        if kind in ('animation', 'skin', 'morph'):
            assert el('#spin').inner_text() == 'Play clip'
            before = pixels()
            el('#rate').select_option('2')
            el('#spin').click()
            page.wait_for_function("Number(document.querySelector('#timeline').value)>10")
            el('#spin').click()
            if kind == 'animation':
                el('#clip').select_option('1')
                slider('#timeline', 350)
                assert '0.70' in el('#clipTime').inner_text()
                el('#clip').select_option('0')
            if kind == 'morph':
                slider('#weight', 30)
                assert el('#weightValue').inner_text() == '30%'
                assert before != pixels()
            slider('#timeline', 500 if kind == 'morph' else 250)
            assert pixels() != before, kind
        else:
            assert not el('#motion').is_visible()
            assert kind.lower() in el('#modelInfo').inner_text().lower()
        original = export('glb', 'original-'+kind+'.glb')
        assert original.read_bytes() == path.read_bytes()
        original.unlink()
        output = export('pose')
        check_pose(kind, output.read_bytes())
        pose = output.with_name(kind+'-pose.glb')
        output.replace(pose)
        load(pose)
        assert not el('#motion').is_visible()
        print(kind, 'original and pose verified', flush=True)
    bad = with_reference((MEDIA/'animation.glb').read_bytes())
    el('#importGLB').set_input_files(dict(name='linked.glb', mimeType='model/gltf-binary', buffer=bad))
    el('#error').wait_for(state='visible')
    assert 'Only embedded' in el('#error').inner_text()
    assert el('#title').inner_text() == 'meshopt-pose'
    assert requests == [], requests
    print('No file or network requests during local model imports', flush=True)
