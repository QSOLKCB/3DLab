"""Compare the optional Porffor/FTLC probe in Bun and offline Chromium."""
import argparse
import base64
import os
from pathlib import Path
import subprocess

from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('module',type=Path)
parser.add_argument('--experimental-exnref',action='store_true',
                    help='Diagnose opcode 0x1f on Chromium 133 only')
args=parser.parse_args()
module=args.module.resolve()
expected=subprocess.check_output(['bun','tools/terrain-probe.js'],cwd=root).decode()
assert len(expected.splitlines())==1000
actual=subprocess.check_output(['bun','-e',"""
import {runProbe} from './tools/terrain-wasi.js';
process.stdout.write(await runProbe(await Bun.file(process.argv[1]).arrayBuffer()));
""",str(module)],cwd=root).decode()
assert actual==expected
print('Bun WASI matched 1,000 terrain heights in millimetres')
with sync_playwright() as p:
    flags=['--js-flags=--experimental-wasm-exnref'] if args.experimental_exnref else []
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=flags)
    print('Chromium',browser.version,flags or 'default flags',flush=True)
    page=browser.new_page()
    page.context.set_offline(True)
    source=(root/'tools/terrain-wasi.js').read_text().replace('export async','async',1)
    actual=page.evaluate('async encoded=>{\n'+source+'''
        return runProbe(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
    }''',base64.b64encode(module.read_bytes()).decode())
    assert actual==expected
    print('Offline Chromium WASI matched 1,000 terrain heights in millimetres')
    browser.close()
