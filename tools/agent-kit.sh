#!/bin/sh
# Package the already tested Linux release, preserving executable permissions.
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
tmp=$(mktemp -d build/agent-kit.XXXXXX)
trap 'rm -rf "$tmp"' EXIT
kit="$tmp/lab3d"
mkdir "$kit"
cp cli/target/release/lab3d cli/README.md cli/Cargo.lock LICENSE NOTICE "$kit/"
bun examples/portable.js > build/Portable.zip
cp build/Portable.zip site/media/kite.glb site/agents/Surface.glb site/agents/*.json docs/test-track.csv docs/terrain.csv "$kit/"
cp docs/lighting.json "$kit/lighting-reference.json"
registry="${CARGO_HOME:-$HOME/.cargo}/registry/src"
cp -R site/agents/schemas "$kit/"
mkdir "$kit/licenses"
# Include notices from the exact versions used in this build, including the
# original translations bundled with the native mesh codecs.
python3 - "$registry" "$kit/licenses" <<'PYTHON'
from pathlib import Path
import shutil, sys, tomllib
registry, dest = map(Path, sys.argv[1:])
for package in tomllib.loads(Path('cli/Cargo.lock').read_text())['package']:
    if 'source' not in package:
        continue
    crate = package['name']+'-'+package['version']
    for folder in registry.glob('*/'+crate):
        for path in folder.iterdir():
            if path.is_file() and path.name.upper().startswith(('LICENSE', 'NOTICE', 'COPYING')):
                shutil.copyfile(path, dest/(crate+'-'+path.name))
PYTHON
test -s "$kit/licenses/draco-core-2.7.1-LICENSE"
test -s "$kit/licenses/meshopt-pure-1.3.0-LICENSE.md"
(
    cd "$kit"
    ./lab3d sweep Copper-Run.json --csv check.csv > sweep.json
    cmp check.csv test-track.csv
    rm check.csv
    ./lab3d validate Project.json > project-check.json
    ./lab3d inspect Project.json > inspection.json
    ./lab3d batch Workbench.json > workbench-report.json
    ./lab3d validate Portable.zip > portable-check.json
    ./lab3d validate Surface.glb > surface-check.json
    ./lab3d validate kite.glb > glb-check.json
    ./lab3d terrain Terrain.json > flight.json
    ./lab3d lighting Lighting.json > shadows.json
    sha256sum lab3d *.json *.csv *.zip *.glb schemas/*.json README.md Cargo.lock NOTICE LICENSE licenses/* > SHA256SUMS
)
tar -C "$tmp" -czf build/lab3d-linux-x86_64.tar.gz lab3d
