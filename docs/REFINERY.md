# 3DL-R001 · The Living Terrain

## Control and audit

Started on main at `54c559fd7494c4c2e95aeb831fce579ceffac8fb`. The untouched HTML was 10,322,084 bytes, SHA-256 `537bab61a4211652be20f157b9691db7c1b1c49881287f7da774a1d7512725ee`. Bun passed 61 tests with loopback available, Rust passed 11. Chromium 161.0.8219.4, Linux x86-64 on Ryzen 9 5950X, SwiftShader and the Canvas software renderer reproduced all six 20 km controls. Each had 501 stations, 933 builds, 884 retirements, 1,722 joins and 43,050 pairs with zero gap, normal or colour error. All 14 shadow-free pixel checks had zero maximum channel change.

- The clock accumulates 120 Hz steps with 100 ms debt cap. Input is sampled once per animation frame. Long synchronous builds delay input. Survey sampling advances to the first tick at each station independently of display rate.
- The flight clamp samples the same diagonal as the 8 m lattice plus 22 m clearance. A global one-sample halo supplies normals. Integer 192 m translations already keep camera and meshes local. Retain both systems. The flight controls always thrust forward, so reversing the window requires a separate pose fixture.
- The 49-tile map already does sparse lookup, strip eviction and batched indexed drawing. Every frame still scans positions for horizon deformation, including off-camera tiles. Both renderers test generous fixed spheres. Geometry creation allocates fresh arrays, copies attributes and recalculates identical indices. Changes must preserve the 380–544 m horizon fade and the reference visibility model.
- Software uses a depth buffer, near clipping, perspective UVs, face lighting and per-geometry projected buffers in a WeakMap. WebGL uses vertex normals. Neither needs an extra terrain texture. The directional light follows the camera target. Check visible joins with and without shadows separately from the raw arrays.
- The GLB cache clones meshes, scene disposal releases geometries and materials, and stale asynchronous views are disposed by epoch. Renderer changes reload the view with the same simulation. Portable projects stage assets before replacement. Preserve the project schema and local-only import map.
- The SDK and JSON entry point share one survey implementation. Rust independently rebuilds the same world. Their draw model assumes the reference view. Blender generates the Kite, the Godot viewer previews GLBs and the game kit runs Signal Rush. None owns the flight collision surface.
- A 4 km control at 512 × 288 measured median crossing versus steady render times of 12.2 versus 9.7 ms on SwiftShader and 6.4 versus 4.5 ms in software. See the protocol below. Optimise the work submitted before considering asynchronous generation.

## Related implementation review

QSOLKCB / QSOL-IMC, Apache-2.0. Read-only source comparisons at the revisions below. No code or assets imported or modified in those projects. Existing adaptations remain in [Sources](SOURCES.md). Paths are relative to the named GitHub repository.

| Repository | Revision | Files and relevance |
| --- | --- | --- |
| GameTricks | `4ae0c15eb94e4e6d2a2d9c5af3bea7955c5eba05` | `src/alpine.js`, `src/forest.js`, `src/spatial.js`, `src/reuse.js` · layered relief, seeded canopy, conservative projection and shadow reuse |
| VANILLAJS | `ce4dbdf87586abd0bf74005e687de9568bb7d53a` | `authoring/modules/chunk-grid/index.js`, `modules/world-vis/index.js` · half-open sparse bins and bounded presentation geometry |
| PhaseOne | `ef4878c1a17a3562379dc45ac30e4d7e9429f608` | `src/web/renderer.js` · camera and geometry setup |
| BlackSector | `6dc9d1eb3ccb7d05cc3de028a9505c9271a73c27` | `src/render/occlusion.js` · whole-object rejection |
| Outruin3D | `45e51d7d9cab14cd90cfb1d0f5726ab7b9a0826e` | `src/render.js` · indexed shape construction |
| Demolab | `d3b623503b255aef8a95f87e914ae95a2a002936` | `web/engine.js` · local Wasm adapter |
| Level-Edit | `846be8f420d2a3b78f202224595b42fc796b49ee` | `src/engine.js` · tile contract |
| WEAPON-MODEL-FOUNDRY | `90d03031e4c25106e917bc8d3df71f88b5e690f9` | `art/render.py` · Blender GLB import |
| Vehicular-Warfare | `1c1085ba2edae2e78cb77f67794c1e110da3e08c` | `sim/combined-world.js` · seeded world events |
| CorpoWars3d | `5701949e4ef7047b715db808b777450c3bf49d53` | `src/software-renderer.js` · clipping and counters |
| QwakeTF | `3852d20c9744350b883e38560f492a5683f2e492` | `src/world.js` · collision masks |
| RailShooterLab | `f3cfdb8e45644ef490a27aa9febc0728641d1df0` | `site/src/view.js` · marker and effect passes |
| 2DLab | `4ecdc69aac0063b9b8f1e983e69d7711e298d37a` | `tools/standalone.py` · module packaging |

## What changed

Implementation `5f48e79b7f59e78d0dae19ebf2f6796aae2f088b`, replay and browser tests through `a717f8e4c86241532cab038b0db6f52b6f78fa12`. The standalone build grew by 7,808 bytes to 10,329,892 bytes, SHA-256 `a6faba2ddca517dc16b57a82cb185ee4b6c7d268178cfeb7ef04dfefee4a3552`. No new game, runtime dependency, texture or asset download.

**Terrain.** Keep the seeded inlet and squared ridges. Compute the channel bend once per lattice row and copy the invariant triangle index pattern. Shared normal samples still come from the one-cell halo. Living blends linear RGB using smoothstep, with the cubic weight t²(3−2t) for a clamped fraction t. A 56 m noise field connects dry grass with lower canopy density. Slope and altitude expose rock, flatter ridges accumulate snow and exponential water depth sets shoal colour. This is a height-field inlet. The low-poly shoreline can still show individual grid cells.

**Ground contact.** In the original seed 1983 start window, 52 of 1,714 conifer base centres lay above the actual triangle, by up to 0.9683 m. Jitter moved the tree after sampling its elevation. Living owns a tree inside one cell, samples the displaced point and sinks its base by 1.9 m. For normalised east and forward offsets u and v, the lower triangle uses weights (1−u, u−v, v) at SW, SE and NE when u exceeds v. Otherwise SW, NW and NE use (1−v, v−u, u). The 1,000-join test compares anchors to the independent simulation sampler. Ground heights, topology and the assisted clamp stay fixed across all modes.

**Presentation.** Both paths keep one indexed batch per tile. A frustum test uses the full undeformed bounding box extended to −9 m, before updating visible vertices. The existing backend sphere test remains. Only the canopy changes resolution. Each tree contracts smoothly about its base over the final 96 m of the configured radius. The tip rounds to float32 before calculating width, so reconstructing the same pose does not depend on intermediate scales. Once the nearest point of the tile is beyond range, the indexed draw omits the canopy. The ground keeps every shared edge sample, avoiding stitching and skirts. The horizon still sinks into the existing haze. Export prepares the surrounding horizon in all directions. A scene GLB is a presentation snapshot.

**Streaming.** The original bounded synchronous map already releases outgoing geometry. No pending jobs can write into a later view. The lower triangle counts and measured crossing costs below support retaining this simple window. There is no mesh cache beyond the window or worker pool. A non-finite or excessively large input could previously stall the loop when incrementing a tile coordinate no longer changed it. Moves now reject invalid inputs and magnitudes over 2⁴⁸ m before eviction. The limit protects iteration, it is not a precision guarantee. Tests include negative coordinates, 1,000 reversals, a billion-metre excursion, regenerated buffers and separate position and normal faults at vertex 11 on the join between (0,0) and (−1,0).

## Follow a crossing

In each strip the left half uses the earlier window and the right half uses the next one. The [replay record](refinery/replay.json) contains the Living high WebGL frames, ordered tile IDs, local camera XYZ, quaternion XYZW, absolute aircraft XYZ and transition indices. +X is east, +Y is up and −Z is forward. To reproduce, run the short [harness](../tests/refinery.py). Its [pose table](../tests/refinery.js) stages the aircraft at tick zero and offsets window selection by 1/1024 m before compensating the local pose. Only the resident set and origin change. The camera, light target, horizon and canopy use the same absolute position.

| Pose | 3DL-003 | Living high |
| --- | --- | --- |
| WebGL inlet, shadows off | ![Reference inlet](refinery/webgl2-reference-inlet-0.png) | ![Living inlet](refinery/webgl2-high-inlet-0.png) |
| Software inlet, shadows off | ![Reference software inlet](refinery/software-reference-inlet-0.png) | ![Living software inlet](refinery/software-high-inlet-0.png) |
| WebGL corner, shadows on | ![Reference corner](refinery/webgl2-reference-corner-1.png) | ![Living corner](refinery/webgl2-high-corner-1.png) |
| Software corner, shadows on | ![Reference software corner](refinery/software-reference-corner-1.png) | ![Living software corner](refinery/software-high-corner-1.png) |

The bank at (192,384) m with shadows enabled reached the worst observed Living channel change, 3 of 255. Across seven poses × two shadow settings × two presentations × two renderers, zero pixels exceeded the eight-level RGB threshold. Software's largest change was zero. The inlet strip repeated byte for byte after eviction. The high, ridge, low pass, reverse and 99,840 m poses are controlled window swaps. They do not establish temporal stability during a continuous turn or under all light angles.

## 100 km result

Seed 1983 reached tick 446,360 after 2,501 stations. Reference UI reports and Living high captures matched exactly at every station on position, tick, tile lifecycle, pair count and maximum errors in both paths. Each run built 4,479 tiles, retired 4,430 and retained 49. All 8,294 joins (207,350 vertex pairs) had zero measured position, normal and colour difference. This checks each mode internally. Colours intentionally differ across modes. The browser SDK, JSON API and Rust CLI agreed on the reference model, including rounded coordinates and costs. Bun and offline Chromium with Wasmoon and the Godot 4.8 GDScript fixture agreed on 631 sampled events. The original 1,000-height Bun probe retained its published digest. Porffor and FTLC were unavailable for a new compiler comparison.

## Timings

[Raw 4 km samples](refinery/frames.csv) include station zero. The table excludes that first frame and separates 80 steady frames from 20 with replacements. Times are milliseconds at quantile index floor((n−1)q) in sorted order. The 100 km rows use 1,970 steady and 530 replacement frames. Calls and triangles are whole-scene means over all warm frames, triangles rounded to the nearest integer. All runs use the same seed, 40 m spacing, 1100 × 730 page viewport, 512 × 288 CSS canvas and shadows off. Internal dimensions appear below. WebGL includes a one-pixel synchronous readback. Software counts mesh submissions. Timings exclude simulation, UI and display refresh. These are local wall times with SwiftShader or CPU rasterisation, not GPU timer queries.

| Backend and mode | Buffer | Steady p50 / p95 / p99 / max | Crossing p50 / p95 / p99 / max | Calls | Triangles |
| --- | --- | --- | --- | ---: | ---: |
| WebGL control | 512 × 288 | 9.3 / 11 / 12.3 / 12.6 | 11.3 / 13.1 / 13.1 / 13.7 | 23.78 | 29,827 |
| WebGL low | 307 × 172 | 6.3 / 7.7 / 8.5 / 9.4 | 8.6 / 10.2 / 10.2 / 10.2 | 21.82 | 24,592 |
| WebGL medium | 409 × 230 | 7.2 / 8 / 8.4 / 8.5 | 9.7 / 11.2 / 11.2 / 11.3 | 21.82 | 25,012 |
| WebGL high | 512 × 288 | 8.3 / 9.2 / 9.7 / 9.7 | 10.5 / 11.8 / 11.8 / 12.1 | 21.82 | 25,596 |
| Software control | 512 × 288 | 4.4 / 5.6 / 7.5 / 12.4 | 6.2 / 9.1 / 9.1 / 11.7 | 22.78 | 28,307 |
| Software low | 307 × 173 | 2.7 / 3.6 / 5.6 / 8.4 | 4.5 / 6.6 / 6.6 / 6.9 | 20.82 | 23,072 |
| Software medium | 410 × 230 | 3.4 / 4 / 4.9 / 5 | 5.2 / 6.8 / 6.8 / 7.1 | 20.82 | 23,492 |
| Software high | 512 × 288 | 4.2 / 4.9 / 6.4 / 6.5 | 5.8 / 8.3 / 8.3 / 9.2 | 20.82 | 24,076 |
| WebGL high 100 km | 512 × 288 | 8.4 / 9.5 / 10.8 / 13.7 | 10.5 / 12.4 / 13.6 / 15.7 | 21.85 | 25,572 |
| Software high 100 km | 512 × 288 | 3.9 / 4.5 / 5.5 / 12.5 | 5.5 / 7.2 / 9.4 / 12.3 | 20.85 | 24,052 |

Use high versus control for equal-resolution comparisons. Low and medium combine 60% and 80% render scale with shorter tree ranges. The Inspector keeps these controls independent. A concurrent test run raised high WebGL steady median to 16.5 ms. The table uses sequential runs, with no statistical claim about the smaller timing changes.

- The page loads in Auto before a separate benchmark canvas is created. First page navigation through survey readiness took 606.9 ms for the control and 587.0 ms for the changed build. First WebGL draws took 677.7 and 677.5 ms respectively (control and low). Later levels reuse the page. Restoring a seed 42 Living medium JSON project to survey readiness in the offline WebGL UI took 63.03 ms in one Playwright run.
- In the 4 km high runs median simulation per 40 m was 0.9 ms for the WebGL harness and 0.5 ms for software. Median replacement cost was 1.9 and 1.6 ms including generation, border checks, retirement and translation. The baseline update also included the horizon, so compare full-frame times instead. The [Bun batch](../tests/terrain-build.js) generated 700 tiles and forests after one warm-up. Reference took 84.42, 86.41, 89.49, 83.70 and 110.98 ms. Living took 108.07, 113.89, 117.62, 115.71 and 120.24 ms. Material and vegetation fidelity cost extra generation time.
- Peak resident attribute and index bytes over 4 km increased from 1,933,188 to 1,947,210. The 100 km peak was 2,118,426. This excludes CPU originals, scratch buffers, driver copies and the rest of the scene. Terrain uses zero texture bytes. Actual GPU allocations were unavailable. Observed Chromium heap peaks over 100 km were 126,238,024 and 206,487,332 bytes, with end minus start of +44,404,726 and +66,885,255 respectively. The harness retains all samples and garbage collection was uncontrolled. A bounded tile count alone cannot rule out leaks. Repeat with retained-object snapshots before drawing a memory conclusion.

## Reproduce and verify

Build the original HTML in a separate directory to avoid touching this checkout. Run the short comparisons sequentially on an idle machine. Playwright needs its Chromium installation. The [release suite](RELEASE-CHECK.md) covers the remaining tools.

```sh
mkdir -p build/control
git archive 54c559fd7494c4c2e95aeb831fce579ceffac8fb | tar -x -C build/control
uv run --no-project python build/control/tools/standalone.py
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright python tests/refinery.py build/control/build/3DLab.html
uv run --no-project --with playwright python tests/refinery.py
uv run --no-project --with playwright python tests/refinery.py --100km
uv run --no-project --with playwright python tests/terrain.py --100km
SOFTWARE=1 uv run --no-project --with playwright python tests/terrain.py --100km
bun tests/terrain-build.js
bun test
cargo +1.88.0 build --release --locked --manifest-path cli/Cargo.toml
uv run --no-project --with jsonschema python tests/agents.py --offline --schemas --fuzz 1000
```

The benchmark writes per-frame JSON and paired PNGs under `build/refinery/`. The reference UI writes CSV and JSON under `build/terrain/`. To replay the crossing only, follow the pose table in order with shadows disabled then enabled. Each transition stores its frame indices. The before window uses floor((x−1/1024)/192) and floor((s−1/1024)/192), the after window uses floor(x/192) and floor(s/192). Multiply by 192 to recover the camera origin and negate forward for Z.

**Verified locally.** Bun 1.4.5 passed 64 tests and Rust 1.88.0 passed 11. The release commands passed including decoder rebuild, 52 digests, 1,000 extra driving traces, 1,000 ZIP mutations, malformed models, interrupted import, both portable round trips, all four games, track, lighting and emulated devices. A local Pages-style `/3DLab/` mount passed twelve switches between rings and terrain with alternating 390 and 1100 px widths and a Living 1 km run. The viewer archive matched. The game kit passed 1,022 Godot traces, 15 invalid maps and the deliberate relay mismatch. During active flight, forced WebGL loss paused the aircraft in software. The distance and detail choice survived, Resume advanced more than 5 m and Rust validated the exported GLB.

**Failures and limits.** Chromium 161 sometimes read the preceding scene or sent editor keys before navigation completed. The browser, game-kit and portable tests now wait for the visible grid before checking the route or editing. Rapid paired pose/source downloads timed out in the portable test. Spacing requests by 150 ms passed on both backends. The underlying browser timing mechanism is unconfirmed. Blender 5.0.1 exported both files but failed the strict manifest check. Blender 4.3.2 matched 4,436 oriented triangles and five materials on two runs, with three and four reordered index views. No asset was replaced.

**Outstanding.** Test physical graphics adapters, low-power CPUs, mobile browsers, live pointer latency, shadow motion and longer retained-memory traces. Keep full lighting, new ground topology, water simulation, editable terrain exchange and native acceleration separate. See [subsequent missions](../ROADMAP.md#proposed-v110--the-refinery).
