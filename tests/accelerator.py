"""Paired Cloudbreak runs in the standalone edition. Optional physical adapter checks."""
import argparse
import base64
import json
import os
import re
import statistics
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright
from native_gpu import ROOT, URL, probe


def inventory():
    output = subprocess.check_output(['vulkaninfo','--summary'], text=True, timeout=20)
    devices = []
    for section in re.split(r'(?m)^GPU\d+:', output)[1:]:
        fields = dict(re.findall(r'(?m)^\s*(vendorID|deviceID|deviceType|deviceName)\s*=\s*(.+)$',section))
        devices.append(dict(vendor=int(fields['vendorID'],16), device=int(fields['deviceID'],16),
                            kind=fields['deviceType'].strip(), name=fields['deviceName'].strip()))
    return devices


def hardware(browser, integrated, out):
    report = probe(browser)
    browser.contexts[0].close()
    devices = inventory()
    report['inventory'] = devices
    gpu = report['adapter']
    matches = [d for d in devices if (d['vendor'],d['device']) == (gpu.get('vendorId'),gpu.get('deviceId'))]
    renderer = report['frames']['sky']['renderer']
    same = renderer and renderer.removesuffix(')') in gpu.get('deviceString','') and all(
        frame['renderer']==renderer for frame in report['frames'].values())
    report['integrated'] = bool(same and report['acceleratedWithMatchingAdapter'] and len(matches)==1 and
        matches[0]['kind'].endswith('_TYPE_INTEGRATED_GPU'))
    (out/'adapter.json').write_text(json.dumps(report,indent=2)+'\n')
    if not same or not report['acceleratedWithMatchingAdapter']:
        raise SystemExit('Unverified device. See adapter.json.')
    print(gpu['deviceString'], devices, flush=True)
    if integrated and not report['integrated']:
        raise SystemExit('Integrated GPU unverified. Active adapter did not match an integrated Vulkan device.')
    return renderer


def inspect(page,out,renderer):
    el = page.locator
    el('#runSurvey:enabled').wait_for()
    if renderer:
        actual = el('#screen').evaluate("""c=>{
          const gl=c.getContext('webgl2'), ext=gl.getExtension('WEBGL_debug_renderer_info');
          return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        }""")
        assert actual == renderer, (actual, renderer)
    el('#detail').select_option('high')
    el('#step').click()
    def capture(mode):
        el('#heightMode').select_option(mode)
        page.wait_for_function("""m=>m==='wasm'?document.querySelector('#heightStatus').textContent.includes('49'):
            !document.querySelector('#heightStatus').textContent""",arg=mode)
        page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
        return base64.b64decode(el('#screen').evaluate('c=>c.toDataURL().split(",")[1]'))
    capture('wasm')
    a = capture('js')
    b = capture('wasm')
    (out/'js.png').write_bytes(a)
    (out/'rust.png').write_bytes(b)
    page.screenshot(path=out/'selector.png')
    assert a==b, 'Frozen framebuffer differs'
    assert el('#play').inner_text()=='Resume'
    # Refuse a new compilation in this page only. No change to simulation or assets.
    capture('js')
    page.evaluate("window.WebAssembly=undefined")
    el('#heightMode').select_option('wasm')
    page.wait_for_function("document.querySelector('#heightStatus').textContent.includes('unavailable')")
    assert el('#heightMode').input_value()=='js'
    assert el('#screen').evaluate("c=>c.toDataURL().split(',')[1]") == base64.b64encode(a).decode()


def measure(page,out,renderer):
    code = Path(__file__).with_name('refinery.js').read_text()
    record = []
    for cpu in [False,True]:
        for detail,resolution in [('low',60),('medium',80),('high',100)]:
            control = None
            for trial,rust in enumerate([False,True,True,False]):
                run = page.evaluate(code,dict(cpu=cpu,detail=detail,resolution=resolution,
                                             metres=4000,stress=False,rust=rust,expectedRenderer=renderer))
                frames = run['frames']
                keys = ['tick','station','xyz','camera','orientation','generated','retired','pairs',
                        'maxGap','maxNormal','maxColor','calls','triangles','bytes','visibleTiles','groundOnly']
                identity = [[f[k] for k in keys] for f in frames]
                if control is None:
                    control = identity
                assert identity == control and len(frames)==101
                stats = dict(renderer=run['renderer'],detail=detail,rust=rust,trial=trial,
                             buffer=run['buffer'],viewport=run['viewport'],firstFrame=frames[0]['ms'],
                             init=run.get('initMs'),meshBytes=frames[0]['bytes'])
                for kind,crossing in [('steady',False),('crossing',True)]:
                    rows = [f for f in frames[1:] if f['crossing']==crossing]
                    assert len(rows)==(20 if crossing else 80)
                    times = [f['ms'] for f in rows]
                    stats[kind] = times
                    if crossing:
                        stats['replacement'] = [f['replacementMs'] for f in rows]
                record.append(stats)
                print(run['renderer'],detail,trial,rust,statistics.median(stats['crossing']),flush=True)
    (out/'frames.json').write_text(json.dumps(dict(browser=page.context.browser.version,runs=record))+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hardware',action='store_true')
    parser.add_argument('--integrated',action='store_true',help='Require matching Linux integrated adapter evidence')
    parser.add_argument('--out',type=Path,default=ROOT/'build/accelerator/browser')
    args = parser.parse_args()
    out = args.out
    out.mkdir(exist_ok=True,parents=True)
    desktop = args.hardware or args.integrated
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=not desktop,
            args=[] if desktop else ['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        try:
            renderer = hardware(browser,args.integrated,out) if desktop else None
            for check in ['interface','benchmark']:
                page = browser.new_page(viewport=dict(width=1100,height=730))
                errors = []
                page.on('pageerror',lambda e:errors.append(str(e)[:200]))
                page.context.set_offline(True)
                page.on('request',lambda r:errors.append(r.url[:120]) if not r.url.startswith((URL,'blob:','data:')) else None)
                page.goto(URL+'#terrain')
                page.locator('#runSurvey:enabled').wait_for()
                if check=='interface':
                    inspect(page,out,renderer)
                else:
                    measure(page,out,renderer)
                assert not errors, errors
                page.close()
        finally:
            browser.close()
