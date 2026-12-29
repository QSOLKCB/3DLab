# Release correctness check · 27 December 2026

For the Refinery candidate, see [R012 qualification and reproduction](QUALIFICATION.md). This earlier record is retained for comparison.

The automated checks below passed on Linux x86-64 with the validation fixes in this change. The [remaining checks](../ROADMAP.md#remaining-work-and-verification) include physical graphics hardware, mobile devices, audible output and ARM64. No release tag was created.

| Build | Identification |
| --- | --- |
| Starting point | [b2a3d3f6f350b13533a015ae1d8efe4f688f4297](https://github.com/QSOLKCB/3DLab/commit/b2a3d3f6f350b13533a015ae1d8efe4f688f4297) |
| Tested offline HTML with the fixes | SHA-256 `537bab61a4211652be20f157b9691db7c1b1c49881287f7da774a1d7512725ee` |
| Embedded decoder before compression | SHA-256 `c13fde8e1a985cff84e2f36fdf3eee68c9bc0bb4ff35f530bf8c6e901d4635d5` |
| Local tools | Bun 1.3.6, Rust 1.88.0, Chromium 133.0.6943.0, Blender 4.3.2 and Godot 4.8 |

## What broke

| Reproducer | Observed failure | Regression protection |
| --- | --- | --- |
| Reopen a fresh Copper Run GLB | A PNG ended one byte before the end of the aligned image view. The reader rejected the lab’s own export. | Accept only the zero padding needed for four-byte alignment. Reject junk and four extra zeroes. |
| Reopen a baked Draco pose | Its homogeneous matrix element was 0.9999999999999999. Strict equality rejected it. | Allow a residual of at most 10⁻¹² in this element. Retain perspective, shear and mixed TRS rejection. |
| Build the decoder with a relative Cargo cache | A compiler source path survived remapping. CI produced a different Wasm digest. | Resolve the cache path passed to Cargo and compare the complete uncompressed module. Two local directories and CI matched. |
| Mark joint or triangle indices as normalised | Readers disagreed about the joint values or accepted invalid indices. | Reject normalised indices, require valid weight encodings and check UV arity and component types. |
| Set one column of a matrix to zero | The studio could not decompose the matrix. Headless readers returned bounds. | Reject a singular matrix before decoding. A valid flat mesh with explicit TRS remains supported. |
| Supply an empty string for the extension list, a boolean extension body or an overflowing world position | Some parsers accepted the input. A renderer could receive non-finite float32 positions. | Require extension arrays and object payloads. Check that world extrema fit float32. |

The first three fixes are in the starting revision. The last three are exercised by [the release corpus](../tests/release.py). Every malformed GLB also appears as the final member of a ZIP with freshly computed CRCs and SHA-256 values. A cancelled second-file read preserved both the active selection and library identity.

## Evidence

| Coverage | Observed result |
| --- | --- |
| Core | 61 Bun tests, 11 Rust tests, 52 file digests, game kit and viewer package checks passed. |
| Binary contract | Rust path and stdin, API, SDK and offline Chromium agreed on 24 accepted and 101 rejected files. All rejected 1,000 single-bit ZIP changes. The CLI, API and SDK matched at the 32 and 64 MiB ceilings and a byte over. |
| Release corpus | 32 malformed files rejected. Two valid controls, five scene exports, five baked poses and seven extra image charts accepted. The five PNG variants matched independent RGBA8 references. |
| Images and materials | Maximum absolute channel difference against Three.js image bitmaps was zero on the two opaque PNG probes and progressive JPEG chart. Checked material factors, texture transforms, alpha cutoff and unlit handling. This compares the imported pose and fixed-UV probe, before lighting. |
| Browser | HTTP and offline HTML passed in WebGL 2 via SwiftShader and software. Covered play, pause, scene switches, downloads, context loss, model exchange, hostile links and six-model offline transfers. Both renderers passed the frame comparisons. |
| Driving | Nine reference laps, identical CSV, 1,000 additional traces and 18,287 telemetry rows in each of the four panel runs. |
| Terrain and lighting | 1,503 reference stations, both seed boundaries, 14 camera crossings, three lighting poses and three switch cases matched. Rebuilt all lighting prepasses. |
| Project rules | Generated projects produced 605 accepts and 395 rejects in agreement. Godot matched 1,022 traces over 366,148 ticks. Fifteen invalid maps and an intentionally altered relay tick were rejected. A fresh Signal Rush export passed on HTTP and offline. |
| Modelling | The isolated Blender rebuild preserved 4,436 oriented triangles, attributes, five materials and dimensions. Four index views had a different triangle order, so the GLB hash changed. The uncompressed export succeeded despite Blender reporting its optional Draco encoder unavailable. Native Thunar drops, camera controls and clip switching passed on an isolated X11 display with llvmpipe. |
| Devices | Touch emulation passed in both renderers. WebKitGTK 2.54.3 on a PulseAudio virtual monitor produced 509.5 Hz on the left and 760.9 Hz on the right, 0.76 seconds apart. Human listening remains open. |
| Optional tools | Bun and offline Chromium with Wasmoon agreed with GDScript on six saved flight reports. A previously compiled Porffor/FTLC probe matched 1,000 heights in Bun and offline Chromium 158. [Chromium 133 limitations](TERRAIN-TOOLS.md) still apply. |

## Repeat the checks

Start in the repository root on Linux with Bun, Python, libseccomp, Godot and the pinned Rust toolchain. The first Cargo run fills the dependency cache. The decoder verification also needs the Rust `wasm32-unknown-unknown` target. The optional local suite uses Python Playwright, Chromium, jsonschema, Pillow and Blender. Set `CHROMIUM` to the executable if needed.

```sh
set -e
bun test
cargo test --locked --workspace --manifest-path cli/Cargo.toml
cargo build --locked --offline --release --manifest-path cli/Cargo.toml
python3 tools/pixels.py --check
bun tools/game-kit.js --check
python3 tools/viewer.py --check
sha256sum -c docs/SHA256SUMS
python3 tools/standalone.py
python3 tests/agents.py --offline --schemas --fuzz 1000
python3 tests/binary.py --offline --browser --schemas --mutations 1000 --limits
sh tools/parity.sh
python3 tests/game_kit.py
python3 tests/browser.py
SOFTWARE=1 python3 tests/browser.py
python3 tests/browser.py "file://$PWD/build/3DLab.html"
SOFTWARE=1 python3 tests/browser.py "file://$PWD/build/3DLab.html"
python3 tests/release.py --offline --browser --exports --images
python3 tests/kite_rebuild.py
python3 tests/portable.py --agents
SOFTWARE=1 python3 tests/portable.py --agents
python3 tests/rendering.py
python3 tests/track.py
python3 tests/terrain.py
SOFTWARE=1 python3 tests/terrain.py
python3 tests/terrain_seams.py
python3 tools/lighting-inputs.py --check
python3 tests/lighting.py
python3 tests/devices.py
SOFTWARE=1 python3 tests/devices.py
```

The [workflow](../.github/workflows/lab.yml) runs the headless release corpus with network access blocked in child processes. The optional `--exports` comparison consumes GLBs created by the preceding browser checks. The [Blender test](../tests/kite_rebuild.py) generates files only in a temporary directory. See [device procedures](DEVICES.md) for the separate X11, signal and hardware checks, and [terrain tools](TERRAIN-TOOLS.md) for the optional scripting and compiler probes.

Before tagging a release, verify the merged revision’s workflow, compare the published offline HTML against that build and run the downloaded kit’s checksum and sample commands. Record any hardware results against the exact tested revision.
