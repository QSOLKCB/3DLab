# 3D Lab roadmap

## v2.0.0 — THE REFINERY

**Released 29 December 2026** · [Release notes](https://github.com/QSOLKCB/3DLab/releases/tag/v2.0.0) · [Downloads and checksums](README.md#release-downloads) · [Tagged build](https://github.com/QSOLKCB/3DLab/actions/runs/52478475999) · [Remaining work](#remaining-work-and-verification)

All twelve Refinery missions shipped in [`b4d3610`](https://github.com/QSOLKCB/3DLab/commit/b4d36108ecdd020bf985d882b47abc6d28d0f73d). The four games from [v1.0.0 · The Proving Ground](https://github.com/QSOLKCB/3DLab/releases/tag/v1.0.0) remain playable. Existing project JSON, portable ZIPs and replay inputs still work. The agent interfaces retain `3dlab.agent/1`.

Can a terrain seam flash even when neighbouring vertices match? On the [100 km flight](docs/REFINERY.md#100-km-result), all 207,350 pairs matched and 49 tiles stayed resident. The [staged crossings](docs/REFINERY.md#follow-a-crossing) passed. On the [RTX 5060 Ti](docs/INTERCHANGE.md#desktop-gpu-qualification), the first frame sometimes varied even at an identical pose. A continuous bank across a tile corner is the next test.

### 3DL-R001 · The Living Terrain · implemented, qualification partial

[Engineering report and captures](docs/REFINERY.md) · Reference and Living share the 49-tile simulation window. Living adds blended terrain materials, anchored forests, distance-dependent canopy detail and conservative culling. A separate 100 km route runs in the browser and all three agent interfaces. Keep the original 20 km evidence below as the control.

Open checks include moving-camera comparisons on integrated GPUs, phones, low-power CPUs and other browsers. The new corner, high, reverse and return tests use staged poses. Continuous manoeuvres, ground mesh decimation, asynchronous generation, GPU memory and timer queries, and physical input latency remain open. Blender 5.0.1 generated a different manifest from the recorded 4.3.2 export. Check the exporter differences before changing the reference asset.

### 3DL-R002 · Light and Shadow · moving camera study implemented

[Pan results, worst crops and raw captures](docs/SHADOW-PAN.md) cover nine lateral positions for each of the three cameras at tick 480. Three 512² maps use a free grid, snapped grid, blended splits or both changes. The middle Original frame reproduced the stationary directional mask in each view. Snapping reduced mean drift in all three. Blending spread the transition over more points and increased mean drift in the snapped kerb view.

Keep the stationary [3DL-004 controls](docs/LIGHTING.md). These pans isolate directional maps. Moving contacts and ambient occlusion, material and atmosphere comparisons, rotation, animated casters, live WebGL cascades and physical GPU timings remain open.

### 3DL-R003 · The Physics Engine · reference sweeps and numerical checks implemented

[27 measured laps and matched gate captures](docs/PHYSICS.md) separate steering timing from chassis and lateral grip. Each stock chassis cleared all gates on its own recording. The Jackal control still reproduces Rampart’s 2.6 cm miss. Braking, barrier response, swept collisions, rigid rotation and straight assisted flight have independent checks. A sprung mass probe measures integration error in isolation.

Wheel suspension, tyre load transfer, multi-body contacts, aerodynamic flight, physical telemetry and device validation remain open. Live handling and replay formats are unchanged.

### 3DL-R004 · The Material Foundry · studio authoring implemented

[Material controls, GLB tests and captures](docs/MATERIALS.md) cover per-surface tint, metallic and roughness factors, three seeded finishes, tangent normals, filtering and optional WebGL studio reflections. Original imports stay intact. Use Model GLB or Current pose GLB to keep the visible finish.

Session edits reset on view reload. Editable project recipes, animated material export, automatic UV generation, full software material lighting and integrated GPU and mobile measurements remain open.

### 3DL-R005 · The Animation Engine · studio playback and clip export implemented

[The Lift study](docs/ANIMATION.md) combines a four-joint arm with a morphing gripper. Blend two clips by phase, step through poses, pin a joint, preview two-bone reach and export a trimmed, retimed animation. Portable projects restore the blend. The Blender and Meshopt copies produced identical pose samples on both renderers.

Mesh attachments beyond the joint marker, keying reach adjustments, exact STEP and cubic interpolation in edits, animated material edits and independent native timeline evaluation remain open. Godot rejected direct Meshopt playback. Integrated graphics and mobile checks remain outstanding.

### 3DL-R006 · The World Editor · Signal Rush grid editing implemented

[Signal Grove and the engineering report](docs/WORLD-EDITOR.md) cover connected terrain finishes, solid cargo and trees, beacon lighting, grouped placement selection, grid snapping, undo and redo, route and collision views, portable projects and native validation. Both renderers produced identical portable projects and game kits. Godot verified the compiled layout through capture at tick 5,790.

The editor works on flat Signal Rush tiles. Cloudbreak height editing, free transforms, nested scene hierarchy, imported prop placement, independent collision shapes, dynamic lamps, exact native material matching and mobile testing remain open.

### 3DL-R007 · The Software Renderer · cutouts, clipping and filtering implemented

[The Iris study](docs/SOFTWARE-RENDERER.md) compares software and WebGL cutout shadows, masked colour, active draw ranges, near and far clipping and optional mip filtering. The original five fixed views matched the baseline on each backend. Iris retained the sampled pose through forced context loss offline. The colour pass now reuses one projection buffer.

Two timing pairs varied too much to establish a general speedup. Vertex alpha, separate alpha maps, translucent shadows, material lighting, smoother mip transitions, sustained low-power performance and integrated graphics and phone checks remain open.

### 3DL-R008 · The Interchange · local exchange implemented

[Exchange report, GPU evidence and reproduction](docs/INTERCHANGE.md) cover welded Cloudbreak regions, Meshopt expansion, Blender import and return, Godot collision meshes, animation and Signal Rush scenery, Level-Edit compatibility and portable archives. Chromium ran on a verified RTX 5060 Ti across all four games and Model studio, including the 100 km survey.

First-frame pixel variation on this adapter remains under investigation. Direct compressed playback in Godot, arbitrary animated material edits, exact native lighting, terrain editing, integrated graphics and physical mobile checks remain open.

### 3DL-R009 · The Scripting Floor · bounded route observers implemented

[Trigger editor, comparison captures and verification](docs/SCRIPTING.md) cover zones, once-only checkpoints, objective events, fixed order, cancellation and replay limits. The browser records Signal Rush at 120 Hz. Native Lua, Wasmoon under Bun and an offline worker matched the edited log. Godot independently reproduced movement and triggers across 1,022 scripted traces alongside 1,022 original runs.

Rules observe generated routes. Live gameplay actions, editable Lua source, sustained low-power worker timing, per-tick Cloudbreak triggers and physical mobile checks remain open.

### 3DL-R010 · The Native Accelerator · optional terrain kernel implemented

[Compiler comparisons, parity checks and offline measurements](docs/ACCELERATOR.md) cover native Rust and C++, three Wasm builds and JavaScript. Cloudbreak can use the CLI’s Rust height kernel while keeping JavaScript as the default and fallback. The 100 km Rust flight matched 207,350 border pairs on the RTX 5060 Ti.

The test machine exposed a discrete GPU and a Vulkan CPU renderer. Integrated graphics remain untested. Repeat on physical integrated graphics with matching PCI, Vulkan and Chromium evidence. Low-power, mobile, other browsers and sustained frame pacing remain open.

### 3DL-R011 · The Agent Workbench · headless inspection and batch reports implemented

[API, SDK and CLI](docs/AGENT-API.md#agent-workbench) inspect saved project settings, placement counts and map reachability. Bounded JSON plans combine validation and all three experiments with ordered results. The interfaces agreed on 1,000 seeded project inspections and a mixed report reproduced in offline Chromium. The Linux kit includes a plan and reference reports.

Inspection covers saved project data. Rendered scene inspection, binary batches and live session control remain outside this contract. Individual ZIP and GLB checks remain available.

### 3DL-R012 · The Final Qualification · automated checks implemented, physical coverage partial

All four games cleared their scripted challenges. The [desktop tests](docs/QUALIFICATION.md) matched all 20 pairs of browser and offline frames within each browser and renderer. Ten exports preserved the six-model portable ZIP byte for byte. The [tagged build](https://github.com/QSOLKCB/3DLab/actions/runs/52478475999) passed 103 Bun tests and 11 Rust tests.

The published [qualification report](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/qualification.json) records a clean checkout and the sizes and hashes of the offline HTML, portable example, Blender source, two Godot projects and Linux CLI archive. All six match the tagged build. [SHA256SUMS](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/SHA256SUMS) also covers the report. The Linux kit has its own 105 checksums. Use the published hashes to verify downloads. Builds on different hosts can produce different executables.

## After v2.0.0

### Next experiments

| Study | Control to keep | Next comparison |
| --- | --- | --- |
| [Terrain](docs/REFINERY.md) | Keep the [20 km stations](docs/terrain.csv), [pixel tests](tests/terrain_seams.py) and the 100 km route. | Record a continuous low bank and a return over an evicted tile. Compare first and warmed frames at the same pose with shadows on and off. Save the worst crossing, resident tiles and frame times. |
| [Lighting](docs/SHADOW-PAN.md) | Repeat the three tick 480 pans with the same 512² maps. | Add camera rotation and moving casters separately. Compare drift and edge loss against the [stationary reference](docs/LIGHTING.md) and measure frame time on hardware. |
| [Software rendering](docs/SOFTWARE-RENDERER.md) | Preserve the Iris cutouts and [five fixed views](docs/RENDERING.md). | Check filtered shadows on a low-power CPU and compare the same pose before and after WebGL context loss. |
| [Handling](docs/PHYSICS.md) | Retain all 27 laps, including Rampart’s 2.6 cm miss at gate 3 on the Jackal trace. | Record combined braking and cornering with real controls. Compare tyre saturation, crossing speeds and gate misses at fixed grip. |

For terrain comparisons, record the seed, tick, camera and resident tile IDs. Use a deliberately displaced edge to check that the test finds the right seam. Compare median and 95th-percentile frame times and peak memory on the same device at the same resolution. Report WebGL draw calls and software mesh submissions separately.

Physical device coverage and human playtesting remain open. The [verification backlog](#remaining-work-and-verification) describes each platform and the measurements still needed.

### Animated asset verification · [Lift evidence](docs/ANIMATION.md)

- [x] Build a small skinned mesh with a morph and two keyed poses in Blender. Start uncompressed, then change only compression. Compare joint transforms, world bounds, sampled materials and the baked static pose at the same times.
- [x] Save and reopen the portable project in a clean offline session. Check the original bytes, pose and materials. A broken final model or linked image must leave the open library usable and make no external request.
- [x] Compare browser, [API and SDK](docs/AGENT-API.md) and [Rust CLI](cli/README.md) on their shared fields. Add a sampled-pose fixture before claiming playback parity. In the Godot viewer, record embedded playback and baked-pose support separately.
- [x] Rerun [Signal Rush](docs/GAME-KIT.md) after changes to shared transforms or collision. Keep the deliberate one-tick mismatch as a check on the comparison itself.

### Evidence for future releases

Keep a short reproduction with every improvement. Record source revision, build hashes, device and renderer, raw timings and any remaining visual defects. Use the [release checks](docs/RELEASE-CHECK.md) for the offline HTML, portable example, Blender source, Godot archives and CLI. Keep [physical device checks](docs/DEVICES.md) open until the hardware is recorded.

## 3DL-001 · The Proving Ground

Four playable scenes, a route-checked level editor, a model studio, local sound synthesis, static GLB exchange, a Blender source model and a Godot preview project.

## 3DL-001A · Studio exchange · implemented

- The local sound editor previews and applies six game effects. It exports stereo WAVs and Demolab recipe JSON.
- The Inspector exposes live mass, grip, power, thrust, jump impulse, lighting and render scale. Three.js uses WebGL 2 when available. The software renderer handles startup without WebGL and context loss during a session.
- Model studio opens self-contained static GLBs, reports dimensions and exports at source scale. Scene GLBs, viewport PNGs, Level-Edit JSON and project JSON are available from Export.
- The Blender generator saves an editable Kite and a joined game model. Both browser editions include the Blender source and a self-contained Godot viewer ZIP.

## 3DL-001B · Model exchange · implemented

- [Eight examples](README.md#3dl-001b--model-exchange) cover two animation clips, a weighted two-joint skin, a morph target, cutout shadows, Draco and Meshopt. The lab runs them through the local GLB importer.
- Play, pause, select a clip, scrub time, change speed or set a morph weight. WebGL 2 and the software renderer both show the deformation.
- Export the unchanged original or bake an uncompressed static pose. The Godot viewer plays embedded clips in uncompressed models and accepts baked poses from compressed examples.
- [Browser checks](tests/models.py) monitor requests with networking disabled, verify the five originals byte for byte and re-import each pose. [Bun tests](tests/exchange.test.js) cover invalid rigs, tracks, shapes, compressed ranges and external references.

## 3DL-001C · Portable projects · implemented

- **Export → Portable project** bundles the workspace, map, scene settings and six applied sounds with zero to eight selected GLBs. Plain project JSON still works. [Instructions and limits](README.md#3dl-001c--portable-projects).
- The [offline test](tests/portable.py) closes the source browser, stops its server and opens only the standalone HTML and ZIP in a fresh Chromium process with networking disabled. Six models matched on WebGL 2 (SwiftShader) and the software renderer, with identical source bytes, dimensions, materials, embedded image data and baked geometry. The second ZIP was byte-identical. No external requests were observed.
- [Archive tests](tests/portable.test.js) check limits, paths, checksums, unsupported layouts and linked resources. A malformed pose on the final model leaves the open library intact.

## 3DL-001D · Software rendering · implemented

- Captured five fixed views and measured frame times on the previous renderer before implementing software textures and directional shadows. The [interactive comparison](https://qsolkcb.github.io/3DLab/references.html) includes both CPU revisions, WebGL 2 reference frames, median and 95th-percentile timings and downloadable raw samples.
- Software mode samples local base-colour maps, clips perspective-correct UVs and projects moving casters into a filtered shadow map. Rendering has independent texture and shadow switches. Live measurements shows CPU render time and buffer size.
- [Results and test protocol](docs/RENDERING.md) cover the texture targets, two shadow positions and five timed scenes. [Bun checks](tests/rendering.test.js) include 1,000 generated scanline cases. The offline project test verifies an embedded texture with the software renderer.

## 3DL-001E · Device coverage · hardware verification open

- The [Device checks](https://qsolkcb.github.io/3DLab/?devices=1) panel works online and offline through **Export → Device checks**. Each local report separates observations from operator confirmations.
- [Recorded checks](docs/DEVICES.md) cover five distinct frames in Chromium, touch emulation across all four games in both renderers, stereo channel separation on a WebKitGTK virtual output and a windowed Thunar → Godot drop sequence on Linux X11.

## 3DL-002 · Test track · implemented

- [Test track](https://qsolkcb.github.io/3DLab/?track=1) replays a single 120 Hz input trace on the Jackal, Mako and Rampart. Select lateral grip, compare against each car’s baseline and follow individual gate crossings.
- [Nine measured laps](docs/TEST-TRACK.md) compare speed, tyre saturation and missed gates. Record your own inputs, reopen the local JSON or export per-tick CSV online and offline.

## 3DL-003 · Terrain · implemented

- [Free flight and surveys](https://qsolkcb.github.io/3DLab/#terrain) stream 49 tiles around the aircraft, check both axes of each new join and record draw calls and triangles at 40 m stations.
- [Six 20 km flights](docs/TERRAIN.md) tested three seeds across WebGL 2 and software rendering. Fourteen pixel comparisons exercise the corrected horizon at tile changes.
- [Local tooling probes](docs/TERRAIN-TOOLS.md) compare events in Bun, browser Lua and Godot, and check 1,000 heights in native and WebAssembly builds.

## 3DL-004 · Lighting · implemented

- [Lighting](https://qsolkcb.github.io/3DLab/?lighting=1) freezes Copper Run at tick 480. Three camera presets compare 1024², 512², 256² and 128² cascades, baked ground occlusion and screen-space contact shadows against a fixed reference.
- [Measured results](docs/LIGHTING.md) cover the split view, masks, difference image, exportable PNGs and JSON. The 512² maps retained over 90% of reference edges within one pixel in all three views.

## 3DL-005 · Game kit · implemented for Signal Rush

- [Export a playable level](https://qsolkcb.github.io/3DLab/#editor) or download the [default Godot project](https://github.com/QSOLKCB/3DLab/releases/download/v2.0.0/3DLab-Game-Kit.zip). The native game builds the arena from compiled Level-Edit tiles and accepts local map drops. The existing GLB viewer stays separate.
- Both engines run the same input sequence at 120 Hz. [Parity checks](docs/GAME-KIT.md) compare route selection, movement, blocked axes, jumps, relay activation, gate openings and crossings, flag pickup, return and capture. Automated runs leave local records unchanged.
- The native suite exercises the extracted ZIP with 2,044 traces, 15 invalid maps and deliberate relay and checkpoint mismatches. Chromium exported matching custom ZIPs online and offline. A windowed Godot 4.8 session completed both the automatic replay and a separate keyboard-controlled capture.

## 3DL-006 · API, SDK and Rust CLI for AI agents · implemented for 3DL-002 through 3DL-004

- The [local JSON API and JavaScript SDK](docs/AGENT-API.md) expose discovery, validation, fixed-tick replays and grip sweeps with versioned schemas and TypeScript declarations. The [native Rust CLI](cli/README.md) supports files, stdin, structured errors and exclusive CSV export.
- The same [Copper Run JSON](site/agents/Copper-Run.json) matched all nine [3DL-002 results](docs/test-track.csv) through the three interfaces with networking blocked. The native CSV matched byte for byte. Another 1,000 traces agreed across the two engines at the published precision.
- [Terrain](site/agents/Terrain.json) replays 1, 5 and 20 km flights. The fixed-camera cost model matched both renderers at all 501 [stations](docs/terrain.csv) per reference seed. Each 20 km flight compared 43,050 vertex pairs.
- [Lighting](site/agents/Lighting.json) rebuilds the cascades, ground bake and contact rays for chase, overhead and kerb. The five budget rows and four isolated passes per view matched [3DL-004](docs/lighting.json).
- Native [project validation](cli/src/project.rs) checks the six configurations, sound recipes, Level-Edit maps and plans, including reachability and survey constraints. The parity suite runs across all three interfaces with networking blocked.
- [Native portable validation](docs/AGENT-API.md#portable-zip-and-glb-validation) verifies stored ZIPs, embedded GLBs, standalone GLBs and poses without extracting files. Rust, the API, SDK and offline Chromium agreed on 28 accepted and 105 rejected fixtures. All rejected 1,000 single-bit ZIP changes.
- [Decoded textures, world bounds and material probes](docs/AGENT-API.md#texture-bounds-and-material-reports) cover the imported pose and fixed UV sample. Chromium independently checked decoded image channels, Three.js material settings and precise scene bounds.

### Release regression checks

The [release checks](docs/RELEASE-CHECK.md) include malformed assets, fresh scene exports, interruption during a multi-file import and a Blender rebuild outside the checkout. The core checks run in CI. The browser, modelling and device checks have separate reproduction steps.

## Remaining work and verification

| Area | Current boundary | Next check |
| --- | --- | --- |
| Human playtesting | [33 scripted profiles](docs/QUALIFICATION.md#balance-and-replay) cover the four games at four display rates. | Play all four games with real controls. Record missed inputs, objective clarity and difficulty alongside the scripted results. |
| Blender reproducibility | The rebuilt Kite has the same oriented triangles and materials. Triangle order varied in four index views. | Check deterministic ordering across Blender runs before claiming byte-identical regeneration. |
| Model exchange | One embedded scene per GLB up to 32 MiB and 750,000 triangles. The browser decodes Draco and Meshopt. Pose export is static. | Investigate tangent morphs, eight-weight skinning and direct compressed playback in Godot. Keep linked resources disabled. |
| Portable projects | Original 3D Lab ZIPs up to eight GLBs, 64 MiB of models and 1,500,000 triangles combined. | [Desktop software transfers](docs/QUALIFICATION.md) passed across Chromium, Firefox and Playwright WebKit. Repeat on Safari. Measure peak memory when replacing a full library on mobile. |
| Software rendering | Live gameplay uses base colour, face lighting and one directional map. Base-colour cutouts cast masked shadows. Mip filtering is optional. | Test vertex alpha, trilinear filtering, normal and material maps, and shadow stability during camera motion. Profile distant scenery and frame pacing on low-power hardware. |
| Physical GPUs | [RTX 5060 Ti verified](docs/DEVICES.md) with five distinct Chromium WebGL 2 previews and matching PCI and graphics process evidence. | Repeat on integrated GPUs and other drivers. |
| Mobile touch | Chromium emulation passed driving, flight, movement, aim, firing and interruption checks. | Repeat on Android Chrome and iOS Safari. Check two fingers, rotation, release and background/resume on physical screens. |
| Hardware audio | Web Audio signals and a PulseAudio virtual monitor measured. | Listen on speakers and stereo headphones. Check channel order, game sound, mute and recovery after backgrounding. |
| Desktop drops | Thunar → packaged Godot 4.8 passed on a virtual X11 desktop. | Repeat with a physical mouse on native Wayland, Windows Explorer and macOS Finder, including rejection and recovery. |
| Test track | Three frozen steering traces replay across all three chassis. Personal traces retain up to 90 seconds of input and use the starting setup. | Compare combined braking and cornering with independently measured inputs. Qualify suspension before coupling it to live tyre loads. |
| Terrain | Matched 207,350 vertex pairs in 100 km on the RTX. Seven warmed crossings matched exactly. | Study first-frame variation, continuous banking and live changes between detail levels. |
| Lighting | Fixed software stills plus directional-only lateral sweeps with optional snapping and split blending. | Repeat with rotation, moving casters, contacts and a static ground bake. Measure frame time and memory for live WebGL 2 cascades on physical GPUs, including the bake and contact costs. |
| Scripting | [Signal Rush observers](docs/SCRIPTING.md) match Lua and Godot on the example route. The separate Cloudbreak probe samples stations. | Test sustained workloads, live input traces and per-tick flight events. Review isolation before considering user code. |
| Compilers | The Porffor → FTLC probe matched 1,000 heights. Its Wasm passed on Chromium 158. Chromium 133 required an [experimental exception-handling flag](docs/TERRAIN-TOOLS.md). | [R010](docs/ACCELERATOR.md) compared tile batches, startup, memory and frame times and exercised JS fallback. Repeat on other CPUs before changing defaults. |
| Godot gameplay | Signal Rush on desktop with keyboard and mouse. Native rendering uses its own materials and HUD. The kit imports compiled maps. | Test gamepad and touch, game audio and the native build on more platforms. Extend parity to the driving, flight and target-range rules separately. |
| Agent tools | Offline replays on Linux x86-64. Terrain uses the reference aspect ratio, lighting uses three fixed prepasses and project validation covers JSON, original portable ZIPs and GLBs. | Repeat the comparisons on ARM64. Compare additional viewport sizes and lighting poses against fresh browser captures. Compare sampled playback poses, additional colour profiles and the final shaded output on hardware. |
