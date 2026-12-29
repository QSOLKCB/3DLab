"""R006. Edit over HTTP and restore the exact project in an offline browser."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import sync_playwright
from portable import ROOT, SOFTWARE, session, export, package, download
from binary import cli_and_agents, block_network

OUT=ROOT/'build/world'/('software' if SOFTWARE else 'webgl')
OUT.mkdir(parents=True,exist_ok=True)


def exposed_wall(page):
    # A ray at 2 m clears the beacon base and misses its central post.
    # It must hit the centre wall at z ~= 14, before the rear wall at z ~= 10.
    hits=page.evaluate("""async()=>{
        const T=await import('three');
        const {flagArena}=await import('./src/arena.js');
        const {GLTFExporter}=await import('./vendor/three/exporters/GLTFExporter.js');
        const {GLTFLoader}=await import('./vendor/three/loaders/GLTFLoader.js');
        const rows=['#######','#....E#','#.###.#','#.###.#','#.###.#','#..S..#','#######'];
        const root=new T.Group();
        flagArena(root,{w:7,h:7,cells:rows.join('')},{},[[3,4,'amber']]);
        const ray=new T.Raycaster(new T.Vector3(13,2,20),new T.Vector3(0,0,-1));
        function hit(scene){
            scene.updateMatrixWorld(true);
            return ray.intersectObject(scene,true)[0].point.z;
        }
        const bytes=await new GLTFExporter().parseAsync(root,{binary:true});
        const loaded=await new GLTFLoader().parseAsync(bytes,'');
        return [hit(root),hit(loaded.scene)];
    }""")
    print('Centre wall Z in scene and GLB',hits,flush=True)
    assert all(13.9<z<14.1 for z in hits),hits


def edit(page):
    el=page.locator
    el('nav a[href="#editor"]').click()
    el('#grid').wait_for()
    el('#showRoute').check()
    box=el('#grid').bounding_box()
    unit=min(box['width']/15,box['height']/11)

    def cell(x,y):
        return box['x']+box['width']/2+(x-7)*unit,box['y']+box['height']/2+(y-5)*unit

    def brush(kind):
        el(f'[data-tile="{kind}"]').click()

    brush('slate')
    el('#fillCell').click()
    assert el('#hierarchy option').count()>10
    el('#undo').click()
    brush('moss')
    page.mouse.move(*cell(6,8))
    page.mouse.down()
    page.mouse.move(*cell(8,8))
    page.mouse.up()
    assert el('#hierarchy option').count()==4
    page.keyboard.press('Control+z')
    assert el('#hierarchy option').count()==1
    page.keyboard.press('Control+Shift+z')
    assert el('#hierarchy option').count()==4
    for kind,x,y in [('slate',7,7),('pine',5,7),('pine',9,7),('crate',4,7),
                     ('crate',10,7),('amber',3,9),('cyan',10,9)]:
        brush(kind)
        page.mouse.click(*cell(x,y))
    el('#hierarchy').select_option(label='Amber · 3, 9')
    el('#moveCell').click()
    page.mouse.click(*cell(7,9))
    assert 'empty floor' in el('#check').inner_text()
    page.mouse.click(*cell(5,8))
    el('#removeCell').click()
    el('#undo').click()
    el('#hierarchy').select_option(label='Amber · 5, 8')
    el('#collisionOnly').check()
    assert '34 steps' in el('#check').inner_text()
    el('#collisionOnly').uncheck()
    page.mouse.move(0,0)
    page.screenshot(path=OUT/'editor.png')
    data=export(page,'projectJSON')
    (OUT/'Signal-Grove.json').write_bytes(data)
    doc=json.loads(data)
    assert len(doc['world'])==10 and [5,8,'amber'] in doc['world']
    assert json.loads(export(page,'json'))==doc['map']
    package(page)
    blob=download(page,'savePackage')
    path=OUT/'world.zip'
    path.write_bytes(blob)
    assert cli_and_agents(path,block_network)['ok']
    return data,blob


def restore(page,data,blob):
    el=page.locator
    el('#importProject').set_input_files(dict(name='world.zip',mimeType='application/zip',buffer=blob))
    el('#hierarchy').wait_for()
    assert el('#hierarchy option').count()==11 and el('#undo').is_disabled()
    assert export(page,'projectJSON')==data
    package(page)
    assert download(page,'savePackage')==blob
    bad=json.loads(data)
    bad['world'].append([7,9,'pine'])
    el('#importProject').set_input_files(dict(name='bad.json',mimeType='application/json',buffer=json.dumps(bad).encode()))
    el('#error').wait_for(state='visible')
    assert 'Invalid world' in el('#error').inner_text()
    assert export(page,'projectJSON')==data
    el('#try').click()
    el('#screen[data-scene=flag]').wait_for()
    def inspect(name):
        el('#screen').screenshot(path=OUT/(name+'.png'))
        el('#metrics').evaluate('e=>e.parentElement.open=true')
        el('#metrics output').first.wait_for()
        print(name,el('#metrics').inner_text(),el('#screen').evaluate('e=>[e.width,e.height]'),flush=True)
        el('[data-key=cull]').uncheck()
        page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
        print('Unculled',name,el('#metrics output').all_text_contents(),flush=True)
        el('[data-key=cull]').check()
    inspect('arena')
    assert export(page,'glb').startswith(b'glTF')
    el('nav a[href="#editor"]').click()
    el('#hierarchy').wait_for()
    el('#nativeKit').click()
    (OUT/'game.zip').write_bytes(download(page,'saveKit'))
    plain=json.loads(data)
    del plain['world']
    el('#importProject').set_input_files(dict(name='plain.json',mimeType='application/json',buffer=json.dumps(plain).encode()))
    page.wait_for_function("document.querySelectorAll('#hierarchy option').length===1")
    el('#try').click()
    el('#screen[data-scene=flag]').wait_for()
    inspect('plain')
    el('#importProject').set_input_files(dict(name='world.json',mimeType='application/json',buffer=data))
    el('#hierarchy').wait_for()
    page.set_viewport_size(dict(width=375,height=750))
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert el('#hierarchy option').count()==11


with sync_playwright() as p, TemporaryDirectory() as folder:
    (Path(folder)/'3DLab').symlink_to(ROOT/'site',target_is_directory=True)
    with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=folder)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with session(p,f'http://127.0.0.1:{server.server_port}/3DLab/') as page:
            exposed_wall(page)
            data,blob=edit(page)
        server.shutdown()
    with session(p,(ROOT/'build/3DLab.html').as_uri(),True) as page:
        restore(page,data,blob)
    print('World editor matched HTTP and offline',OUT.name,len(data),len(blob))
