"""Probe malformed inputs, rehashed ZIPs, cancelled imports and fresh studio exports."""
import argparse
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from binary import MEDIA, ROOT, archive, block_network, change, chromium, cli_and_agents

CHART = (ROOT/'site/agents/Surface.glb').read_bytes()
RIG = (MEDIA/'skin.glb').read_bytes()
ROTOR = (MEDIA/'animation.glb').read_bytes()


def check_docs(root, bounds):
    """Check each checkout independently, including the README shipped in the kit."""
    guide = root/'GETTING_STARTED.md'
    if '](GETTING_STARTED.md)' in (root/'README.md').read_text(encoding='utf-8'):
        assert guide.is_file(), 'README links to missing GETTING_STARTED.md'
    size = [hi-lo for lo, hi in zip(bounds['min'], bounds['max'], strict=True)]
    assert bounds['size'] == size
    expected = ' × '.join(f'{n:g}' for n in size)
    for path in [root/'README.md', root/'cli/README.md', guide]:
        if path == guide and not path.exists():
            continue
        text = path.read_text(encoding='utf-8')
        if 'Surface.glb' in text:
            dimensions = re.findall(r'(?:\d+(?:\.\d+)? × ){2}\d+(?:\.\d+)?(?= m(?:etres)?\b)', text)
            assert expected in dimensions, f'{path.relative_to(root)} should document Surface.glb as {expected} metres'


def cases():
    # A valid project may deliberately flatten one axis using explicit TRS.
    yield 'flat', change(ROTOR, lambda d, _: d['nodes'][0].update(scale=[0, 1, 1])), True
    # Keep the full XYZ position buffer and transform only the parent or
    # attributes. CRC and SHA can all be correct even when the asset is not.
    for name, model, edit in [
        ('normalised-joints', RIG, lambda d, _: d['accessors'][4].update(normalized=True)),
        ('normalised-index', ROTOR, lambda d, _: d['accessors'][3].update(normalized=True)),
        ('integer-weights', RIG, lambda d, _: d['accessors'][5].update(componentType=5121)),
        ('bool-unlit', CHART, lambda d, _: d['materials'][0].update(extensions={'KHR_materials_unlit': False})),
        ('null-unlit', ROTOR, lambda d, _: d['materials'][0].update(extensions={'KHR_materials_unlit': None})),
        ('transform-type', CHART, lambda d, _: d['materials'][0]['normalTexture'].update(
            extensions={'KHR_texture_transform': True})),
        ('null-sampler', CHART, lambda d, _: d['samplers'][0].update(wrapS=None)),
        ('null-normal', CHART, lambda d, _: d['materials'][0].update(normalTexture=None)),
        ('singular', CHART, lambda d, _: d['nodes'][1]['matrix'].__setitem__(0, 0)),
        ('float32-overflow', ROTOR, lambda d, _: d['nodes'][0].update(translation=[1e160, 0, 0])),
        ('root-null', ROTOR, lambda d, _: d['scenes'][0].update(nodes=[None])),
        ('material-number', ROTOR, lambda d, _: d.update(materials=[42])),
        ('extensions-string', ROTOR, lambda d, _: d.update(extensionsRequired='')),
        ('extensions-null', ROTOR, lambda d, _: d.update(extensionsUsed=None)),
        ('emissive-overflow', ROTOR, lambda d, _: d['materials'][0].update(emissiveFactor=[1,1,1],
           extensions={'KHR_materials_emissive_strength': {'emissiveStrength': 1e305}})),
        ('uv-is-position', CHART, lambda d, _: d['meshes'][0]['primitives'][0]['attributes'].update(TEXCOORD_0=0)),
    ]:
        yield name, change(model, edit), False


def cancelled(page):
    # Make the first load complete, then invalidate its transaction while the
    # second file is pending. The already active scene must remain selected.
    page.evaluate("""async () => {
      const {openModels,models,selectedModel}=await import('lab/src/model.js');
      const existing=models(),selected=selectedModel();
      if(!existing.length)throw Error('Expected an active library');
      const previous=existing[selected];
      let stale=false;
      const first=new File([previous.bytes],'first.glb');
      const second=new File([previous.bytes],'second.glb');
      const read=second.arrayBuffer.bind(second);
      second.arrayBuffer=async()=>{stale=true;return read();};
      const ok=await openModels([first,second],0,false,()=>!stale);
      if(ok||!stale||models()!==existing||models()[selectedModel()]!==previous)
        throw Error('A cancelled import changed the library');
    }""")


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', action='store_true', help='Compare with the offline studio and test cancellation')
    parser.add_argument('--exports', action='store_true', help='Check the ten GLBs written by tests/browser.py')
    parser.add_argument('--images', action='store_true', help='Generate seven additional colour-mode charts with Pillow')
    parser.add_argument('--offline', action='store_true', help='Block process sockets on Linux')
    args = parser.parse_args()
    chart = cli_and_agents(ROOT/'site/agents/Surface.glb', block_network if args.offline else None)
    check_docs(ROOT, chart['result']['info']['bounds'])
    counters = [0, 0]
    with TemporaryDirectory() as tmp, chromium(args.browser) as compare:
        def check(path, ok):
            reply = cli_and_agents(path, block_network if args.offline else None)
            assert reply['ok'] == ok, (path.name, str(reply)[:160])
            if not ok:
                assert reply['error']['code'] == ('GLB' if path.suffix == '.glb' else 'PORTABLE')
                assert 'result' not in reply
            if compare:
                compare(path, reply)
            counters[int(ok)] += 1
            return reply

        for name, data, valid in cases():
            for suffix, payload in [('glb', data), ('zip', archive([CHART, data]))]:
                path = Path(tmp)/f'{name}.{suffix}'
                path.write_bytes(payload)
                check(path, valid)
                path.unlink()
        if compare:
            cancelled(compare.page)
            print('Cancelled second-file read preserved the previous selection')
        if args.images:
            from image_modes import charts
            for name, data, expected in charts():
                path = Path(tmp)/(name+'.glb')
                path.write_bytes(data)
                report = check(path, True)['result']['info']['images'][0]
                assert (report['width'], report['height']) == (19, 31)
                if expected:
                    assert report['rgbaSHA256'] == expected
                path.unlink()
        if args.exports:
            for scene in ('road', 'flag', 'range', 'sky', 'studio'):
                check(ROOT/'build'/f'3DLab-{scene}.glb', True)
            for model in ('animation', 'skin', 'morph', 'draco', 'meshopt'):
                check(ROOT/'build'/f'{model}-pose.glb', True)
        assert not list(Path(tmp).iterdir())
    print('Release cases · accepted', counters[1], '· rejected', counters[0])


if __name__ == '__main__':
    run()
