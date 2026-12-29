# 3DL-004 · Lighting

**How much shadow detail survives a smaller render budget?** At 512² per cascade, all three cameras kept over 90% of the reference edge pixels within one pixel, using a quarter of the depth texels. At 256², the overhead view kept only 68.67% of those edges. The thin shadows from the service gantry are the easiest place to see the loss.

[Open the comparison](https://qsolkcb.github.io/3DLab/?lighting=1) · [Measurements and camera matrices](lighting.json) · [Capture code](../site/src/lighting-render.js) · [Metrics](../site/src/lighting.js)

![Chase camera with a draggable split between the reference and three 256² cascades](lighting.png)

[3DL-R002 · Light and Shadow](SHADOW-PAN.md) adds three **pan** options in the same camera list. They hold the simulation at tick 480, disable both extra effects and test directional stability. Use the original stationary cameras for the budget rows and baked or contact shadow comparisons below.

## Try it

1. Open **Inspector → Environment → Lighting**. In the single-file edition the same control works offline. The study pauses play and uses its own copy of Copper Run.
2. Pick **Overhead** and select **3 × 128²**. Drag the divider across the row of shadows beside the car, or focus the slider and press Home and End.
3. Choose **Shadows** to see the masks at twice their stored brightness. Choose **Difference** to see lost shadow in orange and extra shadow in cyan. Move up to 512² and check the same slats.
4. Switch off **Contact shadows** and **Baked occlusion** to isolate directional shadows. Select **Off** in the table to disable the maps, then test each remaining effect on its own.
5. Save **JSON** for the five budget rows, isolated scores, camera, light and simulation metadata. **Frames ZIP** includes the JSON, a difference image and six pairs of full-size scene and mask PNGs. The pairs show the reference, selection, unshadowed control, selected cascades alone, bake alone and contacts alone. Export with maps enabled to include a directional pass.

## Measurements

Every row uses the same 960 × 540 frame for its camera. Both extra effects stay enabled in this sweep. The reference uses three 1024² maps, baked occlusion and contacts. Each camera has its own reference.

| Maps | Depth MiB | Chase overlap | Chase edge F1 | Overhead overlap | Overhead edge F1 | Kerbside overlap | Kerbside edge F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 × 1024² | 12 | 100% | 100% | 100% | 100% | 100% | 100% |
| 3 × 512² | 3 | 89.33% | 91.69% | 86.89% | 91.73% | 92.56% | 95.39% |
| 3 × 256² | 0.75 | 79.93% | 80.04% | 76.41% | 73.69% | 85.29% | 83.67% |
| 3 × 128² | 0.1875 | 69.48% | 67.67% | 63.18% | 59.52% | 75.67% | 66.39% |
| Off | 0 | 53.40% | 56.61% | 33.43% | 47.16% | 58.57% | 48.03% |

The three techniques cover different features. With the chase camera, baked ground occlusion alone covered a broad area under the gantry, scoring **43.69% overlap** and **25.62% edge F1**. Contacts alone traced small details with **9.71% overlap** and **39.54% edge F1**. The 256² cascades alone scored **38.81% overlap** and **54.71% edge F1**. Combining them raised those scores to **79.93%** and **80.04%**. Scores are relative to the complete reference and do not add together.

## How the capture works

The study advances the default Jackal at full throttle with no steering or brake for 480 ticks at 120 Hz. At 4 seconds the car has travelled 61.449 m. It shares the live road, car pose and simulation code. A study-only gantry adds fine slats, posts and diagonal braces. The sunset preset uses 155% key, 65% fill and 40% haze. The car's usual painted contact patch is disabled.

For each camera the software renderer records unshadowed colour, reciprocal depth and receiver weights once. No simulation steps or camera changes occur between passes. All shadow masks are computed locally. Changing the camera repeats the capture. Changing a row or switch reuses the masks.

- **Cascades** use three directional light projections covering view depths of 0–12, 12–32 and 32–90 m. Each slice fits inside an orthographic volume. The light pass includes off-camera casters and filters four neighbouring depth comparisons per lookup. Splits are hard boundaries.
- **Baked occlusion** uses a 384² overhead height field spanning 36 m. It excludes the car, integrates eight horizon directions at six radii, smooths the result and projects a one-byte texture onto the ground. The lab builds it once per capture and reuses it across budgets. It approximates a height field, so raised slats can over-darken the ground beneath them.
- **Contact shadows** march towards the light through the visible depth buffer, up to 16 steps of 5.5 cm within 32 m of the camera. The test rejects background and large depth gaps. It can miss off-screen or hidden blockers. The chase frame used 5,388,728 depth reads for this pass.
- **Composition** takes the stronger of the directional and contact masks for the direct light share. The bake attenuates ambient light. The exported greyscale masks store estimated light removed from 0 through 255. The display applies a square-root gain to RGB.

## Scoring and limits

**Overlap** sums the smaller of the two mask bytes at every pixel and divides by the sum of the larger bytes. Unchanged sky and other zero pairs contribute nothing. **Edges** are pixels with at least 51/255 light loss and a four-connected neighbour below that threshold. A match can be one pixel away horizontally, vertically or diagonally. Recall counts the fraction of reference edges matched. Precision counts the fraction of candidate edges matched. **Edge F1** is their harmonic mean. The reference is a high-budget rendering of the same algorithms, so shared artefacts can still score perfectly.

The table counts the depth texels generated across three maps at four bytes per texel. A 384² bake adds 144 KiB at every enabled resolution. Contact rays, intermediate buffers, geometry and map setup are separate work. The CPU processes cascades sequentially and caches screen masks. Peak memory and frame-rate gains require separate benchmarks. The live gameplay renderer is unchanged. The [lateral pan](SHADOW-PAN.md) measures software stability separately. Physical GPU timing remains on the [roadmap](../ROADMAP.md).

## Reproduce

Run from the repository root with Bun, Python, Playwright and Chromium available. Set `CHROMIUM` to the browser executable when using a system build. Set `SOFTWARE=1` for a browser without WebGL 2.

```sh
bun test tests/lighting.test.js
uv run --offline --no-project python tools/standalone.py
python3 tests/lighting.py
cmp docs/lighting.json build/lighting/lighting.json
```

The [browser check](../tests/lighting.py) changes cameras, cancels a superseded capture, checks the wipe and difference modes, isolates each effect and confirms the live tick is unchanged. It reads the downloaded ZIP, decodes the PNGs and independently recalculates overlap, recall, precision and edge F1. It checks a 360 px viewport, blocks the network for file runs and compares both editions.

Chromium 133.0.6943.0 produced identical reports and identical chase ZIPs under HTTP and offline, with the main lab using either SwiftShader WebGL 2 or software. Chromium 158.0.8127.0 reproduced the reports in software. Across the two versions, the 13 chase PNGs decoded to identical RGB pixels while the PNG encodings and ZIP hashes differed. A ZIP checksum identifies a particular export. Compare decoded pixels and JSON when changing browser versions.

| Chromium | Chase ZIP SHA-256, 256² with both effects |
| --- | --- |
| 133.0.6943.0 | `55104636c4cda9d498958fdc66c0dcd01959c94bb164891356b7b93364e6e8b4` |
| 158.0.8127.0 | `2e8dec5635459072438d0c802de60b9aeac65320d095a65e3564211c11968818` |
