"""Probe Chromium's normal desktop path offline, without forcing a GPU backend."""
import json
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'build'
URL = (OUT/'3DLab.html').as_uri()


def drm_devices():
    # Match Linux PCI IDs locally. Some platforms and integrated GPUs hide these.
    ids = set()
    for card in Path('/sys/class/drm').glob('card[0-9]*/device'):
        try:
            ids.add(tuple(int((card/name).read_text().strip(),16) for name in ('vendor','device')))
        except (OSError,ValueError):
            continue
    return ids


def probe(browser):
    page = browser.new_page(viewport={'width':1280,'height':800})
    page.context.set_offline(True)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)[:160]))
    page.goto(URL)
    frames = {}
    previews = set()
    for scene in ['road','sky','range','flag','studio']:
        page.evaluate('s=>location.hash=s',scene)
        page.wait_for_function("s=>document.querySelector('#screen').dataset.scene===s",arg=scene)
        page.locator('#export').click()
        page.locator('#devices').click()
        with page.expect_download() as event:
            page.locator('#saveDevices').click()
        report = json.loads(event.value.path().read_bytes())
        assert report['scene']==scene and report['graphics']['frame'], scene
        frames[scene] = report['graphics']
        previews.add(page.locator('#checkFrame').evaluate('c=>c.toDataURL()'))
        page.locator('#closeDevices').click()
    assert not errors, errors
    assert len(previews)==len(frames), 'Repeated scene preview'
    info = browser.new_browser_cdp_session().send('SystemInfo.getInfo')['gpu']
    webgl = info.get('featureStatus',{}).get('webgl2','unknown')
    device = info['devices'][0] if info.get('devices') else {}
    ids = (device.get('vendorId'),device.get('deviceId'))
    pci_match = ids in drm_devices()
    accelerated = webgl.startswith('enabled') and 'software' not in webgl and all(
        f['api']=='WebGL 2' and f['path']=='unverified' for f in frames.values())
    return dict(browser=browser.version,webgl2=webgl,adapter=device,linuxDrmMatch=pci_match,
                frames=frames,acceleratedWithMatchingAdapter=accelerated and pci_match)


if __name__=='__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=False)
        result = probe(browser)
        browser.close()
    (OUT/'native-gpu.json').write_text(json.dumps(result,indent=2)+'\n')
    print(result['webgl2'],result['adapter'].get('deviceString'),len(result['frames']),'distinct frames')
    if not result['acceleratedWithMatchingAdapter']:
        print('Hardware unverified. Review build/native-gpu.json and browser diagnostics.')
        sys.exit(2)
    print('Accelerated WebGL 2 and matching Linux adapter IDs. Confirm physical hardware locally.')
