# 3DL-R008 · The Interchange

Baseline [86b1829](https://github.com/QSOLKCB/3DLab/commit/86b1829c935414f4d678f96b47ee8459acff886f) after PR #11. The local exchange changes are in `08287634ef6e5823fb273548c93f6410db843acb` and GPU qualification in `ad96bf436299bdcb819de2ea0586d09ce4f66fe2`. Standalone HTML grew from 11,016,515 to 11,029,278 bytes (+12,763). The same four games, bundled decoders, licences and offline file formats remain in use.

## Take a landscape into Blender

1. Open **Cloudbreak → Terrain**. Select **Living · high**, seed 1983. Expand **Terrain region GLB**. Leave both tile indices at zero or pause with **Use aircraft tile**. Download the region.
2. In Blender use **File → Import → glTF 2.0**. Use material preview to see vertex colours. Re-export as GLB with custom properties and +Y up to retain the region metadata.
3. Drop either file on the running [Godot viewer](../README.md#blender-and-godot). For collision in a Godot project, use the imported mesh’s `create_trimesh_shape()` on a static body. Keep the mesh close to the origin. The node extras carry the absolute offset separately.

| Model studio | Godot 4.8 |
| --- | --- |
| ![Cloudbreak sample](interchange/terrain.png) | ![Same region](interchange/region.glb.png) |
| ![Reach at half a second](interchange/lift.png) | ![Reach in Godot](interchange/expanded.glb.png) |

The [writer](../site/src/interchange.js) rebuilds a 1, 3 or 5 tile square from the seed. Each tile is 192 m wide. East is +X, up +Y and forward −Z. The centre indices are signed integers up to one million in magnitude. For side N and half-width k = (N−1)/2, add `origin = [192(east−k), 0, −192(forward−k)]` metres to each local point. Node extras identify `3dlab.region/1`, seed, east, forward, side, living, spacing and origin. Adjacent rows and columns share indices. The grid contains (24N+1)² vertices. Each 8 m square keeps the simulation diagonal and winding. Water is the flat collision surface. Trees and presentation fades stay out. Living quality settings export identical geometry and colours. Reference changes the palette.

[Tests](../tests/interchange.test.js) cover 40,320 triangle centroids including negative coordinates and the seed limits. Height tolerance is 0.00001 m. The nine-tile fixture is 255,128 bytes. Blender 4.3.2 preserved metadata, 5,329 positions and 10,368 oriented triangles exactly. Both Godot collision meshes measured 576 × 178.091 × 576 m. [After Blender](interchange/returned.glb.png) the maximum normal component change was 0.004952 and linear RGB change 0.004388. Blender imported byte colours. An initial export allowed snow blue up to 1.025952. Export now caps glTF vertex channels at one without changing the simulation or renderer. Colour and shading remain approximate.

## Keep animation and scenery

- **Model studio → Example → Lift · Meshopt → Export → Uncompressed GLB** expands the original from 144,120 to 282,128 bytes. The local decoder expands each view and the writer realigns offsets, removes Meshopt declarations and preserves accessor indices. The 32 MiB limit applies to the result. Source export remains byte-identical. Use the existing edited clip or static pose export for changes. Draco still needs a static pose for Godot.
- Blender imported the armature, morph, both actions and four materials. Godot sampled Reach and Fold at 0.5 s. Browser checks compared the expanded and packed joint matrices, morph weights and bounds at 0.5 s within 0.000002. Native timeline equivalence remains unproven.
- Open [Signal Grove](world/Signal-Grove.json) in the editor and choose **Godot game kit…**. The [kit](GAME-KIT.md) reconstructs all six kinds from ten placements using native boxes. Collision stays with the Level-Edit rows. Godot matched 34 steps through capture at tick 5,790. Plain maps retain the previous behaviour.

![Signal Grove in the extracted game kit on the RTX](interchange/run.json.png)

## Desktop GPU qualification

Linux x86-64, Ryzen 9 5950X, RTX 5060 Ti, NVIDIA 595.112.07, Chromium 161.0.8219.4. The [desktop probe](interchange/native-gpu.json) checked five distinct WebGL 2 frames, Chromium acceleration, DRM IDs and the GPU process on the adapter. Chromium exposed a combined WebGL status. The old probe looked only for webgl2. No operator confirmation was simulated. Godot 4.8 independently reported the RTX on OpenGL 3.3 Compatibility at 1280 × 720. Studio captures used a 1280 × 840 browser viewport.

[Four offline flights](interchange/flights.txt) matched 43,050 border pairs each at 20 km on seeds 1983, 42 and 2026 and 207,350 at 100 km on seed 1983. The latter generated 4,479 tiles and retired 4,430. The active flight resumed in software after forced context loss. Track, material, animation, editor, portable, lighting and shadow pan tests also ran in desktop Chromium. The lighting study still computes its own masks.

| 4 km WebGL 2 run | Buffer | Steady median / p95 ms | Crossing median / p95 ms |
| --- | --- | --- | --- |
| [Low](interchange/webgl2-low.json) | 307 × 172 | 0.6 / 1.3 | 3.2 / 6.7 |
| [Medium](interchange/webgl2-medium.json) | 409 × 230 | 0.7 / 1.2 | 4.0 / 5.1 |
| [High](interchange/webgl2-high.json) | 512 × 288 | 0.6 / 1.1 | 2.8 / 6.9 |

Seed 1983, 1100 × 730 viewport, 40 m intervals, first frame excluded, 80 steady and 20 crossing samples per setting. Sorted index floor((count−1)q). Times cover view update, submission and a one-pixel readback. Concurrent local tests affected these observations. No dedicated GPU timestamps, VRAM figures or speedup claim.

- [Seven warmed crossings](interchange/crossings.txt) matched exactly. An initial comparison flagged three pixels over eight levels. Reversing the controls moved differences to the first draw. Repeating an identical pose without eviction changed 53 pixels above threshold on one run. Hardware runs report cold variation separately. Its cause remains open.
- The frozen high-altitude swap initially flagged four pixels. Moving the sea plane with the stream probe had displaced it independently of the restored camera. Preparing it from the final pose gave zero pixels over eight in 28 pairs across [Reference](interchange/webgl2-reference-seams.json) and [Living](interchange/webgl2-high-seams.json) with shadows off and on.
- Desktop screenshots of Kite scaled 929 × 509 to 929 × 510. Reading the preserved buffer directly gave matching HTTP and offline material deltas. The [620 × 348 software comparison](interchange/frames.json) measured 0.967 cutout shadow overlap against WebGL versus 0.612 for solid shadows. Its timing arrays measure CPU rendering. Integrated GPUs, mobile devices and sustained low-power performance remain open.

## Reproduce

Use the [checkout instructions](../GETTING_STARTED.md) and install Playwright Chromium. Run from the root on Linux. Set BLENDER and GODOT to the executables. The browser test validates GLBs and ZIP through Rust, SDK and API with sockets blocked, then restores and re-exports the portable ZIP in a fresh offline session. [Download hashes](interchange/SHA256SUMS) cover the fixtures.

```sh
bun test
cargo +1.88.0 build --release --locked --manifest-path cli/Cargo.toml
uv run --no-project python tools/standalone.py
check_browser() { uv run --no-project --with playwright --with pillow --with jsonschema python "$@"; }
check_browser tests/interchange.py
SOFTWARE=1 check_browser tests/interchange.py
sha256sum -c docs/interchange/SHA256SUMS
out="$PWD/build/interchange/webgl"
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tests/interchange_blender.py -- "$out"
"$GODOT" --headless --path "$out/Signal-Rush" --script "$PWD/tests/interchange.gd" -- "$out"
unzip -oq site/media/3DLab-Godot.zip -d build
"$GODOT" --headless --path build/3DLab-Godot -- "$out/expanded.glb"
```

For a physical desktop with matching Linux PCI evidence, run the following in the same shell. The optional [capture script](../tests/interchange_capture.gd) saves the viewport next to its input.

```sh
check_browser tests/native_gpu.py
check_browser tests/rendering.py --hardware
export LAB_GPU=1
for test in interchange terrain terrain_seams refinery foundry animation world portable lighting shadow_pan track
do
  check_browser tests/$test.py
done
check_browser tests/terrain.py --long
check_browser tests/terrain.py --100km
"$GODOT" --path build/3DLab-Godot --script "$PWD/tests/interchange_capture.gd" -- "$out/expanded.glb"
"$GODOT" --path "$out/Signal-Rush" --script "$PWD/tests/interchange_capture.gd" -- "$out/Signal-Rush/run.json"
```
