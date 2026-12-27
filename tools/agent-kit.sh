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
cp site/agents/Copper-Run.json docs/test-track.csv "$kit/"
cp -R site/agents/schemas "$kit/"
cp "${CARGO_HOME:-$HOME/.cargo}"/registry/src/*/memchr-2.8.4/LICENSE-MIT "$kit/memchr-LICENSE-MIT"
(
    cd "$kit"
    ./lab3d sweep Copper-Run.json --csv check.csv > sweep.json
    cmp check.csv test-track.csv
    rm check.csv
    sha256sum lab3d Copper-Run.json test-track.csv sweep.json schemas/*.json > SHA256SUMS
)
tar -C "$tmp" -czf build/lab3d-linux-x86_64.tar.gz lab3d
