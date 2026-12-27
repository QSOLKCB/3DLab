"""Embed the Three.js r169 glTF decoder in an ES module. No decoder URL at runtime."""
from base64 import b64encode
from pathlib import Path
import json
import sys

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[1] / 'site/vendor/draco.js'
wrapper = (src/'draco_wasm_wrapper.js').read_text()
binary = b64encode((src/'draco_decoder.wasm').read_bytes()).decode('ascii')
out.write_text('// Google Draco for glTF, Apache-2.0. Packed by tools/draco.py.\n'
               f'export const wrapper={json.dumps(wrapper)};\n'
               f'export const wasm="{binary}";\n')
