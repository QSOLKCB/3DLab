"""Round-trip a studio project through a second, offline Chromium process."""
import base64
from contextlib import contextmanager
from functools import partial
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
import os
from pathlib import Path
import shutil
import struct
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from models import MEDIA, unpack

ROOT = MEDIA.parents[1]
SOFTWARE = bool(os.getenv('SOFTWARE'))


def textured_kite(page):
    # Add a tiny, asymmetric embedded image to the five-material Blender model.
    uri = page.evaluate("""() => {
        const c=document.createElement('canvas'),ctx=c.getContext('2d');
        c.width=c.height=4;
        ctx.fillStyle='#f38121';ctx.fillRect(0,0,4,4);
        ctx.fillStyle='#1264b0';ctx.fillRect(0,0,2,3);
        return c.toDataURL();
    }""")
    png = base64.b64decode(uri.split(',')[1])
    doc, binary = unpack((MEDIA/'kite.glb').read_bytes())
    doc['images'] = [{'bufferView': len(doc['bufferViews']), 'mimeType': 'image/png'}]
    doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(png)})
    doc['textures'] = [{'source': 0}]
    doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture'] = {'index': 0}
    binary += png + b'\0' * (-len(png) % 4)
    doc['buffers'][0]['byteLength'] = len(binary)
    manifest = json.dumps(doc).encode()
    manifest += b' ' * (-len(manifest) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(manifest)+len(binary), len(manifest), b'JSON')
            + manifest + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


@contextmanager
def session(playwright, url, offline=False):
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    try:
        page = browser.new_page(viewport={'width': 1280, 'height': 840}, accept_downloads=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        if SOFTWARE:
            page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext=function(k,...args){
                return k==='webgl2'?null:get.call(this,k,...args)
              };""")
        if offline:
            page.context.set_offline(True)
            page.context.on('request', lambda r: errors.append(r.url[:160])
                if r.url != url and not r.url.startswith(('blob:', 'data:')) else None)
        page.goto(url if offline else url+'#studio')
        if offline:
            page.wait_for_selector('#screen[data-scene=road]')
        else:
            ready(page)
        assert page.locator('#screen').get_attribute('data-renderer') == ('software' if SOFTWARE else 'webgl2')
        yield page
        assert not errors, errors
    finally:
        browser.close()


def ready(page, name=None):
    page.wait_for_function("""name => !document.querySelector('#error').hidden ||
        (document.querySelector('#screen').dataset.scene==='studio' &&
        (!name || document.querySelector('#title').textContent===name))""", arg=name)
    assert not page.locator('#error').is_visible(), page.locator('#error').inner_text()


def download(page, button):
    # Pace the burst of paired pose/source downloads on Chromium 161.
    page.wait_for_timeout(150)
    with page.expect_download() as result:
        page.locator('#'+button).click()
    return result.value.path().read_bytes()


def export(page, button):
    page.locator('#export').click()
    return download(page, button)


def slider(page, selector, value):
    page.locator(selector).evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"))}', value)


def snapshot(page, index, name):
    el = page.locator
    el('#modelSlot').select_option(str(index))
    ready(page, name)
    assert len(el('#dimensions').inner_text()) > 10
    # Re-export from decoded Three.js meshes, independently of Original GLB.
    doc, binary = unpack(export(page, 'pose'))
    assert doc['materials'] and all('material' in prim for mesh in doc['meshes'] for prim in mesh['primitives'])
    if name == 'Kite – paint':
        assert len(doc['materials']) == 5 and doc['textures'] and doc['images']
    return {
        'dimensions': el('#dimensions').inner_text(), 'info': el('#modelInfo').inner_text(),
        'materials': doc['materials'], 'textures': doc.get('textures'), 'samplers': doc.get('samplers'),
        'primitives': [m['primitives'] for m in doc['meshes']],
        'bounds': doc['accessors'], 'transforms': [n.get('matrix') for n in doc['nodes']],
        'geometry and embedded images': hashlib.sha256(binary).hexdigest(),
        'source': hashlib.sha256(export(page, 'glb')).hexdigest(),
    }


def package(page):
    page.locator('#export').click()
    page.locator('#portable').click()
    return page.locator('#packageModels input')


def run(p, clean):
    files = [MEDIA/(key+'.glb') for key in ['animation', 'skin', 'morph', 'draco', 'meshopt']]
    names = [path.stem for path in files] + ['Kite – paint']
    handler = partial(SimpleHTTPRequestHandler, directory=ROOT/'site')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with session(p, f'http://127.0.0.1:{server.server_port}/') as page:
            el = page.locator
            slider(page, '[data-key=sun]', 147)
            el('#sound').click()
            slider(page, '#fx-duration', 800)
            el('#applySound').click()
            el('nav a[href="#editor"]').click()
            el('#grid').wait_for(state='visible')
            el('#grid').press('Enter')  # Wall at (1, 1), away from the relays
            el('#importGLB').set_input_files(files + [MEDIA/'swift.glb'])
            ready(page, names[0])
            kite = textured_kite(page)
            el('#appendGLB').set_input_files(dict(name=names[-1]+'.glb', mimeType='model/gltf-binary', buffer=kite))
            ready(page, names[-1])
            for index in range(3):
                el('#modelSlot').select_option(str(index))
                ready(page, names[index])
                if index == 0:
                    el('#clip').select_option('1')
                    el('#rate').select_option('0.5')
                slider(page, '#timeline', 350)
                if index == 2:
                    slider(page, '#weight', 61)
            slots = [0, 1, 2, 3, 4, 6]
            before = [snapshot(page, i, name) for i, name in zip(slots, names)]
            el('#modelSlot').select_option('2')
            ready(page, 'morph')
            assert el('#weight').input_value() == '61'
            boxes = package(page)
            assert boxes.count() == 7
            boxes.nth(5).uncheck()
            data = download(page, 'savePackage')
            settings = json.loads(export(page, 'projectJSON'))
            assert settings['config']['studio']['sun'] == 147
            assert settings['sounds']['shot']['duration'] == 800
            assert settings['map']['rows'][1].startswith('##')
        server.shutdown()

    with ZipFile(BytesIO(data)) as z:
        assert z.testzip() is None and len(z.namelist()) == 8
        manifest = json.loads(z.read('manifest.json'))
        assert manifest['selected'] == 2 and json.loads(z.read('project.json')) == settings
        assert [item['name'] for item in manifest['models']] == names
        for i, original in enumerate([path.read_bytes() for path in files] + [kite]):
            assert z.read(f'models/{i+1:02}.glb') == original

    # The server is stopped and the source browser closed. Copy only the
    # standalone app and the project into the empty destination.
    html = clean/'3DLab.html'
    shutil.copyfile(ROOT/'build/3DLab.html', html)
    archive = clean/'transfer.zip'
    archive.write_bytes(data)
    if '--agents' in sys.argv:
        from binary import cli_and_agents, block_network
        validation = cli_and_agents(archive, block_network)
        assert validation['ok'] and validation['result']['selected'] == 2
        for item, entry in zip(validation['result']['models'], manifest['models'], strict=True):
            for key in ('size', 'path', 'name', 'sha256', 'pose'):
                assert item[key] == entry[key]
    with session(p, html.as_uri(), offline=True) as page:
        el = page.locator
        assert el('#modelSlot').count() == 0
        el('#export').click()
        with page.expect_file_chooser() as chooser:
            el('#openProject').click()
        chooser.value.set_files(archive)
        ready(page, 'morph')
        assert el('#modelSlot').input_value() == '2' and el('#modelSlot option').count() == len(names)
        assert el('#weight').input_value() == '61' and el('#timeline').input_value() == '350'
        if '--agents' in sys.argv:
            loaded = page.evaluate("""async () => {
                const {models}=await import('lab/src/model.js');
                return models().map(m=>m.info);
            }""")
            assert loaded == [m['info'] for m in validation['result']['models']]
            print('Browser export matched across studio, API, SDK and Rust', validation['result']['triangles'], 'triangles')
        assert el('[data-key=sun]').input_value() == '147'
        for i, name in enumerate(names):
            after = snapshot(page, i, name)
            for key in before[i]:
                assert after[key] == before[i][key], (name, key)
            if SOFTWARE and name == 'Kite – paint':
                def pixels():
                    page.evaluate('() => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
                    return el('#screen').evaluate('c=>c.toDataURL()')
                painted = pixels()
                el('#softwareTextures').uncheck()
                assert pixels() != painted
                el('#softwareTextures').check()
                assert pixels() == painted
            if i == 0:
                assert el('#clip').input_value() == '1' and el('#rate').input_value() == '0.5'
            print(name, after['dimensions'], len(after['materials']), 'materials matched', flush=True)
        el('#modelSlot').select_option('2')
        ready(page, 'morph')
        package(page)
        assert download(page, 'savePackage') == data
        # An invalid pose on the last model must leave the entire library intact.
        with ZipFile(BytesIO(data)) as z, ZipFile(clean/'bad.zip', 'w') as out:
            manifest['models'][-1]['pose'] = {'clip': 99, 'time': 0, 'rate': 1, 'weights': []}
            for entry in z.infolist():
                raw = json.dumps(manifest).encode() if entry.filename == 'manifest.json' else z.read(entry)
                out.writestr(entry, raw)
                entry.external_attr = 0  # Keep the original ZIP profile (no Unix file mode).
        if '--agents' in sys.argv:
            assert cli_and_agents(clean/'bad.zip', block_network)['error']['code'] == 'PORTABLE'
        el('#importProject').set_input_files(clean/'bad.zip')
        el('#error').wait_for(state='visible')
        assert 'Invalid saved model pose' in el('#error').inner_text(), el('#error').inner_text()
        assert el('#modelSlot').input_value() == '2' and el('#modelSlot option').count() == len(names)
        assert json.loads(export(page, 'projectJSON')) == settings
        page.set_viewport_size({'width': 390, 'height': 780})
        boxes = package(page)
        boxes.nth(2).uncheck()
        assert 'animation.glb' in el('#packageHint').inner_text()
        for box in boxes.all():
            box.uncheck()
        assert el('#packagePanel').evaluate('e=>e.scrollWidth===e.clientWidth')
        empty = download(page, 'savePackage')
        el('#viewport').evaluate('''(viewport, bytes) => {
            const transfer = new DataTransfer();
            transfer.items.add(new File([new Uint8Array(bytes)], 'empty.zip'));
            viewport.dispatchEvent(new DragEvent('drop', {dataTransfer:transfer}));
        }''', list(empty))
        el('#modelSlot').wait_for(state='detached')
        ready(page)
        assert el('[data-key=asset]').input_value() == 'Loadout'
        assert json.loads(export(page, 'projectJSON')) == settings
    print('Clean offline round trip passed, no external requests. Renderer', 'software' if SOFTWARE else 'WebGL 2')


if __name__=="__main__":
    with TemporaryDirectory() as temp, sync_playwright() as playwright:
        run(playwright, Path(temp))
