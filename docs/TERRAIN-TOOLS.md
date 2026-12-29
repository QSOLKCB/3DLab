# Terrain tools · What worked and what failed

## Living Terrain qualification

Use [the offline replay](../tests/refinery.py) to measure presentation independently of the event and compiler probes below. [The report](REFINERY.md) describes the separate 100 km route. Static scene GLB includes a local, horizon-deformed window. It does not encode the infinite world or a collision mesh. Keep absolute seed, tick and station data with the capture for future Godot or Blender reconstruction.

The [flight experiment](TERRAIN.md) uses JavaScript and Three.js. These optional local checks exercise scripting and compilation on real 3D Lab inputs. They add no runtime packages, downloads or CDN calls to the site.

| Path | Result | Boundary |
| --- | --- | --- |
| Bun 1.3.6 + Wasmoon 1.16.0 | Passed | A fixed Lua fixture emits ordered tile-entry and kilometre events. |
| Chromium 133 + Wasmoon | Passed offline | The worker receives a local Wasm data URI. The default browser URL would load a remote asset. |
| Godot 4.8 + typed GDScript | Passed | Recomputes events from sampled positions. Terrain rendering and simulation remain in the browser. |
| Porffor alpha 30 → C → GCC 14.2 / FTLC 0.4.25 | Passed on x86-64 Linux | All 1,000 heights matched Bun after rounding to millimetres. |
| Porffor → C → FTLC wasm32-wasi | Passed in Bun and offline Chromium 158 | Requires a WASI host. This module is a command with standard output. |
| Same module in Chromium 133 | **Failed to compile** | The default engine rejected WebAssembly opcode 0x1f in the generated runtime. The shipped JavaScript terrain works in this browser. |

### Chromium 133 has two separate failure modes

The terrain command failed at `WebAssembly.compile()` on Chromium 133.0.6943.0. The engine rejected opcode `0x1f` in `porf_gc_mark_cons_roots`. A diagnostic replay with `python3 tests/terrain_wasm.py build/probe.wasm --experimental-exnref` enabled V8's experimental exception handling in the test process. All 1,000 heights then matched offline. The default 133 check remains a failure. Chromium 158.0.8127.0 passed with default flags. The three runs used the same module, SHA-256 `37c2119a406e21e86a49020ff65e468f4c5af47eb1c4a0f5498b86076a9f6ff9`.

The [DevTools regression](https://issues.chromium.org/issues/391283124) reported in [the duplicate](https://issues.chromium.org/issues/394906637) affected C/C++ source discovery. A module could run while the DWARF extension found zero source files. [Chromium change 6233835](https://chromium-review.googlesource.com/6233835) addressed empty symbol URLs. The reporter verified the fix in Canary 135.0.7001.0. Our headless probe checks compilation and execution only. It does not exercise DevTools or the DWARF extension.

The [R009 route observer](SCRIPTING.md) reuses this optional Wasmoon installation and offline worker. It samples Signal Rush every simulation tick. The original Cloudbreak station fixture below remains the control.

## Bun, Lua and GDScript

Run these commands from the repository root. The one-time install uses the [isolated lockfile](../tools/events/bun.lock). Subsequent replays use local files. Without an argument, Bun simulates the 20 km default route. Pass a saved survey JSON to replay a particular flight.

```sh
(cd tools/events && bun install --frozen-lockfile --ignore-scripts)
bun tools/events/replay.js
bun tools/events/replay.js --json
bun tools/events/replay.js --browser --godot build/terrain/*-20000.json
```

**What ran** — [Bun](../tools/events/replay.js) passes each station's tick, position, distance and tile size to the [Lua script](../tools/events/flight.lua). The script runs with standard libraries and the JavaScript object proxy disabled. It receives an event callback and a fixed set of numeric arguments. The runner accepts survey data, never executable code from a project. This is a fixture for trusted scripts. It has no general-purpose sandbox for imported mods.

The optional `--browser` check requires Playwright Python and Chromium. A [worker](../tools/events/browser.py) runs the same locked Wasmoon distribution and Lua script with networking disabled. The `--godot` check runs [typed GDScript](../tools/events/flight.gd) in a separate headless Godot process. It independently maps the station positions to tile coordinates, including negative coordinates. All three paths agreed on the full ordered event log for all six 20 km exports. Each log contained 105 tile-entry events including the initial tile, plus 20 kilometre events. These events describe the sampled stations. A future live event system should evaluate transitions every simulation tick.

[Wasmoon source](https://github.com/ceifa/wasmoon/tree/87c783a8d0bf65afeda933fa47d8dc996be53bb3) · [Lua embedding](https://www.lua.org/manual/5.4/manual.html#4) · [Typed GDScript](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/static_typing.html)

## Porffor and FTLC

The [probe](../tools/terrain-probe.js) imports the production elevation function. It emits 1,000 integer heights across seeds 1983, 42 and 2026. [Porffor](https://porffor.dev/docs) emits C. The same C file goes to both native compilers and the experimental [FTLC WebAssembly target](https://github.com/rysana-os/ftlc/blob/0.4.25/docs/targets/wasm.md).

| Build step | Median wall time | Output |
| --- | ---: | ---: |
| Porffor alpha 30, JavaScript → C | 50.8 ms | 450.8 kB C source |
| GCC 14.2, C → Linux | 4,927.8 ms | 274,808 bytes |
| FTLC 0.4.25, C → Linux | 70.0 ms | 272,640 bytes |
| FTLC 0.4.25, C → wasm32-wasi | 69.8 ms | 333,206 bytes |

Each row is a separate process measured with a monotonic clock in a shared Linux workspace, with one warm-up and five timed builds. C builds used `-O2` and included linking. The compilers emitted warnings about inlining or unused generated variables. GCC and FTLC still produced matching outputs. The cross-compiler build itself is excluded. The timings say nothing about flight frame rates or in-browser speed. The table below lists the five timed samples in milliseconds.

| Step | 1 | 2 | 3 | 4 | 5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Porffor | 92.9 | 54.0 | 49.5 | 50.6 | 50.8 |
| GCC | 4759.5 | 4965.6 | 4624.1 | 4927.8 | 5074.7 |
| FTLC native | 72.5 | 77.3 | 69.6 | 69.1 | 70.0 |
| FTLC Wasm | 73.9 | 68.2 | 73.7 | 69.8 | 70.4 |

### Reproduce the compiler check

Use [Porffor alpha 30](https://github.com/CanadaHonk/porffor/releases/tag/alpha-30) and [FTLC 0.4.25](https://github.com/rysana-os/ftlc/releases/tag/0.4.25). Follow the pinned [FTLC build instructions](https://github.com/rysana-os/ftlc/blob/0.4.25/docs/build.md) for the separate `wasm32-wasi` cross compiler. The tested target definitions were `-DFTL_ARCH_WASM32 -DFTL_OS_WASI`. Put the tools on PATH before running the commands.

```sh
mkdir -p build
bun tools/terrain-probe.js > build/expected.txt
porf c tools/terrain-probe.js -o build/probe.c
gcc -O2 build/probe.c -lm -o build/probe-gcc
ftlc -O2 build/probe.c -lm -o build/probe-ftlc
build/probe-gcc > build/gcc.txt
build/probe-ftlc > build/ftlc.txt
cmp build/expected.txt build/gcc.txt
cmp build/expected.txt build/ftlc.txt
cross-wasm32-wasi -O2 build/probe.c -lm -o build/probe.wasm
python3 tests/terrain_wasm.py build/probe.wasm
```

The [browser test](../tests/terrain_wasm.py) uses the same [small WASI adapter](../tools/terrain-wasi.js) as Bun. It captures output without terminal colours, supplies no arguments or environment and fails on unexpected calls. Use it only for this trusted probe. Chromium 158.0.8127.0 accepted the module without experimental flags. Chromium 133.0.6943.0 rejected it at compilation. The expected UTF-8 output with LF newlines has SHA-256 `b66a79d638666a6834a3edc00ad532c3e80b7864fe452eca4f8bdd6fef1000f2`.

[R010 measurements and build instructions](ACCELERATOR.md) compare complete tiles, height batches, memory and frame times. Only the shared Rust height kernel ships as an optional accelerator. The compiler probe remains a separate rounded-output check.
