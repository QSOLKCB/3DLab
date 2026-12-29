# 3D Lab · The Proving Ground

**[Open 3D Lab](https://qsolkcb.github.io/3DLab/)** · **[Getting started](GETTING_STARTED.md)** · [Offline HTML](https://qsolkcb.github.io/3DLab/3DLab.html) · [Known limits](ROADMAP.md)

**[v1.1.0 candidate qualification](docs/QUALIFICATION.md)** covers four-scene comparisons, game balance, portable transfers and remaining device checks.

3D Lab is QSOL-IMC’s browser workshop for making and testing 3D games. Drive a canyon pass, measure how tyre grip changes the result, build a flag arena or inspect a model before bringing it into Godot. The workshop runs locally with Three.js and a software rendering fallback.

| I want to… | Start here | What I can save |
| --- | --- | --- |
| Compare three chassis on three steering traces | [Test track](https://qsolkcb.github.io/3DLab/?track=1) | Replay JSON and lap telemetry |
| Look for seams across a seeded valley | [Terrain](https://qsolkcb.github.io/3DLab/#terrain) | Flight reports and per-station CSV |
| See what a smaller shadow budget costs | [Lighting](https://qsolkcb.github.io/3DLab/?lighting=1) | Reference frames, masks and scores |
| Make a playable map | [Level editor](https://qsolkcb.github.io/3DLab/#editor) | Level-Edit JSON or a [Godot game kit](https://qsolkcb.github.io/3DLab/media/3DLab-Game-Kit.zip) |
| Author a surface finish | [Material Foundry](docs/MATERIALS.md) in Model studio | GLB with embedded procedural maps |
| Inspect an animated model | [Model studio](https://qsolkcb.github.io/3DLab/#studio) | Original GLB, a baked pose or a [portable ZIP](#3dl-001c--portable-projects) |
| Automate checks on a workstation | [Local API, SDK and Rust CLI](docs/AGENT-API.md) | Structured reports, texture hashes and world bounds |

**Try the offline edition.** Save the HTML above and [Portable.zip](https://qsolkcb.github.io/3DLab/agents/Portable.zip). Open the HTML and drop the intact ZIP onto the viewport. The studio opens the third of six models with a saved morph weight of 61%.

![Copper Run with a Jackal at sunset, the Inspector and four playable scenes](docs/lab.png)

## 3DL-001 · Four experiments

| Scene | Try this | Controls |
| --- | --- | --- |
| [Copper Run](https://qsolkcb.github.io/3DLab/#road) | Drive 1 km through ten gates. Compare a light Mako with a heavy Rampart. Watch grip usage as you drift. | W/S throttle and brake, A/D steer, Space drift |
| [Sector 09](https://qsolkcb.github.io/3DLab/#range) | Clear six moving sentries. Freeze their lateral movement with the Target motion slider, then try a different sight. | WASD, mouse aim, left fire, right focus, R reload |
| [Cloudbreak](https://qsolkcb.github.io/3DLab/#sky) | Fly the twin-boom Kite through six rings or more. Compare turn response at different cruise speeds. | W/S climb and dive, A/D bank, Space brake |
| [Signal Rush](https://qsolkcb.github.io/3DLab/#flag) | Touch both relays, collect the red flag and bring it back to the green spawn. The local timer keeps your best for each layout. | WASD, mouse look, Shift sprint, Space jump |

Press **Play** or Enter. **Esc** or **P** pauses. **Step** advances one 120 Hz tick. Use **C** to change cameras in the driving, flight and studio views. Drag to orbit and scroll to zoom. First-person keyboard alternatives are I/J/K/L for look and F for fire. Touch controls appear during play on coarse pointers. A standard gamepad can move and aim after starting a scene. The inspector includes lighting, shadows, wireframe and live measurements.

## 3DL-002 · Test track

**[Replay one drive on all three chassis](https://qsolkcb.github.io/3DLab/?track=1)** or open **Copper Run → Handling → Test track…** in the Inspector. Choose the Jackal, Mako or Rampart reference or your last drive. Adjust lateral grip from 40% to 160% and compare finish time, average and peak speeds, time at the tyre limit and missed gates against each car’s 100% baseline.

Try **140%** and select **Rampart → gate 3**. Switch to **100%** to see how a single tick changes the outcome. Replay or scrub the speed chart, tyre use or course view. Keep your inputs and results as JSON or export per-tick CSV. Both editions work locally. [Nine laps and test method](docs/TEST-TRACK.md) · [Results CSV](docs/test-track.csv)

To isolate steering timing, keep Rampart gate 3 selected at 140% and change the input trace to **Rampart reference**. Expand **Compare all 27 reference laps** to inspect each recording and download the results. [Physics checks and matched crossings](docs/PHYSICS.md) · [27 laps CSV](docs/physics.csv)

## 3DL-003 · Terrain

**[Explore the seeded valley](https://qsolkcb.github.io/3DLab/#terrain)** or open **Cloudbreak → Terrain**. Fly freely over the water, forests and ridges, or run a 1, 5, 20 or 100 km survey. In this checkout, choose **Landscape → Living · high** for blended slopes and distance-scaled forests. Switch back to **3DL-003 reference** at the same pose. [The Living Terrain report](docs/REFINERY.md) includes the controls and matched frames. Repeat with another seed and open **Flight reports** to compare draw calls, inspect mesh joins and export JSON or CSV.

All six 20 km runs checked 43,050 vertex pairs each without a border mismatch. A screen comparison caught distant mountains popping into view during streaming. After the fix, all 14 before/after pairs matched exactly. [Results and limits](docs/TERRAIN.md) · [Per-station CSV](docs/terrain.csv) · [Bun, Lua, GDScript and Wasm experiments](docs/TERRAIN-TOOLS.md)

## 3DL-004 · Lighting

**[Compare shadow budgets](https://qsolkcb.github.io/3DLab/?lighting=1)** or open **Inspector → Environment → Lighting**. Choose a camera, drag the divider across the gantry shadows and switch to **Difference** to spot lost slats. Compare three cascades at four resolutions, isolate baked occlusion and contact shadows, then save PNGs and JSON in one ZIP.

**[3DL-R002 · Light and Shadow](docs/SHADOW-PAN.md)** adds a moving comparison. Choose **Chase pan**, play the nine frames, then switch between **Original**, **Snap**, **Blend** and **Both**. The crop shows the largest change at fixed world points. Snapping reduced average shimmer in all three camera sweeps.

At Copper Run tick 480, three 512² maps used 75% fewer depth texels than three 1024² maps and matched over 90% of the reference edges within one pixel in every view. The study uses software captures in both browser editions. [Method and results](docs/LIGHTING.md) · [Measured data](docs/lighting.json)

## 3DL-R006 · The World Editor

Open the [Signal Grove project](docs/world/Signal-Grove.json) via **Export → Open project**. In **Level editor**, paint moss and slate, place solid cargo, pine planters and coloured beacons, then compare **Route** and **Collision**. Undo a whole drag with Ctrl+Z. Use **Play in Signal Rush** to inspect the finished arena.

Save project JSON or a portable ZIP to keep editable scenery. Level-Edit and the Godot kit preserve the collision layout. [World editor guide, matched captures and measurements](docs/WORLD-EDITOR.md)

## 3DL-R009 · The Scripting Floor

Open **Export → Godot game kit… → The Scripting Floor** and choose **Run triggers**. Place a checkpoint or mark a zone, inspect the exact tick of each event and save the replay for Godot. The rules observe the generated Signal Rush route. [Try the example and compare JavaScript, Lua and GDScript](docs/SCRIPTING.md).

## 3DL-R010 · The Native Accelerator

Open **Cloudbreak → Terrain → Height grid** and switch from JavaScript to **Rust · Wasm**. Compare the same paused hillside or run a survey. The optional accelerator shares the Rust CLI’s height calculation and works offline. [Measurements, matching frames and hardware checks](docs/ACCELERATOR.md)

## 3DL-005 · Signal Rush game kit

**[Download the playable Godot project](https://qsolkcb.github.io/3DLab/media/3DLab-Game-Kit.zip)** or build one from your own map in the [level editor](https://qsolkcb.github.io/3DLab/#editor). Choose **Godot game kit…** in the Inspector or Export menu, review the route and download the ZIP. Both browser editions include the exporter.

1. Extract the ZIP, open `Signal-Rush/project.godot` in Godot 4.5+ and press **F5**.
2. Press **Enter** to play. Use **WASD**, mouse look, **Shift** to sprint and **Space** to jump. Activate the relays, take the flag and bring it home. **Esc** pauses and **R** restarts.
3. Press **T** to replay the browser inputs. Godot runs its own movement, collision and objective rules and reports the first difference or **Browser replay matched**. Replays leave personal bests unchanged.

![The exported Switchyard level running in Godot after relay A opens the gate](docs/signal-rush.png)

The [parity report and reproduction steps](docs/GAME-KIT.md) cover the 34-step default route, a custom map exported in Chromium, blocked gates, lava, jumping, wall sliding and capture timing. The separate [GLB viewer](#blender-and-godot) remains available for inspecting models.

## 3DL-R011 · The Agent Workbench

Run `bun examples/workbench.js` for a grip sweep, flight survey and lighting comparison in one report. Add your own saved projects to inspect scene settings, map reachability and placements. The [workbench guide](docs/AGENT-API.md#agent-workbench) covers the offline SDK, JSON API and Rust CLI. [Example plan](site/agents/Workbench.json) · [Expected report](docs/workbench-report.json)

## 3DL-006 · API, SDK and Rust CLI for AI agents

**[Run three experiments offline](docs/AGENT-API.md)** from a browser export or a small JSON input. The local API accepts JSON, portable ZIP bytes and binary GLBs over stdin or optional loopback HTTP. The JavaScript SDK includes TypeScript declarations. The native Rust CLI reads files or stdin and can export a new CSV.

```sh
bun examples/copper-run.js --compare
bun examples/scenes.ts
cargo build --release --locked --manifest-path cli/Cargo.toml
cli/target/release/lab3d sweep site/agents/Copper-Run.json --csv my-laps.csv
cmp my-laps.csv docs/test-track.csv
cli/target/release/lab3d terrain site/agents/Terrain.json --csv my-flight.csv
cli/target/release/lab3d lighting site/agents/Lighting.json --csv my-shadows.csv
cli/target/release/lab3d validate site/agents/Project.json
bun examples/portable.js | cli/target/release/lab3d validate -
cli/target/release/lab3d validate site/agents/Surface.glb
```

With networking blocked, the three interfaces matched all nine [Copper Run laps](docs/test-track.csv), the renderer counts at [1,503 terrain stations](docs/terrain.csv) and all three [lighting reports](docs/lighting.json). Terrain models the reference camera’s draw costs. Lighting rebuilds the shadows from fixed camera depth and geometry. All three interfaces check project JSON, including the level’s route and relay rules.

### Inspect a model without opening a window

The [native Rust CLI](cli/README.md) reads GLBs or original portable ZIPs from a file or stdin. It verifies the project, hashes, geometry and saved poses in memory. It decodes every embedded PNG and JPEG and evaluates the scene in its imported pose. The packaged Linux x86-64 executable works offline. Building from source requires Rust 1.88 or later and the locked crates.

Use [Surface.glb](https://qsolkcb.github.io/3DLab/agents/Surface.glb) as a known input. The CLI, API and SDK report the following under `result.info`. For a portable project use `result.models[i].info`.

| Field | Expected on the test chart |
| --- | --- |
| `images` | One 2 × 2 PNG with a SHA-256 digest of all decoded RGBA8 bytes |
| `bounds` | Minimum (−2, −3, 3), maximum (1, −1, 3), size 3 × 2 × 0 m |
| `materials[0].sample` | Linear RGBA (0.6, 0, 0, 0.5) at UV (0.5, 0.5). The 0.55 cutoff discards this sample. |

The offline browser, API, SDK and CLI agreed on 28 accepted and 105 rejected files. All rejected 1,000 single-bit ZIP changes. The material sample describes inputs to shading. Rendering still depends on lighting, the camera and the display.

[Validation method and limits](docs/AGENT-API.md#texture-bounds-and-material-reports) · [Schemas](site/agents/schemas) · [Source revisions](docs/SOURCES.md)

## 3DL-001E · Device coverage

**[Run device checks](https://qsolkcb.github.io/3DLab/?devices=1)** or choose **Export → Device checks** in either edition. The panel samples the current frame, lets you try two controls together and plays a left-to-right stereo check. It also links to the Godot viewer. Save a local JSON report with observed results, your confirmations and optional notes.

The [device test record](docs/DEVICES.md) covers five desktop views, touch emulation across all four games, a measured virtual stereo output and file drops from Thunar into windowed Godot 4.8. Chromium ran WebGL 2 on a verified NVIDIA RTX 5060 Ti. Integrated graphics, a real touchscreen and audible speaker or headphone output still need on-device confirmation.

## 3DL-R008 · The Interchange

[Send a landscape, an animated model or a playable arena to another tool](docs/INTERCHANGE.md). Download a welded Cloudbreak region for Blender, expand a Meshopt model with its original rig and clips for Godot, or take all six kinds of editor scenery into Signal Rush. All three exports work offline.

## 3DL-R007 · The Software Renderer

Choose **Model studio → Example → Iris · Cutout**. Switch to **Rendering → Software** and toggle **Cutout shadows**. Light should pass through the copper grille. **Mip filtering** is a separate opt-in control for smooth opaque textures. Both settings stay on this device for the session.

[Drag across the matched frames](https://qsolkcb.github.io/3DLab/references.html#cutout) · [Context recovery, timing and memory results](docs/SOFTWARE-RENDERER.md)

## 3DL-001D · Software rendering

[Compare the captured frames](https://qsolkcb.github.io/3DLab/references.html) · [Measurements and reproduction steps](docs/RENDERING.md)

In [Copper Run](https://qsolkcb.github.io/3DLab/#road), select **Inspector → Rendering → Software**. Toggle **Textures** to inspect the asphalt grain, then **Shadows** to see the car and roadside scenery cast shadows across the track. **Live measurements** reports the last CPU render time and actual buffer size. Lower **Render scale** or switch off shadows to reduce the work per frame.

![Copper Run drawn by the CPU renderer with asphalt grain, a soft contact patch and directional shadows](site/references/road-cpu.png)

The same renderer handles embedded base-colour textures and moving meshes in Model studio. Maps use perspective-correct coordinates, including triangles that cross the near plane. The software texture switch applies to the current session. Each workspace saves its shadow switch and render scale with the project. The software path keeps flat face lighting and a single directional shadow map.

## 3DL-R004 · The Material Foundry

In **Model studio**, choose **Kite → Material Foundry → Pearl**. Try the Hammered finish, change roughness and metallic, then enable studio reflections. **Show original** compares the same pose with the original materials. The software preview shows base colour and filtering. WebGL adds normal mapping and reflections.

Save edits before reloading the view. Use **Model GLB** for a built-in model or **Current pose GLB** for an imported one. The original file and saved project keep their source materials. [Authoring guide, matched captures and measurements](docs/MATERIALS.md)

## 3DL-001C · Portable projects

Move a project to another computer with just its ZIP and the [single-file edition](https://qsolkcb.github.io/3DLab/3DLab.html). Save the HTML locally before going offline.

1. In [Model studio](https://qsolkcb.github.io/3DLab/#studio), use **Open GLB** to choose one or more files. **Add GLBs** and **Example** add to the list. **File** switches models. **Remove** drops the current model from the list. **Replace GLBs** and dropping GLBs on the viewport replace the list.
2. Choose **Export → Portable project…** from any workspace. Tick the models to include and choose **Download ZIP**. Leaving every model unticked saves just the project data. The selection only affects the download.
3. Open the saved HTML and choose **Export → Open project…** or drop the ZIP on the viewport. The saved workspace, checked level, lighting, controls and six applied sounds reopen. Model studio restores the selected file, clip, playback speed, time and morph weights. If you omitted the active file, the first included model takes its place. With no files it falls back to the built-in loadout.

![Portable project dialog showing model dimensions, sizes and three GLBs selected for export](docs/portable.png)

Each project holds up to **8 GLBs, 64 MiB and 1,500,000 triangles combined**. Each GLB must meet the [model exchange limits](#3dl-001b--model-exchange). Models stay local. The ZIP contains the original bytes, including embedded textures, materials, rigs, animations and compression. The studio displays one file at a time. Changing a pose leaves its original GLB untouched.

The [archive](site/src/archive.js) uses ordinary stored ZIP entries. Extract it with any ZIP tool to access `project.json` and `models/01.glb` through `models/08.glb`. The [manifest](site/src/portable.js) uses `3dlab.portable/1` and records display names, poses, selection, sizes and SHA-256 checksums. Keep the downloaded ZIP intact for reopening. The reader checks its exact layout, CRCs, hashes and every GLB before replacing the open project. Use HTTPS, localhost or the offline HTML for browser checksum support.

## 3DL-R005 · The Animation Engine

In **Model studio**, choose **Lift · Rig + morph**. Blend Reach with Fold at 1.00 s and watch the wrist turn as the gripper opens. Pin the wrist to try **Two-bone reach**. Save **Pose JSON** to compare the joint matrices, gripper weights and bounds with the [five measured poses](docs/ANIMATION.md).

**Edited GLB** saves a single sampled clip with your trim, speed and blend. Use **Current pose GLB** for manual reach and weight adjustments. Portable projects save the blend and original models.

## 3DL-001B · Model exchange

Open [Model studio](https://qsolkcb.github.io/3DLab/#studio) and choose **Inspector → Example**. Select **Play clip**, drag the timeline to inspect a frame or switch the clip to **Turntable** to spin the whole model. Playback speed ranges from 0.25× to 2×. Use the Weight slider to pose a morph by hand.

![Model studio showing the rotor, clip selection, timeline and playback speed](docs/motion.png)

| Example GLB | What to check |
| --- | --- |
| [Rotor · Animation](site/media/animation.glb) | Compare the continuous Revolution clip with Index stop. At 0.5 s the orange blade has turned 90 degrees in Revolution. |
| [Coupling · Skin](site/media/skin.glb) | Scrub Flex. The two joints bend the upper flange while the lower flange stays put. |
| [Bellows · Morph](site/media/morph.glb) | Scrub Hydraulics to 1.0 s. The bellows contract from 2.92 m to about 1.34 m tall. |
| [Rotor · Draco](site/media/draco.glb) | Load the same 2,776 triangles with `KHR_draco_mesh_compression`. |
| [Iris · Cutout](site/media/iris.glb) | Inspect the animated grille and the light reaching the ceramic plate at 0.75 s. |
| [Lift](site/media/lift.glb) | Compare Reach and Fold on a four-joint arm with a morphing gripper. |
| [Lift packed](site/media/lift-packed.glb) | Repeat with lossless Meshopt compression. |
| [Rotor · Meshopt](site/media/meshopt.glb) | Compare the 2,776-triangle `EXT_meshopt_compression` version. |

Use **Open GLB** or drop a local file on the viewport. The Inspector reports the original bounds in metres. The model stays on your device. Both decoders ship locally in the site and the single-file edition. Neither needs a CDN. Examples on the website come from its own media directory.

- **Original GLB** returns the imported bytes unchanged, including all clips, skinning, morph data and compression.
- **Current pose GLB** saves a static, uncompressed copy of the visible pose. It bakes joint and morph deformation at source scale and omits the preview stand. Use this for tools without a decoder. Changing the clip, pose or speed leaves the source file intact.

Use one glTF 2.0 binary scene per file with triangle meshes and embedded PNG or JPEG textures. The limits are 32 MiB, 750,000 triangles, 256 joints per skin, four influences per vertex and 32 position or normal targets per mesh. Keep cameras, lights, external references and unsupported extensions out of the export. [Import checks](site/src/glb.js) cover additional resource limits. Software mode animates the same geometry and samples embedded base-colour maps.

## 3DL-001A · Studio exchange

**Sound lab** opens the local Demolab synthesiser. Pick Engine, Slipstream, Shot, Reload, Checkpoint or Barrier. Choose a patch, change its duration and listen to the preview. The waveform and peak meter show the same stereo 48 kHz PCM that **WAV** saves. **Recipe JSON** saves a Demolab recipe. **Use in game** applies the effect for the session. Save a project to keep all six effects.

**Inspector** changes the simulation as it runs. Try 60% and 180% chassis mass with the same engine power, change flight thrust or adjust jump impulse. Key and fill light levels, haze and render scale work in both renderers. Scroll the Inspector or collapse a section to reach Rendering and Live measurements.

### Make an edit

- **[Level editor](https://qsolkcb.github.io/3DLab/#editor)** accepts Level-Edit `le/1` and `plan/1` JSON. Paint the interior, move spawn or the flag and add relays and matching gates. Right-click erases. The starting layout takes 34 cardinal steps to reach the flag. The route check covers the outward leg. The return reuses opened gates. Export JSON to retain the compiled map.
- **[Model studio](https://qsolkcb.github.io/3DLab/#studio)** opens the Swift S6 and F-03 Driver. Select a finish, change the Swift sight or stock and test the result in Sector 09. Model GLB saves the selected assembly. Select Kite to inspect the aircraft.
- **Export** saves a PNG of the viewport, the current map as JSON or a static GLB. Scene GLB includes visible world meshes and the active road sections. The sky shader, player HUD, first-person camera rig, sound and game logic stay in the browser.
- **Export → Save project JSON** saves the active workspace, a checked level, applied sounds and scene settings in `3dlab.project/1`. **Open project** validates them before replacing the current project and starts a fresh run. Project JSON excludes imported models. Opening a JSON project clears the current file list. Choose **Portable project** to take GLBs with you. The renderer selection and mute state are device choices. Use **Level-Edit JSON** for an unfinished map that still needs route fixes.

## Run locally

Three.js r169, Demolab, fonts, meshes and thumbnails ship locally. WebGL 2 provides the full renderer. When unavailable, a Canvas 2D software renderer draws the same geometry with base-colour textures and dynamic shadows. It uses a smaller buffer during play. A lost WebGL context pauses the scene and switches to software. Under **Rendering**, select **Software** to test it or **Auto** to try WebGL 2 again. Check **Live measurements** for the active renderer. No package installation or external asset service is needed for play.

```sh
uv run --offline --no-project python -m http.server 8000 --directory site --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000/). For a portable copy, run the standard-library packer and open `build/3DLab.html` directly. Plain `python3` works too.

```sh
uv run --offline --no-project python tools/standalone.py
```

## Blender and Godot

The **Export** menu includes Blender source, the playable Signal Rush game kit and the GLB viewer in both editions.

- [Kite.blend](https://qsolkcb.github.io/3DLab/media/Kite.blend) has 26 named mesh objects and five materials. Open in Blender 4.3.2 or later. To send edits to the studio, export selected meshes, armatures and clips as binary glTF.
- [3DLab-Godot.zip](https://qsolkcb.github.io/3DLab/media/3DLab-Godot.zip) contains a complete Godot 4.5+ preview project with Kite. Extract, open `project.godot` and press F5. Drop a GLB into the running viewer. Drag to orbit, scroll to zoom, press Space to spin or R to reset. The viewer reports mesh count and dimensions and provides its own lights. The three uncompressed examples are in `examples/`. Press P to pause or resume a clip and C to switch clips. Use **Uncompressed GLB** for Meshopt and **Current pose GLB** for a static Draco copy.

[tools/kite.py](tools/kite.py) regenerates both the editable source and the joined runtime model. It overwrites `site/media/Kite.blend` and `site/media/kite.glb`, so save custom edits elsewhere. Rebuild the viewer archive after changing the model or viewer sources.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/kite.py
uv run --offline --no-project python tools/viewer.py
godot --path godot
```

The models are prebuilt. Rebuilding assets is optional. The [source index](docs/SOURCES.md) records how to regenerate the Swift S6 and identifies the exact versions of all eleven contributing projects and 2DLab.

## Verification

```sh
bun test
bun tools/game-kit.js --check
cargo test --locked --manifest-path cli/Cargo.toml
cargo build --locked --offline --release --manifest-path cli/Cargo.toml
python3 tests/binary.py --offline --mutations 1000 --limits
python3 tools/viewer.py --check
sha256sum -c docs/SHA256SUMS
python3 tools/standalone.py
```

The optional browser checks require Playwright Python and Chromium with WebGL 2. Set `CHROMIUM` to a system executable or use Playwright’s installed Chromium. They exercise HTTP or file startup, scene changes, driving, firing, pause, narrow layout, context loss and recovery, local sound rendering, project restore, all four GLB scene round trips and real downloads. The model checks disable the network, monitor requests, compare original bytes, inspect baked geometry, reopen every pose and reject a linked image while retaining the last valid model.

The [portable project test](tests/portable.py) transfers six models, including a textured five-material Kite, from the local site into a new offline Chromium process. It compares source bytes, studio dimensions, decoded bounds, transforms, primitive assignments, materials, geometry and embedded images. It also checks a byte-identical second ZIP, an omitted model, a malformed final pose, a project with no GLBs and a narrow viewport. Build the single-file edition before running it.

```sh
python3 tests/browser.py
SOFTWARE=1 python3 tests/browser.py
python3 tests/browser.py "file://$PWD/build/3DLab.html"
SOFTWARE=1 python3 tests/browser.py "file://$PWD/build/3DLab.html"
python3 tests/binary.py --offline --browser
python3 tests/portable.py --agents
SOFTWARE=1 python3 tests/portable.py --agents
python3 tests/rendering.py
sh tools/parity.sh
python3 tests/game_kit.py
python3 tests/track.py
python3 tests/terrain.py
SOFTWARE=1 python3 tests/terrain.py
python3 tests/terrain_seams.py
python3 tests/lighting.py
python3 tests/devices.py
SOFTWARE=1 python3 tests/devices.py
blender --background --factory-startup --python-exit-code 1 --python tools/audit_glb.py -- build/*.glb
godot --headless --path godot -- "$PWD/build/3DLab-studio.glb"
```

See the [device test instructions](docs/DEVICES.md#repeat-the-checks) for the desktop GPU, stereo recording and isolated Godot tests.

GitHub Actions runs Bun 1.3.6, builds and tests the Rust 1.88.0 CLI, checks agent parity with sockets blocked, verifies both Godot ZIPs against source, runs the native replay suite with checksum-pinned Godot 4.8, builds the single-file edition and checks the vendor and media hashes. A successful main build publishes `site/` and its offline edition to GitHub Pages. Windowed browser, desktop and Blender checks run locally.

[Apache 2.0](LICENSE) · [Credits](NOTICE) · [Roadmap](ROADMAP.md) · [2D Lab](https://github.com/QSOLKCB/2DLab)
