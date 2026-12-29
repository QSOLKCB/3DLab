# 3DL-R007 · The Software Renderer

In **Model studio**, choose **Iris · Cutout**, scrub Sweep to 0.75 s and select **Rendering → Software**. Toggle **Cutout shadows**. Watch the light passing through the copper grille onto the ceramic plate. Turn off **Textures** to remove its colour pattern while retaining the openings.

| Solid shadow control | Cutout shadows | WebGL 2 |
| --- | --- | --- |
| ![Solid](raster/solid.png) | ![Cutout](raster/cutout.png) | ![SwiftShader](raster/webgl.png) |

The [Iris GLB](../site/media/iris.glb) is an original QSOL-IMC fixture with a 256 × 256 embedded RGBA image, an animated cutout and a receiver. The [generator](../tools/iris.py) uses Python's standard library. The original bytes survived the studio import and export. The API, SDK and native validator agreed on its geometry and material data.

## Coverage and filtering

[Compare cutouts](../site/references.html#cutout) · [Compare filtering](../site/references.html#filter) · [Browser fixture](../tests/rendering.js)

| Control | R007 | WebGL 2 |
| --- | --- | --- |
| ![Full silhouette](../site/references/cutout-solid.png) | ![Alpha tested](../site/references/cutout-cpu.png) | ![WebGL](../site/references/cutout-webgl.png) |
| ![Bilinear](../site/references/filter-base.png) | ![Mips](../site/references/filter-cpu.png) | ![WebGL](../site/references/filter-webgl.png) |

**Shadow coverage.** Previously the light pass projected every triangle, filling holes and including indices outside the active draw range. The [depth rasterizer](../site/src/depth-map.js) now honours the range and interpolates transformed UVs in orthographic light space. The [shared sampler](../site/src/cpu-map.js) applies the same UV channel, wrap, flip and base-level filter in both passes. A sample writes light depth only when opacity times base-colour alpha reaches the material threshold. Opaque casters skip texture sampling. The existing slope bias and four depth comparisons are unchanged.

The test subtracts shadow-on from shadow-off red values and marks differences above 15. Intersection over union with WebGL rose from **0.613 to 0.968**. Inside the solid silhouette, the transmitted regions overlapped by **0.956**. With colour textures off, the shadow mask matched the textured CPU mask exactly. Drawing only the second indexed triangle produced 0.966 overlap. Empty ranges and opacity below threshold wrote no depth.

**Mip filtering.** This optional software setting applies to opaque, smoothly sampled base-colour maps up to 1,048,576 decoded pixels each. It starts off. Larger maps and alpha-tested surfaces retain base-level sampling. The [pyramid](../site/src/texels.js) averages in linear light using area weights for odd dimensions. Levels are cached by decoded image and colour space. Updating the texture version replaces that image. The lower levels for a 1024² RGBA8 image occupy 1,398,100 bytes. Turning filtering off keeps the cache while the image is reachable.

For screen coordinates x and y, interpolate U = u/z, V = v/z and Q = 1/z. The x derivative of u is (∂U/∂x − u ∂Q/∂x)/Q. Apply this to both axes and scale by texture dimensions. Choose the nearest available level to log₂ of the longer derivative vector in texels. Bilinear sampling within that level reduced mean absolute RGB channel error against WebGL from **5.764 to 0.196** on the receding checkerboard (0–255 scale). Nearest-level changes may be visible in motion.

**Depth and storage.** The [colour pass](../site/src/software.js) previously clipped only the near plane. It now clips both planes before perspective division using two reusable five-vertex polygons. Mean channel errors were 0.094 for near, 0.087 for far and 0.071 for a slab spanning 6.5–8 m. The renderer reuses one projection array sized for the largest mesh encountered. In a separate untimed Copper Run frame, 112 distinct geometries would require 6,605,508 bytes of per-geometry camera projections. The shared array held 1,649,124 bytes. That capacity remained after switching to smaller scenes. These are typed array sizes, excluding other geometry, shadow buffers and heap overhead.

## Measurements

Merged baseline `811be94a7d28a4cf2428085dd9db07d0dabd1381`. Linux x86-64, AMD Ryzen 9 5950X, headless Chromium 161.0.8219.4, SwiftShader WebGL 2 reference, 1000 × 700 CSS page at scale 1, 620 × 348 render buffer. The [original protocol](RENDERING.md) discards 15 warm-ups and records 60 renders per mode. Timing excludes simulation, capture and presentation. P95 uses linear interpolation. The first five test images matched byte for byte on each backend across all four runs.

Each cell gives median / p95 in milliseconds. The first pair showed a large slowdown across scenes, including flat controls. The repeated pair reversed some differences. These short runs do not establish a general speedup or isolate the cause of the variability.

| Full scene | [Baseline A](raster/before.json) | [R007 A](raster/after.json) | [Baseline B](raster/control.json) | [R007 B](raster/candidate.json) |
| --- | ---: | ---: | ---: | ---: |
| Copper Run | 31.95 / 33.32 | 56.30 / 59.83 | 51.95 / 54.31 | 30.80 / 32.11 |
| Cloudbreak | 14.50 / 15.72 | 27.30 / 28.11 | 15.00 / 20.07 | 14.00 / 15.91 |
| Sector 09 | 17.20 / 18.50 | 29.25 / 33.30 | 18.25 / 19.50 | 19.80 / 23.11 |
| Signal Rush | 8.60 / 10.41 | 13.65 / 17.20 | 8.70 / 9.20 | 9.80 / 14.90 |
| Model studio | 3.50 / 3.90 | 6.70 / 7.32 | 3.60 / 3.92 | 4.20 / 6.30 |

The separate fixed-camera controls in R007 B measured 1.80 / 2.01 ms for a solid shadow and 1.90 / 2.10 ms for the masked version. With shadows disabled, the checkerboard took 4.80 / 5.21 ms at base level and 6.50 / 7.71 ms with mips. These warm samples exclude initial pyramid construction. The standalone HTML grew from 10,974,975 to 11,016,515 bytes (+41,540) including Iris.

## Recovery and limits

The [offline check](../tests/raster.py) used a 1280 × 840 page and forced context loss on a paused Iris pose. It compared Pose JSON through fallback and Auto recovery, then reproduced the software frame byte for byte after switching back. The two software controls are session choices. The comparison page also opened directly from disk at 1280 and 375 px widths.

[R008](INTERCHANGE.md) repeated the framebuffer comparisons against a physical RTX 5060 Ti. Software still uses face lighting, a simplified sky and one directional map. This study covers base-colour alpha and material opacity. Separate alpha maps, vertex alpha, translucent shadow transmission, trilinear and anisotropic filtering, normal maps, integrated GPUs, phones and low-power CPU pacing remain unqualified. The frozen 3DL-004 study has its own inputs. Future tests should isolate rendering load, measure cold texture generation and track sustained frame pacing.

## Reproduce

Use Bun, Rust, uv and Playwright Chromium. Run the timings sequentially. The standalone test uses Linux socket blocking.

```sh
bun test
cargo build --release --locked --manifest-path cli/Cargo.toml
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright python tests/raster.py
mkdir -p build/r007/base
git archive 811be94a7d28a4cf2428085dd9db07d0dabd1381 site | tar -xf - -C build/r007/base
uv run --no-project --with playwright python tests/rendering.py --site build/r007/base/site --out build/r007/control
uv run --no-project --with playwright python tests/rendering.py --out build/r007/candidate
```
