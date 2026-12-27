"""Build the offline Godot viewer ZIP from tracked sources, with stable metadata."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'site/media/3DLab-Godot.zip'


def package():
    stream = BytesIO()
    entries = ['godot/project.godot', 'godot/viewer.tscn', 'godot/viewer.gd',
               'godot/README.txt', 'site/media/kite.glb', 'LICENSE', 'NOTICE']
    files = {Path(path).name: ROOT / path for path in entries}
    for name in ('animation.glb', 'skin.glb', 'morph.glb'):
        files['examples/' + name] = ROOT / 'site/media' / name
    with ZipFile(stream, 'w') as archive:
        for name, path in files.items():
            entry = ZipInfo('3DLab-Godot/' + name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, path.read_bytes())
    return stream.getvalue()


if __name__ == '__main__':
    data = package()
    if '--check' in sys.argv:
        if data != OUT.read_bytes():
            sys.exit('Stale Godot viewer ZIP. Run python3 tools/viewer.py')
    else:
        OUT.write_bytes(data)
    print(OUT.name, len(data), 'bytes')
