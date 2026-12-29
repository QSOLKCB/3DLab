# 3DL-R006 · The World Editor

Open [Signal Grove](world/Signal-Grove.json) with **Export → Open project**. Save your current project first. The example opens in the existing Signal Rush level editor. Switch on **Route** to follow the 34-step outward path. Toggle **Collision** to see exactly which obstacles survive a Level-Edit export.

![Signal Grove with ten placements and the shortest outward route](world/editor.png)

## Build a patch

1. Use **Level editor**. Choose Moss and drag across the three floor cells immediately north of spawn. Each cell spans 4 m. The grid starts at (0, 0) in the northwest. X increases east and the row increases south. Cell centres in metres are (4x, 0, 4y).
2. Choose Slate and press **Fill connected floor** while the cursor is still on the moss. The three cells change together. A fill follows four-way neighbours with the same finish, stopping at walls, other finishes, hazards and objectives. Use the Floor brush to strip a patch. Move the cursor without painting with the arrow keys on the grid. Enter paints.
3. Select Pine and replace the two walls beside the central opening at (5, 7) and (9, 7). Cargo, Pine, Amber and Cyan all block movement across their entire tile. Placing one on floor adds a wall. Removing one or moving it away leaves floor.
4. Use **Find placement** to locate a ground finish, structure, tree or beacon. Select **Move**, then click empty floor or move the cursor and press Enter. Escape cancels. Right-click erases. Overwriting a relay or spawn can invalidate the route. Correct the layout before playing or saving a project.
5. **Undo** and **Redo** work across up to 80 edits. A drag, move or fill counts as one edit. Use Ctrl+Z and Ctrl+Shift+Z or the corresponding Command shortcuts. A fresh edit discards redo history. Opening a project starts a new history. Opening a map replaces scenery and can be undone.
6. Select **Play in Signal Rush**. Return to the editor to make changes. Save **project JSON** or a **portable project ZIP** to retain editable scenery. The ZIP can also carry Model studio assets. Imported meshes remain in the studio.

## Compare the same collision map

| Plain walls and floors | With scenery |
| --- | --- |
| ![Plain spawn](world/plain.png) | ![Edited spawn](world/arena.png) |

[Software capture](world/software.png) · Linux x86-64, Chromium 161.0.8219.4, 1280 × 840 CSS page, 929 × 507 scene at tick 0, X 28 m and Z 36 m. Both runs used the same compiled rows. The control removed only the optional world field. Each entry below gives submissions and triangles from the live renderer counters. Software counts mesh submissions. No GPU time was measured.

| Renderer and buffer | Culling | Plain | Scenery |
| --- | --- | ---: | ---: |
| WebGL 2 SwiftShader 929 × 507 | On | 9 / 20,704 | 17 / 23,040 |
| WebGL 2 SwiftShader 929 × 507 | Off | 17 / 22,544 | 17 / 23,040 |
| Software 1240 × 677 | On | 8 / 19,184 | 16 / 21,520 |
| Software 1240 × 677 | Off | 16 / 21,024 | 16 / 21,520 |

The first comparison showed eight extra submissions. Short planters and open beacon towers cannot safely stand in for the tall occluders used by the existing [relay visibility test](../site/vendor/occlusion.js). The two four-part relays remain submitted. Disabling that test isolates the new geometry at 496 additional triangles and unchanged submission counts in each renderer for this view.

**Exposed wall regression.** In a 3 × 3 wall block, replacing the southern middle tile with Amber left the centre panel missing. The builder had skipped cells surrounded by four solid collision tiles even when a prop left a gap. It now retains walls next to placements. A ray from (13, 2, 20) m toward −Z previously reached the rear wall at Z 9.985 m. The [regression](../tests/world.py) now hits the centre at Z 13.985 m in both the live geometry and the reopened GLB. Retaining the additional geometry raised the unculled difference in Signal Grove from 352 to 496 triangles.

The [arena builder](../site/src/arena.js) adds geometry to the existing lit and unlit batches. Beacon caps and bands use unlit colour. Each beacon contributes 0.24 times its linear RGB colour to each cardinally adjacent floor panel. This static approximation has no moving shadows or effect on characters. Moss tufts and slate grooves are visual details. The simulation still uses flat ground.

## Data and verification

The [editor](../site/src/editor.js) and [state operations](../site/src/world.js) keep the map and placements together. Pointer gaps interpolate along the longer grid axis, rounding to the nearest cell. A connected fill computes its entire region before checking the 256-cell budget. An oversized fill leaves the project intact. Project loaders reject duplicate, out-of-bounds or incompatible entries before replacing an open project. The [project contract](AGENT-API.md#native-project-checks) describes the optional data.

- **Compatibility.** Level-Edit JSON carries compiled tiles. The [Godot game kit](GAME-KIT.md) also recreates the six scenery kinds from optional placements. Static Scene GLB includes the scenery visible in the rendered world. Older project readers may discard the optional layer. History and viewport switches stay local.
- **Baseline.** Merged revision `d66fe459054d954ac8f635f5aa138d0973e6958c` passed 81 Bun tests and the HTTP and offline Switchyard replay. Standalone HTML grew from 10,959,275 to 10,974,975 bytes (+15,700).
- **Regression.** [Bun tests](../tests/world.test.js) include 1,000 deterministic edits, a full budget, an oversized fill and history boundaries. [Chromium](../tests/world.py) verified a ten-placement project, rejected an invalid placement without changing the loaded project, exported GLB and reproduced the 5,872-byte ZIP exactly in a fresh offline browser on each path. The two Godot kits were byte-identical. Godot 4.8 verified the exported run through capture at tick 5,790.
- **Limits.** Grouped placement lookup is a flat list by category. Free transforms, nested parenting, independent collider shapes, height sculpting, editable Cloudbreak regions, custom model placement and exact native material matching remain open. A 375 px layout check does not qualify physical phones, touch ergonomics, other browser engines or GPU performance.

## Reproduce

Use a local checkout with Bun, Rust, Playwright Chromium and Godot 4.8. The interface checks use Linux socket blocking.

```sh
bun test tests/world.test.js
cargo build --release --locked --manifest-path cli/Cargo.toml
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright python tests/world.py
SOFTWARE=1 uv run --no-project --with playwright python tests/world.py
cmp build/world/webgl/world.zip build/world/software/world.zip
cmp build/world/webgl/game.zip build/world/software/game.zip
unzip -o build/world/webgl/game.zip -d build/world/webgl
godot --headless --path build/world/webgl/Signal-Rush -- --verify
```
