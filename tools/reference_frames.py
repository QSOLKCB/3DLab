"""Publish a matched pair of tests/rendering.py runs in the static comparison page."""
import json
from pathlib import Path
import re
import shutil

root = Path(__file__).resolve().parents[1]
before, after = root/'build/baseline', root/'build/render'
target = root/'site/references'
page = root/'site/references.html'
runs = [json.loads((folder/'frames.json').read_text()) for folder in (before, after)]
for field in ['width','height','chromium','warmup','frames']:
    if runs[0][field] != runs[1][field]:
        raise ValueError(f'Unmatched {field}')
if 'road-before' not in runs[0]['ms'] or 'road-full' not in runs[1]['ms']:
    raise ValueError('Expected baseline and full render runs')
frames = ['road','uv','clip','shadow','moved']
for frame in frames:
    name = frame+'-webgl.png'
    if (before/name).read_bytes() != (after/name).read_bytes():
        raise ValueError('Reference changed between runs · '+name)

target.mkdir(exist_ok=True)
for frame in frames:
    for folder, kind, label in [(before,'cpu','before'),(after,'cpu','cpu'),(after,'webgl','webgl')]:
        shutil.copyfile(folder/f'{frame}-{kind}.png', target/f'{frame}-{label}.png')
data = json.dumps({'before':runs[0],'after':runs[1]}, separators=(',',':')).replace('<',r'\u003c')
html, n = re.subn(r'(<script id="runs" type="application/json">).*?(</script>)',
                  lambda m:m[1]+data+m[2], page.read_text(), count=1)
if not n:
    raise ValueError('Missing data slot')
page.write_text(html)
