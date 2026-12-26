# 3D Lab · The Proving Ground

**[Open 3D Lab](https://qsolkcb.github.io/3DLab/)** · [Single-file edition](https://qsolkcb.github.io/3DLab/3DLab.html) · [Level editor](https://qsolkcb.github.io/3DLab/#editor) · [Model studio](https://qsolkcb.github.io/3DLab/#studio) · [Source revisions](docs/SOURCES.md)

3D Lab is QSOL-IMC’s browser workshop for making 3D games. Drive a canyon pass, tune the tyre grip and run it again. Paint a wall, check the shortest route and walk the new layout in first person. Export a model to Blender or open it in the included Godot viewer.

![Copper Run with a Jackal at sunset, the Inspector and four playable scenes](docs/lab.png)

## 3DL-001 · Four experiments

| Scene | Try this | Controls |
| --- | --- | --- |
| [Copper Run](https://qsolkcb.github.io/3DLab/#road) | Drive 1 km through ten gates. Compare a light Mako with a heavy Rampart. Watch grip usage as you drift. | W/S throttle and brake, A/D steer, Space drift |
| [Sector 09](https://qsolkcb.github.io/3DLab/#range) | Clear six moving sentries. Freeze their lateral movement with the Target motion slider, then try a different sight. | WASD, mouse aim, left fire, right focus, R reload |
| [Cloudbreak](https://qsolkcb.github.io/3DLab/#sky) | Fly the twin-boom Kite through six rings or more. Compare turn response at different cruise speeds. | W/S climb and dive, A/D bank, Space brake |
| [Signal Rush](https://qsolkcb.github.io/3DLab/#flag) | Touch both relays, collect the red flag and bring it back to the green spawn. The local timer keeps your best for each layout. | WASD, mouse look, Shift sprint, Space jump |

Press **Play** or Enter. **Esc** or **P** pauses. **Step** advances one 120 Hz tick. Use **C** to change cameras in the driving, flight and studio views. Drag to orbit and scroll to zoom. First-person keyboard alternatives are I/J/K/L for look and F for fire. Touch controls appear during play on coarse pointers. A standard gamepad can move and aim after starting a scene. The inspector includes lighting, shadows, wireframe and live measurements.

## Make an edit

- **[Level editor](https://qsolkcb.github.io/3DLab/#editor)** accepts Level-Edit `le/1` and `plan/1` JSON. Paint the interior, move spawn or the flag and add relays and matching gates. Right-click erases. The starting layout takes 34 cardinal steps to reach the flag. The route check covers the outward leg. The return reuses opened gates. Export JSON to retain the compiled map.
- **[Model studio](https://qsolkcb.github.io/3DLab/#studio)** opens the Swift S6 and F-03 Driver. Select a finish, change the Swift sight or stock and test the result in Sector 09. Model GLB saves the selected assembly.
- **Export** saves a PNG of the viewport, the current map as JSON or a static GLB. Scene GLB includes visible world meshes and the active road sections. The sky shader, player HUD, first-person camera rig, sound and game logic stay in the browser. Export your edits before reloading.

## Run locally

Three.js r169, Demolab, fonts, meshes and thumbnails ship locally. WebGL 2 provides the full renderer. When unavailable, a Canvas 2D software renderer draws the same 3D geometry and simulation with flat shading, a smaller buffer during play and no dynamic shadows. The Inspector shows which renderer is active under Live measurements. No package installation or external asset service is needed for play.

```sh
uv run --offline --no-project python -m http.server 8000 --directory site --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000/). For a portable copy, run the standard-library packer and open `build/3DLab.html` directly. Plain `python3` works too.

```sh
uv run --offline --no-project python tools/standalone.py
```

## Blender and Godot

The Blender source for Kite lives in [tools/kite.py](tools/kite.py). The Godot project is a static GLB viewer. Launch it from the source checkout, drag a local GLB into the window, drag to orbit and scroll to zoom. It opens Kite by default.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/kite.py
godot --path godot
```

The models are prebuilt. Rebuilding assets is optional. The [source index](docs/SOURCES.md) records how to regenerate the Swift S6 and identifies the exact versions of all eleven contributing projects and 2DLab.

## Verification

```sh
bun test
sha256sum -c docs/SHA256SUMS
python3 tools/standalone.py
```

The optional browser checks require Playwright Python and Chromium with WebGL 2. Set `CHROMIUM` to a system executable or use Playwright’s installed Chromium. They exercise HTTP or file startup, scene changes, driving, the editor and model controls, firing, pause, narrow layout and real downloads. Reopen the exported meshes in both engines with the following commands.

```sh
python3 tests/browser.py
SOFTWARE=1 python3 tests/browser.py
python3 tests/browser.py "file://$PWD/build/3DLab.html"
blender --background --factory-startup --python-exit-code 1 --python tools/audit_glb.py -- build/*.glb
godot --headless --path godot -- "$PWD/build/3DLab-studio.glb"
```

GitHub Actions runs Bun 1.3.6, builds the single-file edition and checks the vendor and media hashes. A successful main build publishes `site/` and its offline edition to GitHub Pages. The browser and engine checks are local.

[Apache 2.0](LICENSE) · [Credits](NOTICE) · [Roadmap](ROADMAP.md) · [2D Lab](https://github.com/QSOLKCB/2DLab)
