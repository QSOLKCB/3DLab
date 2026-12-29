#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
out=build/accelerator
mkdir -p "$out"
build_rust() {
  rustc --edition=2021 -O --crate-type=cdylib -C panic=abort -C strip=symbols tools/accelerator/rust.rs "$@"
}
build_rust --target wasm32-unknown-unknown -C link-arg=-zstack-size=16384 -o "$out/rust.wasm"
if [ "${1:-}" = --wasm-only ]; then exit; fi
build_rust -o "$out/rust.so"
"${CXX:-g++}" -std=c++17 -O3 -ffp-contract=off -shared -fPIC tools/accelerator/control.cpp -o "$out/cpp.so"
"${CLANGXX:-clang++-18}" --target=wasm32 -O3 -ffp-contract=off -nostdlib -Wl,--no-entry,--export=generate tools/accelerator/control.cpp -o "$out/clang.wasm"
if [ -n "${EMCC:-}" ]; then
  "$EMCC" -std=c++17 -O3 -ffp-contract=off -sEXPORTED_FUNCTIONS=_generate --no-entry \
    -sINITIAL_MEMORY=131072 -sSTACK_SIZE=16384 tools/accelerator/control.cpp -o "$out/em.wasm"
fi
