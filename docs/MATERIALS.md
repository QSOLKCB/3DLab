# 3DL-R004 · The Material Foundry

Open **Model studio → Model → Source → Kite**, then expand **Material Foundry**. Select Pearl and try Hammered. Comparing the same model at a fixed camera angle makes the effect of normal mapping, metalness and texture filtering easier to see.

![Kite with the Hammered finish, three generated texture channels and studio reflections](foundry/webgl-inspector.png)

## Author and keep a finish

1. Choose a **Surface**. A surface groups meshes sharing the same source material instance. Separate materials can have identical names. The number identifies the slot in this view.
2. Set **Base tint**, **Roughness** and **Metallic**. Tint multiplies the base map. A roughness of 21% sets the factor to 0.21. The texture can reduce this value further.
3. **Source** keeps existing maps. **Brushed**, **Hammered** and **Weave** replace the base, normal and metallic-roughness maps. They need opaque material and UV0 coordinates. The built-in loadouts have no UVs, so use tint and factors there. Unlit surfaces are excluded.
4. For the screenshot choose Hammered, six repeats, seed 42, normal strength 150%, roughness 21% and metallic 90%. Enable **Studio reflections** in WebGL. Try **Smooth filtering** off, then on. Drag the model to move the highlights.
5. **Show original** swaps all finishes without moving the camera or changing the light. Editing resumes the modified view. **Reset surface** restores just the selected material.
6. Save before switching scenes, models, loadout parts or renderers. For built-ins use **Export → Model GLB**. For an imported model use **Export → Current pose GLB** to bake a static mesh. Both capture the displayed materials, so clear **Show original** first. Reopen that GLB to include it in a portable project.

Edits are temporary. Original GLB preserves the imported bytes. Project JSON and portable ZIP do not store the temporary settings. A GLB embeds the resulting maps and factors. It carries neither the procedural recipe nor the studio environment. Reopening it gives a new source surface.

## Matched captures

| Studio reflections with smooth filtering | Same view with nearest sampling |
| --- | --- |
| [![Smooth Hammered Pearl](foundry/webgl-lights.png)](foundry/webgl-lights.png) | [![Nearest Hammered Pearl](foundry/webgl-nearest.png)](foundry/webgl-nearest.png) |

[WebGL original](foundry/webgl-source.png) · [Software original](foundry/software-source.png) · [Software Hammered](foundry/software-paint.png)

At the same zoom, nearest sampling produces flecks on the engine pods. The software renderer samples base colour with nearest or bilinear filtering. WebGL additionally uses trilinear minification in smooth mode, tangent normals, metallic-roughness shading and optional environment reflections.

The [browser test](../tests/foundry.py) took screenshots at a fixed camera after each step. Values are mean absolute RGB changes in byte levels over the full 929 × 507 canvas display area. Small numbers include the unchanged background. The reflection switch also lights the plinth. These differences show whether a control changed the image. They do not score visual quality.

| Change from preceding frame | WebGL 2 | Software |
| --- | ---: | ---: |
| Source → Hammered, normal strength zero | 1.30452 | 1.45382 |
| Normal strength to 150% | 0.04475 | 0 |
| Roughness to 21% | 0.01303 | 0 |
| Metallic to 90% | 3.00289 | 0 |
| Studio reflections on | 14.30146 | unavailable |
| Smooth → nearest | 0.25990 | 0.04141 |

The test then turned reflections off and edited Carbon as well. Showing the original and independently resetting both surfaces each restored the original image with zero RGB error. HTTP and network-disabled file runs agreed to five decimals on both paths. The inspector can author the same GLB under software rendering even when the effect is invisible there.

## Implementation and cost

[Finish generation](../site/src/finish.js) uses a 16-bit input seed, a 32-bit linear congruential sequence and a periodic 128 × 128 grid. Brushed stretches noise along one axis. Hammered combines smooth cells at two scales with finer grain. Weave alternates the fibre direction every eight texels. Opposite-edge neighbours participate in centred height differences. Normalising (left − right, above − below, 1) and encoding each component into RGB8 produces the tangent normal. The [renderer adapter](../site/src/foundry.js) follows GLTFLoader's Y convention for derivative tangents. A strength of zero removes the generated normal map.

Base RGB uses sRGB. Normal and packed maps are linear. The packed green channel modulates roughness and blue is 255, leaving the metallic factor independent. Texture repeat uses the existing GLB texture transform extension. Studio reflections use two rectangular lights and a ceiling in a local 256 × 128 equirectangular texture, prefiltered by Three.js. This approximates a studio light rig without tracing the room.

Each set has three RGBA8 planes totalling 196,608 bytes. The panel limits generated sets to eight, or 1.5 MiB of raw base-level pixels. This excludes generation scratch space, canvas copies, mipmaps, driver allocations and the environment. Texture replacement, reset and view disposal release generated maps. A local Pages-style test switched between the studio and Copper Run three times without stale finishes or console errors.

### Generation measurements

Linux x86-64, AMD Ryzen 9 5950X, Chromium 161.0.8219.4, 1280 × 840 page. WebGL used SwiftShader at 929 × 507. Software drew 1240 × 677 internally. The [WebGL session](foundry/webgl.json) and [software session](foundry/software.json) measured the same JavaScript tile function in standalone HTML. Each array lists milliseconds for seeds 0–54. Discard the first five for warm results, average the middle two sorted samples for the median and take sample 48 of 50 for p95. The sessions ran concurrently. Differences reflect host noise and warm-up. These timings exclude canvas conversion, shader compilation, draw calls and GPU work.

| Finish | WebGL session median / p95 ms | Software session median / p95 ms |
| --- | ---: | ---: |
| Brushed | 1.50 / 2.60 | 1.95 / 2.80 |
| Hammered | 1.70 / 2.40 | 2.10 / 3.70 |
| Weave | 2.40 / 2.90 | 2.50 / 3.30 |

## Verification

Baseline `051e3aa9a6c50165698dad55c49a2febb76f7942`. Before and after, the [rendering controls](RENDERING.md) gave RGB errors of 0.140 and 0.094 and shadow overlaps of 97.6% and 97.5%. Standalone HTML grew from 10,355,060 to 10,371,438 bytes (+16,378). The nearest-filter test GLB was 381,992 bytes. The API, SDK and Rust CLI agreed on the embedded images with sockets blocked. All three decoded RGBA hashes matched the original generated planes. The UV centre sample gave metallic 0.9 and roughness 0.192706 with the packed texture applied.

Run from the repository root with Playwright Chromium installed. Outputs go to `build/foundry/`.

```sh
bun test tests/foundry.test.js tests/rendering.test.js
cargo build --release --locked --manifest-path cli/Cargo.toml
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright --with pillow python tests/foundry.py --agents
SOFTWARE=1 uv run --no-project --with playwright --with pillow python tests/foundry.py --agents
cli/target/release/lab3d validate build/foundry/webgl.glb
```

[Unit tests](../tests/foundry.test.js) exercise 3,000 repeat-coordinate pairs, invalid seeds and quantised normal lengths. The browser checks include repeated texture changes, invalid seed recovery, GLB reimport, an edited pose, original bytes and a 375 px layout. Physical GPUs, phones, other browser engines, peak GPU memory, animated material exchange and arbitrary UV quality remain unverified. UV seams, stretching and mirrored islands depend on the model. The existing GLB size and texture limits still apply when reopening exported assets.
