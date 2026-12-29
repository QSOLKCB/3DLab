"""Exercise the real survey UI. Pass --long for three full 20 km flights."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import sys
from time import perf_counter
from threading import Thread

from native_gpu import launch_browser
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/terrain'
OUT.mkdir(exist_ok=True,parents=True)


def run(browser,url,offline,software,long_run):
    mode='software' if software else 'webgl2'
    page=browser.new_page(viewport=dict(width=1100,height=730))
    page.set_default_timeout(20000)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)[:120]))
    if software:
        page.add_init_script("""const ctx=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl2'?null:ctx.call(this,k,...a)}""")
    if offline:
        page.context.set_offline(True)
        page.on('request',lambda r:errors.append(r.url[:120]) if not r.url.startswith((url,'blob:','data:')) else None)
    page.goto(url+'#terrain')
    el=page.locator
    el('#runSurvey:enabled').wait_for()
    page.evaluate('document.fonts.ready')
    if '--rust' in sys.argv:
        el('#heightMode').select_option('wasm')
        page.wait_for_function("document.querySelector('#heightStatus').textContent.includes('Rust')")
    assert el('#screen').get_attribute('data-renderer')==mode
    assert el('#edgeCount').inner_text()=='84'
    assert el('#edgeGap').inner_text()=='0 m'
    assert el('#terrainSeed').input_value()=='1983'
    assert el('#viewSurvey').is_disabled()

    def export(selector):
        with page.expect_download() as download:
            el(selector).click()
        return download.value.path().read_bytes()

    length=100000 if '--100km' in sys.argv else 20000 if long_run else 1000
    el('#routeLength').select_option(str(length))
    results=[]
    for i,seed in enumerate([1983] if length==100000 else [1983,42,2026] if long_run else [1983,42]):
        el('#terrainSeed').fill(str(seed))
        el('#terrainSeed').press('Enter')
        el('#runSurvey').click()
        page.wait_for_function('n=>document.querySelector("#viewSurvey").innerText.endsWith("· "+n)',
                               arg=i+1,timeout=900000)
        assert not errors,errors
        el('#viewSurvey').click()
        assert el('#flightRuns button').count()==i+1
        data=export('#flightjson')
        raw=export('#flightcsv')
        doc=json.loads(data)
        samples=doc['samples']
        sdk='lab/agents/sdk.js' if offline else './agents/sdk.js'
        replay=page.evaluate("""async ([module,input])=>{
            const {terrain}=await import(module);
            return terrain(input);
        }""",[sdk,doc])
        assert replay['ok']
        for actual,model in zip(samples,replay['result']['samples'],strict=True):
            for key in ('station','tick','tileX','tileS','edges','pairs','generated','retired','mismatches'):
                assert actual[key]==model[key]
            for key in ('x','y','forward'):
                assert abs(actual[key]-model[key])<0.00000051
            # The cost model uses the reference viewport. A resized panel can
            # submit a different set of tiles at the same flight position.
            if doc['settings']['aspect']==764/451:
                assert actual['calls']==model[mode+'Calls']
                assert actual['triangles']==model[mode+'Triangles']
        rows=list(csv.DictReader(io.StringIO(raw.decode())))
        assert doc['seed']==seed and doc['metres']==length
        assert doc['renderer']==('Software' if software else 'WebGL 2')
        assert len(samples)==len(rows)==length//40+1
        for j,(s,row) in enumerate(zip(samples,rows)):
            assert s['station']==40*j and 0<=s['forward']-s['station']<.25
            assert s['generated']-s['retired']==49
            assert s['pairs']==s['edges']*25
            assert s['maxNormal']==s['maxColor']==s['maxGap']==s['mismatches']==0
            assert s['calls']==int(row['calls'])>0 and s['triangles']==int(row['triangles'])>0
        stats=doc['summary']
        if '--rust' in sys.argv:
            assert doc['heightGrids']==dict(js=0,wasm=stats['generated'],failed=False)
        assert stats['verifiedMetres']==length and stats['firstFault'] is None
        calls=sorted(s['calls'] for s in samples)
        assert [stats[k] for k in ('min','median','max')]==[calls[0],calls[len(calls)//2],calls[-1]]
        name=f'{mode}-{seed}-{length}'+('-rust' if '--rust' in sys.argv else '')
        (OUT/(name+'.json')).write_bytes(data)
        (OUT/(name+'.csv')).write_bytes(raw)
        print('File' if offline else 'HTTP',name,len(samples),'frames',stats,flush=True)
        results.append(doc)
        if i:
            el('#flightRuns button').last.click()
            assert json.loads(export('#flightjson'))==results[0]
        el('#closeFlight').click()
    assert length==100000 or len({d['samples'][0]['triangles'] for d in results})>1
    if not long_run:
        el('#viewSurvey').click()
        page.set_viewport_size(dict(width=360,height=740))
        assert el('#flightPanel').evaluate('e=>e.scrollWidth===e.clientWidth')
        el('#closeFlight').click()
        page.set_viewport_size(dict(width=1100,height=730))
        el('#terrainSeed').fill('-1')
        el('#terrainSeed').press('Enter')
        assert el('#terrainSeed').input_value()=='42'
        el('#routeLength').select_option('20000')
        el('#runSurvey').click()
        page.keyboard.press('Escape')
        assert el('#runSurvey').inner_text()=='Run survey'
        assert el('#viewSurvey').inner_text().endswith('· 2')
        for detail in ('low','high','reference','medium'):
            el('#detail').select_option(detail)
        el('#restart').click()
        el('#play').click()
        page.keyboard.down('a')
        page.wait_for_function("()=>parseInt(document.querySelector('#meters span').innerText)>2")
        page.keyboard.up('a')
        page.keyboard.press('Escape')
        assert el('#play').inner_text()=='Resume'
        el('#export').click()
        project=export('#projectJSON')
        sky=json.loads(project)['config']['sky']
        assert sky['detail']=='medium'
        assert sky['terrain'] and sky['seed']==42
        el('#settings a[href="#sky"]').click()
        el('#settings a[href="#terrain"]').wait_for()
        assert el('#title').inner_text()=='Cloudbreak'
        start=perf_counter()
        el('#importProject').set_input_files(dict(name='terrain.json',mimeType='application/json',buffer=project))
        el('#runSurvey:enabled').wait_for()
        assert el('#terrainSeed').input_value()=='42'
        print(mode,'project load ms',round((perf_counter()-start)*1000,2))
        assert el('#detail').input_value()=='medium'
        if offline and not software:
            el('#play').click()
            page.wait_for_function("parseInt(document.querySelector('#meters span').innerText)>10")
            distance=int(el('#meters span').first.inner_text().split()[0])
            page.evaluate("document.querySelector('#screen').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
            el('#screen[data-renderer=software][data-scene=sky]').wait_for()
            assert int(el('#meters span').first.inner_text().split()[0])>=distance
            assert el('#play').inner_text()=='Resume' and el('#detail').input_value()=='medium'
            el('#play').click()
            page.wait_for_function("n=>parseInt(document.querySelector('#meters span').innerText)>n",arg=distance+5)
            page.keyboard.press('Escape')
            el('#export').click()
            (OUT/'living.glb').write_bytes(export('#glb'))
        el('#defaults').click()
        el('#runSurvey:enabled').wait_for()
        assert el('#terrainSeed').input_value()=='1983'
    assert not errors,errors
    page.close()
    return results


if __name__=='__main__':
    long_run='--long' in sys.argv or '--100km' in sys.argv
    software=bool(os.getenv('SOFTWARE'))
    handler=partial(SimpleHTTPRequestHandler,directory=ROOT/'site')
    with sync_playwright() as p:
        browser=launch_browser(p)
        print('Chromium',browser.version,flush=True)
        offline=run(browser,(ROOT/'build/3DLab.html').as_uri(),True,software,long_run)
        if not long_run:
            with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
                Thread(target=server.serve_forever,daemon=True).start()
                try:
                    web=run(browser,f'http://127.0.0.1:{server.server_port}/',False,software,False)
                finally:
                    server.shutdown()
            assert web==offline
            print('HTTP and offline survey reports match.')
        browser.close()
