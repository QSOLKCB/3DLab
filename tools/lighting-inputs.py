"""Rebuild the three fixed camera prepasses and shared shadow casters offline."""
import base64
import json
import os
from pathlib import Path
import struct
import sys
import zlib
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
dest = root/'site/agents/lighting'
dest.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page()
    page.context.set_offline(True)
    page.goto((root/'build/3DLab.html').as_uri())
    files = page.evaluate(Path(__file__).with_suffix('.js').read_text())
    browser.close()

for name, part in files.items():
    header = json.dumps(part['header'], separators=(',', ':')).encode()
    raw = struct.pack('<I',len(header))+header+b''.join(map(base64.b64decode, part['buffers']))
    path = dest/(name+'.z')
    if '--check' in sys.argv:
        if zlib.decompress(path.read_bytes()) != raw:
            raise SystemExit(f'Unexpected prepass change in {name}')
    else:
        path.write_bytes(zlib.compress(raw,9))
    print(name, len(raw), 'bytes, stored', path.stat().st_size)
