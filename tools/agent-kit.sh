#!/bin/sh
# Package the already tested Linux release, preserving executable permissions.
set -eu
# Stable glob order in SHA256SUMS, independent of the build host locale.
export LC_ALL=C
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
cp -R site/agents/schemas "$kit/"
mkdir "$kit/licenses"
# Use only the locked source trees Cargo resolves for this Linux target.
# Unrelated registry caches and optional dependencies must not change the kit.
cargo metadata --locked --offline --format-version 1 --manifest-path cli/Cargo.toml \
    --filter-platform x86_64-unknown-linux-gnu > "$tmp/packages.json"
python3 - "$tmp/packages.json" "$kit/licenses" <<'PYTHON'
from pathlib import Path
import json, shutil, sys
metadata, dest = map(Path, sys.argv[1:])
for package in json.loads(metadata.read_bytes())['packages']:
    if package['source'] is None:
        continue
    crate = package['name']+'-'+package['version']
    folder = Path(package['manifest_path']).parent
    notices = [p for p in folder.iterdir() if p.is_file() and p.name.upper().startswith(('LICENSE', 'NOTICE', 'COPYING'))]
    if not notices:
        raise SystemExit('No licence found for '+crate)
    for path in notices:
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
# This Linux artifact uses GNU tar. Strip local owner names and timestamps.
# Set explicit modes before archiving, independent of the caller's umask.
find "$kit" -type f -exec chmod 644 {} +
chmod 755 "$kit/lab3d"
find "$kit" -type d -exec chmod 755 {} +
tar -C "$tmp" --format=gnu --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
    -czf "$tmp/kit.tar.gz" lab3d
mv "$tmp/kit.tar.gz" build/lab3d-linux-x86_64.tar.gz
