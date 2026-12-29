# 3DL-003 · Terrain

**[Fly Cloudbreak](https://qsolkcb.github.io/3DLab/#terrain)** or open **Cloudbreak → Terrain** in the Inspector. The ten-ring course remains available under **Back to rings**.

![The Kite flying above a forested inlet with live terrain checks in the Inspector](terrain.jpg)

Use **Terrain region GLB** to [export the collision surface](INTERCHANGE.md) and its vertex colours. Set the centre by tile index or pause with **Use aircraft tile**.

## How far did the checks hold?

**20 km per flight** in the original 3DL-003 study. The [separate R001 run](REFINERY.md) reached 100 km on seed 1983. All six flights completed with zero measured differences in position, normal or vertex colour along generated tile borders. Seven separate camera crossings also produced identical before/after pixels in each renderer. Those checks cover sampled routes and poses. They cannot guarantee every view on every device.

| World seed | Borders / pairs per flight | Maximum gap | WebGL calls per frame, min / mean / max | Software mesh submissions, min / mean / max |
| --- | ---: | ---: | ---: | ---: |
| [1983](https://qsolkcb.github.io/3DLab/?seed=1983#terrain) | 1,722 / 43,050 | 0 m | 21 / 23.45 / 26 | 20 / 22.45 / 25 |
| [42](https://qsolkcb.github.io/3DLab/?seed=42#terrain) | 1,722 / 43,050 | 0 m | 21 / 23.49 / 26 | 20 / 22.49 / 25 |
| [2026](https://qsolkcb.github.io/3DLab/?seed=2026#terrain) | 1,722 / 43,050 | 0 m | 21 / 23.53 / 26 | 20 / 22.53 / 25 |

[All 501 stations and six sets of renderer counters](terrain.csv). The first peak occurred at 2,600 m. Median calls were 24 for Three.js WebGL 2 and 23 for software. These counts describe the whole scene. The software renderer paints its sky separately and counts visible mesh submissions. Draw counts alone do not measure rendering speed.

## Try it

1. Enter an unsigned seed from 0 to 4,294,967,295 or choose **New**. **Play** flies freely. Use A/D to bank, W/S to climb or descend, Space to slow down and C to change cameras. Assisted flight maintains clearance above the ground. The project file preserves the seed and mode.
2. Choose 1, 5, 20 or 100 km and press **Run survey**. This restarts at the inlet, resets the camera and uses the standard flight settings. **Stop survey** or Escape leaves the aircraft at its current position and discards the partial report.
3. Change the seed and repeat. **Flight reports** overlays routes of equal length. Select a row to inspect it or export a JSON report or per-station CSV. Keep the viewport, camera and renderer settings consistent for comparisons. The last six completed flights stay in the tab.
4. **Resume** continues beyond a finished survey. Free flight has no course finish. The measured distance is forward progress along the valley.

## Living landscape

**Landscape** defaults to the reference. Change it while paused to see the same world with different presentation. Low, medium and high fade trees over the final 96 m of a 180, 260 or 360 m range. Render scale and shadows remain independent. Switching between reference and Living rebuilds the window and starts new border counters without resetting the aircraft. A project can store `config.sky.detail` as `reference`, `low`, `medium` or `high`. Older files still use the reference. Flight reports name the setting and keep measured calls and submitted triangles. Compare agent draw estimates only in reference mode at the reference aspect.

Run `tests/terrain.py --100km` on the offline build for the reference UI, then `tests/refinery.py --100km` for both Living backends. The latter records camera, timing, buffer and heap samples under `build/refinery/`. Omit the long flag for the fixed-camera stress cases and PNG strips. See the [protocol](REFINERY.md).

## What the checks measure

- [Generation](../site/src/terrain.js) uses a global 8 m grid, a seeded winding inlet and several scales of relief. Each 192 m tile has 24 × 24 cells and a one-sample halo for central-difference normals. Every new shared side compares 25 independently generated vertex pairs in the same coordinate system, including both corners. A nonzero difference in any checked component flags the edge. The report saves the first failing pair and the last clean station.
- [Streaming](../site/src/terrain-view.js) keeps 49 tiles around the aircraft. Each tile batches ground and trees in the same indexed geometry. The camera and meshes move together by whole tile widths. Each long run built 933 tiles, released 884 and retained 49. Re-entering an evicted area generates and checks its borders again.
- [Reference flight](../site/src/survey.js) uses the existing 120 Hz Kite simulation. The first tick at or beyond every 40 m station is rendered, starting at 0 m. Each flight reached 20 km at tick 89,308. All six flights used a network-disabled single-file build in Chromium 133, a 1,100 × 730 viewport and the default daylight settings. WebGL 2 ran on SwiftShader at 764 × 451. Software used a 620 × 366 buffer.
- **Visible transitions** required a second test. A first implementation passed the geometry checks but introduced distant ridgelines as rows loaded. The worst of the 14 comparisons changed 2,755 pixels by more than eight levels in an RGB channel. The renderer now lowers distant geometry between 380 m and 544 m into a fog-coloured horizon before a row leaves the window. The generated border check runs before this visual effect. The [pixel test](../tests/terrain_seams.py) moves across a boundary by a fraction of a pixel at seven east, forward and diagonal crossings up to 19,968 m. At 512 × 288 with shadows off, the observed maximum channel change was zero for both renderers.

## Reproduce locally

```sh
bun test tests/terrain.test.js
uv run --offline --no-project python tools/standalone.py
python3 tests/terrain_seams.py
python3 tests/terrain.py
SOFTWARE=1 python3 tests/terrain.py
python3 tests/terrain.py --long
SOFTWARE=1 python3 tests/terrain.py --long
python3 tools/terrain-results.py > build/terrain.csv
```

The short browser tests compare HTTP and offline JSON, check CSV downloads, exercise manual flight, cancellation and project restore, and inspect narrow layouts. The long tests write six reports and six raw CSVs under `build/terrain/`. Set `CHROMIUM` to your Chromium executable if needed. Counts may vary with the viewport and implementation. The Bun suite tests 1,000 neighbour pairs and deliberately damages an edge to check fault detection.

[The Native Accelerator](ACCELERATOR.md) can fill the same 27 × 27 grid with Rust in both renderers. JavaScript still samples collision and builds the mesh. The optional survey JSON field `heightGrids` counts generated tiles by implementation (`js`, `wasm`) and flags a failed kernel (`failed`). Counts reset when the streaming window is rebuilt.

[Optional experiments with Bun, Lua, GDScript, Porffor and FTLC](TERRAIN-TOOLS.md) use the same route or generator. They stay outside the deployed game.
