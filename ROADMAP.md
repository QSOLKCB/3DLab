# 3D Lab roadmap

## 3DL-001 · The Proving Ground

Four playable scenes, a route-checked level editor, a model studio, local sound synthesis, static GLB exchange, a Blender source model and a Godot preview project.

## 3DL-001A · Studio exchange · implemented

- The local sound editor previews and applies six game effects. It exports stereo WAVs and Demolab recipe JSON.
- The Inspector exposes live mass, grip, power, thrust, jump impulse, lighting and render scale. Three.js uses WebGL 2 when available. The software renderer handles startup without WebGL and context loss during a session.
- Model studio opens self-contained static GLBs, reports dimensions and exports at source scale. Scene GLBs, viewport PNGs, Level-Edit JSON and project JSON are available from Export.
- The Blender generator saves an editable Kite and a joined game model. Both browser editions include the Blender source and a self-contained Godot viewer ZIP.

## 3DL-001B · Model exchange · implemented

- [Five examples](README.md#3dl-001b--model-exchange) cover two animation clips, a weighted two-joint skin, a morph target, Draco and Meshopt. The lab runs them through the local GLB importer.
- Play, pause, select a clip, scrub time, change speed or set a morph weight. WebGL 2 and the software renderer both show the deformation.
- Export the unchanged original or bake an uncompressed static pose. The Godot viewer plays embedded clips in uncompressed models and accepts baked poses from both compressed examples.
- [Browser checks](tests/models.py) monitor requests with networking disabled, verify the five originals byte for byte and re-import each pose. [Bun tests](tests/exchange.test.js) cover invalid rigs, tracks, shapes, compressed ranges and external references.

### Remaining work and verification

| Area | Current boundary | Next check |
| --- | --- | --- |
| Model exchange | One embedded GLB scene up to 32 MiB and 750,000 triangles. The browser decodes Draco and Meshopt. Pose export is static. | Add combined compressed rig and morph fixtures, tangent morphs and eight-weight skinning. Test exporting edited animation clips and direct compressed playback in Godot. Keep linked resources disabled. |
| Portable projects | JSON saves settings, applied effects and a validated map. Imported GLBs stay separate. | Package optional GLBs with a project and verify that a clean offline session opens with identical dimensions and materials. |
| Software rendering | Flat shading and vertex colours, with reduced play resolution. Texture sampling and dynamic shadows require WebGL. | Compare textured reference frames and measure frame times before adding software textures and shadows. |
| Device coverage | Chromium browser tests use SwiftShader or Canvas 2D. Godot model imports run headlessly. | Check physical GPUs, mobile touch controls, audible output on hardware and interactive Godot drag-and-drop on desktop. |
| Godot gameplay | The project previews geometry with its own camera and lights. | Use 3DL-005 to test game rules, collision and objective parity. |

## Proposed experiments

| Mission | Question | Evidence to collect |
| --- | --- | --- |
| 3DL-002 · Test track | How does lateral grip change a lap? | Replay one input trace on each chassis and compare speed, tyre saturation and missed gates. |
| 3DL-003 · Terrain | How far can a player fly without seeing a seam? | Compare adjacent tile borders by seed and measure draw calls across a flight. |
| 3DL-004 · Lighting | How much shadow detail survives a smaller render budget? | Capture the same camera and simulation tick with cascades, baked occlusion and contact shadows. |
| 3DL-005 · Game kit | Can an exported level run with the same rules in Godot? | Replay Level-Edit routes in the browser and a native Godot game, comparing gate and objective events. |
