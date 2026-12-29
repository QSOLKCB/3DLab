"""Probe Chromium's normal desktop path offline, without forcing a GPU backend."""
import json
import os
from pathlib import Path
import sys
import re
import subprocess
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


def nvidia_process(cdp, device):
    """Require the graphics process on the same adapter, without saving other processes."""
    try:
        pid = next(p['id'] for p in cdp.send('SystemInfo.getProcessInfo')['processInfo'] if p['type']=='GPU')
        def smi(*args):
            return subprocess.check_output(['nvidia-smi', *args], text=True, timeout=10, stderr=subprocess.DEVNULL)
        rows = smi('--query-gpu=index,pci.device_id,driver_version','--format=csv,noheader')
        processes = smi()
        for row in rows.splitlines():
            index, pci, version = map(str.strip, row.split(','))
            if (int(pci,16) == (device['deviceId'] << 16 | device['vendorId']) and
                    version == device.get('driverVersion') and
                    re.search(rf'^\|\s+{int(index)}\s+\S+\s+\S+\s+{pid}\s+(?:C\+)?G\s', processes, re.M)):
                return True
    except (OSError, subprocess.SubprocessError, StopIteration, KeyError, ValueError):
        pass
    return False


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
    cdp = browser.new_browser_cdp_session()
    info = cdp.send('SystemInfo.getInfo')['gpu']
    status = info.get('featureStatus',{})
    feature = 'webgl2' if 'webgl2' in status else 'webgl'
    webgl = status.get(feature,'unknown')
    device = info['devices'][0] if info.get('devices') else {}
    ids = (device.get('vendorId'),device.get('deviceId'))
    pci_match = ids in drm_devices()
    accelerated = webgl.startswith('enabled') and 'software' not in webgl and all(
        f['api']=='WebGL 2' and f['path']=='unverified' for f in frames.values())
    return dict(browser=browser.version,feature=feature,status=webgl,adapter=device,linuxDrmMatch=pci_match,
                nvidiaGraphicsProcess=nvidia_process(cdp,device),
                frames=frames,acceleratedWithMatchingAdapter=accelerated and pci_match)


def launch_browser(playwright, extra=()):
    hardware = os.getenv('LAB_GPU') == '1'
    args = [] if hardware else ['--enable-unsafe-swiftshader','--use-angle=swiftshader']
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=not hardware,args=args+list(extra))
    if hardware:
        result = probe(browser)
        browser.contexts[0].close()
        if not result['acceleratedWithMatchingAdapter']:
            raise RuntimeError('GPU acceleration unverified: '+str(result))
        print('Verified desktop WebGL 2',result['adapter']['deviceString'],flush=True)
    return browser


if __name__=='__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=False)
        result = probe(browser)
        browser.close()
    (OUT/'native-gpu.json').write_text(json.dumps(result,indent=2)+'\n')
    print(result['status'],result['adapter'].get('deviceString'),len(result['frames']),'distinct frames')
    if not result['acceleratedWithMatchingAdapter']:
        print('Hardware unverified. Review build/native-gpu.json and browser diagnostics.')
        sys.exit(2)
    print('Accelerated WebGL 2 and matching Linux adapter IDs. Confirm physical hardware locally.')
