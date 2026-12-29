# [![3D Lab v2.0.0 · The Refinery](docs/3dlab-banner.svg)](https://qsolkcb.github.io/3DLab/)

[![Release v2.0.0](https://img.shields.io/badge/release-v2.0.0-ff783f?style=flat-square)](https://github.com/QSOLKCB/3DLab/releases/tag/v2.0.0)
[![3D Lab CI on main](https://github.com/QSOLKCB/3DLab/actions/workflows/lab.yml/badge.svg?branch=main)](https://github.com/QSOLKCB/3DLab/actions/workflows/lab.yml?query=branch%3Amain)
[![Offline HTML · 10.55 MiB](https://img.shields.io/badge/offline_HTML-10.55_MiB-62d9ec?style=flat-square)](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab.html)
[![Rust CLI · Linux x86-64](https://img.shields.io/badge/Rust_CLI-Linux_x86__64-ffc170?style=flat-square)](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/lab3d-linux-x86_64.tar.gz)
[![Apache 2.0 licence](https://img.shields.io/badge/licence-Apache_2.0-d1d5db?style=flat-square)](LICENSE)

**[Open 3D Lab](https://qsolkcb.github.io/3DLab/)** · **[Download offline HTML](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab.html)** · [All downloads](#release-downloads) · [Getting started](GETTING_STARTED.md) · [Release notes](https://github.com/QSOLKCB/3DLab/releases/tag/v2.0.0) · [Roadmap](ROADMAP.md)

**3D Lab v2.0.0 — THE REFINERY** is QSOL-IMC’s browser workshop for building and testing 3D games. Drive a canyon course, fly a seeded valley, practise in a moving target range or build a capture-the-flag arena. Pause at any point, change a setting and step through the simulation at 120 Hz.

The twelve Refinery missions expand the four original games with terrain streaming, material and animation tools, editable scenery, replayable triggers and headless experiments. Three.js, models, fonts and decoders ship locally. **You can play offline without installing a runtime or creating an account.**

[Play](#3dl-001--four-experiments) · [Model studio](#model-studio) · [Portable projects](#3dl-001c--portable-projects) · [Blender and Godot](#blender-and-godot) · [Run locally](#run-locally) · [Verification](#verification)

## Start here

| What would you like to do? | Open | Try this first |
| --- | --- | --- |
| Fly through a procedural world | [Cloudbreak terrain](https://qsolkcb.github.io/3DLab/#terrain) | Choose **Living · high**, keep seed 1983 and run a 1 km survey. |
| Compare vehicle handling | [Copper Run test track](https://qsolkcb.github.io/3DLab/?track=1) | Replay the same steering inputs on three chassis. |
| Investigate shadow shimmer | [Lighting study](https://qsolkcb.github.io/3DLab/?lighting=1) | Play **Chase pan** and switch between **Original** and **Snap**. |
| Refinish the aircraft | [Model studio](https://qsolkcb.github.io/3DLab/#studio) | Select **Kite → Material Foundry → Pearl → Hammered**. |
| Animate a rig | [Model studio](https://qsolkcb.github.io/3DLab/#studio) | Load **Lift · Rig + morph** and blend Reach with Fold. |
| Build a playable arena | [Level editor](https://qsolkcb.github.io/3DLab/#editor) | Place a relay and gate, check the route and play it in Signal Rush. |
| Automate an experiment | [Agent Workbench](#3dl-r011--the-agent-workbench) | Run a grip sweep, terrain survey and lighting comparison in one batch. |

## Release downloads

These files come from [v2.0.0 — THE REFINERY](https://github.com/QSOLKCB/3DLab/releases/tag/v2.0.0), released on 29 December 2026. The [live lab](https://qsolkcb.github.io/3DLab/) follows the latest successful deployment from `main`.

**Try it offline.** Save `3DLab.html` and `Portable.zip`. Open the HTML from disk and drop the intact ZIP onto the viewport. Model studio should select the third model, **morph**, with its bellows set to **61%**.

| Download | Size | What to do with it |
| --- | ---: | --- |
| [3DLab.html](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab.html) | 10.55 MiB | Open the complete lab in a browser. No server or installation required. |
| [Portable.zip](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/Portable.zip) | 1.15 MiB | Load the six-model example as a [portable project](#3dl-001c--portable-projects). |
| [Kite.blend](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/Kite.blend) | 118.21 KiB | Edit the aircraft in Blender 4.3.2 or later. |
| [3DLab-Godot.zip](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab-Godot.zip) | 1.09 MiB | Extract and open `3DLab-Godot/project.godot` to preview GLBs. |
| [3DLab-Game-Kit.zip](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab-Game-Kit.zip) | 58.61 KiB | Extract and open `Signal-Rush/project.godot` to play or replay [Signal Rush](#3dl-005--signal-rush-game-kit). |
| [lab3d-linux-x86_64.tar.gz](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/lab3d-linux-x86_64.tar.gz) | 2.38 MiB | Run the [Linux CLI](#3dl-006--api-sdk-and-rust-cli-for-ai-agents) with the included inputs and reference results. |
| [qualification.json](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/qualification.json) | 1.05 KiB | Inspect the tagged build’s commit, file sizes and SHA-256 digests for the six packages above. |
| [SHA256SUMS](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/SHA256SUMS) | 577 B | Verify all seven files, including the qualification report. |

**Verify the full set on Linux.** Save all eight files together with their original names. Before extracting the archives, run the following command in that directory. Expect seven `OK` results.

```sh
sha256sum --check SHA256SUMS
```

## 3DL-001 · Four experiments

| Copper Run | Cloudbreak |
| --- | --- |
| [![Jackal on the canyon road at sunset](docs/qualification/rtx/road.png)](https://qsolkcb.github.io/3DLab/#road) | [![Kite approaching the first ring above the water](docs/qualification/rtx/sky.png)](https://qsolkcb.github.io/3DLab/#sky) |
| **[Copper Run](https://qsolkcb.github.io/3DLab/#road)** · Drive 1 km through ten gates. **W/S** accelerate and brake, **A/D** steer, **Space** drifts. | **[Cloudbreak](https://qsolkcb.github.io/3DLab/#sky)** · Fly through at least six of ten rings. **W/S** climb and dive, **A/D** bank, **Space** brakes. |
| **Sector 09** | **Signal Rush** |
| [![Moving sentries in the Sector 09 firing range](docs/qualification/rtx/range.png)](https://qsolkcb.github.io/3DLab/#range) | [![Signal Rush at the entrance to the relay arena](docs/qualification/rtx/flag.png)](https://qsolkcb.github.io/3DLab/#flag) |
| **[Sector 09](https://qsolkcb.github.io/3DLab/#range)** · Clear six moving sentries. **WASD** moves, mouse aims, left click fires, right click focuses and **R** reloads. | **[Signal Rush](https://qsolkcb.github.io/3DLab/#flag)** · Activate both relays, take the flag and return to spawn. **WASD** moves, mouse looks, **Shift** sprints and **Space** jumps. |

- **Enter** starts play. **Esc** or **P** pauses. **Step** advances one simulation tick.
- **C** changes cameras in the driving, flight and studio views. Drag to orbit and scroll to zoom. In first person, **I/J/K/L** control the view and **F** fires.
- Touch controls appear during play on coarse pointers. A standard gamepad can move and aim after a scene starts.
- Open **Inspector** to change handling, lighting, haze and shadows. **Live measurements** shows the active renderer and internal resolution.

## 3DL-002 · Test track

### 3DL-R003 · The Physics Engine

Why does Rampart miss gate 3 by just **2.6 cm**? Open the [test track](https://qsolkcb.github.io/3DLab/?track=1) or choose **Copper Run → Handling → Test track…**.

1. Choose the Jackal recording, set lateral grip to **140%** and select **Rampart → gate 3**.
2. Scrub the crossing and compare it with **100%**. Watch the tyre limit, speed chart and course view.
3. Keep the car and grip fixed at 140% and switch to **Rampart reference** to isolate the effect of steering timing.

**Compare all 27 reference laps** combines three recordings, three chassis and three grip settings. Each chassis cleared all ten gates on its own recording. You can also replay your last drive, vary grip from 40% to 160%, save the input JSON and export per-tick CSV.

[Original nine laps](docs/TEST-TRACK.md) · [Results CSV](docs/test-track.csv) · [Braking, collision and flight checks](docs/PHYSICS.md) · [27-lap CSV](docs/physics.csv)

## 3DL-003 · Terrain

### 3DL-R001 · The Living Terrain

[Explore the valley](https://qsolkcb.github.io/3DLab/#terrain) in free flight or run a **1, 5, 20 or 100 km** survey. A 49-tile window follows the Kite over river valleys, ridgelines and forests. The trees follow the terrain surface. Distant canopy detail changes with the landscape setting.

![Cloudbreak over a seeded valley with the height grid and flight survey controls open](docs/accelerator/selector.png)

Pause over a shoreline and switch **Landscape** between **3DL-003 reference** and **Living · low**, **medium** or **high**. The settings share a collision surface. In **Flight reports**, compare draw calls, inspect borders and export JSON or per-station CSV.

The 20 km reference flights for seeds 1983, 42 and 2026 each checked 43,050 border pairs. The 100 km Rust flight checked **207,350 pairs** with zero position, normal or colour mismatches. Separate screen comparisons caught distant mountains appearing abruptly even when the vertices matched. All 14 staged before-and-after pairs matched after the fix.

[Terrain methods](docs/TERRAIN.md) · [Living Terrain report](docs/REFINERY.md) · [Station data](docs/terrain.csv) · [Terrain tooling](docs/TERRAIN-TOOLS.md)

### 3DL-R010 · The Native Accelerator

Choose **Cloudbreak → Terrain → Height grid → Rust · Wasm**. The flight pauses and rebuilds the same tiles using the Rust CLI’s height calculation. The embedded module fills a 27 × 27 height grid. JavaScript still builds the mesh, places trees and samples collision. It is the default and takes over if Wasm is unavailable.

On the tested desktop at high detail and 512 × 288 internal resolution, median crossing times changed from 2.00 to 1.65 ms in WebGL and 5.30 to 5.00 ms in software. The WebGL measurement includes readback. Results vary with workload and hardware.

[Compiler comparisons](docs/ACCELERATOR.md) · [Qualification timings](docs/qualification/frames.json)

## 3DL-004 · Lighting

### 3DL-R002 · Light and Shadow

[Compare shadow budgets](https://qsolkcb.github.io/3DLab/?lighting=1) or open **Inspector → Environment → Lighting**. Drag the divider across the gantry and use **Difference** to find missing slats. Compare three cascades at four resolutions, isolate baked occlusion and contact shadows, and save PNGs and JSON together.

At Copper Run tick 480, three 512² maps used 75% fewer depth texels than three 1024² maps and matched over 90% of reference edges within one pixel in every tested view.

For a moving comparison, play the nine frames of **Chase pan**. Switch between **Original**, **Snap**, **Blend** and **Both**. The crop follows the largest change at fixed world points. Snapping reduced average shimmer in all three camera sweeps. These comparisons use software captures.

[Stationary study](docs/LIGHTING.md) · [Measured data](docs/lighting.json) · [Moving-camera results](docs/SHADOW-PAN.md)

## Model studio

[Open Model studio](https://qsolkcb.github.io/3DLab/#studio) to inspect the Kite, customise the Swift S6 or F-03 Driver loadout for Sector 09, or work with a local GLB. The Inspector reports source dimensions in metres.

### 3DL-R004 · The Material Foundry

Select **Model → Source → Kite**, expand **Material Foundry** and select **Pearl**. Try **Hammered** with seed 42, six repeats, 150% normal strength, 21% roughness and 90% metallic. Enable **Studio reflections** in WebGL, rotate the aircraft and use **Show original** to compare the same pose.

![Kite with the Hammered finish, generated textures and studio reflections](docs/foundry/webgl-inspector.png)

**Brushed**, **Hammered** and **Weave** generate local maps for opaque surfaces with UV coordinates. For built-in loadouts without UVs, change tint and material factors. The software preview shows base colour and filtering. WebGL adds normal mapping and reflections.

**Export the visible finish before reloading.** Use **Model GLB** for a built-in model or **Current pose GLB** for an imported one. Material recipes are session-local. [Authoring guide and matched captures](docs/MATERIALS.md)

### 3DL-R005 · The Animation Engine

Choose **Example → Lift · Rig + morph**. At 1.00 s, blend Reach with Fold and watch the wrist turn as the gripper opens. Pin the wrist to preview **Two-bone reach**. Save **Pose JSON** to compare matrices, weights and bounds with the [five reference poses](docs/ANIMATION.md).

![Lift at one second with the wrist pinned and two clips blended](docs/animation/lift.png)

Choose **Play clip** to play the timeline at 0.25× to 2× speed. Scrub to a frame, adjust a morph with **Weight**, or choose **Turntable** to rotate the model. Trim and retime a clip with **Motion → Export edited clip**.

## 3DL-001B · Model exchange

Use **Open GLB** or drop a file on the viewport. The source stays on your device. Draco and Meshopt decoders ship in both browser editions.

| Export | What the file keeps |
| --- | --- |
| **Original GLB** | The unchanged imported bytes, including the rig, clips, textures and compression. |
| **Uncompressed GLB** | The Meshopt source expanded for tools that need uncompressed geometry, with the original rig and clips. |
| **Edited GLB** | A sampled animation with your trim, speed and blend. Manual reach adjustments are excluded. |
| **Current pose GLB** | A static uncompressed model at source scale with the visible finish, joint and morph deformation baked in. The preview stand is omitted. |
| **Scene GLB** | Visible world meshes and active road sections. The sky shader, HUD, first-person rig, audio and game logic stay in the browser. |

Use one binary glTF 2.0 scene with triangle meshes and embedded PNG or JPEG textures. The limits per GLB are **32 MiB and 750,000 triangles**, with 256 joints per skin, four influences per vertex and 32 position or normal targets per mesh. Omit cameras, lights, external references and unsupported extensions. [Import checks](site/src/glb.js)

<details>
<summary>Eight sample GLBs and what to inspect</summary>

| Example | What to check |
| --- | --- |
| [Rotor · Animation](site/media/animation.glb) | Compare Revolution with Index stop. At 0.5 s the orange blade has turned 90 degrees in Revolution. |
| [Coupling · Skin](site/media/skin.glb) | Scrub Flex. The two joints bend the upper flange while the lower flange stays put. |
| [Bellows · Morph](site/media/morph.glb) | Scrub Hydraulics to 1.0 s. The bellows contract from 2.92 m to about 1.34 m tall. |
| [Rotor · Draco](site/media/draco.glb) | Load the same 2,776 triangles with `KHR_draco_mesh_compression`. |
| [Rotor · Meshopt](site/media/meshopt.glb) | Compare the 2,776-triangle `EXT_meshopt_compression` version. |
| [Iris · Cutout](site/media/iris.glb) | Inspect the light passing through the moving grille at 0.75 s. |
| [Lift](site/media/lift.glb) | Compare Reach and Fold on a four-joint arm with a morphing gripper. |
| [Lift packed](site/media/lift-packed.glb) | Repeat the pose comparison with lossless Meshopt compression. |

</details>

## 3DL-001A · Studio exchange

**Sound lab** opens the local Demolab synthesiser. Pick Engine, Slipstream, Shot, Reload, Checkpoint or Barrier. Select a patch, adjust its duration and preview the sound. The waveform and peak meter show the stereo 48 kHz PCM that **WAV** saves. **Recipe JSON** keeps the settings. Choose **Use in game**, then save a project to retain all six applied effects.

### Make an edit

- **Inspector** changes the simulation as it runs. Compare 60% and 180% chassis mass at the same engine power, change flight thrust or adjust jump impulse.
- **Export** saves a viewport PNG, map JSON or static GLB. Use **Level-Edit JSON** for an unfinished map that still needs route fixes.
- **Save project JSON** records the active workspace, checked map, scenery, applied sounds and scene settings in `3dlab.project/1`. **Open project** validates the data and starts a fresh run. Renderer selection and mute state stay on the device.

## 3DL-001C · Portable projects

**Project JSON excludes imported models.** Opening a JSON project clears the current file list. Choose a portable ZIP when the GLBs need to travel with the project.

1. In [Model studio](https://qsolkcb.github.io/3DLab/#studio), use **Open GLB**, **Add GLBs** or **Example**. **File** switches models. **Remove** drops one model. **Replace GLBs** and dropping GLBs on the viewport replace the list.
2. Choose **Export → Portable project…** from any workspace. Tick the models to include and choose **Download ZIP**. Leaving all models unticked saves only the project data.
3. Open [3DLab.html](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab.html) and choose **Export → Open project…** or drop the intact ZIP onto the viewport. The studio restores the selected model, clip, speed, time, blend and morph weights. If you omit the active file, the first included model takes its place. With no files the built-in loadout opens.

Each project supports **8 GLBs, 64 MiB and 1,500,000 triangles combined**. Each file must also meet the [model limits](#3dl-001b--model-exchange). The ZIP keeps the original model bytes. Export a separate GLB to retain an edited finish or clip.

The [archive](site/src/archive.js) contains `project.json` and up to eight numbered GLBs. Its [manifest](site/src/portable.js) uses `3dlab.portable/1` and records names, poses, selection, sizes and SHA-256 checksums. The reader checks the layout, CRCs, hashes and every GLB before replacing the open project. Use HTTPS, localhost or the offline HTML for browser checksum support.

## 3DL-R006 · The World Editor

Download [Signal Grove](https://raw.githubusercontent.com/QSOLKCB/3DLab/main/docs/world/Signal-Grove.json) and choose **Export → Open project…**. In the [Level editor](https://qsolkcb.github.io/3DLab/#editor), paint moss and slate, place cargo, pine planters and coloured beacons, then compare **Route** and **Collision**. Right-click erases. **Ctrl+Z** undoes a whole drag.

Move the spawn or flag, add relays and gates and choose **Play in Signal Rush**. The stock route takes 34 cardinal steps to reach the flag. The return trip uses the gates you opened.

The editor accepts Level-Edit `le/1` and `plan/1` JSON. Level-Edit keeps the collision layout. Save a project JSON or [portable ZIP](#3dl-001c--portable-projects) for editable scenery. The editor works on the flat Signal Rush grid. [World editor guide and captures](docs/WORLD-EDITOR.md)

## 3DL-R009 · The Scripting Floor

Choose **Export → Godot game kit… → The Scripting Floor → Run triggers**. Place a once-only checkpoint or mark a zone and inspect the tick of each event. Save the replay for Godot. The rules observe the generated Signal Rush route in a fixed order with execution limits.

[Compare replay events across JavaScript, Lua, Wasmoon and GDScript](docs/SCRIPTING.md)

## 3DL-005 · Signal Rush game kit

[Download the playable Godot project](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab-Game-Kit.zip) or build one from your own map with **Export → Godot game kit…**.

1. Extract the ZIP, open `Signal-Rush/project.godot` in Godot 4.5+ and press **F5**.
2. Press **Enter** to play. Use **WASD**, mouse look, **Shift** to sprint and **Space** to jump. **Esc** pauses and **R** restarts.
3. Press **T** to replay the browser inputs. Godot runs its own movement, collision and objective rules and reports the first difference or **Browser replay matched**. Replays leave personal bests unchanged.

![Switchyard running in Godot after relay A opens the gate](docs/signal-rush.png)

[Game kit guide and replay checks](docs/GAME-KIT.md) · [Standalone GLB viewer](#blender-and-godot)

## 3DL-R008 · The Interchange

In **Cloudbreak → Terrain → Terrain region GLB**, select one tile, a 3 × 3 region or a 5 × 5 region. **Use aircraft tile** centres the export on your flight. The default nine-tile patch spans 576 × 576 metres. The welded GLB carries ground, water, vertex colours and world offset metadata. Trees and horizon fade stay in the flight view.

Open the region in Blender using **File → Import → glTF 2.0**. Use material preview for vertex colours. In Godot, the imported mesh can supply a static collision shape. For animated Meshopt sources, export **Uncompressed GLB** first.

[Terrain, animation and scenery exchange tests](docs/INTERCHANGE.md)

## Blender and Godot

Both editions include the aircraft source, game kit and viewer in **Export**.

- [Kite.blend](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/Kite.blend) contains 26 named mesh objects and five materials. Open in Blender 4.3.2 or later. Export selected meshes, armatures and clips as binary glTF for Model studio.
- [3DLab-Godot.zip](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab-Godot.zip) contains a Godot 4.5+ preview project with Kite. Extract, open `project.godot`, press **F5** and drop a GLB into the viewer. Drag to orbit, scroll to zoom, **Space** spins and **R** resets. **P** pauses a clip and **C** changes clips. Three uncompressed examples are in `examples/`. Use **Current pose GLB** for a static Draco copy.

<details>
<summary>Regenerate the aircraft and viewer</summary>

The models ship prebuilt. [tools/kite.py](tools/kite.py) overwrites `site/media/Kite.blend` and `site/media/kite.glb`. Save custom edits elsewhere before rebuilding.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/kite.py
uv run --offline --no-project python tools/viewer.py
godot --path godot
```

</details>

## 3DL-001D · Software rendering

3D Lab uses Three.js r169 with WebGL 2. If WebGL is unavailable, the software renderer draws the scene through Canvas 2D. Losing a WebGL context pauses the scene and switches to software. Choose **Inspector → Rendering → Auto** to retry WebGL or **Software** to test the fallback.

In [Copper Run](https://qsolkcb.github.io/3DLab/#road), toggle **Textures** to inspect the asphalt grain and **Shadows** to see the car and roadside scenery cast shadows. **Live measurements** reports CPU render time and buffer size. Lower **Render scale** or disable shadows to reduce the work per frame.

### 3DL-R007 · The Software Renderer

Choose **Model studio → Example → Iris · Cutout**. Scrub Sweep to **0.75 s** and toggle **Cutout shadows**. Light should pass through the copper grille. **Mip filtering** is a separate option for smooth opaque textures.

The software path supports perspective-correct texture mapping, near and far clipping, animated geometry and masked base-colour shadows. It uses flat face lighting, a single directional shadow map and a smaller buffer during play. Water, clouds and material lighting differ from WebGL. Filtering and cutout switches last for the session. A project keeps each workspace’s shadow setting and render scale.

[Compare captured frames](https://qsolkcb.github.io/3DLab/references.html#cutout) · [Rendering architecture](docs/RENDERING.md) · [Clipping, filtering and context recovery](docs/SOFTWARE-RENDERER.md)

## 3DL-R011 · The Agent Workbench

Run a grip sweep, a terrain survey and a lighting comparison from the repository root. The second command adds an inspection of the example project.

```sh
bun examples/workbench.js
bun examples/workbench.js site/agents/Workbench.json site/agents/Project.json
```

The second run should report four successes and zero failures. The final inspection should find **34 steps, 91 reachable cells and no isolated cells**.

- **`inspect`** checks saved scene settings, terrain configuration, placement counts and map reachability.
- **`batch`** runs up to 32 ordered JSON jobs, including eight experiments and 100 km of surveys in total. Check **`result.failed`** even on exit 0. Each rejected job retains its ID and error code. Later jobs still run.
- **`validate`** checks individual project or experiment inputs. Use this command separately for binary GLBs and portable ZIPs.

[Workbench contract](docs/AGENT-API.md#agent-workbench) · [Example plan](site/agents/Workbench.json) · [Expected three-experiment report](docs/workbench-report.json)

## 3DL-006 · API, SDK and Rust CLI for AI agents

The [local JSON API](docs/AGENT-API.md) accepts requests on stdin or through an optional loopback HTTP listener. The [JavaScript SDK](site/agents/sdk.js) includes [TypeScript declarations](site/agents/sdk.d.ts). The [Rust CLI](cli/README.md) reads files or stdin and exports CSV for individual experiments. All three retain the `3dlab.agent/1` envelope.

**Prebuilt Linux x86-64 kit.** Save the [CLI archive](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/lab3d-linux-x86_64.tar.gz) and [SHA256SUMS](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/SHA256SUMS) in a fresh directory. Run `sha256sum --check --ignore-missing SHA256SUMS` and confirm that the archive reports `OK`. Then extract the kit and verify its 105 files using the checksum list inside `lab3d/`.

```sh
tar -xzf lab3d-linux-x86_64.tar.gz
cd lab3d
sha256sum --check --quiet SHA256SUMS
./lab3d inspect Project.json
./lab3d batch Workbench.json
```

**Build from source.** Run these commands from the repository root with Rust 1.88 or later. The first build needs access to the locked crates. Use fresh filenames for CSV exports.

```sh
cargo build --release --locked --manifest-path cli/Cargo.toml
cli/target/release/lab3d inspect site/agents/Project.json
cli/target/release/lab3d batch site/agents/Workbench.json
cli/target/release/lab3d sweep site/agents/Copper-Run.json --csv my-laps.csv
cmp my-laps.csv docs/test-track.csv
cli/target/release/lab3d terrain site/agents/Terrain.json --csv my-flight.csv
cli/target/release/lab3d lighting site/agents/Lighting.json --csv my-shadows.csv
```

With networking blocked, the interfaces matched the nine reference laps, renderer counts at 1,503 terrain stations and three lighting reports. Terrain draw counts model the reference camera. Lighting rebuilds shadows from fixed camera depth and geometry. Neither experiment measures GPU execution time.

### Inspect a model without opening a window

```sh
cli/target/release/lab3d validate site/agents/Surface.glb
bun examples/portable.js | cli/target/release/lab3d validate -
```

The CLI checks hashes, geometry and saved poses in memory. It decodes embedded PNGs and JPEGs and evaluates the imported pose. Inspect `result.info` for a single GLB or `result.models[i].info` for a portable project.

| Field | Expected on [Surface.glb](site/agents/Surface.glb) |
| --- | --- |
| `images` | One 2 × 2 PNG and a SHA-256 digest of decoded RGBA8 bytes |
| `bounds` | Minimum (−2, −3, 3), maximum (1, −1, 3), size 3 × 2 × 0 m |
| `materials[0].sample` | Linear RGBA (0.6, 0, 0, 0.5) at UV (0.5, 0.5). The 0.55 cutoff discards this sample. |

[Validation method and limits](docs/AGENT-API.md#texture-bounds-and-material-reports) · [JSON schemas](site/agents/schemas) · [More examples](examples)

## Run locally

The browser edition needs no build or package installation. To serve a source checkout on your computer, run the following from the repository root and open [localhost:8000](http://127.0.0.1:8000/).

```sh
uv run --offline --no-project python -m http.server 8000 --directory site --bind 127.0.0.1
```

To build a standalone edition, run the standard-library packer and open `build/3DLab.html` directly. If Python is already installed, `python3 tools/standalone.py` works too.

```sh
uv run --offline --no-project python tools/standalone.py
```

## 3DL-001E · Device coverage

[Run device checks](https://qsolkcb.github.io/3DLab/?devices=1) or choose **Export → Device checks**. Sample the current frame, try two controls together and play the left-to-right stereo check. Save a local JSON report with your observations.

Desktop WebGL 2 was verified on an NVIDIA GeForce RTX 5060 Ti. The software renderer passed the matched scene comparisons in Chromium, Firefox and Playwright WebKit on Linux. Physical integrated graphics, low-power devices, Android and iOS touch, Safari, listening tests and native desktop file drops remain open.

[Device test instructions](docs/DEVICES.md#repeat-the-checks) · [Remaining engineering checks](ROADMAP.md#remaining-work-and-verification)

## Verification

### 3DL-R012 · The Final Qualification

| Check | Recorded result |
| --- | --- |
| [v2.0.0 build](https://github.com/QSOLKCB/3DLab/actions/runs/52478475999) | 103 Bun tests and 11 Rust tests passed. |
| [Gameplay balance](docs/qualification/balance.json) | 33 scripted profiles repeated at 30, 60, 120 and 144 Hz display schedules. |
| [Visual consistency](docs/qualification/browsers.json) | All 20 HTTP and offline frame pairs matched within the same browser and renderer. |
| [Portable projects](tests/qualification.py) | Ten exports preserved the six-model ZIP byte for byte across three browser engines. |
| [Binary validation](tests/binary.py) | The offline browser, API, SDK and CLI agreed on 28 accepted and 105 rejected files. All rejected 1,000 single-bit ZIP changes. |
| [Native replay](docs/SCRIPTING.md) | Godot matched 2,044 traces covering 732,296 ticks. |
| [Release files](docs/QUALIFICATION.md#release-files) | Each build host reproduced its Linux kit under two file permission masks. The executable and its checksum list differed across hosts. |

GitHub Actions checks the simulations, agent interfaces, embedded Rust modules, game kit, viewer, release files and documentation links. A successful main build publishes the site and offline edition to GitHub Pages. For the [v2.0.0 downloads](#release-downloads), use the published [qualification.json](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/qualification.json) from [`b4d3610`](https://github.com/QSOLKCB/3DLab/commit/b4d36108ecdd020bf985d882b47abc6d28d0f73d). Each later workflow produces its own report.

<details>
<summary>Run the core checks from source</summary>

Use Bun, Python, Rust 1.88.0 with the `wasm32-unknown-unknown` target and the locked crates. The Linux packaging steps require GNU tar. Network-blocked subprocess tests use libseccomp.

```sh
bun test
bun tools/game-kit.js --check
cargo test --locked --workspace --manifest-path cli/Cargo.toml
cargo build --locked --release --manifest-path cli/Cargo.toml
uv run --no-project python tests/workbench.py --offline --fuzz 1000
uv run --no-project python tests/binary.py --offline --mutations 1000 --limits
uv run --no-project python tools/viewer.py --check
sha256sum -c docs/SHA256SUMS
uv run --no-project python tools/standalone.py
sh tools/agent-kit.sh
uv run --no-project python tests/qualification_files.py
uv run --no-project python tools/qualify.py
```

</details>

<details>
<summary>Run browser and native checks</summary>

Build the HTML, CLI and agent kit first. The browser tests need Playwright and installed browser binaries. Set `CHROMIUM` to a system executable or use Playwright’s Chromium. The native examples require Blender and Godot.

```sh
uv run --no-project --with playwright --with pillow python tests/browser.py
SOFTWARE=1 uv run --no-project --with playwright --with pillow python tests/browser.py "file://$PWD/build/3DLab.html"
uv run --no-project --with playwright --with pillow python tests/portable.py --agents
uv run --no-project --with playwright --with pillow python tests/qualification.py --out build/q-webgl
uv run --no-project --with playwright --with pillow python tests/qualification.py --software --out build/q-software
sh tools/parity.sh
blender --background --factory-startup --python-exit-code 1 --python tools/audit_glb.py -- build/*.glb
godot --headless --path godot -- "$PWD/build/3DLab-studio.glb"
```

See the [full browser matrix](docs/QUALIFICATION.md#reproduce), [release regression suite](docs/RELEASE-CHECK.md#repeat-the-checks) and [hardware checks](docs/DEVICES.md) for the remaining commands and prerequisites.

</details>

[Full v2.0.0 release notes](https://github.com/QSOLKCB/3DLab/releases/tag/v2.0.0) · [Qualification methods and results](docs/QUALIFICATION.md) · [Source revisions and attribution](docs/SOURCES.md) · [Apache 2.0](LICENSE) · [Credits](NOTICE) · [2D Lab](https://github.com/QSOLKCB/2DLab)
