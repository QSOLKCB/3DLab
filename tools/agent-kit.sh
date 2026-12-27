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
cp site/agents/*.json docs/test-track.csv docs/terrain.csv "$kit/"
cp docs/lighting.json "$kit/lighting-reference.json"
registry="${CARGO_HOME:-$HOME/.cargo}/registry/src"
cp "$registry"/*/miniz_oxide-0.8.9/LICENSE "$kit/miniz_oxide-LICENSE"
cp "$registry"/*/adler2-2.0.1/LICENSE-MIT "$kit/adler2-LICENSE-MIT"
cp -R site/agents/schemas "$kit/"
cp "$registry"/*/memchr-2.8.4/LICENSE-MIT "$kit/memchr-LICENSE-MIT"
(
    cd "$kit"
    ./lab3d sweep Copper-Run.json --csv check.csv > sweep.json
    cmp check.csv test-track.csv
    rm check.csv
    ./lab3d validate Project.json > project-check.json
    ./lab3d terrain Terrain.json > flight.json
    ./lab3d lighting Lighting.json > shadows.json
    sha256sum lab3d *.json *.csv schemas/*.json README.md Cargo.lock NOTICE *LICENSE* > SHA256SUMS
)
tar -C "$tmp" -czf build/lab3d-linux-x86_64.tar.gz lab3d
