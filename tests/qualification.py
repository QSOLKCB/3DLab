"""Compare frozen playable scenes and transfer a portable project across browser engines."""
import argparse
import base64
from contextlib import contextmanager
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
from pathlib import Path
from shutil import copytree, copyfile
from tempfile import TemporaryDirectory
from threading import Thread

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
from native_gpu import ROOT, launch_browser

BUILD = ROOT/'build'
SCENES = ['road','sky','range','flag']


@contextmanager
def sources():
    with TemporaryDirectory() as folder:
        site = Path(folder)/'3DLab'
        copytree(ROOT/'site',site)
        html = Path(folder)/'3DLab.html'
        copyfile(BUILD/html.name,html)
        # Match the two generated copies in the Pages workflow.
        copyfile(html,site/html.name)
        copyfile(BUILD/'Portable.zip',site/'agents/Portable.zip')
        handler = partial(SimpleHTTPRequestHandler,directory=folder)
        with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            try:
                yield [f'http://127.0.0.1:{server.server_port}/3DLab/',html.as_uri()]
            finally:
                server.shutdown()


def frozen(page,scene):
    page.evaluate('s=>location.hash=s',scene)
    page.locator(f'#screen[data-scene="{scene}"]').wait_for()
    page.evaluate('document.fonts.ready')
    page.locator('#step').click()
    page.wait_for_function("document.querySelector('#play').innerText==='Resume'")
    page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
    raw = page.locator('#screen').evaluate('c=>c.toDataURL().split(",")[1]')
    image = Image.open(BytesIO(base64.b64decode(raw))).convert('RGB')
    assert min(image.size)>200 and max(image.convert('L').getextrema())>100
    assert image.convert('L').entropy()>3, scene
    return image


def difference(a,b):
    assert a.size==b.size,(a.size,b.size)
    channels=ImageChops.difference(a,b).split()
    hist=ImageChops.lighter(ImageChops.lighter(*channels[:2]),channels[2]).histogram()
    return dict(maxDelta=max(i for i,count in enumerate(hist) if count),changedOver8=sum(hist[9:]))


def compare(image,path):
    with Image.open(path) as source:
        delta=difference(image,source.convert('RGB'))
    # At most one pixel per thousand may change by more than eight RGB levels.
    if delta['changedOver8']*1000>image.width*image.height:
        raise AssertionError((path,delta))
    return delta


def session(browser,url,offline,software,archive,dest,reference,golden):
    with browser.new_page(viewport=dict(width=1100,height=730),device_scale_factor=1) as page:
        page.set_default_timeout(20000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)[:160]))
        page.on('console',lambda m:errors.append(m.text[:160]) if m.type=='error' else None)
        page.on('request',lambda r:errors.append(r.url[:160]) if r.url!=url and
                not r.url.startswith(('blob:','data:')) and (offline or not r.url.startswith(url)) else None)
        page.on('response',lambda r:errors.append(str(r.status)+' '+r.url[:100]) if r.status>=400 else None)
        if offline:
            # Playwright WebKit's offline mode blocks file: navigation itself.
            # Reject all network requests before the document starts instead.
            if browser.browser_type.name=='webkit':
                page.context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(
                    ('file:','data:','blob:')) else r.abort())
            else:
                page.context.set_offline(True)
        if software:
            page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl2'?null:get.call(this,k,...a)}""")
        if not offline:
            for route in ('3DLab.html','agents/Portable.zip'):
                response = page.request.get(url+route,max_redirects=0)
                assert response.status==200 and response.body()==(BUILD/Path(route).name).read_bytes()
                response.dispose()
        page.goto(url)
        el=page.locator
        frames={}
        for scene in SCENES:
            image=frozen(page,scene)
            assert el('#screen').get_attribute('data-renderer')==('software' if software else 'webgl2')
            image.save(dest/f'{scene}.png')
            frames[scene]=dict(size=image.size)
            if reference:
                frames[scene].update(compare(image,reference/f'{scene}.png'))
            if golden:
                frames[scene]['baseline']=compare(image,golden/f'{scene}.png')
            assert not errors,errors
        assert len({sha256((dest/f'{s}.png').read_bytes()).digest() for s in SCENES})==len(SCENES)
        # Repeated switches, portrait layout and restoration at the original size.
        page.set_viewport_size(dict(width=390,height=844))
        for scene in SCENES:
            page.evaluate('s=>location.hash=s',scene)
            page.locator(f'#screen[data-scene="{scene}"]').wait_for()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.set_viewport_size(dict(width=1100,height=730))
        el('#importProject').set_input_files(archive)
        el('#screen[data-scene=studio]').wait_for()
        assert el('#modelSlot option').count()==6 and el('#modelSlot').input_value()=='2'
        assert el('#title').inner_text()=='morph' and el('#weight').input_value()=='61'
        el('#export').click()
        el('#portable').click()
        with page.expect_download() as download:
            el('#savePackage').click()
        exported=dest/'export.zip'
        download.value.save_as(exported)
        assert exported.read_bytes()==archive.read_bytes(),'Portable bytes changed'
        assert not errors,errors
        return frames


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine',choices=['chromium','webkit','firefox'],default='chromium')
    parser.add_argument('--software',action='store_true')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--golden',type=Path,help='Also compare to saved RGB frames for this backend and size')
    parser.add_argument('--archive',type=Path,default=BUILD/'Portable.zip')
    args=parser.parse_args()
    if not __debug__:
        raise RuntimeError('Run qualification with assertions enabled')
    output=args.out/'results.json'
    output.unlink(missing_ok=True)
    with sync_playwright() as p,sources() as urls:
        browser=launch_browser(p) if args.engine=='chromium' else getattr(p,args.engine).launch()
        result=dict(engine=args.engine,version=browser.version,software=args.software)
        reference=None
        archive=args.archive
        # Do not replace the input archive with a download before comparing it.
        if any(archive.resolve()==(args.out/key/'export.zip').resolve() for key in ('http','offline')):
            parser.error('Use a separate output folder for each transfer')
        result['portableSHA256']=sha256(archive.read_bytes()).hexdigest()
        for key,url in zip(['http','offline'],urls):
            dest=args.out/key
            dest.mkdir(parents=True,exist_ok=True)
            result[key]=session(browser,url,key=='offline',args.software,archive,dest,reference,args.golden)
            reference=dest
            archive=dest/'export.zip'
        browser.close()
    output.write_text(json.dumps(result,indent=2)+'\n')
    print(result)


if __name__=='__main__':
    main()
