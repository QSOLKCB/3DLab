"""Exercise real offline downloads, including the optional native scenery."""
import json
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

from portable import ROOT, MEDIA, SOFTWARE, session, ready, slider, export, download, package
from binary import cli_and_agents, block_network
from animation import same, sample

OUT = ROOT/'build/interchange'/('software' if SOFTWARE else 'webgl')
OUT.mkdir(parents=True, exist_ok=True)
URL = (ROOT/'build/3DLab.html').as_uri()


def check(name, data):
    path = OUT/name
    path.write_bytes(data)
    result = cli_and_agents(path, block_network)
    assert result['ok'], result
    return path


with sync_playwright() as p:
    with session(p, URL, True) as page:
        el = page.locator
        page.evaluate("location.hash='terrain'")
        el('#runSurvey:enabled').wait_for()
        el('#detail').select_option('high')
        el('#region summary').click()
        el('#locateTile').click()
        for key in ('eastTile','forwardTile'):
            el('#'+key).fill('0')
        region = check('region.glb', download(page,'saveRegion'))
        el('#detail').select_option('low')
        assert download(page,'saveRegion') == region.read_bytes()
        el('#detail').select_option('reference')
        assert download(page,'saveRegion') != region.read_bytes()
        el('#importGLB').set_input_files(region)
        ready(page,'region')
        assert export(page,'glb') == region.read_bytes()
        el('#screen').screenshot(path=OUT/'terrain.png')
        el('#example').select_option('lift-packed')
        ready(page,'Lift · Meshopt')
        slider(page,'#timeline',250)
        pose = sample(page)
        expanded = check('expanded.glb', export(page,'unpackGLB'))
        assert export(page,'glb') == (MEDIA/'lift-packed.glb').read_bytes()
        el('#appendGLB').set_input_files(expanded)
        ready(page,'expanded')
        slider(page,'#timeline',250)
        same(sample(page), pose)
        el('#screen').screenshot(path=OUT/'lift.png')
        el('#appendGLB').set_input_files(region)
        ready(page,'region')
        package(page)
        archive = check('exchange.zip', download(page,'savePackage'))
    with session(p, URL, True) as page:
        el = page.locator
        el('#importProject').set_input_files(archive)
        ready(page,'region')
        package(page)
        assert download(page,'savePackage') == archive.read_bytes()
        project = ROOT/'docs/world/Signal-Grove.json'
        el('#importProject').set_input_files(project)
        el('#hierarchy').wait_for()
        el('#nativeKit').click()
        kit = OUT/'grove.zip'
        kit.write_bytes(download(page,'saveKit'))
        with ZipFile(kit) as z:
            run = json.loads(z.read('Signal-Rush/run.json'))
            source = json.loads(project.read_bytes())
            assert run['level'] == source['map']
            assert run['world'] == source['world']
            z.extractall(OUT)
    print('Verified region, Lift pose, ZIP and scenery', OUT.name)
