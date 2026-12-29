"""Measure actual play frames and compare fixed CPU and WebGL 2 reference views."""
import argparse
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import statistics
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--site', type=Path, default=ROOT/'site')
parser.add_argument('--out', type=Path, default=ROOT/'build/render')
parser.add_argument('--baseline', action='store_true', help='measure the old renderer without enforcing new features')
parser.add_argument('--hardware', action='store_true', help='Require desktop WebGL 2 and matching Linux PCI hardware')
parser.add_argument('--frames', type=int, default=60)
args = parser.parse_args()
assert args.frames >= 20
args.out.mkdir(parents=True, exist_ok=True)


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=args.site)) as server, sync_playwright() as p:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        headless=not args.hardware, args=[] if args.hardware else ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    if args.hardware:
        from native_gpu import probe
        device=probe(browser)
        assert device['acceleratedWithMatchingAdapter'],device
        browser.contexts[0].close()
    page = browser.new_page(viewport={'width': 1000, 'height': 700}, device_scale_factor=1)
    page.route('**/frames.html', lambda route: route.fulfill(content_type='text/html',
        body='<script type="importmap">{"imports":{"three":"./vendor/three/three.module.min.js"}}</script>'))
    page.goto(f'http://127.0.0.1:{server.server_port}/frames.html')
    report = page.evaluate(Path(__file__).with_suffix('.js').read_text(), {
        'frames': args.frames, 'baseline': args.baseline})
    if args.hardware:
        report['device']=device
    report['chromium'] = browser.version
    browser.close()
    server.shutdown()

for name, uri in report.pop('images').items():
    (args.out/(name+'.png')).write_bytes(base64.b64decode(uri.split(',')[1]))
for name, times in report['ms'].items():
    print(f'{name:16} median {statistics.median(times):5.1f} ms   p95 {statistics.quantiles(times, n=100, method="inclusive")[94]:5.1f} ms')
print(report['comparison'])
(args.out/'frames.json').write_text(json.dumps(report, indent=2)+'\n')
if not args.baseline:
    for key in ('uv', 'clip'):
        assert report['comparison'][key] < 3, key
    for key in ('shadow', 'moved'):
        assert report['comparison'][key] > .82, key
    assert report['comparison']['textureOff'] > 15
    assert report['comparison']['roadTexture'] > 0.5
    assert report['comparison']['roadShadow'] > 0.1
    assert report['comparison']['webglShadow'] > 0.1

    if args.site.resolve()==(ROOT/'site').resolve() or 'cutout' in report['comparison']:
        c=report['comparison']
        assert c['cutout']>.9 and c['solid']<c['cutout']-.2 and c['holes']>.85
        assert c['partial']>.85 and c['flatCutout']==1
        assert c['far']<3 and c['slab']<3
        assert c['mip']<1 and c['bilinear']>c['mip']*5
        assert all(s['retainedBytes']>=s['largestBytes'] for s in report['scratch'].values())
