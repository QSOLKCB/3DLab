# 3DL-R001 · The Living Terrain

## Control and audit

Started on main at `54c559fd7494c4c2e95aeb831fce579ceffac8fb`. The untouched HTML was 10,322,084 bytes, SHA-256 `537bab61a4211652be20f157b9691db7c1b1c49881287f7da774a1d7512725ee`. Bun passed 61 tests with loopback available, Rust passed 11. Chromium 161.0.8219.4, Linux x86-64 on Ryzen 9 5950X, SwiftShader and the Canvas software renderer reproduced all six 20 km controls. Each had 501 stations, 933 builds, 884 retirements, 1,722 joins and 43,050 pairs with zero gap, normal or colour error. All 14 shadow-free pixel checks had zero maximum channel change.

- The clock accumulates 120 Hz steps with 100 ms debt cap. Input is sampled once per animation frame. Long synchronous builds delay input. Survey sampling advances to the first tick at each station independently of display rate.
- The flight clamp samples the same diagonal as the 8 m lattice plus 22 m clearance. A global one-sample halo supplies normals. Integer 192 m translations already keep camera and meshes local. Retain both systems. The flight controls always thrust forward, so reversing the window requires a separate pose fixture.
- The 49-tile map already does sparse lookup, strip eviction and batched indexed drawing. Every frame still scans positions for horizon deformation, including off-camera tiles. Both renderers test generous fixed spheres. Geometry creation allocates fresh arrays, copies attributes and recalculates identical indices. Changes must preserve the 380–544 m horizon fade and the reference visibility model.
- Software uses a depth buffer, near clipping, perspective UVs, face lighting and per-geometry projected buffers in a WeakMap. WebGL uses vertex normals. Neither needs an extra terrain texture. The directional light follows the camera target. Check visible joins with and without shadows separately from the raw arrays.
- The GLB cache clones meshes, scene disposal releases geometries and materials, and stale asynchronous views are disposed by epoch. Renderer changes reload the view with the same simulation. Portable projects stage assets before replacement. Preserve the project schema and local-only import map.
- The SDK and JSON entry point share one survey implementation. Rust independently rebuilds the same world. Their draw model assumes the reference view. Blender generates the Kite, the Godot viewer previews GLBs and the game kit runs Signal Rush. None owns the flight collision surface.
- A 4 km control at 512 × 288 measured median crossing versus steady render times of 12.2 versus 9.7 ms on SwiftShader and 6.4 versus 4.5 ms in software. See the protocol below. Optimise the work submitted before considering asynchronous generation.

## Related implementation review

QSOLKCB / QSOL-IMC, Apache-2.0. Read-only source comparisons at the revisions below. No code or assets imported or modified in those projects. Existing adaptations remain in [Sources](SOURCES.md). Paths are relative to the named GitHub repository.

| Repository | Revision | Files and relevance |
| --- | --- | --- |
| GameTricks | `4ae0c15eb94e4e6d2a2d9c5af3bea7955c5eba05` | `src/alpine.js`, `src/forest.js`, `src/spatial.js`, `src/reuse.js` · layered relief, seeded canopy, conservative projection and shadow reuse |
| VANILLAJS | `ce4dbdf87586abd0bf74005e687de9568bb7d53a` | `authoring/modules/chunk-grid/index.js`, `modules/world-vis/index.js` · half-open sparse bins and bounded presentation geometry |
| PhaseOne | `ef4878c1a17a3562379dc45ac30e4d7e9429f608` | `src/web/renderer.js` · camera and geometry setup |
| BlackSector | `6dc9d1eb3ccb7d05cc3de028a9505c9271a73c27` | `src/render/occlusion.js` · whole-object rejection |
| Outruin3D | `45e51d7d9cab14cd90cfb1d0f5726ab7b9a0826e` | `src/render.js` · indexed shape construction |
| Demolab | `d3b623503b255aef8a95f87e914ae95a2a002936` | `web/engine.js` · local Wasm adapter |
| Level-Edit | `846be8f420d2a3b78f202224595b42fc796b49ee` | `src/engine.js` · tile contract |
| WEAPON-MODEL-FOUNDRY | `90d03031e4c25106e917bc8d3df71f88b5e690f9` | `art/render.py` · Blender GLB import |
| Vehicular-Warfare | `1c1085ba2edae2e78cb77f67794c1e110da3e08c` | `sim/combined-world.js` · seeded world events |
| CorpoWars3d | `5701949e4ef7047b715db808b777450c3bf49d53` | `src/software-renderer.js` · clipping and counters |
| QwakeTF | `3852d20c9744350b883e38560f492a5683f2e492` | `src/world.js` · collision masks |
| RailShooterLab | `f3cfdb8e45644ef490a27aa9febc0728641d1df0` | `site/src/view.js` · marker and effect passes |
| 2DLab | `4ecdc69aac0063b9b8f1e983e69d7711e298d37a` | `tools/standalone.py` · module packaging |
