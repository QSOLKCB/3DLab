# 3DL-R009 · The Scripting Floor

**Can a checkpoint fire once on the way out, stay silent on the way back and fire again after restart?** In the default Signal Rush route, checkpoint 2 fires at tick 215. The return crosses the same cell without a second event. Restarting the replay resets the checkpoint.

[Edited run JSON](scripting/edited.json) · [Ordered log and timing sample](scripting/measurement.json) · [Godot game kit](GAME-KIT.md)

## Try it

1. Open **Export → Godot game kit… → The Scripting Floor**. The panel uses the current playable Signal Rush map and movement settings. Choose **Run triggers**. The white path follows the shortest route to the flag. The marker shows the runner's cell.
2. Select **Tick 215** on the default map. Drag the time control to move through the route one tick at a time. The log highlights every event on the selected tick.
3. Pick the spawn cell (7, 9) on the map or type its coordinates. Add a **Checkpoint**. Select **Zone**, set width to 2 and depth to 1, and choose **Add**. Select a rule chip to remove it. Edits invalidate the last result. **Reset** restores the map presets.
4. Run again. Tick zero now records spawn, entry into zone 1, checkpoint 3 and entry into zone 4. The total rises from nine to thirteen events. Choose **Save run JSON** to keep the program and trace. **Check run…** replays the file against the current grid, settings and generated route. Try the linked file with the default level and 100% movement settings.
5. With a successful run selected, download the kit. Its run.json includes the same trigger program and log. Press **T** in the extracted Godot game to compare the replay. Free play and personal bests are unaffected. Closing the dialog clears the session. The map and portable project formats do not store these rules.

| Browser, preset at tick 215 | Native game, edited run at tick 215 |
| --- | --- |
| ![Route trigger inspector](scripting/floor.png) | ![Godot replay at checkpoint 2](scripting/checkpoint.png) |

## Contract and limits

[JavaScript](../site/src/triggers.js) and [GDScript](../game-kit/triggers.gd) read an optional `script` object in `3dlab.game/1`. Existing plain runs omit it and omit `expected.triggers`. Plain Level-Edit files stay unchanged.

```json
{"format":"3dlab.triggers/1","rules":[["zone",6,8,3,3],["checkpoint",7,6,1,1]]}
```

Each rule is a kind, left column, top row, width and depth. Integer rectangles fit inside the grid. The left and top edges count, the opposite edges are exclusive. X increases east and Z down the map. Columns and rows start at zero. A cell centre is four metres from the next. The observer samples the player's centre after movement using the same nearest cell as gameplay. Jumping leaves membership unchanged for a fixed X and Z. Zones span the full height. This is discrete occupancy, with no swept intersection between ticks.

The first rule covers the spawn neighbourhood. The preset also uses required Level-Edit survey checkpoints, or the middle route cell if none exist. Checkpoints are one cell and latch on first occupancy. A zone emits on entry and exit, including re-entry. No leave events are invented at shutdown.

The host supplies tick zero and every subsequent 120 Hz simulation tick through capture. Each event is `[tick, kind, rule, cell]`. Rule IDs start at 1. Built-in events use 0. Cell is row × columns + column. Compare integers and event order exactly. Within a tick the order is spawn at zero, rules in list order, relay A, relay B, flag, capture. Original gate events and movement checks remain separate. The 60 Hz score clock still reports 2,895 for the 5,790-tick capture.

| Budget | Enforcement |
| --- | --- |
| 16 rules, 120,000 commanded ticks, 2,048 emitted events | Checked by both replay implementations. Overflow rejects a run. Plain kits retain their existing limits. |
| 240 ticks per animation frame | The [panel](../site/src/trigger-panel.js) yields between batches. Cancel or change a rule to discard pending work. A failed file check retains the prior successful result. |
| 4 MiB file | Browser and native kit bound input. Browser regenerates movement locally. The optional tool rebuilds commands from the level and settings. No source text from files runs. |
| Optional Wasmoon | Trusted local Lua only. No standard libraries or object proxy, 4 MiB traced Lua allocation ceiling, 100 ms per function timeout setting. The offline worker has a 10 s watchdog. These limits do not constitute a sandbox for third-party code. |

## Qualification

Baseline `72e0cbed671845a27d09969a83d7a9de0517cc3e` after PR #12 passed 91 Bun tests. The existing [flight fixture](TERRAIN-TOOLS.md) still produced 125 events over 501 stations on seed 1983. The game and tests are in `b452b9965ae30fc0b59574d93dc7eea1feb72f7a`, the optional tools in `ce70dea34f91ee6e282b9ac503d639170e1681e4`. Standalone HTML grew from 11,029,278 to 11,051,505 bytes (+22,227). The kit grew from 56,560 to 60,017 bytes. No new runtime packages or remotely loaded assets.

- **Independent movement.** Godot 4.8 simulated 1,022 original runs and the same 1,022 with triggers, totalling 732,296 ticks. The corpus includes 1,000 seeded input traces. The extracted kit rejected 15 invalid maps and deliberate one-tick changes to both a relay and a checkpoint.
- **Shared movement.** [Lua](../tools/events/route.lua) received 5,791 integer observations from the browser simulation, including spawn. Native Lua 5.3 via texlua, Bun 1.4.5 with Wasmoon 1.16.0 and offline Chromium with Wasmoon matched the nine-event preset and the edited thirteen-event log. Lua independently evaluates the rules. Only Godot independently advances movement.
- **Measured cost.** Before batching, one edited-run observation on Linux x86-64, Ryzen 9 5950X, took 580.4 ms with Bun and Wasmoon, 10.6 ms with the native Lua subprocess and 932.7 ms with the Python and Chromium worker path. Timers exclude initial JS route generation. These paths include different startup, serialization and comparison work. Concurrent tests ran. This is an end-to-end observation with no claim of runtime ranking or gameplay frame rate.
- **GPU and offline.** Chromium 161.0.8219.4 WebGL 2 on a [verified RTX 5060 Ti](DEVICES.md) and forced software exported byte-identical edited JSON offline. The same run matched under a local /3DLab/ prefix. Browser tests used 1280 × 840 and a 360 × 740 layout check. Godot OpenGL Compatibility on NVIDIA 595.112.07 rendered at 1280 × 720 and matched two T replays. The capture harness stepped physics directly between selected draws.
- **Faults.** Comparing unencoded commands initially rejected a valid JSON round trip because negative zero serializes as zero. The tool compares serialized command values. Changing the fourth event tick produced browser event 4 and Godot `run.triggers[3][0]`. Tests also reject unknown kinds, bad bounds, oversized logs and tick counts, and a repeated zone crossing that exhausts the event budget.

Integrated graphics, physical mobile devices, sustained low-power Wasmoon runs, freely authored Lua, gameplay actions and general-purpose scripting remain open. The delivered UI observes the generated Signal Rush replay. Cloudbreak's optional Lua experiment still samples survey stations.

## Cost of calling Lua every tick

The [stress fixture](../tools/events/stress.js) uses a 478-step serpentine route, 69% movement speed and 16 zones. The 118,705 samples include tick zero. JavaScript, native Lua and both Wasmoon paths matched all 50 events. Godot verified capture at tick 118,704.

The default Wasmoon bridge sends up to twelve consecutive observations per call. It packs each as `cell × 16 + mask × 4 + flag × 2 + capture`. The last two fields are zero or one. Lua recovers ticks from the first tick and list position, running the unchanged observer for every sample. The native Lua path still consumes individual rows. Use `--scalar` for the original Wasmoon bridge.

| Sequential observation, ms | [Scalar](scripting/stress-scalar.json) | [Batched](scripting/stress-batch.json) |
| --- | ---: | ---: |
| Bun with Wasmoon | 10,634.2 | 1,231.1 |
| Python and offline Chromium worker | 7,868.8 | 1,586.1 |
| Native subprocess control | 165.5 | 155.7 |

One pair after the main suites completed. Timing excludes JS preparation of the input rows and packing. Browser timing includes process startup and transfer, while the watchdog covers only worker operation. The [edited example after batching](scripting/batched.json) still emitted 13 events. These results support batching for this tool. They cannot establish a speedup on other devices.

## Reproduce

From the repository root with Bun, Godot 4.8 and Playwright Chromium installed, set GODOT if the binary is outside PATH. Use the [desktop probe](DEVICES.md) before opting into LAB_GPU on Linux.

```sh
bun test
sh tools/parity.sh
uv run --no-project python tools/standalone.py
LAB_GPU=1 uv run --no-project --with playwright python tests/scripting.py
SOFTWARE=1 uv run --no-project --with playwright python tests/scripting.py
cmp build/scripting/webgl/edited.json build/scripting/software/edited.json
godot --headless --path game-kit -- --verify "$PWD/docs/scripting/edited.json"
godot --path build/scripting/webgl/Signal-Rush --script "$PWD/tests/trigger_capture.gd"
```

Optional local [comparison tool](../tools/events/route.js). Use the existing [isolated lockfile](../tools/events/bun.lock) to install Wasmoon once. Omit --native or --browser when the corresponding runtime is unavailable. Set LUA to a Lua 5.3+ executable. Wasmoon remains outside the shipped site.

```sh
(cd tools/events && bun install --frozen-lockfile --ignore-scripts)
bun tools/events/route.js --json
bun tools/events/stress.js
bun tools/events/route.js --scalar build/trigger-stress.json
bun tools/events/route.js build/trigger-stress.json
LUA=texlua uv run --no-project --with playwright python -c 'import os,sys; os.environ["PYTHON"]=sys.executable; os.execvp("bun",["bun",*sys.argv[1:]])' tools/events/route.js --native --browser --json docs/scripting/edited.json
```
