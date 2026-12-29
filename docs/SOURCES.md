# Sources and asset history

All QSOLKCB code and artwork used here is distributed under Apache 2.0. See [NOTICE](../NOTICE) and the [licence](../LICENSE). Each revision links to the source at the time of integration.

## [GameTricks](https://github.com/QSOLKCB/GameTricks/blob/297dc59b725ed71bc5f12805278798793d66ae38/src/grip.js)

`297dc59b725ed71bc5f12805278798793d66ae38` · `src/grip.js`

The tyreGrip kernel allocates one force budget to braking, steering and acceleration. The ES module uses VANILLAJS clamp. [Test track](TEST-TRACK.md) varies the lateral force limit in the Copper Run adapter and keeps the vendored kernel unchanged. The [native Copper Run CLI](../cli/src/track.rs) ports these equations and the 3DL-002 lap rules to Rust. The [lockfile](../cli/Cargo.lock) pins the JSON parser and the miniz_oxide decoder for embedded lighting data. The CLI kit includes the decoder and adler2 licence files.

## Material Foundry

The [GameTricks panel study](https://github.com/QSOLKCB/GameTricks/blob/3d186d0dcf8ebae9c889c3f89c83e8c8125fcb9d/src/materials.js) by Trent Slade, QSOL-IMC, Apache-2.0, revision `3d186d0dcf8ebae9c889c3f89c83e8c8125fcb9d`, file `src/materials.js`, informed the wrapping height grid and centred differences. [R004](../site/src/finish.js) generates three new patterns and separates sRGB colour, tangent normals and linear material factors. No source files or assets were copied from that repository.

## 3DL-006 · Local replay data

[Terrain](../cli/src/terrain.rs) implements the Cloudbreak height field, assisted flight and fixed camera cost model in Rust. [Project validation](../cli/src/project.rs) ports the Level-Edit compilation, relay search and survey checks together with 3D Lab’s setting and sound limits.

[Lighting inputs](../site/agents/lighting) come from the 3DL-004 software renderer in this repository. The [capture script](../tools/lighting-inputs.js) records the unshadowed depth, receiver data and caster vertices. Four zlib streams each start with a little-endian 32-bit JSON header length and that many UTF-8 bytes. The shared geometry header contains the number of float32 coordinates per mesh, followed by triangle coordinates. Each view header contains the camera, sun, transforms and caster indices. Its buffers contain second differences of the reciprocal-depth float32 bit patterns and uint16 receiver values, all little-endian. Two cumulative sums modulo 2³² recover the original bits. The [generator](../tools/lighting-inputs.py) can check the raw data independently of compression settings. [Hashes](SHA256SUMS) pin the distributed streams and sample inputs.

### Native portable project reader

[The ZIP reader](../cli/src/portable.rs) implements the stored-entry profile in [archive.js](../site/src/archive.js). It uses crc32fast 1.5.0 for ZIP and PNG checksums and sha2 0.10.9 for manifest verification. [The GLB parser](../cli/src/glb.rs) follows the 3D Lab import profile. The [native decoder adapter](../cli/src/glb/buffers.rs) uses draco-core 2.7.1 and meshopt-pure 1.3.0 with Rust 1.88.0. The SDK uses the existing bundled WebAssembly decoders. The [kit builder](../tools/agent-kit.sh) copies the locked crates’ licence and notice files into the download.

[Pixel decoding](../cli/pixels/src/lib.rs) uses png 0.18.1 and zune-jpeg 0.5.19. The local [Wasm module](../site/vendor/pixels.js) and [third-party notices](../site/vendor/Pixels-LICENSE.txt) ship in both browser editions. With Rust 1.88.0, the wasm32-unknown-unknown standard library and the locked crates cached, run `python3 tools/pixels.py --check` to verify the decoder or omit `--check` to rebuild it. The [original test charts](../tests/surfaces.py) include a 3 × 2 progressive JPEG and a 2 × 2 PNG with a known pixel digest.

[The portable example](../examples/portable.js) uses the five studio fixtures and the original Kite. The build generates the ZIP from those local files and publishes the same bytes in the CLI kit and on Pages.

## [Demolab](https://github.com/QSOLKCB/Demolab/blob/28cfe6df6611051c2722886a1d9aa76a890918d6/web/engine.js)

`28cfe6df6611051c2722886a1d9aa76a890918d6` · `web/engine.js`

The WebAssembly adapter renders six effect recipes from the local compressed engine.

## [PhaseOne](https://github.com/QSOLKCB/PhaseOne/blob/086cd79fdd8edb4e53c0e4ebda68ce5695a30b4d/assets/foundry.glb)

`086cd79fdd8edb4e53c0e4ebda68ce5695a30b4d` · `assets/foundry.glb`

The original Driver and Tender are selected at runtime. The file also contains the unused Runner. The Three.js distribution, loader and geometry helpers come from src/web/vendor.

## [BlackSector](https://github.com/QSOLKCB/BlackSector/blob/4914276742188da1e317b0b99a84ef904a3e0461/src/game/occlusion.js)

`4914276742188da1e317b0b99a84ef904a3e0461` · `src/game/occlusion.js`

The whole-rig visibility test culls small relay markers behind solid walls. The static collision rules remain independent of visibility.

## [Outruin3D](https://github.com/QSOLKCB/Outruin3D/blob/8c443cf78575a134af1c794db8c9602f5af98152/src/car.js)

`8c443cf78575a134af1c794db8c9602f5af98152` · `src/car.js`

Jackal, Mako and Rampart body and wheel geometry plus the mesh builder from src/render.js are extracted into an ES module. The Three.js adapter supplies the lighting and materials. The compressed Demolab engine comes from vendor/demolab.js.

## [Level-Edit](https://github.com/QSOLKCB/Level-Edit/blob/846be8f420d2a3b78f202224595b42fc796b49ee/src/engine.js)

`846be8f420d2a3b78f202224595b42fc796b49ee` · `src/engine.js`

The map compiler, gate logic and route solver have an ES export. They validate both le/1 and plan/1 input.

## [WEAPON-MODEL-FOUNDRY](https://github.com/QSOLKCB/WEAPON-MODEL-FOUNDRY/blob/4b53549ec576ed1c095efe66a33c7982f807aa0e/art/swift.json)

`4b53549ec576ed1c095efe66a33c7982f807aa0e` · `art/swift.json`

Blender 4.3.2 built the master using art/tern.py with --swift. Sight and stock selection filters original named mesh groups.

## [VANILLAJS](https://github.com/QSOLKCB/VANILLAJS/tree/b0aac97725e16e6797a2ff85a87ab716f3684cbd/modules)

`b0aac97725e16e6797a2ff85a87ab716f3684cbd` · `modules`

The unmodified math, collision and flight modules supply seeded generation and integrated flight.

## [Vehicular-Warfare](https://github.com/QSOLKCB/Vehicular-Warfare/blob/452ace379cc75417c4f1111101ad2f7d78cc9075/sim/clock.js)

`452ace379cc75417c4f1111101ad2f7d78cc9075` · `sim/clock.js`

The unmodified fixed-step clock runs every simulation at 120 Hz with a 100 ms catch-up cap.

## [CorpoWars3d](https://github.com/QSOLKCB/CorpoWars3d/blob/0c3066b4451f6d15cf96f13039327b8100ef9fce/src/physics.js)

`0c3066b4451f6d15cf96f13039327b8100ef9fce` · `src/physics.js`

The unmodified ballistic integrator drives first-person jumps.

## [QwakeTF](https://github.com/QSOLKCB/QwakeTF/blob/ac3414dd1efd959544b5380875159f3ebd2638c7/src/flag-run.js)

`ac3414dd1efd959544b5380875159f3ebd2638c7` · `src/flag-run.js`

The timed capture rules keep a local best for each layout. The storage prefix is changed and 120 Hz ticks are converted to the 60 Hz timer scale. 3DL-005 preserves half-ticks on reload and disables record storage for generated replays. No third-party game media is included.

## [2DLab](https://github.com/QSOLKCB/2DLab/blob/0794cac7533476c5e87cadfb8ed49bd81fe2e71e/tools/standalone.py)

`0794cac7533476c5e87cadfb8ed49bd81fe2e71e` · `tools/standalone.py`

The Python packaging pattern now handles nested imports, local binary glTF, fonts and notices.

## Additional dependencies

The Demolab WASM binary packaged by Outruin3D is from QSOLKCB/Demolab at `d1db26473f953745024c49f098131c06ad2ef9f0`. The SHA-256 of the decompressed engine is pinned in the Bun suite. The current web adapter and the binary have separate source revisions. [Demolab notices](../site/vendor/Demolab-NOTICE.txt).

Three.js 0.169.0 uses the [MIT licence](../site/vendor/three/LICENSE). The GLTFExporter and TextureUtils modules come from the same three@0.169.0 distribution. The minified renderer matches the PhaseOne copy byte for byte.

Space Grotesk Latin variable font from @fontsource-variable/space-grotesk 5.2.5, [SIL OFL 1.1](../site/vendor/Space-OFL.txt).

The four scene thumbnails are captured from the WebGL renderer. [SHA-256 manifest](SHA256SUMS) covers all distributed media and vendored files.

## Model exchange · 3DL-001B

The rotor, articulated coupling and bellows are original QSOL-IMC geometry. The [fixture generator](../tools/fixtures.js) builds five GLBs. All five are committed. No encoder installation is required to run the site or its tests.

The [three 0.169.0 archive](https://registry.npmjs.org/three/-/three-0.169.0.tgz) supplies the unmodified DRACOLoader, SkeletonUtils and meshopt_decoder.module.js under `package/examples/jsm/`. Its `libs/draco/gltf/` directory supplies Google's Apache-2.0 Draco wrapper and WASM. [tools/draco.py](../tools/draco.py) embeds both as a local ES module. The browser feeds them directly to the loader's blob worker. The Meshopt decoder includes its own WASM and [MIT licence](../site/vendor/Meshopt-LICENSE.txt).

Iris is an original QSOL-IMC alpha-cutout fixture. [iris.py](../tools/iris.py) generates its geometry, animation and embedded PNG locally using Python's standard library. The [R007 study](SOFTWARE-RENDERER.md) uses the bundled Three.js renderer and original test patterns.

Lift is an original QSOL-IMC model generated by [arm.py](../tools/arm.py) in Blender 4.3.2. [arm-pack.js](../tools/arm-pack.js) uses the MIT-licensed Meshoptimizer 0.18.1 encoder below at build time and checks each decoded buffer view against the Blender output. [Fixture hashes](SHA256SUMS) identify both files.

The optional build inputs are the Draco encoder and decoder scripts from that same archive and the encoder from [meshoptimizer 0.18.1](https://registry.npmjs.org/meshoptimizer/-/meshoptimizer-0.18.1.tgz). Input archive SHA-256 values are pinned below.

| Archive | SHA-256 |
| --- | --- |
| three-0.169.0.tgz | `c86d0937570fb425d981e156ddf919c43dbc45d4e91fd7c8dd0de56723b3ec71` |
| meshoptimizer-0.18.1.tgz | `be2b0e7882ae1e8e1639a1c8a18af0ae4e730b32f120ede5445942fe36cc0f2a` |

To regenerate offline, unpack each archive with its `package/` prefix removed into `build/three/` and `build/meshoptimizer/`. Run from the repository root.

```sh
uv run --offline --no-project python tools/draco.py build/three/examples/jsm/libs/draco/gltf
bun tools/fixtures.js build/three/examples/jsm/libs/draco/gltf/draco_encoder.js build/meshoptimizer/meshopt_encoder.module.js
uv run --offline --no-project python tools/viewer.py
uv run --offline --no-project python tools/standalone.py
sha256sum -c docs/SHA256SUMS
```

The fixture generator decodes its own Draco data to count merged vertices. The browser compares declared counts with decoded counts before replacing a model. GLB validation and pose checks are complementary. For example, the compressed rotor must still produce 2,776 triangles and a 2.976 m diameter after decoding.
