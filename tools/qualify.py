"""Check local release outputs before upload. Never extract or execute the archive."""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import tarfile
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile

from standalone import ROOT, SITE, render

BUILD = ROOT/'build'
KIT = BUILD/'lab3d-linux-x86_64.tar.gz'
PORTABLE = BUILD/'Portable.zip'
HTML = BUILD/'3DLab.html'
MEDIA = SITE/'media'
REPORT = BUILD/'qualification.json'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(data):
    return sha256(data).hexdigest()


def documentation():
    # Repository Markdown uses simple inline local links and ATX headings.
    total = 0
    for folder in (ROOT, ROOT/'docs', ROOT/'cli'):
        for page in sorted(folder.glob('*.md')):
            for link in re.findall(r'\]\(([^ )]+)\)', page.read_text()):
                url = urlsplit(link)
                if url.scheme or url.netloc:
                    continue
                target = page.parent/unquote(url.path) if url.path else page
                problem = f'{page.name} broken link {link}'
                require(target.exists(), problem)
                if url.fragment and target.suffix == '.md':
                    headings = re.findall(r'^#+ (.+)$', target.read_text(), re.M)
                    anchors = {re.sub(r'[^\w -]', '', h.lower()).replace(' ', '-') for h in headings}
                    require(unquote(url.fragment) in anchors, problem)
                total += 1
    return total


def check_payload(files):
    recorded = {}
    for line in files['SHA256SUMS'].decode().splitlines():
        expected, name = line.split('  ', 1)
        require(name not in recorded, f'Duplicate checksum {name}')
        recorded[name] = expected
    actual = {k:digest(v) for k,v in files.items() if k!='SHA256SUMS'}
    require(actual.keys()==recorded.keys(), 'Incomplete kit checksum list')
    for name in actual:
        require(actual[name]==recorded[name], f'Checksum mismatch {name}')
    return len(actual)


def check_kit():
    files = {}
    with tarfile.open(KIT,'r:gz') as archive:
        for member in archive:
            path = Path(member.name)
            require(path.parts[:1]==('lab3d',) and '..' not in path.parts, member.name)
            require(member.mtime==member.uid==member.gid==0 and not member.uname and not member.gname,
                    f'Host metadata in {member.name}')
            if member.isdir():
                continue
            name = path.relative_to('lab3d').as_posix()
            require(member.isfile() and name not in files, f'Invalid member {name}')
            require(member.mode==(0o755 if name=='lab3d' else 0o644), f'Wrong permissions {name}')
            files[name] = archive.extractfile(member).read()
    count = check_payload(files)
    sources = [ROOT/'LICENSE', ROOT/'NOTICE', ROOT/'cli/target/release/lab3d', PORTABLE,
               ROOT/'cli/README.md', ROOT/'cli/Cargo.lock', MEDIA/'kite.glb', SITE/'agents/Surface.glb',
               *(SITE/'agents').glob('*.json')]
    for src in sources:
        require(files[src.name]==src.read_bytes(), f'Stale kit file {src.name}')
    for src in (SITE/'agents/schemas').glob('*.json'):
        require(files['schemas/'+src.name]==src.read_bytes(), f'Stale schema {src.name}')
    require(json.loads(files['workbench-report.json'])==json.loads((ROOT/'docs/workbench-report.json').read_bytes()),
            'Unexpected workbench report')
    return count


def check_build():
    require(HTML.read_bytes()==render(), 'Offline HTML differs from checkout')
    count = check_kit()
    for name, prefix in [('3DLab-Godot.zip','3DLab-Godot'),('3DLab-Game-Kit.zip','Signal-Rush')]:
        with ZipFile(MEDIA/name) as z:
            require(z.testzip() is None, f'Corrupt {name}')
            for item in ('project.godot','LICENSE','NOTICE'):
                require(z.read(prefix+'/'+item), f'Empty {name} {item}')
    artifacts = [HTML, KIT, PORTABLE, MEDIA/'Kite.blend', MEDIA/'3DLab-Godot.zip', MEDIA/'3DLab-Game-Kit.zip']
    return dict(format='3dlab.qualification/1', checkout=subprocess.check_output(
        ['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
        trackedChanges=bool(subprocess.check_output(['git','status','--porcelain','--untracked-files=no'],cwd=ROOT)),
        localLinks=documentation(), kitChecksums=count,
        artifacts={str(p.relative_to(ROOT)):dict(bytes=p.stat().st_size,sha256=digest(p.read_bytes())) for p in artifacts})


if __name__=='__main__':
    REPORT.unlink(missing_ok=True)
    report = check_build()
    REPORT.write_text(json.dumps(report,indent=2)+'\n')
    print(REPORT.read_text())
