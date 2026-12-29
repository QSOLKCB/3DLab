"""Recover Iris at the same animation time on a network-disabled file URL."""
from playwright.sync_api import sync_playwright
from portable import ROOT, session, ready, slider, download, export
from binary import block_network, cli_and_agents

OUT=ROOT/'build/raster'
OUT.mkdir(parents=True,exist_ok=True)


def run(page):
    el=page.locator
    page.locator('nav a[href="#studio"]').click()
    ready(page)
    el('#example').select_option('iris')
    ready(page,'Iris · Cutout')
    slider(page,'#timeline',375)
    pose=download(page,'saveSample')
    assert export(page,'glb')==(ROOT/'site/media/iris.glb').read_bytes()
    assert cli_and_agents(ROOT/'site/media/iris.glb',block_network)['ok']

    def capture(name):
        page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
        return el('#screen').screenshot(path=OUT/(name+'.png'))

    capture('webgl')
    page.evaluate("document.querySelector('#screen').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
    el('#screen[data-renderer=software][data-scene=studio]').wait_for()
    el('#error').wait_for(state='hidden')
    assert el('#timeline').input_value()=='375' and download(page,'saveSample')==pose
    assert el('#softwareCutouts').is_checked()
    cpu=capture('cutout')
    el('#softwareCutouts').uncheck()
    assert capture('solid')!=cpu
    el('#softwareCutouts').check()
    assert capture('restored')==cpu
    el('#softwareMips').check()
    assert capture('mips')==cpu
    el('#rendererMode').select_option('Auto')
    el('#screen[data-renderer=webgl2][data-scene=studio]').wait_for()
    assert download(page,'saveSample')==pose
    el('#rendererMode').select_option('Software')
    el('#screen[data-renderer=software][data-scene=studio]').wait_for()
    assert el('#softwareMips').is_checked() and capture('again')==cpu
    print('Iris 0.75 s, WebGL loss, solid control, Auto and Software matched',flush=True)


with sync_playwright() as p, session(p,(ROOT/'build/3DLab.html').as_uri(),True) as page:
    run(page)
