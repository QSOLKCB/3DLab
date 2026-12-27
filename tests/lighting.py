"""Capture and independently check the lighting panel over HTTP and offline."""
import base64
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/lighting'
OUT.mkdir(exist_ok=True,parents=True)


def decode(page,png):
    # Use the browser's PNG decoder. No image processing library required.
    return base64.b64decode(page.evaluate("""async encoded=>{
        const blob=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/png'});
        const image=await createImageBitmap(blob);
        const canvas=document.createElement('canvas');
        canvas.width=image.width;canvas.height=image.height;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0);
        const rgba=ctx.getImageData(0,0,image.width,image.height).data;
        const raw=rgba.filter((_,i)=>i%4===0);
        let text='';
        for(let i=0;i<raw.length;i+=8192)text+=String.fromCharCode(...raw.subarray(i,i+8192));
        return btoa(text);
    }""",base64.b64encode(png).decode()))


def edges(mask):
    w=960
    return {(x,y) for i,level in enumerate(mask) if level>=51
            for y,x in [divmod(i,w)] if any(mask[yy*w+xx]<51
            for xx,yy in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)] if 0<=xx<w and 0<=yy<540)}


def matched(a,b):
    return sum(any((x+i,y+j) in b for i in (-1,0,1) for j in (-1,0,1))
               for x,y in a)/len(a)


def verify_zip(page,data,report):
    with ZipFile(io.BytesIO(data)) as archive:
        assert archive.testzip() is None
        assert json.loads(archive.read('capture.json'))==report
        frames={path:archive.read(path) for path in archive.namelist() if path.endswith('.png')}
    assert len(frames)==13 and len(set(frames.values()))==13
    for png in frames.values():
        assert png.startswith(b'\x89PNG\r\n\x1a\n')
        assert png[16:24]==(960).to_bytes(4,'big')+(540).to_bytes(4,'big')
    masks={name:decode(page,frames[name+'-mask.png']) for name in
           ('unshadowed','reference','selected','cascades','baked','contacts')}
    assert not any(masks['unshadowed'])
    ref=masks['reference']
    assert all(0<sum(masks[k])<sum(ref) for k in ('cascades','baked','contacts'))
    for name in ('selected','cascades','baked','contacts'):
        candidate=masks[name]
        row=report['measurements'][2] if name=='selected' else report['isolated'][name]
        overlap=sum(map(min,ref,candidate))/sum(map(max,ref,candidate))
        assert overlap==row['overlap']
    a,b=edges(ref),edges(masks['selected'])
    recall,precision=matched(a,b),matched(b,a)
    row=report['measurements'][2]
    assert (row['recall'],row['precision'],row['edgePixels'])==(recall,precision,len(b))
    assert row['edgeF1']==2*precision*recall/(precision+recall)


def check(browser,url,offline,renderer):
    page=browser.new_page(viewport=dict(width=1280,height=800))
    page.set_default_timeout(30000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:130]))
    if offline:
        page.context.set_offline(True)
        page.on('request',lambda r:errors.append(r.url[:120]) if not r.url.startswith((url,'blob:','data:')) else None)
    if renderer=='software':
        page.add_init_script("""const ctx=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(type,...args){
            return type==='webgl2'?null:ctx.call(this,type,...args);
          };""")
    page.goto(url+'?lighting=1')
    el=page.locator
    el('#lightBody').wait_for()
    assert el('#screen').get_attribute('data-renderer')==renderer

    def download(kind='JSON'):
        with page.expect_download() as save:
            el('#light'+kind).click()
        data=save.value.path().read_bytes()
        return json.loads(data) if kind=='JSON' else data

    def image():
        return sha256(el('#lightImage').evaluate('e=>e.toDataURL()').encode()).digest()

    reports=[]
    for view in ('chase','overhead','kerb'):
        if view!='chase':
            el('#lightView').select_option(view)
            el('#lightBody').wait_for()
        report=download()
        sdk='lab/agents/sdk.js' if offline else './agents/sdk.js'
        replay=page.evaluate("""async ([module,input])=>{
            const {lighting}=await import(module);
            return lighting(input);
        }""",[sdk,report])
        assert replay['ok'] and replay['result']==report,view
        assert report['view']==view and report['tick']==480 and report['hz']==120
        assert report['renderer']=='software' and report['selectedSize']==256
        assert report['baked'] and report['contacts'] and report['contactSamples']>0
        assert len(report['camera']['world'])==len(report['camera']['projection'])==16
        assert report['isolated']['unshadowed']['overlap']==0
        rows=report['measurements']
        assert [r['size'] for r in rows]==[1024,512,256,128,0]
        assert rows[0]['overlap']==rows[0]['edgeF1']==1
        assert all(a['overlap']>b['overlap'] for a,b in zip(rows,rows[1:]))
        assert all(r['depthBytes']==12*r['size']**2 for r in rows)
        reports.append(report)
        (OUT/(view+'.json')).write_text(json.dumps(report,indent=2)+'\n')
        print(browser.version,'file' if offline else 'HTTP',renderer,view,
              [(r['size'],round(r['overlap']*100,2),round(r['edgeF1']*100,2)) for r in rows],flush=True)
        if view=='chase':
            data=download('ZIP')
            verify_zip(page,data,report)
            (OUT/'chase.zip').write_bytes(data)
            digest=sha256(data).hexdigest()
            scene=image()
            el('#lightSplit').press('End')
            reference=image()
            el('#lightSplit').press('Home')
            selected=image()
            assert len({reference,selected,scene})==3
            el('[data-size="1024"]').click()
            assert image()==reference
            el('[data-size="256"]').click()
            el('[data-light=mask]').click()
            shadow=image()
            el('[data-light=difference]').click()
            assert len({shadow,image(),scene,selected})==4
            el('[data-light=scene]').click()
            el('#lightBake').uncheck()
            el('#lightContact').uncheck()
            assert download()['measurements'][2]==report['isolated']['cascades']
            el('[data-size="0"]').click()
            assert download()['measurements'][-1]==report['isolated']['unshadowed']
            el('#lightContact').check()
            assert download()['measurements'][-1]==report['isolated']['contacts']
            el('#lightContact').uncheck()
            el('#lightBake').check()
            assert download()['measurements'][-1]==report['isolated']['baked']
            el('#lightContact').check()
            el('[data-size="256"]').click()
            assert image()==selected and download()==report
    assert len({tuple(r['camera']['world']) for r in reports})==3
    # An obsolete in-flight capture must not overwrite a later selection.
    el('#lightView').evaluate("""select=>new Promise(resolve=>{
        select.value='overhead';
        select.dispatchEvent(new Event('change'));
        requestAnimationFrame(()=>{
            select.value='chase';
            select.dispatchEvent(new Event('change'));
            resolve();
        });
    })""")
    el('#lightBody').wait_for()
    assert download()==reports[0] and image()==selected
    page.set_viewport_size(dict(width=360,height=800))
    assert el('#lightingPanel').evaluate('e=>e.scrollWidth===e.clientWidth')
    box=el('#lightSplit').bounding_box()
    page.mouse.click(box['x']+box['width']*.72,box['y']+box['height']/2)
    assert 65<=int(el('#lightSplit').input_value())<=80
    el('#closeLighting').click()
    page.set_viewport_size(dict(width=1280,height=800))
    el('#step').click()
    el('#metrics').evaluate('e=>e.parentElement.open=true')
    tick=el('#metrics .field').filter(has_text='Simulation tick').locator('output')
    page.wait_for_function("""()=>[...document.querySelectorAll('#metrics .field')].some(
      e=>e.textContent==='Simulation tick1')""")
    el('#lightingLab').click()
    el('#lightBody').wait_for()
    page.keyboard.press('Escape')
    el('#lightingPanel').wait_for(state='hidden')
    assert tick.text_content()=='1'
    assert not errors,errors
    page.close()
    return reports,digest


if __name__=='__main__':
    handler=partial(SimpleHTTPRequestHandler,directory=ROOT/'site')
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),
            args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        modes=('software',) if os.getenv('SOFTWARE')=='1' else ('webgl2','software')
        with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            try:
                results=[check(browser,url,offline,renderer)
                         for url,offline in [(f'http://127.0.0.1:{server.server_port}/',False),
                                             ((ROOT/'build/3DLab.html').as_uri(),True)]
                         for renderer in modes]
            finally:
                server.shutdown()
                browser.close()
        assert all(r==results[0] for r in results)
        (OUT/'lighting.json').write_text(json.dumps(results[0][0],indent=2,ensure_ascii=False)+'\n')
        print('Reports and chase ZIP match across',len(results),'configurations.',results[0][1])
