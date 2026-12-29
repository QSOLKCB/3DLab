# 3DL-001D · Software rendering

[Material Foundry](MATERIALS.md) compares generated base colour, normals, metallic-roughness, filtering and studio reflections at a fixed pose. Software previews base colour and filtering and exports the full maps.

## 3DL-R007 · The Software Renderer

[Cutout and mip comparisons, clipping, timing data and recovery](SOFTWARE-RENDERER.md) extend the original five views below. In the [frame comparison](../site/references.html#cutout), select **Cutout** or **Mip filter** and switch the right side between WebGL 2 and the corresponding CPU control. The original 3DL-001D timing bars remain historical.

## Cloudbreak detail

Living uses the same indexed terrain and shrinking canopy geometry on both paths. Software honours the active index range. It still transforms the full vertex array, shades faces and paints a separate sky. WebGL uses vertex normals and a sky draw. [Paired measurements](REFINERY.md) include a synchronous WebGL readback. The older five fixed views below use a different protocol.

[Open the frame comparison](https://qsolkcb.github.io/3DLab/references.html) and drag the divider. The left side shows the new software renderer. Select **Previous CPU** or **WebGL 2** for the right side. The page includes the measured samples as a JSON download.

## Reference frames

The starting point was [a7f2c59](https://github.com/QSOLKCB/3DLab/commit/a7f2c59eb0de28ea34ff431e48366acb61f6ff52). The first run captured the existing renderer before changes. The final comparison replayed the same harness against that revision and the new code. All five WebGL 2 reference PNGs matched byte for byte between the paired runs.

| Test | Previous CPU | New CPU | WebGL 2 |
| --- | --- | --- | --- |
| Copper Run | ![Previous road](../site/references/road-before.png) | ![Textured road](../site/references/road-cpu.png) | ![Reference road](../site/references/road-webgl.png) |
| Oblique UV pattern | ![Previous plane](../site/references/uv-before.png) | ![Software pattern](../site/references/uv-cpu.png) | ![Reference pattern](../site/references/uv-webgl.png) |
| Near-plane crossing | ![Previous clipped plane](../site/references/clip-before.png) | ![Software clipped texture](../site/references/clip-cpu.png) | ![Reference clipped texture](../site/references/clip-webgl.png) |
| Shadow A | ![Previous block](../site/references/shadow-before.png) | ![Software shadow](../site/references/shadow-cpu.png) | ![Reference shadow](../site/references/shadow-webgl.png) |
| Shadow B | ![Previous moved block](../site/references/moved-before.png) | ![Software moved shadow](../site/references/moved-cpu.png) | ![Reference moved shadow](../site/references/moved-webgl.png) |

The asymmetric pattern isolates UV transforms, negative repeats, mirrored wrapping, orientation, perspective and near-plane clipping. Mean absolute error across all 8-bit RGB channels fell from **31.686 to 0.140** on the oblique plane and from **89.500 to 0.094** on the clipped plane. These values include the background. The lighting and sky in a game scene can differ more than these controlled textures.

For each block position the test toggles shadows in each renderer. A pixel belongs to the shadow mask if its red channel drops by more than 15 levels. The intersection divided by the union of the CPU and WebGL masks was **97.6%** for A and **97.5%** for B. The old CPU renderer had no directional response. The automated checks require less than 3 levels of mean colour error and require more than 82% mask overlap. They also check that toggling textures and shadows affects Copper Run.

## Measured CPU render time

One paired run in headless Chromium 133.0.6943.0, Linux x86-64, AMD EPYC 9V74 guest CPU. SwiftShader supplied the WebGL 2 reference. The CPU renderer used Canvas 2D. All times are milliseconds at 620 × 348 pixels, with default scene settings. Lower is faster.

| Workspace | Previous median | Previous P95 | New median, both on | New P95, both on | New median, both off |
| --- | ---: | ---: | ---: | ---: | ---: |
| Copper Run | 57.45 | 61.56 | 50.95 | 58.55 | 31.35 |
| Sector 09 | 114.85 | 138.52 | 28.05 | 31.94 | 14.80 |
| Cloudbreak | 27.65 | 31.44 | 21.30 | 24.03 | 18.10 |
| Signal Rush | 22.25 | 28.96 | 14.80 | 16.21 | 6.85 |
| Model studio | 13.65 | 18.11 | 5.40 | 5.60 | 2.80 |

Copper Run spent **39.20 ms** at the median with textures enabled and shadows disabled. Switching from both off to textures added 7.85 ms, and adding shadows cost another 11.75 ms in this run. The largest overall improvement came in the hangar, where the new rasteriser walks only each triangle’s covered span on each row. Distant triangles that fall between pixel centres and back faces of closed batches can also be skipped.

The [harness](../tests/rendering.js) advances the same input by two 120 Hz ticks per frame, or orbits the studio by one step. Each mode starts from a fresh state and discards 15 warm-up frames. The next 60 wall-clock samples surround the view render, including camera updates, geometry, lighting and the canvas write. Simulation, display synchronisation, user interface and screenshot work fall outside the timer. P95 uses linear interpolation at 95% of the sorted sample range. Live measurements times the renderer itself, excluding camera setup. These short measurements are environment-specific and do not establish sustained gameplay FPS.

## Implementation boundaries

- The [sampler](../site/src/texels.js) reads local RGBA data, canvas maps and decoded embedded images. It applies base-colour UV transforms, nearest or bilinear filtering, linear-light colour multiplication and alpha testing. Decoded browser images are scaled for CPU sampling to at most 4,096 pixels per edge and 4,194,304 pixels total. The source GLB is unchanged.
- The [CPU renderer](../site/src/software.js) uses flat face lighting, vertex tints, a simplified sky and fog. It sorts transparent meshes by origin. Fine texture detail may shimmer without mipmaps. Use WebGL 2 for full material shading.
- The [directional pass](../site/src/shadows.js) draws visible casters in light space, including off-camera meshes. It shares the current skin and morph pose with the colour pass. A slope-dependent bias and four filtered depth comparisons shade visible receivers. The map is 384 × 384 during play and 640 × 640 when paused. Base-colour alpha masks now affect the shadow map. Disable Cutout shadows for the original solid silhouette. The car also has a textured contact patch.
- The [portable transfer check](../tests/portable.py) exercises a textured GLB in a clean offline browser. In software mode it checks that disabling the embedded paint texture changes the rendered pixels and re-enabling it restores the frame exactly.

## Reproduce

Use Bun 1.3.6 and Python with Playwright and Chromium. Set `CHROMIUM` to a browser executable if needed. The test serves only the selected site on loopback. Run one benchmark at a time from the repository root.

```sh
bun test
mkdir -p build/before
git archive a7f2c59eb0de28ea34ff431e48366acb61f6ff52 site | tar -x -C build/before
python3 tests/rendering.py --site build/before/site --baseline --out build/baseline
python3 tests/rendering.py
```

Each run writes PNGs and `frames.json` into its output directory. To replace the published captures with a matched pair, run `uv run --offline --no-project python tools/reference_frames.py`. The tool checks dimensions, browser version, sample counts and WebGL image equality first. Update the recorded environment and measurements here if publishing a new run.
