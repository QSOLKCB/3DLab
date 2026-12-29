"""Export a playable map through the UI, then launch that actual ZIP in Godot."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'build/game-export'
OUT.mkdir(parents=True, exist_ok=True)
KIT = '3DLab-Game-Kit.zip'
PLAN = dict(format='plan/1',name='Switchyard',size=[9,5],rooms=[[1,1,7,3,'Hall']],
            links=[],marks=[[1,2,'S'],[2,2,'a'],[4,2,'A'],[7,2,'E'],[4,1,'~'],[4,3,'#']],
            survey=dict(minSteps=6,checkpoints=[[4,2]],optionalRooms=[[1,3,1,1]]))


def test(browser,url,offline):
    page=browser.new_page(viewport=dict(width=1170,height=810))
    page.set_default_timeout(15000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:150]))
    if offline:
        page.context.set_offline(True)
        page.on('request',lambda r:errors.append(r.url[:120]) if not r.url.startswith(('blob:','data:',url)) else None)
    page.goto(url+'#editor')
    el=page.locator

    def save(name):
        with page.expect_download() as download:
            el('#saveKit').click()
        assert download.value.suggested_filename==KIT
        path=OUT/name
        download.value.save_as(path)
        return path

    el('#export').click()
    el('#gameKit').click()
    assert '34 steps' in el('#kitSteps').inner_text()
    assert el('#kitEvents li').count()==7
    assert save('default.zip').read_bytes()==(ROOT/'site/media'/KIT).read_bytes()
    el('#openMap').set_input_files(dict(name='map.json',mimeType='application/json',
        buffer=json.dumps(PLAN).encode()))
    page.wait_for_function("()=>document.querySelector('#check').innerText.includes('6 steps')")
    el('#try').click()
    page.wait_for_function("()=>document.querySelector('#screen').dataset.scene==='flag'")
    for key,value in [('walk',137),('jump',121),('sens',145)]:
        el('[data-key='+key+']').evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"))}',value)
    el('[data-key=invert]').check()
    el('#nativeKit').click()
    el('#kitReplay summary').click()
    assert 'cross a' in el('#kitEvents').inner_text().lower()
    if offline:
        page.screenshot(path=OUT/'panel.png')
        page.set_viewport_size(dict(width=360,height=740))
        assert el('#kitPanel').evaluate('e=>e.scrollWidth===e.clientWidth')
    path=save('offline.zip' if offline else 'web.zip')
    with ZipFile(path) as z,ZipFile(ROOT/'site/media'/KIT) as base:
        assert z.namelist()==base.namelist()
        for member in z.namelist():
            if member!='Signal-Rush/run.json': assert z.read(member)==base.read(member)
        run=json.loads(z.read('Signal-Rush/run.json'))
        assert run['level']['rows'][2]=='#Sa.A..E#' and run['level']['survey']==PLAN['survey']
        assert run['settings']==dict(walk=137,jump=121,sens=145,invert=True)
        assert run['expected']['finish']>run['expected']['split']>0
        z.extractall(OUT)
    assert not page.evaluate("Object.keys(localStorage).some(k=>k.startsWith('3dlab.run.'))")
    el('a[href="#editor"]').first.click()
    el("#grid").wait_for(state="visible")
    # Remove the required spawn while leaving the unfinished map editable.
    el('#grid').focus()
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Enter')
    el('#nativeKit').click()
    assert not el('#kitPanel').is_visible() and 'playable map' in el('#error').inner_text()
    assert not errors,errors
    page.close()
    result=subprocess.run([os.getenv('GODOT','godot'),'--headless','--path',str(OUT/'Signal-Rush'),'--','--verify'],
        capture_output=True,text=True,timeout=20,check=True)
    assert 'PASS   Switchyard' in result.stdout and 'SCRIPT ERROR' not in result.stderr
    print('Offline' if offline else 'HTTP',result.stdout.strip().splitlines()[-2],flush=True)


if __name__=='__main__':
    handler=partial(SimpleHTTPRequestHandler,directory=ROOT/'site')
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            try:
                test(browser,f'http://127.0.0.1:{server.server_port}/',False)
            finally:
                server.shutdown()
        test(browser,(ROOT/'build/3DLab.html').as_uri(),True)
        assert (OUT/'web.zip').read_bytes()==(OUT/'offline.zip').read_bytes()
        browser.close()
        print('Matching game kits. Offline export made no external requests.')
