# 3DL-001E · Device coverage

[Open device checks](https://qsolkcb.github.io/3DLab/?devices=1) or open **Export → Device checks** in the [single-file edition](https://qsolkcb.github.io/3DLab/3DLab.html). Opening the panel pauses the scene.

## Desktop GPU verified · 29 December 2026

[Probe evidence](interchange/native-gpu.json) · [Measurements and repeat instructions](INTERCHANGE.md). Chromium 161.0.8219.4 rendered five distinct offline WebGL 2 previews on a GeForce RTX 5060 Ti under Linux. Chromium reported accelerated WebGL, PCI 10de:2d04 matched Linux DRM and the Chromium GPU process appeared as a graphics client on that card in nvidia-smi with driver 595.112.07. The app leaves operator fields pending until a human confirms them. The external probe checks hardware independently. Integrated graphics and physical mobile devices remain untested.

## Candidate browser matrix

[The final qualification](QUALIFICATION.md) adds frozen HTTP and offline comparisons for the RTX and SwiftShader, plus software renderer checks in three browser engines. Playwright WebKit on Linux does not establish Safari or iOS coverage.

## Historical test record · 27 December 2026

The Linux test environment exposed no physical GPU, touchscreen or sound card. Those three results were **unchecked**. The desktop integration ran with native windows, a virtual X11 display and programmatically generated mouse and keyboard events.

| Check | Observation |
| --- | --- |
| Graphics | Chromium 133.0.6943.0 produced five distinct previews across the four games and Model studio. Without a forced rendering backend the browser reported SwiftShader and WebGL 2 status `unavailable_software`. No Linux GPU device matched. The desktop probe returned 2 as intended. |
| Touch | Offline Chromium mobile emulation passed in both WebGL 2 via SwiftShader and Canvas 2D. At 390 × 844, 844 × 390 and 360 × 740 CSS pixels the tests exercised acceleration and steering, walking while aiming, firing and cancellation, climbing, sprinting and pause. Controls were reachable at their centres and at least 44 × 44 CSS pixels. |
| Web Audio | Chromium’s audio graph carried left then right at 44,100 Hz sample rate. The active channel peaked at 0.08 and the opposite channel stayed silent. Interrupting playback cleared the result. The headless browser produced no PulseAudio stream. |
| Virtual stereo output | WebKitGTK 2.54.3 MiniBrowser ran the standalone app on X11. A dedicated PulseAudio 17.0 stereo monitor at 48 kHz measured 509.5 Hz left, then 760.9 Hz right, with 0.760 s between starts. Both peaks were 2,622 in signed 16-bit samples. The opposite channel peaked at zero. Copper Run’s engine signal ceased on mute and returned on unmute. |
| Desktop drop | The packaged Godot 4.8 viewer ran with OpenGL 4.5 and Mesa llvmpipe 25.0.7. Thunar delivered animated, morphed and skinned GLBs. Dropping a Draco original triggered a warning, leaving the paused mesh pixels unchanged. The next drop, `Rotor test 01.glb`, loaded successfully. Pause, orbit, wheel zoom, reset and clip switching changed or restored the expected window regions. |

![Thunar and the packaged Godot viewer after dropping a rotor with spaces in its filename, orbiting and zooming](godot-drop.png)

WebKitGTK displayed “Apple GPU” on this Linux software renderer. Treat renderer strings as browser reports. The panel blocks known software paths from GPU confirmation. It leaves every other WebGL path unverified until the operator checks acceleration. Emulated touch can also generate trusted pointer events, and an audio buffer can finish on a silent machine.

## On the device

1. **GPU** — Choose **Auto** in Rendering. Check the frame preview, then inspect the browser’s graphics diagnostics, for example `chrome://gpu` or Firefox’s `about:support`. Verify accelerated WebGL and the active adapter against the machine. Record the browser, OS, GPU and driver. Use **GPU verified** only after checking the hardware.
2. **Touch** — In Copper Run, tap **Try in game**. Hold ↑ and ← together until the car moves and steers, then release both. The panel returns after a common simulation tick and clean releases. Pause cancels the attempt. On a phone or tablet, try both orientations. In Sector 09 walk, drag to look and fire. Lift all fingers and check that movement and firing stop. Background and resume the app.
3. **Sound** — Set a comfortable volume. Choose **Play stereo check** for a quiet 510 Hz burst on the left and a 760 Hz burst on the right. The explicit test plays independently of game mute. Confirm only what you hear. Check Copper Run with mute on and off and after resuming. Record mono downmixing or wrong channels as an issue.
4. **Godot** — Extract the [viewer ZIP](https://qsolkcb.github.io/3DLab/media/3DLab-Godot.zip), open `project.godot` in Godot 4.5+ and press F5. Use a separate running game window. Drag files from `examples/` onto that window. Verify **Index stop** then **Revolution** with C on the rotor, **Hydraulics** on the morph and **Flex** on the skin. Try P, mouse drag, wheel and R. For Meshopt export **Uncompressed GLB**. For Draco export **Current pose GLB** from Model studio first.
5. **Save local report** downloads `3DLab-device-checks.json` in format `3dlab.devices/1`. Each section has an operator value of `pending`, `confirmed` or `issue`. The report includes timestamp, scene, viewport, pixel ratio, renderer and frame dimensions, touch observations, playback status and optional notes. It excludes screenshots, models and recordings. The app stores results in the open page only. It never requests a microphone or uploads a report.

## Repeat the checks

From the repository root, use Bun 1.3.6 and Python with Playwright and Chromium. Set `CHROMIUM` to a browser executable if needed. The mobile test opens the standalone file with networking disabled. It checks game state, pointer cancellation, channel signals, the report and absence of external requests. Bun also exercises 1,000 interrupted touch trials.

```sh
bun test
python3 tools/standalone.py
python3 tests/devices.py
SOFTWARE=1 python3 tests/devices.py
```

**Desktop graphics.** On a graphical Linux session, run the following without flags forcing a software renderer. The probe opens Chromium using its default backend and writes `build/native-gpu.json`. It checks for distinct frames and compares the browser’s primary adapter IDs with Linux DRM PCI IDs. Exit 2 indicates missing hardware evidence, including platforms that hide device IDs. A match still needs local confirmation, particularly on hybrid and virtual machines.

```sh
python3 tests/native_gpu.py
```

**Integrated graphics.** With the standalone edition built, use `uv run --no-project --with playwright python tests/accelerator.py --integrated --out build/integrated` on a graphical Linux host with Chromium, DRM and Vulkan tools. Select the intended GPU in the desktop environment first. The [R010 test](ACCELERATOR.md) rejects ambiguous, discrete and software results. Review the active renderer and inventory in `adapter.json` before reporting hardware coverage.

**Audio monitor.** To repeat the digital output check on a PulseAudio test session, route only the browser under test to a dedicated stereo null sink named `LabStereo`. Launch a fresh browser with `PULSE_SINK=LabStereo`. Start the capture below, wait three seconds, play the stereo test once, wait for it to finish and stop capture with Ctrl+C. The analyser expects stereo interleaved signed 16-bit little-endian PCM, unity gain and 48 kHz. A virtual sink cannot establish audibility.

```sh
parec --device=LabStereo.monitor --format=s16le --channels=2 --rate=48000 --latency-msec=40 >build/stereo.pcm
python3 tests/stereo.py build/stereo.pcm
```

**Windowed Godot.** Use a fresh isolated X server with GLX, XTEST, no window manager and no existing windows. The run above used Xorg with the dummy driver. The following is an example for Xvfb installations. The test requires Godot on PATH as `godot`, Thunar with the default English three-column icon view, libX11, libXtst, xwininfo, xdpyinfo and ImageMagick’s `import`. It uses fixed coordinates and a temporary home. Different icon spacing or window geometry can require adjusting the coordinates. Never point it at a personal desktop.

```sh
python3 tools/viewer.py --check
xvfb-run -a -s "-screen 0 1364x1024x24" sh -c 'LAB_TEST_DISPLAY="$DISPLAY" python3 tests/godot_drop.py'
```

The test extracts the shipped archive, uses its example files and adds the repository Draco fixture for rejection. Captures and logs are in `build/desktop/`. [Remaining hardware and platform checks](../ROADMAP.md#remaining-work-and-verification) stay open until someone runs them on the relevant devices.
