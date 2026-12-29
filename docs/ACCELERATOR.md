# 3DL-R010 · The Native Accelerator

Base `3742358bd347b3039fe1193b3cbab9b33bd7ee99` after PR #13. Implementation through `e3cd0ee474316e59c2a78a92a4182bcc83851666`.

**Decision.** Keep JavaScript as the default. Opt into Rust in **Cloudbreak → Terrain → Height grid**. Tile replacement took less time on this workstation. The difference in overall frame times depended on workload. Select either implementation while flying to pause, release the old window and regenerate the same 49 tiles. The choice lasts for this view and is locked during surveys. Project, gameplay, collision and replay inputs stay unchanged.

![Paused Cloudbreak showing the Rust selector and the initial 49 grids](accelerator/selector.png)

[JavaScript canvas](accelerator/js.png) and [Rust canvas](accelerator/rust.png) matched byte for byte after warming the same paused high-detail pose. PNG SHA-256 `52f8a2d171f940c8d0a7c180e5b53055dfecb720f733697f42e0e878e33139bc`. This is one pose. The [Interchange first-frame observation](INTERCHANGE.md) remains open.

## Boundary and safety

The [existing height function](../site/src/terrain.js) already reused the channel bend per row. Extracting its grid lets us switch a single calculation. The CLI and [Rust wrapper](../tools/accelerator/rust.rs) now share [one kernel](../cli/src/terrain/kernel.rs) with the same row optimisation. The [C++ control](../tools/accelerator/control.cpp) is an independent local translation. These sources and the generated module use the repository Apache-2.0 licence.

One call per tile takes an unsigned 32-bit seed and signed tile indices east and forward (negative world Z). For each axis the lattice coordinate in metres is `8 × (24 × tile + index − 1)` for indices 0 through 26. This includes the extra ring needed to differentiate the 25 × 25 surface. Preserve floor at negative coordinates, 32-bit wrapping hash arithmetic and double precision through the last height operation. JavaScript still constructs all attributes, indices and trees. Physics still samples the original surface.

The import-free module owns 65,536 bytes of linear memory. A single borrowed view reads 729 doubles (5,832 bytes) synchronously before the next call overwrites them. No per-grid transfer or retained pointer in the mesh. Each view creates an isolated instance on demand. Only the local embedded module runs. No project code or remote module loading.

[Activation](../site/src/accelerator.js) compares two whole grids with Object.is, including seed 4294967295. A blocked compiler, failed check, changed buffer or trap disables acceleration for that generator. Tile indices beyond ±1,000,000 bypass it without integer narrowing. The survey JSON reports actual counts in [heightGrids](TERRAIN.md). The offline browser test removed WebAssembly and checked both the displayed fallback and the frozen canvas. The software rasteriser's own settings are independent.

## Kernel experiment

Linux x86-64, Ryzen 9 5950X, Bun 1.4.5. [Raw measurements](accelerator/bun.json). Every compiled variant agreed exactly on 729,000 samples over 1,000 grids before timing. Separate Bun tests compared all tile arrays, trees, mixed borders, evictions and regenerations. Medians in milliseconds for 700 grids or 700 Living tile meshes, seed 1983, east −3…3 and forward 0…99. One warm-up then six rotating passes. First grid includes binding or compilation after reading the file. Native calls include Bun FFI. This measures whole call paths and does not isolate compiler quality.

| Path | First grid ms | Grids ms | Living tiles ms | Binary bytes |
| --- | ---: | ---: | ---: | ---: |
| JavaScript | — | 40.22 | 103.14 | — |
| Rust 1.88 native | 0.41 | 25.42 | 89.65 | 22,456 |
| GCC 15.2 C++ | 0.10 | 21.48 | 86.29 | 19,752 |
| Rust Wasm | 2.07 | 20.50 | 84.67 | 3,294 |
| Clang 18 C++ Wasm | 1.27 | 22.36 | 93.88 | 3,881 |
| Emscripten 3.1.69 C++ | 0.82 | 22.30 | 87.12 | 3,757 |

Both C++ modules started with 131,072 linear bytes. The Rust version reuses the CLI code, has the smallest module here and needs no additional build tool in CI. Other builds on the host and JIT warm-up can affect these short samples. Do not infer a general native versus Wasm ranking.

## Browser experiment

[Chromium 161.0.8219.4 adapter record](accelerator/adapter.json), RTX 5060 Ti, NVIDIA 595.112.07. [Raw timings](accelerator/frames.json). Offline file, viewport 1100 × 730, canvas CSS 512 × 288, shadows off. Each row gives **JavaScript / Rust** in milliseconds. Run order JS, Rust, Rust, JS per setting. Each trial uses seed 1983 at 40 m intervals through 4 km. Exclude the first frame of each trial, then pool 160 steady and 40 crossing frames per implementation. Use medians and sorted index floor(0.95 × (n − 1)) for p95.

| Renderer | Buffer | Steady | Crossing | Crossing p95 | Replacement |
| --- | --- | ---: | ---: | ---: | ---: |
| WebGL low | 307 × 172 | 0.4 / 0.4 | 2.4 / 2.15 | 4.1 / 3.5 | 1.9 / 1.55 |
| WebGL medium | 409 × 230 | 0.5 / 0.5 | 2.6 / 2.2 | 4.4 / 4.0 | 1.8 / 1.65 |
| WebGL high | 512 × 288 | 0.5 / 0.4 | 2.5 / 2.0 | 4.2 / 3.4 | 1.8 / 1.4 |
| Software low | 307 × 173 | 2.8 / 2.6 | 4.85 / 4.2 | 7.1 / 6.1 | 1.95 / 1.5 |
| Software medium | 410 × 230 | 3.3 / 3.2 | 4.9 / 4.7 | 6.7 / 6.2 | 1.65 / 1.4 |
| Software high | 512 × 288 | 4.0 / 4.0 | 5.6 / 5.3 | 6.7 / 6.5 | 1.65 / 1.4 |

Timing spans view rendering including a synchronous one-pixel WebGL readback. Simulation, display pacing and GPU timer queries are outside the measurement. Replacement covers the window update and translation. Separate Rust activation and self-test took 0.6–1.3 ms. First-frame tile arrays occupied 1,892,106 bytes in each case, excluding GPU copies and allocator overhead. Every trial matched tick, pose, camera, streaming, border metrics, tile visibility, draw calls, submitted triangles and geometry bytes at all stations. Rust trials rejected any fallback. A [repeat during other regression tests](accelerator/concurrent.json) also checked the renderer on every benchmark context. Software medium crossings went from 5.4 to 5.65 ms despite replacement dropping from 1.8 to 1.6 ms.

**Physical integrated graphics remain unverified.** The integrated run stopped before timing. Linux exposed one render node at PCI 0b:00.0, 10de:2d04. Vulkan classified the RTX as discrete and llvmpipe as CPU. Chromium used the RTX. The integrated check requires enabled hardware WebGL, matching DRM IDs, consistent preview and benchmark renderers and a unique Vulkan match classified as integrated. Review the inventory on hybrid systems. SwiftShader passed the headless comparison separately. Other browsers, mobile and sustained low-power operation remain open.

## Reproduction

Use Linux, Bun, Rust 1.88.0 with wasm32-unknown-unknown, g++ and clang++-18. Set EMCC to an installed emcc for the extra control or omit both EMCC and --em. Only the first two build lines are needed to verify the checked-in module. No compiler is needed to play.

```sh
RUSTUP_TOOLCHAIN=1.88.0 sh tools/accelerator/build.sh --wasm-only
bun tools/accelerator/embed.js --check
RUSTUP_TOOLCHAIN=1.88.0 EMCC=emcc sh tools/accelerator/build.sh
bun tools/accelerator/benchmark.js --em
bun test
cargo +1.88.0 test --locked --workspace --manifest-path cli/Cargo.toml
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright python -m playwright install chromium
uv run --no-project --with playwright python tests/accelerator.py
uv run --no-project --with playwright python tests/accelerator.py --hardware --out build/desktop-accel
uv run --no-project --with playwright python tests/accelerator.py --integrated --out build/integrated
LAB_GPU=1 uv run --no-project --with playwright python tests/terrain.py --rust --long
LAB_GPU=1 uv run --no-project --with playwright python tests/terrain.py --rust --100km
SOFTWARE=1 uv run --no-project --with playwright python tests/terrain.py --rust
```

The two desktop accelerator commands require a graphical session and vulkaninfo. Use separate output folders. See [device checks](DEVICES.md). The 20 km desktop Rust runs verified 43,050 pairs each for seeds 1983, 42 and 2026. At 100 km seed 1983 generated 4,479 tiles and retired 4,430. All 207,350 pairs matched with zero position, normal and colour differences. The short route matched between HTTP and offline. The standalone file grew from 11,051,505 to 11,061,838 bytes (+10,333). SHA-256 `d84da442d441d0050338afe8fb8169a6f92b41e0e5d58d28cf8d1e1df3e24866`.

### Compiler controls and failed attempts

The [existing compiler probe](TERRAIN-TOOLS.md#porffor-and-ftlc) still matched 1,000 rounded millimetre heights with GCC, FTLC native, Bun WASI and offline Chromium 161 using default flags. This is a separate output check. Build tools only, with no external source copied into the application.

* Porffor alpha-30, Oliver Medhurst, MIT, `ec1cba0c96b9730305f972ad7dff80225a51fd3b`, runtime/index.js compiled tools/terrain-probe.js to C.
* FTLC 0.4.25, Rysana, Inc., MIT, `9100b970363dee285913c3fffadda33a41986435`, docs/build.md, src/tools/mkembed.cpp, src/tools/mkimage.cpp and src/unity.cpp. GCC 15.2 bootstrapped native at -O0 but hit an internal compiler error at src/arch/wasm/codegen.cpp:179 during the cross build. Building that target with the native FTLC succeeded. Generated C produced unused-variable and inlining warnings.
* The optional Emscripten driver failed with LLVM 18 on the memory growth option. LLVM 19.1.7 and Binaryen 120 worked. Keep downloaded compiler distributions outside the checkout. Bun discovered two unrelated Emscripten harness files during a local run. Moving the temporary distribution outside restored discovery of the 98 repository tests.
