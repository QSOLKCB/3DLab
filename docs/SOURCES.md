# Sources and asset history

All QSOLKCB code and artwork used here is distributed under Apache 2.0. See [NOTICE](../NOTICE) and the [licence](../LICENSE). Each revision links to the source at the time of integration.

## [GameTricks](https://github.com/QSOLKCB/GameTricks/blob/297dc59b725ed71bc5f12805278798793d66ae38/src/grip.js)

`297dc59b725ed71bc5f12805278798793d66ae38` · `src/grip.js`

The tyreGrip kernel allocates one force budget to braking, steering and acceleration. The ES module uses VANILLAJS clamp.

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

The timed capture rules keep a local best for each layout. The storage prefix is changed and 120 Hz ticks are converted to the 60 Hz timer scale. No third-party game media is included.

## [2DLab](https://github.com/QSOLKCB/2DLab/blob/0794cac7533476c5e87cadfb8ed49bd81fe2e71e/tools/standalone.py)

`0794cac7533476c5e87cadfb8ed49bd81fe2e71e` · `tools/standalone.py`

The Python packaging pattern now handles nested imports, local binary glTF, fonts and notices.

## Additional dependencies

The Demolab WASM binary packaged by Outruin3D is from QSOLKCB/Demolab at `d1db26473f953745024c49f098131c06ad2ef9f0`. The SHA-256 of the decompressed engine is pinned in the Bun suite. The current web adapter and the binary have separate source revisions. [Demolab notices](../site/vendor/Demolab-NOTICE.txt).

Three.js 0.169.0 uses the [MIT licence](../site/vendor/three/LICENSE). The GLTFExporter and TextureUtils modules come from the same three@0.169.0 distribution. The minified renderer matches the PhaseOne copy byte for byte.

Space Grotesk Latin variable font from @fontsource-variable/space-grotesk 5.2.5, [SIL OFL 1.1](../site/vendor/Space-OFL.txt).

The four scene thumbnails are captured from the WebGL renderer. [SHA-256 manifest](SHA256SUMS) covers all distributed media and vendored files.
