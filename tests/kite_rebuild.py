"""Regenerate Kite away from the checkout and compare geometry and materials."""
from collections import Counter
import json
import os
from pathlib import Path
import shutil
import struct
import sys
import subprocess
from tempfile import TemporaryDirectory

from binary import MEDIA, ROOT, block_network, cli_and_agents


def unpack(path):
    raw = path.read_bytes()
    end = 20 + struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:end]), raw[end+8:]


def triangles(accessor, data):
    assert accessor['type'] == 'SCALAR' and accessor['count'] % 3 == 0
    fmt = {5121: 'B', 5123: 'H', 5125: 'I'}[accessor['componentType']]
    values = struct.unpack_from('<' + str(accessor["count"]) + fmt, data, accessor.get('byteOffset', 0))
    # Triangle order may change. Retain every winding, material assignment and duplicate.
    return Counter(zip(values[::3], values[1::3], values[2::3]))


def compare(original, rebuilt):
    doc, left = unpack(original)
    other, right = unpack(rebuilt)
    assert doc == other, 'Blender changed the glTF manifest'
    indices = {}
    for mesh in doc['meshes']:
        for part in mesh['primitives']:
            acc = doc['accessors'][part['indices']]
            indices[acc['bufferView']] = acc
    changed = 0
    for i, view in enumerate(doc['bufferViews']):
        start = view.get('byteOffset', 0)
        stop = start + view['byteLength']
        a, b = left[start:stop], right[start:stop]
        if i in indices:
            assert triangles(indices[i], a) == triangles(indices[i], b), i
            changed += a != b
        else:
            assert a == b, i
    def info(file):
        answer = cli_and_agents(file, block_network if sys.platform.startswith('linux') else None)
        assert answer['ok'], file
        return answer['result']['info']
    expected = info(original)
    assert expected == info(rebuilt)
    print('Kite', expected['triangles'], 'triangles,', len(expected['materials']),
          'materials, matching attributes and winding. Reordered index views', changed)


if __name__ == '__main__':
    with TemporaryDirectory() as tmp:
        copy = Path(tmp)
        (copy/'tools').mkdir()
        (copy/'site/media').mkdir(parents=True)
        script = copy/'tools/kite.py'
        shutil.copyfile(ROOT/'tools/kite.py', script)
        subprocess.run([os.getenv('BLENDER','blender'), '--background', '--factory-startup',
                        '--python-exit-code', '1', '--python', script], cwd=copy, check=True, timeout=120)
        assert (copy/'site/media/Kite.blend').stat().st_size > 0
        compare(MEDIA/'kite.glb', copy/'site/media/kite.glb')
