# 3DL-R005 · The Animation Engine

**Lift** puts a joint chain and a closing gripper on the same animated model. The two copies differ only in buffer encoding. Both produced identical sampled poses and byte-identical static GLBs at all five test points.

[Blender GLB](../site/media/lift.glb) · [Meshopt GLB](../site/media/lift-packed.glb) · [Sampled poses](animation/samples.json) · [Software frame](animation/software.png)

![Studio showing Lift at one second, a half blend and a pinned wrist](animation/lift.png)

For Meshopt originals, [Uncompressed GLB](INTERCHANGE.md) now preserves the source clips for Blender and Godot. Use the edited clip or current pose controls for session changes.

## Try a blend

1. Open **Model studio → Example → Lift · Rig + morph**. Press **C** once for the front view. In **Motion** choose **Reach** and set **Blend with** to **Fold**.
2. Scrub to 1.00 s and move **Mix** from 0% to 100%. Each clip has its own keys. The primary clip sets the clock. At time t and duration D, the second clip samples the same fraction t/D of its own duration. Three.js mixes rotations as quaternions. **−1 tick** and **+1 tick** move by 1/120 s of clip time, clamped at the ends.
3. Set **Mix** to 50%. The Close target combines 1 and 0.25 to give 0.625. The slider rounds to 63%. **Pose JSON** preserves the computed value. A manual weight change drives all four primitives of the same glTF mesh target.
4. Choose **Pin joint → Wrist**. The green marker follows the joint. Expand **Two-bone reach** and set X to 10%. This moves the wrist by 0.285 m along X. Try 100% to see the reach limit. **Reset reach** returns to the sampled pose.

| Reach | Equal mix | Fold |
| --- | --- | --- |
| ![Reach](animation/mix-0.png) | ![Half blend](animation/mix-50.png) | ![Fold](animation/mix-100.png) |

### What each export keeps

| Control | Saved data |
| --- | --- |
| Original GLB | The imported bytes, original clips and compression. |
| Current pose GLB | Static, uncompressed mesh at source scale including current reach, morph and material edits. The stand and marker are excluded. |
| Motion → Export edited clip → Edited GLB | One sampled animation with the chosen cuts, speed and blend. Keeps source rig, geometry, materials and compression. Manual pose overrides are excluded. |
| Portable project | Original models, primary clip, current time, speed, morph weights and optional secondary clip and mix. Cut marks, marker, temporary reach and material edits stay in the current view. |
| Pose JSON | Current joint transforms, morph weights and deformed bounds for inspection. |

For the tested edit, set speed to **0.5×**, scrub to **0.50 s** and press **Set start**. Scrub to **1.50 s** and press **Set end**. Choose **Edited GLB**. The resulting two seconds have 61 equally spaced keys including both endpoints. Reopen the file or add it to a portable project to keep this clip. The cut marks affect export only.

The [exporter](../site/src/clip-export.js) samples an independent clone so it can leave the displayed pose unchanged. It writes the union of animated node properties with LINEAR interpolation and a maximum spacing of 1/30 s. The source binary payload is retained, including unused source key buffers. This keeps embedded images and compressed geometry intact but repeated edits can increase file size. The export is bounded to 60 s, 200,000 channel samples, one million output values and the existing GLB import limits. STEP transitions and cubic curves may change between keys. Use Original GLB when exact source interpolation is required.

### Reach and pose measurements

The [two-link solver](../site/src/reach.js) works on a pinned bone with two bone ancestors. For link lengths a and b it clamps the target distance d between the difference and sum of the lengths, with a small positive floor. The elbow lies (a² − b² + d²)/(2d) along the target axis. The remaining perpendicular component follows the old elbow direction, with a fixed fallback for collinear joints. The solver rotates the two parents from the sampled pose on every adjustment. It requires positive uniform scales and nonzero links. Seeking or changing pins clears the adjustment. This preview has no collision avoidance, joint limits or orientation constraint. The attachment is limited to a diagnostic marker. Mesh socket editing remains open.

[Pose JSON](animation/samples.json) uses format `3dlab.sample/1`. Time is in seconds. Clip numbers are zero-based. Blend weight is the secondary fraction. Transforms are column-major 4 × 4 matrices in source scene coordinates, +Y up, translation in metres at indices 12–14. Bounds come from every visible mesh vertex after morphing and skinning, with the preview stage removed. Values are unrounded. Weights follow mesh traversal order then target order.

| Time (s) | Fold fraction | Wrist X (m) | Wrist Y (m) | Close |
| ---: | ---: | ---: | ---: | ---: |
| 0.50 | 0.50 | 1.417637 | 2.103440 | 0.3125 |
| 1.00 | 0 | 2.009916 | 1.836119 | 1 |
| 1.00 | 1 | 0.820938 | 1.829486 | 0.25 |
| 1.00 | 0.50 | 1.420011 | 1.958041 | 0.625 |
| 1.50 | 0.50 | 1.417637 | 2.103440 | 0.3125 |

## Verification

Baseline `843dd637f54b90daa5285dfb39003c55bbf6aff3` passed 79 Bun tests and the original portable transfer. The standalone HTML grew from 10,371,438 to 10,959,275 bytes (+587,837), including both fixtures and the editor.

- **Generation.** The [Blender script](../tools/arm.py) builds 2,476 triangles, four joints, four materials and one morph across four primitives. The first attempt keyed frames 1–49 and displaced the time origin by 1/24 s. The generator now keys 0, 24 and 48 at 24 fps with hinge axes transformed into bone space. Two local Blender 4.3.2 runs produced identical bytes. The [packer](../tools/arm-pack.js) reduced 282,128 bytes to 144,120. [Bun](../tests/animation.test.js) compares every decoded buffer view and the sampled material reports.
- **Playback.** Linux x86-64, Chromium 161.0.8219.4, 1280 × 840 page plus a 375 px layout check. WebGL 2 via SwiftShader and Canvas 2D gave identical sample JSON. The [browser test](../tests/animation.py) checked the five poses in each encoding, compared static GLBs byte for byte within each renderer and checked baked bounds to 0.000002 m. The edited outputs matched joint matrix entries, bounds and morph weights at the start, midpoint and end to an absolute tolerance of 0.000002.
- **GLB layout regressions.** Shared mesh associations could conflate two Rotor nodes, and looking only at immediate children missed morph targets under a joint wrapper. The importer now resolves each reachable node by parser identity. Export tracks ownership through wrapper groups. Both renderers reopened edits of the duplicated Rotor and a Lift variant with the mesh on Base, matching the source pose at quarter duration.
- **Portable projects.** A new network-disabled browser restored both originals and the selected blend. Its second ZIP matched the first byte for byte. A linked resource in the final model was rejected without replacing the open library. The scene also played from a local /3DLab/ prefix.
- **Interfaces.** The local API, SDK and Rust CLI agreed on portable poses, material samples and baked GLB validation with sockets blocked. These interfaces report imported geometry. They do not independently evaluate the animated timeline.
- **Godot.** The existing headless 4.8 viewer sampled Reach, Fold and the uncompressed Studio edit at 0.5 s. It loaded the static 50% pose baked from Meshopt and the adjusted reach pose. It explicitly rejected direct Meshopt playback. Joint-by-joint agreement in Godot, physical GPUs, mobile devices and other browser engines remain unverified.

## Reproduce

Run from the repository root with Playwright Chromium installed. The agent comparisons use the Linux socket-blocking test harness.

```sh
bun test tests/animation.test.js
cargo build --release --locked --manifest-path cli/Cargo.toml
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright python tests/animation.py
SOFTWARE=1 uv run --no-project --with playwright python tests/animation.py
cmp build/animation/webgl/samples.json build/animation/software/samples.json
godot --headless --path godot -- "$PWD/site/media/lift.glb"
godot --headless --path godot -- "$PWD/build/animation/webgl/lift-edit.glb"
godot --headless --path godot -- "$PWD/build/animation/webgl/lift-packed-500-50.glb"
```

The fixtures are checked in. Optional regeneration uses Blender 4.3.2 and the [pinned build-only Meshopt encoder](SOURCES.md). The commands below overwrite the two Lift files.

```sh
blender -b --factory-startup --python-exit-code 1 -P tools/arm.py
bun tools/arm-pack.js build/meshoptimizer/meshopt_encoder.module.js
sha256sum -c docs/SHA256SUMS
```
