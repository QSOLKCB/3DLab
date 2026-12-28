"""Optional local end-to-end check. Playwright Python, Chromium with WebGL 2."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import struct
import sys
import wave
from threading import Thread

from playwright.sync_api import sync_playwright
from models import check_models

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'build'
OUT.mkdir(exist_ok=True)

@contextmanager
def serve():
    if len(sys.argv)>1:
        yield sys.argv[1]
        return
    handler = partial(SimpleHTTPRequestHandler, directory=ROOT/'site')
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/'
        finally:
            server.shutdown()

with serve() as base, sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':1100,'height':730},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'effects unavailable' in m.text else None)
    if base.startswith('file:'):
        page.context.set_offline(True)
    software = bool(os.getenv('SOFTWARE'))
    if software:
        page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(k,...args){
            return k==='webgl2'?null:get.call(this,k,...args)
          };""")
    page.goto(base)
    click=page.locator
    def ready():
        page.wait_for_function('''() => {
          const c=document.querySelector('#screen');
          if(c.dataset.scene!==(location.hash.slice(1)||'road'))return false;
          if(c.dataset.renderer==='software'){
            return c.width>310&&c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[0]>0;
          }
          const gl=c.getContext('webgl2');
          if(!gl||c.width<310)return false;
          const px=new Uint8Array(4);
          gl.readPixels(c.width/2,c.height/2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
          return px[0]+px[1]+px[2]>0;
        }''')
        assert not click('#error').is_visible()
    def switch(scene):
        click('a.card[href="#'+scene+'"]').click()
        page.wait_for_function('s=>location.hash==="#"+s',arg=scene)
        page.wait_for_timeout(800)
        ready()
    def slider(selector,value):
        click(selector).evaluate('''(el,x)=>{el.value=x;el.dispatchEvent(new Event("input"))}''',value)
    def export(kind, destination=None):
        if kind not in ('saveWav','saveRecipe'):
            click('#export').click()
        with page.expect_download(timeout=60000) as info:
            click('#'+kind).click()
        download=info.value
        path=OUT/(destination or download.suggested_filename)
        download.save_as(path)
        raw=path.read_bytes()
        if kind=='glb':
            assert struct.unpack_from('<4sII',raw)==(b'glTF',2,len(raw))
            doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
            assert doc['meshes']
        print(path.name,len(raw),flush=True)
        return path
    ready()
    assert click('#screen').get_attribute('data-renderer')==('software' if software else 'webgl2')
    assert click('#title').inner_text()=='Copper Run'
    assert click('#softwareTextures').is_visible() == software
    if software:
        def pixels():
            page.evaluate('() => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
            return click('#screen').evaluate('c=>c.toDataURL()')
        lit = pixels()
        for control in ['#softwareTextures', '[data-key=shadow]']:
            click(control).uncheck()
            assert pixels() != lit, control
            click(control).check()
            assert pixels() == lit, control
        click('details:has(#metrics) summary').click()
        page.wait_for_function("document.querySelector('#metrics').innerText.includes('CPU render')")
        assert 'ms' in click('#metrics').inner_text()
        click('details:has(#metrics) summary').click()
    click('#sound').click()
    assert click('#effect').input_value()=='drive'
    slider('#fx-duration',800)
    click('#listen').click()
    assert '38,400 frames' in click('#soundInfo').inner_text()
    with wave.open(str(export('saveWav')),'rb') as wav:
        assert (wav.getnframes(),wav.getframerate(),wav.getnchannels())==(38400,48000,2)
        assert any(wav.readframes(38400))
    recipe=json.loads(export('saveRecipe').read_text())
    assert recipe['cues'][0]['sound']['duration_ms']==800
    click('#applySound').click()
    slider('[data-key=mass]',123)
    slider('[data-key=sun]',67)
    slider('[data-key=fill]',84)
    initial_width=click('#screen').evaluate('c=>c.width')
    slider('[data-key=resolution]',75)
    page.wait_for_function('w=>Math.abs(document.querySelector("#screen").width-w*.75)<2',arg=initial_width)
    saved=export('projectJSON')
    assert json.loads(saved.read_text())['sounds']['drive']['duration']==800
    click('#defaults').click()
    assert click('[data-key=mass]').input_value()=='100'
    click('#export').click()
    with page.expect_file_chooser() as picker:
        click('#openProject').click()
    picker.value.set_files(saved)
    page.wait_for_function('document.querySelector("[data-key=mass]").value==="123"')
    assert click('[data-key=fill]').input_value()=='84'
    click('#sound').click()
    assert click('#fx-duration').input_value()=='800'
    click('#exitSound').click()
    for kind in ['blender','godot']:
        path=export(kind)
        assert path.read_bytes()==(ROOT/'site/media'/path.name).read_bytes()
    click('#defaults').click()
    ready()
    click('#play').click()
    page.keyboard.down('w')
    page.wait_for_function("document.querySelector('#meters').innerText.match(/[1-9]\\d* km/)")
    page.keyboard.up('w')
    page.keyboard.press('Escape')
    assert click('#play').inner_text()=='Resume'
    click('#restart').click()
    click('#step').click()
    assert click('#play').inner_text()=='Resume'
    click('[data-key=model]').select_option('1')
    click('[data-key=paint][value="1"]').click()
    page.wait_for_timeout(950)
    ready()
    assert export('png').read_bytes().startswith(b'\x89PNG')
    export('glb')
    click('nav a[href="#editor"]').click()
    click("#grid").wait_for(state="visible")
    assert '34 steps' in click('#check').inner_text()
    click('#grid').focus()
    page.keyboard.press('Enter')
    assert click('#undo').is_enabled()
    click('#undo').click()
    level=export('json')
    assert json.loads(level.read_text())['format']=='le/1'
    click('#openMap').set_input_files(dict(name='bad.json',mimeType='application/json',buffer=b'{}'))
    page.wait_for_function("document.querySelector('#check').innerText.includes('failed')")
    click('#openMap').set_input_files(level)
    page.wait_for_function("document.querySelector('#check').innerText.includes('verified')")
    click('#try').click()
    page.wait_for_timeout(600)
    ready()
    assert click('#map').is_visible()
    export('glb')
    click('nav a[href="#studio"]').click()
    page.wait_for_timeout(600)
    click('[data-key=sight]').select_option('Arch')
    click('[data-key=stock]').select_option('Fin')
    page.wait_for_timeout(650)
    size=click('#dimensions').inner_text()
    swift=export('glb')
    assert b'Arch' in swift.read_bytes()
    with page.expect_file_chooser() as picker:
        click('#openGLB').click()
    picker.value.set_files(swift)
    page.wait_for_function("document.querySelector('#title').textContent==='3DLab-studio'")
    page.wait_for_function("document.querySelector('#dimensions').innerText.length>0")
    assert click('#dimensions').inner_text()==size
    assert b'Arch' in export('glb').read_bytes()
    click('#importGLB').set_input_files(ROOT/'site/media/kite.glb')
    page.wait_for_function("document.querySelector('#title').textContent==='kite'")
    page.wait_for_function("document.querySelector('#dimensions').innerText.includes('6.9')")
    click('#importGLB').set_input_files(dict(name='bad.glb',mimeType='model/gltf-binary',buffer=b'bad data'))
    click('#error').wait_for(state='visible')
    assert 'Import failed' in click('#error').inner_text()
    assert click('#title').inner_text()=='kite'
    click('[data-key=asset]').select_option('Kite')
    page.wait_for_function("document.querySelector('#dimensions').innerText.includes('6.9')")
    if not software:
        page.evaluate('''document.querySelector('#screen').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()''')
        page.wait_for_function("document.querySelector('#screen').dataset.renderer==='software'")
        page.wait_for_function("document.querySelector('#dimensions').innerText.includes('6.9')")
        assert click('#rendererMode').input_value()=='Software'
        page.wait_for_function('''() => {
          const c=document.querySelector('#screen');
          return c.dataset.scene==='studio' && c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[3]===255;
        }''')
    click('#rendererMode').select_option('Auto' if not software else 'Software')
    page.wait_for_function("document.querySelector('#dimensions').innerText.includes('6.9')")
    ready()
    assert click('#screen').get_attribute('data-renderer')==('software' if software else 'webgl2')
    click('[data-key=asset]').select_option('Loadout')
    click('[data-key=gun]').select_option('F-03 Driver')
    page.wait_for_timeout(700)
    assert not click('[data-key=sight]').count()
    switch('range')
    assert click('[data-key=gun]').input_value()=='F-03 Driver'
    export('glb')
    click('#play').click()
    page.wait_for_timeout(420)
    assert '8 / 8' in click('#meters').inner_text()
    page.keyboard.down('f')
    page.wait_for_function("!document.querySelector('#meters').innerText.includes('8 / 8')")
    page.keyboard.up('f')
    page.keyboard.press('Escape')
    switch('sky')
    export('glb')
    click('#play').click()
    page.wait_for_timeout(700)
    page.keyboard.press('Escape')
    assert click('#play').inner_text()=='Resume'
    for name in ['flag','range','sky','road']:
        click('#importGLB').set_input_files(OUT/('3DLab-'+name+'.glb'))
        page.wait_for_function('name=>document.querySelector("#title").textContent==="3DLab-"+name||!document.querySelector("#error").hidden',arg=name)
        assert not click('#error').is_visible(),click('#error').inner_text()
        page.wait_for_function("document.querySelector('#dimensions').innerText.length>0")
        ready()
    check_models(page,export,ready,slider)
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print('Browser checks passed',flush=True)
    browser.close()
