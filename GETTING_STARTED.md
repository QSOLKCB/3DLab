# Getting started with 3D Lab

[Open 3D Lab](https://qsolkcb.github.io/3DLab/) in a recent desktop browser. You can play without installing anything or creating an account. For a first visit, drive Copper Run, change one setting and save your project.

## First drive

1. Open [Copper Run](https://qsolkcb.github.io/3DLab/#road). Press **Play** or **Enter**.
2. Hold **W** to accelerate, steer with **A** and **D**, and use **S** to brake. Aim for the ten gates. Hold **Space** through a turn to drift.
3. Press **Esc** to pause. **Step** advances one simulation tick, or 1/120 of a second. Press **C** to change camera.
4. In **Inspector → Handling**, change **Tyre grip** and drive again. Your steering will vary between attempts. For a controlled comparison, use the same recorded inputs below.

## Run a repeatable experiment

| Experiment | First action | What to look for |
| --- | --- | --- |
| [Test track](https://qsolkcb.github.io/3DLab/?track=1) | Choose the Jackal reference and compare 100% and 140% lateral grip. | Check Rampart at gate 3. Compare missed gates, speed and tyre saturation. An unreached gate is counted separately. |
| [Terrain](https://qsolkcb.github.io/3DLab/#terrain) | Keep the initial seed and run the shortest survey. | Look for border mismatches in Flight reports. When comparing draw calls, keep the renderer, viewport and camera fixed. |
| [Lighting](https://qsolkcb.github.io/3DLab/?lighting=1) | Keep the chase camera and switch from 1024 to 512. | Drag the divider across the gantry. Choose **Difference** to see which shadow edges changed. |

For **The Physics Engine**, open **Test track** in Copper Run. Choose **Jackal reference**, **140%** and Rampart gate **3**. Change to **Rampart reference** and compare the distance from centre. Expand **Compare all 27 reference laps** to see the effect of steering timing on a single chassis. [Results and replay guide](docs/PHYSICS.md)

For **The Living Terrain**, open the local build at `#terrain`. Pause with Esc, switch **Landscape** from **3DL-003 reference** to **Living · high**, and compare the same shoreline. Choose **Living · low** to shorten the forest draw distance. Open **Live measurements** to see the window cost and tile counts. Start with 1 km before the longer 100 km survey.

To try [The Native Accelerator](docs/ACCELERATOR.md), choose **Height grid → Rust · Wasm**. The flight pauses at the current position. Look for **Rust · 49 grids** and run the same 1 km survey. The JSON report records the grid counts. A fresh view starts with JavaScript. If Wasm is blocked, the inspector reports the fallback and you can keep flying.

In **Lighting**, open the camera list and choose **Chase pan**. Press **Play pan**, then drag the frame slider. Compare **Original** and **Snap** at the same frame. **Worst transition** jumps to the second frame of the strongest change for that setting. The three crop panels show the fixed points before, after and their absolute difference. [Reading the scores](docs/SHADOW-PAN.md).

The experiments export their own measurements. Save a project separately to keep the scene settings, edited level and applied sounds.

## Take a project offline

1. Download [3DLab.html](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab.html) from the v2.0.0 release.
2. Download the [six-model example](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/Portable.zip). Leave the ZIP intact.
3. Open the saved HTML, then choose **Export → Open project…** and select the ZIP. You can also drop the ZIP onto the viewport. The studio should open with six entries and the third model, **morph**, selected.
4. Switch **File** to another model or edit a pose. Choose **Export → Portable project…**, tick the models to keep and select **Download ZIP**.
5. Close the tab. With networking disabled, open the saved HTML again and load your new ZIP. Check the selected model, pose and settings.

![The portable project picker shows dimensions and byte sizes for the selected models](docs/portable.png)

| What you want to keep | Choose |
| --- | --- |
| Settings, level and sounds without models | Save project JSON |
| A project including embedded models and their poses | Portable project ZIP |
| The original rig, animations and materials | Original GLB |
| One frozen pose for a static viewer | Current pose GLB |

For a [software shadow comparison](docs/SOFTWARE-RENDERER.md), choose **Iris · Cutout** in Model studio and scrub to 0.75 s. Select **Software** in Rendering. Leave **Shadows** on, then toggle **Cutout shadows** to compare the light reaching the plate. Use **Auto** to return to WebGL when available.

To try **The Animation Engine**, choose **Model studio → Example → Lift · Rig + morph**. In **Motion**, select **Reach**, set **Blend with** to **Fold**, scrub to 1.00 s and set **Mix** to 50%. The gripper weight reads 63% (0.625 in **Pose JSON**). [Try a wrist adjustment or export a shorter clip](docs/ANIMATION.md#try-a-blend).

To try **Material Foundry**, select **Kite** in Model studio and expand **Material Foundry**. Choose Pearl, then change Texture from Source to Hammered. Compare with **Show original**. Clear that switch and save **Export → Model GLB** before leaving the studio. For imported models, save **Current pose GLB**. [Finish controls and export limits](docs/MATERIALS.md)

To import your own model, open [Model studio](https://qsolkcb.github.io/3DLab/#studio) and choose **Open GLB**. Embed the textures in the file. A project holds up to eight GLBs, 32 MiB per file and 64 MiB combined. See the [model limits](README.md#3dl-001b--model-exchange) for supported formats.

## Build or inspect a level

In **Cloudbreak → Terrain**, choose **Living · high**, open **Terrain region GLB** and download the default nine tiles. Drop the file into Model studio or import it in Blender as glTF. For animation, choose **Lift · Meshopt** in Model studio and use **Export → Uncompressed GLB**. Drop the result into the running Godot viewer and press **C** to switch clips. [Interchange guide](docs/INTERCHANGE.md)

Try the [World Editor](docs/WORLD-EDITOR.md) in **Level editor**. Turn on **Route**, choose Pine and replace a wall beside the starting lane. Use **Find placement** to select the tree and **Move** to put it on empty floor. Check **Collision** before playing. Use **Save project JSON** or **Portable project** to keep your scenery.

For a first [scripting experiment](docs/SCRIPTING.md), start with the unchanged Signal Rush map. Choose **Export → Godot game kit… → The Scripting Floor → Run triggers**. Click **Tick 215**. The runner visits checkpoint 2 on the way to the flag. Scrub back through the return leg to see why this checkpoint fires only once. Choose **Save run JSON** to keep it, then **Check run…** to verify it.

Open the [level editor](https://qsolkcb.github.io/3DLab/#editor). Paint a wall and check that both relays, the flag and the return route remain reachable. Choose **Godot game kit…** to export a playable project. Extract the ZIP, open `Signal-Rush/project.godot` in Godot 4.5 or later, press **F5** and then **Enter**. Press **T** to compare the exported browser replay with Godot. The [separate GLB viewer](README.md#blender-and-godot) is for model previews.

## Optional local tools

From a source checkout, serve the site on your own machine. Open [the local lab](http://127.0.0.1:8000/) and stop the server with **Ctrl+C**.

```sh
uv run --offline --no-project python -m http.server 8000 --directory site --bind 127.0.0.1
```

Use `python3` in place of `uv run --offline --no-project python` if you already have Python. To build the offline edition, run `python3 tools/standalone.py` and open `build/3DLab.html`. Opening the source `site/index.html` directly can block JavaScript module imports.

### Run the Agent Workbench

From the repository root, run `bun examples/workbench.js site/agents/Workbench.json site/agents/Project.json`. Look for four successful jobs and zero failures. The final inspection should show 34 steps and no isolated cells. Substitute a saved project JSON for the last path to inspect your own map. The [workbench guide](docs/AGENT-API.md#agent-workbench) also covers the standalone Rust commands.

### Check your first model in Rust

On Linux x86-64, download [lab3d-linux-x86_64.tar.gz](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/lab3d-linux-x86_64.tar.gz) and [SHA256SUMS](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/SHA256SUMS) into a fresh directory. Run `sha256sum --check --ignore-missing SHA256SUMS` there and confirm that the archive reports `OK`. Then extract it and check the files inside.

```sh
tar -xzf lab3d-linux-x86_64.tar.gz
cd lab3d
sha256sum -c SHA256SUMS
./lab3d validate Surface.glb
./lab3d validate Portable.zip | cmp - portable-check.json
```

The test chart has one 2 × 2 PNG and world dimensions of 3 × 2 × 0 metres. A silent `cmp` means your portable report matches the reference. To build the CLI from source, follow the [Rust instructions](cli/README.md). To automate experiments, see the [local API and SDK](docs/AGENT-API.md).

### Check an offline build

After building the standalone HTML and Linux agent kit, run `uv run --no-project python tools/qualify.py` from the checkout. Read `build/qualification.json` for the revision, file sizes and SHA-256 digests. See the [qualification guide](docs/QUALIFICATION.md) for the required inputs, browser tests and physical device gaps.

## If something looks wrong

- **The browser falls back to software rendering.** Lower the render scale or turn off software textures. The lab can continue without WebGL 2.
- **There is no sound.** Start playback with a click, check the browser tab and output device, then run the [stereo check](docs/DEVICES.md).
- **Your ZIP fails validation.** Use the original exported ZIP. Repacking it can change the entry layout or compression. Check standalone GLBs individually with `lab3d validate`.
- **A model is missing after reopening.** Project JSON contains settings only. Check which files were selected in the portable project dialog.

[All controls and experiments](README.md) · [Known limits and next checks](ROADMAP.md)
