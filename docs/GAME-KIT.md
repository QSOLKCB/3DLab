# 3DL-005 · Signal Rush gameplay parity

[Edit a level](https://qsolkcb.github.io/3DLab/#editor) · [Download the default project](https://qsolkcb.github.io/3DLab/media/3DLab-Game-Kit.zip) · [Godot sources](../game-kit) · [Browser rules](../site/src/sim.js)

The optional [route trigger inspector](SCRIPTING.md) adds ordered zone, checkpoint and objective events to the replay. A successful run adds `script` and `expected.triggers` to run.json. Press **T** to verify them in the new kit. Downloading without running triggers retains the original data format.

## Play and compare

The [World Editor](WORLD-EDITOR.md) exports its collision grid to the kit. Pine, Cargo, Amber and Cyan become walls. Moss and Slate become floor. Save a browser project to edit the visual layer later.

[R008](INTERCHANGE.md) adds an optional `world` array to `3dlab.game/1` in run.json. Each entry is an interior column, row and scenery kind. Godot validates up to 256 unique cells against the compiled map before building the scene. Moss and slate require floor. Cargo (`crate`), pine, amber and cyan require walls. A plain Level-Edit map contains no placements.

In the level editor, open a Level-Edit map or plan. Choose **Godot game kit…** and inspect the white route, flag split and return time. Expand **Browser replay** to see event ticks and zero-based tile coordinates. Download the ZIP, extract it, open `Signal-Rush/project.godot` and press **F5**. Use Godot 4.5 or later. Tests here used 4.8.

**Enter** starts play. Collect the coloured relays to open their matching gates. The flag tile stays locked until every placed relay is active. Touch the flag and return to the green spawn. The return leg can use any unlocked route. Use WASD to move, Shift to sprint, Space to jump and the mouse or IJKL to look. Esc or P pauses. R starts a new run.

**T** starts a fresh reference run that uses the exported movement commands. The replay camera turns to face the direction of travel. Godot checks the resulting motion and events against the browser reference. It displays the first differing field or **Browser replay matched**. Only live play can set a personal best. Both engines store times by layout, each in its own local storage.

![Godot confirming a browser replay with a flag split of 2.88 seconds and a capture time of 5.99 seconds](route-match.png)

Drop an exported `le/1` JSON onto the standalone game window for another playable layout. Plain maps use default movement and have no recorded browser inputs. Drop the original `run.json` to restore the comparison. For `plan/1`, import through the browser editor first. Godot checks the compiled grid, room annotations, reachability and survey constraints before replacing the current game.

## What crosses the boundary

- The browser packs a fixed set of GDScript and project files, credits and one `run.json`. The map supplies data only. Titles never become paths or scripts. No asset server or plugin is required.
- The `3dlab.game/1` document contains the compiled level, walk speed, jump impulse, sensitivity, invert-Y setting, shortest outward route, input commands and expected observations. Browser rendering and audio settings stay in 3D Lab.
- Both engines search tiles in north, east, south, west order, tracking the relay mask as part of each search state. The generated route walks to the flag and retraces its steps. The input generator rounds the cumulative target per axis to a whole tick so turns do not accumulate drift.
- Each command contains a tick count, sideways input, forward input, sprint, jump and yaw in radians. Both engines integrate motion at 120 Hz. Four corners, each 0.34 m from the centre along both axes, test a 4 m grid. Resolving X before Z allows sliding. Height never overrides a blocked cell.
- Each command ends with a checkpoint for tick, X, Z, elevation, vertical speed, counts of blocked X and Z attempts and a rolling integer check of cell, relay mask, blocked axes, flag possession and airborne state on every tick. Position and velocity comparisons allow an absolute difference of 0.0000001. Event order, tile indices and ticks must agree. The rolling value summarises discrete state and can collide. It cannot establish exact equality of every intermediate coordinate.
- Gate openings include every matching gate cell. Crossing a gate is a separate event. Spawn, relays, pickup and capture are compared independently. Split and finish use QwakeTF’s 60 Hz units, so half-ticks represent odd simulation ticks. Godot stores best times as whole 120 Hz ticks. A completed run stops advancing.

## Results · 27 December 2026

| Check | Observed |
| --- | --- |
| Default layout | 34 steps to the flag. Relay B at tick 815, A at 2,017, flag at 2,874 and capture at 5,790. The split was 23.95 s and the full run 48.25 s. |
| Mandatory gates | An eight-cell corridor forces the player through two A gates and one B gate in both directions. All six crossings matched. Capture occurred at tick 1,158. |
| Native comparison | 1,022 traces and 366,148 ticks matched in Godot 4.8. The suite includes 1,000 seeded movement traces, 12 completed route cases and 10 targeted probes. |
| Negative controls | Both engines rejected 15 invalid maps. Adding one tick to the first expected relay event made the native check exit nonzero at `run.events[1][0]`. |
| Browser export | Chromium 133 exported Switchyard from a plan via HTTP and again with networking disabled in the standalone edition. The ZIPs matched byte for byte, including the room, survey and movement settings. Removing the spawn blocked game export. |
| Native desktop | Godot 4.8 on a virtual Linux X11 display with Mesa llvmpipe opened the extracted Switchyard ZIP. With 137% move speed, the replay opened gate A at tick 32, crossed at 157 and 532, took the flag at 345 and captured at 719. A separate keyboard run using generated desktop input captured at tick 1,019 and set a record. |
| Native file drops | Thunar delivered a second compiled map, an unreachable map and the original Switchyard replay. Godot opened the valid grid, rejected the blocked route and matched the restored replay. |

The default route can bypass both gates after collecting the relays. The forced corridor tests passage after unlocking. Separate collision probes attempt to enter each gate before activation. Additional tests cover a locked exit, blocked and repeated gates, lava, walls, moving diagonally into corners, sprinting, jumping, landing, returning through spawn before pickup and ignoring further input after capture.

## Reproduce

From the extracted project, run the following to compare the bundled trace. To check another export, append its absolute `run.json` path.

```sh
godot --headless --path . -- --verify
```

From the repository root, use Bun 1.3.6, Python and Godot. The parity script extracts the shipped ZIP into a temporary directory. Set `GODOT` if the executable is outside PATH. The optional UI test requires Playwright Python and Chromium. Set `CHROMIUM` for a system browser.

```sh
bun test
sh tools/parity.sh
python3 tools/standalone.py
python3 tests/game_kit.py
```

[The browser suite](../tests/kit-fixtures.js) uses the production simulator under Bun. [The native runner](../tests/parity.gd) uses the same GDScript rules as interactive play. [The UI test](../tests/game_kit.py) covers an actual Chromium export and extracted native launch. GitHub Actions verifies the Godot 4.8 Linux binary archive against its pinned SHA-512 before running the parity suite. The test script itself runs offline with installed tools.

After changing the native sources or browser reference rules, run `bun tools/game-kit.js` to rebuild the default trace and downloadable ZIP. Refresh its entry in `docs/SHA256SUMS` after reviewing the new replay, then rebuild the standalone page.

This mission covers Signal Rush gameplay. The native project has its own camera, lighting, materials and HUD. Native audio, touch and controller support, other games and additional operating systems remain on the [roadmap](../ROADMAP.md).
