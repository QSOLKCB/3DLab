"""Verify the R002 camera sweep, exported masks, worst crop and cancellation."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import io
import json
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from lighting import ROOT, OUT, decode, edges, matched


def run(browser, url, offline):
    page=browser.new_page(viewport=dict(width=1280,height=850))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:140]))
    if offline:
        page.context.set_offline(True)
        page.on('request',lambda r:errors.append(r.url[:120]) if not r.url.startswith((url,'blob:','data:')) else None)
        page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(t,...args){
            return t==='webgl2'?null:get.call(this,t,...args)
          }""")
    page.goto(url+'?lighting=1')
    el=page.locator
    def save(kind):
        with page.expect_download() as download:
            el('#light'+kind).click()
        return download.value.path().read_bytes()

    el('#lightView').select_option('pan-chase')
    el('#lightBody').wait_for()
    assert el('#screen').get_attribute('data-renderer')==('software' if offline else 'webgl2')
    report=json.loads(save('JSON'))
    assert report['format']=='3dl-shadow-pan/1' and report['tick']==480
    assert report['depthBytes']==3145728 and report['frameCacheBytes']==9*9*960*540
    assert report['cropBytes']==4*2*96*90
    assert report['variant']=='snap' and report['index']==4
    rows=report['summary']
    assert [r['id'] for r in rows]==['free','snap','blend','both']
    assert rows[1]['shimmer']<rows[0]['shimmer']*.1 and rows[0]['shimmer']>1
    assert rows[3]['shimmer']<rows[2]['shimmer']*.1
    assert all(r['edgeF1']>.8 and r['cascadeMs']>0 for r in rows)
    samples=report['samples']
    assert len(samples)==9
    centre=samples[4]['world']
    for i,sample in enumerate(samples):
        assert sample['world'][:12]==centre[:12] and sample['world'][13:]==centre[13:]
        assert abs(sample['world'][12]-centre[12]-(i-4)*.3)<1e-10
    if offline:
        (OUT/'pan.json').write_text(json.dumps(report,indent=2)+'\n')
        el('#lightingPanel').screenshot(path=OUT/'pan.png')
    for row in rows:
        key=row['id']
        values=[s['results'][key] for s in samples]
        assert abs(row['edgeF1']-sum(v['edgeF1'] for v in values)/len(values))<1e-12
        assert abs(row['shimmer']-sum(v['delta']['mean'] for v in values[1:])/8)<1e-12
        el('[data-variant='+key+']').click()
        el('#panWorst').click()
        index=int(el('#panIndex').input_value())
        assert index==row['worst']['index']
        assert row['worst']['crop']['energy']==max(v['delta']['crop']['energy'] for v in values[1:])
        if key not in ('free','both'):
            continue
        current=json.loads(save('JSON'))
        assert current['variant']==key and current['index']==index
        with ZipFile(io.BytesIO(save('ZIP'))) as archive:
            assert archive.testzip() is None and json.loads(archive.read('capture.json'))==current
            raw=archive.read('worst.png')
            if offline:
                (OUT/(key+'-worst.png')).write_bytes(raw)
            crop=decode(page,raw)
            energy=0
            for start in range(0,len(crop),288):
                a,b,d=[crop[j:j+96] for j in range(start,start+288,96)]
                assert bytes(abs(x-y) for x,y in zip(a,b))==d
                energy+=sum(d)
            assert energy==row['worst']['crop']['energy']>0
            a,b=[edges(decode(page,archive.read(name+'-mask.png'))) for name in ('reference','selected')]
            assert matched(a,b)==values[index]['recall'] and matched(b,a)==values[index]['precision']
    page.set_viewport_size(dict(width=360,height=800))
    assert el('#lightingPanel').evaluate('e=>e.scrollWidth===e.clientWidth')
    el('#panPlay').click()
    page.wait_for_function("document.querySelector('#panIndex').value==='8'")
    assert el('#panPlay').inner_text()=='Play pan'
    el('#panIndex').press('Home')
    assert 'Start of pan' in el('#panScore').inner_text()
    # At zero translation the original pan pipeline must recreate the
    # stationary directional pass, including the exact filtered mask.
    stills=json.loads((ROOT/'docs/lighting.json').read_text())
    if offline:
        page.set_viewport_size(dict(width=1280,height=850))
        for still in stills:
            view=still['view']
            if view!='chase':
                el('#lightView').select_option('pan-'+view)
                el('#lightBody').wait_for()
            el('[data-variant=free]').click()
            el('#panIndex').press('Home')
            for _ in range(4):
                el('#panIndex').press('ArrowRight')
            pan=json.loads(save('JSON'))
            assert pan['preset']==view and pan['index']==4
            assert pan['samples'][4]['world']==still['camera']['world']
            if view!='chase':
                (OUT/('pan-'+view+'.json')).write_text(json.dumps(pan,indent=2)+'\n')
            with ZipFile(io.BytesIO(save('ZIP'))) as archive:
                moving_mask=decode(page,archive.read('selected-mask.png'))
            el('#lightView').select_option(view)
            el('#lightBody').wait_for()
            el('[data-size="512"]').click()
            with ZipFile(io.BytesIO(save('ZIP'))) as archive:
                assert moving_mask==decode(page,archive.read('cascades-mask.png'))
            el('[data-size="256"]').click()
    el('#lightView').select_option('chase')
    el('#lightBody').wait_for()
    assert json.loads(save('JSON'))==json.loads((ROOT/'docs/lighting.json').read_text())[0]
    el('#lightView').select_option('pan-chase')
    page.wait_for_function("document.querySelector('#lightStatus').innerText.includes('2 / 9')")
    el('#lightView').select_option('kerb')
    el('#lightBody').wait_for()
    assert json.loads(save('JSON'))['view']=='kerb'
    assert not errors,errors
    page.close()
    return [(r['edgeF1'],r['shimmer'],r['worst']) for r in rows]


if __name__=='__main__':
    handler=partial(SimpleHTTPRequestHandler,directory=ROOT/'site')
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server, sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=p.chromium.launch(args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        try:
            offline=run(browser,(ROOT/'build/3DLab.html').as_uri(),True)
            assert run(browser,f'http://127.0.0.1:{server.server_port}/',False)==offline
            print(browser.version,'HTTP and offline pan matched',offline)
        finally:
            browser.close()
            server.shutdown()
