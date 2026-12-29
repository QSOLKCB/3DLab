# 3DL-R002 · Light and Shadow

**Snapping the shadow grid reduced average shimmer by over 97% in all three Copper Run pans.** Blending helped contain the largest jumps on the chase camera, but made more points change a little. The pan opens with **Snap** selected. The original [stationary study](LIGHTING.md) and live game renderers retain their previous settings.

![The chase pan at tick 480 with a movable comparison divider, four methods and the worst fixed-point crop](shadow-pan/pan.png)

## Replay the test

1. Open the local site or single-file HTML. Choose **Inspector → Environment → Lighting**, then **Chase pan** under **Gantry pan**. The lab pauses the game and runs a separate copy of Copper Run to tick 480.
2. Pick **Original** and press **Play pan**. Drag the divider to compare against the reference. Pause, scrub the slider or use the arrow keys. **Shadows** shows the masks and **Difference** highlights missing and extra shadow.
3. Choose **Snap**, **Blend** or **Both** without moving the slider. The table averages the entire sweep. The current frame has a separate score below the slider. **Worst transition** jumps to the later frame of the largest local change for that method. Repeat with **Overhead pan** and **Kerbside pan**.
4. Save **JSON** for the full sweep. **Frames ZIP** includes the JSON, selected and reference scenes and their masks, a difference image and the worst temporal crop. The crop always covers the worst transition, even when the selected frame is elsewhere. The original camera choices restore the stationary controls and their existing exports.

## What changed at fixed points

Each strip shows the same group of road and gantry receivers before and after one step, followed by the absolute change. The right panel of a perfectly stable crop would be black. Each method selects its own worst region. The screen comparison above answers a different question about detail lost relative to the 1024² maps.

| Chase method | Before / after / change | Frame pair | Sum of absolute changes |
| --- | --- | --- | ---: |
| Original | ![Original shadow instability](shadow-pan/free-worst.png) | 4 → 5 | 284,792 |
| Both | ![Snapped and blended shadows](shadow-pan/both-worst.png) | 8 → 9 | 6,054 |

## Measurements

Linux x86-64, Ryzen 9 5950X, Chromium 161.0.8219.4, 1280 × 850 viewport, 960 × 540 capture. These samples came from the network-disabled standalone HTML with the main renderer forced to software. Each pan contains nine frames. Each 512² variant uses three maps. The comparison uses a fresh unsnapped, hard-split 1024² reference at each position.

**Drift** is the average absolute change in raw directional shadow strength at fixed receivers across eight transitions, in byte levels from 0 to 255. **Peak** is the maximum single-point change. **Edge F1** measures the moving view against that frame's reference with one pixel of tolerance. Higher F1 and lower drift are better. **CPU ms** is the mean time for building three maps and resolving them on the moving view. It excludes the scene prepass, reference, fixed-point lookup, scoring, UI and export. The first variant rotates each frame. These short samples include warm-up and scheduler noise and do not measure GPU time or game frame rate.

| Camera and raw JSON | Mode | Drift | Peak | Edge F1 | CPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| [Chase](shadow-pan/pan.json) | Original | 7.4647 | 255 | 87.93% | 25.99 |
| [Chase](shadow-pan/pan.json) | Snap | 0.0406 | 255 | 88.75% | 26.16 |
| [Chase](shadow-pan/pan.json) | Blend | 7.4235 | 255 | 87.65% | 34.22 |
| [Chase](shadow-pan/pan.json) | Both | 0.0387 | 66 | 88.43% | 33.10 |
| [Overhead](shadow-pan/pan-overhead.json) | Original | 5.5003 | 255 | 87.85% | 27.19 |
| [Overhead](shadow-pan/pan-overhead.json) | Snap | 0.1161 | 255 | 87.75% | 25.73 |
| [Overhead](shadow-pan/pan-overhead.json) | Blend | 5.0540 | 255 | 85.85% | 35.09 |
| [Overhead](shadow-pan/pan-overhead.json) | Both | 0.0767 | 10 | 85.66% | 36.02 |
| [Kerb](shadow-pan/pan-kerb.json) | Original | 6.3123 | 255 | 87.64% | 23.04 |
| [Kerb](shadow-pan/pan-kerb.json) | Snap | 0.0137 | 255 | 87.98% | 25.21 |
| [Kerb](shadow-pan/pan-kerb.json) | Blend | 6.2467 | 255 | 87.51% | 34.80 |
| [Kerb](shadow-pan/pan-kerb.json) | Both | 0.0303 | 56 | 87.86% | 30.21 |

Snapping alone left occasional full-strength jumps. With both changes the overhead peak fell to 10, at the cost of about two percentage points of edge F1 versus Snap. Kerbside mean drift more than doubled versus Snap. Keep blending optional. This study uses directional light alone, so the stationary scores with contacts and baked occlusion cannot be compared directly with these F1 values.

## How to reproduce the measurement

The [capture](../site/src/lighting-render.js) reuses the original tick 480 scene, sunset light, car and gantry. The [pan](../site/src/lighting-pan.js) moves the camera along world X from −1.2 to +1.2 m relative to each preset in 0.3 m steps. Orientation, field of view, geometry and light stay fixed. Frame 5 is the original camera. JSON indices are zero-based. The [panel](../site/src/lighting-panel.js) uses one-based labels.

- **Snap.** For each spherical slice of radius R, project its centre onto the light camera's right and up axes. Round each coordinate to the nearest multiple of 2R/512, then move the centre and light together. Depth along the light stays unchanged. The existing 2% radius margin covers the shift and filter footprint. [GameTricks cascades](https://github.com/QSOLKCB/GameTricks/blob/0923b7586de550862efeb8092495b272f4a80062/src/cascades.js) by QSOL-IMC, Apache-2.0, provided the single-axis grid experiment for comparison. This implementation uses the two Three.js light axes and the existing local triangle rasteriser. No external code or assets were added.
- **Blend.** The [resolve](../site/src/stability.js) also samples the next coarser map over depths 10–12 m and 28–32 m. For fractional distance t across the strip, its weight is t²(3−2t). Blend filtered shadow strengths, including zero for lit samples. The extra strip lies within the wider map's sphere. The original hard transitions remain at 12 and 32 m for Original and Snap.
- **Same points.** Freeze the centre camera, reciprocal depth and slope bias for receivers 2–85 m away. Reconstruct the same view-space points and project them through each new light transform using the frozen camera matrix. In the moving camera the old eye has Z coordinate q. A point originally at depth d now has depth d−q, so add q to the split thresholds when using the old depth buffer. The chase sample tracks 419,460 receivers. Hidden points remain in this diagnostic, intentionally separating world stability from screen visibility. No screen pixels from different viewpoints are subtracted.
- **Worst case.** Partition the fixed mask into 10 × 6 patches, 96 × 90 pixels each. Maximise the sum of absolute shadow-byte differences over patches and consecutive frame pairs. The JSON also gives the largest point change, average over all valid points and count above eight levels. For edge F1, use the moving camera and the [original one-pixel matching rule](LIGHTING.md#scoring-and-limits) on directional light loss after receiver weighting.
- **Memory.** Three float32 depth maps total 3 MiB at 512² versus 12 MiB at 1024², processed sequentially. The nine cached colour frames and five masks per frame total 41,990,400 bytes. Cropping as the sweep advances keeps only 69,120 bytes of worst-pair masks across four methods. Blend scratch uses 518,400 bytes. These are buffer sizes. They exclude geometry, transient allocations, anchor depth, other probe buffers, canvas and PNG encoding. Peak process memory and live GPU costs remain unmeasured.

## Verification and limits

Baseline `dde91497c2722f1cae162401501a0eceb7ef61d1`. Implementation through `018ad3b4ab0ff0e74baa074ef1b796f3ee9f034f`. The standalone file increased from 10,329,892 to 10,346,647 bytes. Tested SHA-256 `32e7299d806fe5095752e4ae167cfed23e5acb9d14f2ca9e9e2d56cbd382d3a7`.

```sh
bun test
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright python tests/shadow_pan.py
uv run --no-project --with playwright python tests/lighting.py
cmp docs/lighting.json build/lighting/lighting.json
uv run --no-project --with playwright python tools/lighting-inputs.py --check
```

The [browser test](../tests/shadow_pan.py) compares HTTP with SwiftShader and offline software-hosted chase scores, decodes exported masks, checks crop energy, verifies cancellation and exercises a 360 px layout. All three offline pan centres matched their stationary 512² directional masks byte for byte. The [Bun fixtures](../tests/stability.test.js) check negative grid coordinates, filter margins, blending to and from zero, and an injected change in a known patch. Timing fields vary between runs.

The experiment runs in software in both editions. The original API, SDK and CLI continue to replay stationary `3dl-lighting/1` reports. The new `3dl-shadow-pan/1` report is a browser diagnostic. Test camera rotation and changing sun angles, independently measure moving contact and ambient layers, and check physical hardware before adopting a live renderer policy.
