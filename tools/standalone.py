"""Pack a single offline, double-clickable HTML file without a build dependency."""
from base64 import b64encode
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import posixpath
import re

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
TYPES = {'.zip':'application/zip', '.blend':'application/octet-stream',
         '.glb':'model/gltf-binary', '.woff2':'font/woff2', '.webp':'image/webp', '.svg':'image/svg+xml'}

def url(mime, content):
    return f'data:{mime};base64,' + b64encode(content).decode('ascii')

def render():
    imports = {}
    # Adapted from QSOLKCB/2DLab. Nested folders, shared Three.js and local models.
    for path in sorted(SITE.rglob('*.js')):
        name = path.relative_to(SITE).as_posix()
        def resolve(match):
            dep = posixpath.normpath(posixpath.join(posixpath.dirname(name),match[1]))
            if not (SITE/dep).is_file():
                raise ValueError(dep)
            return "from 'lab/" + dep + "'"
        code = re.sub(r"""from\s+['"](\.{1,2}/[^'"]+)['"]""",resolve,path.read_text())
        imports['three' if name=='vendor/three/three.module.min.js' else 'lab/'+name] = url('text/javascript',code.encode())
    media = {p.name:url(TYPES[p.suffix],p.read_bytes()) for p in sorted((SITE/'media').iterdir())}
    for path in sorted((SITE/'agents/lighting').glob('*.z')):
        media['lighting/'+path.name] = url('application/octet-stream',path.read_bytes())
    page = (SITE/'index.html').read_text()
    css = (SITE/'style.css').read_text().replace('./media/space.woff2',media.pop('space.woff2'))
    page = page.replace('<link rel="stylesheet" href="./style.css">','<style>'+css+'</style>')
    page = page.replace('./mark.svg',url('image/svg+xml',(SITE/'mark.svg').read_bytes()))
    page = re.sub(r'<script type="importmap">.*?</script>', '<script type="importmap">'+json.dumps({'imports':imports})+'</script>',page)
    page = page.replace('<script type="module" src="./src/app.js"></script>',
        '<script>window.media='+json.dumps(media)+'</script><script type="module">import "lab/src/app.js"</script>')
    licences = ['LICENSE.txt','NOTICE.txt','vendor/three/LICENSE','vendor/Space-OFL.txt','vendor/Demolab-NOTICE.txt','vendor/Meshopt-LICENSE.txt','vendor/Pixels-LICENSE.txt']
    notes = '\n\n'.join((SITE/f).read_text() for f in licences)
    page = page.replace('</dialog>\n<noscript>','<details><summary>Licences and credits</summary><pre style="white-space:pre-wrap">'+escape(notes)+'</pre></details></dialog>\n<noscript>')
    return page.encode()


def build():
    out = ROOT/'build'/'3DLab.html'
    out.parent.mkdir(exist_ok=True)
    out.write_bytes(render())
    print(sha256(out.read_bytes()).hexdigest(),out.name)

if __name__=='__main__':
    build()
