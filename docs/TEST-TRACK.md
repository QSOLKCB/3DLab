# 3DL-002 · Test track

[Open the experiment](https://qsolkcb.github.io/3DLab/?track=1) or choose **Copper Run → Handling → Test track…** in the Inspector. Select **Jackal reference**, choose **140%**, then select **gate 3** in the Rampart row. Switch between **100%** and **140%**. The timeline follows the same crossing on each run.

![The Rampart misses gate 3 at 140% lateral grip. All three speed curves share a time cursor.](test-track.png)

The [R003 comparison](PHYSICS.md) adds Mako and Rampart reference inputs. This page keeps the original nine Jackal-input laps as a control.

## What changed on one 1,000 m lap?

All three cars got faster and spent less time at the tyre limit as lateral grip increased. Gate accuracy depended on when each car arrived. The steering was timed for the Jackal, so these results describe one input trace. A driver who adapts to each car could get different results.

| Chassis | Lateral grip | Finish (s) | Avg km/h | Peak km/h | Ticks at limit | Missed gate IDs |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Jackal | 60% | 25.242 | 142.62 | 178.34 | 32.19% | 10 |
| Jackal | 100% | 24.350 | 147.84 | 184.00 | 17.28% | None |
| Jackal | 140% | 24.150 | 149.07 | 185.96 | 6.76% | None |
| Mako | 60% | 23.917 | 150.52 | 184.77 | 51.11% | 8, 9, 10 |
| Mako | 100% | 22.942 | 156.92 | 194.19 | 32.22% | 7, 8, 10 |
| Mako | 140% | 22.600 | 159.29 | 198.16 | 21.53% | 7, 8, 10 |
| Rampart | 60% | 28.292 | 127.25 | 159.82 | 18.44% | 2, 6, 7, 10 |
| Rampart | 100% | 27.650 | 130.20 | 162.54 | 6.30% | 5, 6, 7, 9 |
| Rampart | 140% | 27.558 | 130.63 | 163.27 | 0.82% | 3, 5, 6, 7, 9 |

**Gate 3 at 280 m** illustrates the trade-off. The Rampart crossed 2.630 m left of centre on tick 1,324 at 100%. At 140% it arrived one tick earlier, 2.826 m left of centre. The rule requires less than 2.8 m, so the second run missed by about 2.6 cm. Neither run touched a barrier.

[Raw sweep CSV](test-track.csv) includes the exact finish ticks, saturation counts and gate IDs. The panel shows changes against **each chassis’s own 100% run**. A difference of 10 percentage points (pp) means, for example, a change from 30% to 40% of ticks at the limit.

## Run your own comparison

1. Set the engine power, tyre grip and mass in Copper Run. Drive with the keyboard, touch controls or gamepad. Opening **Test track…** pauses the game. The next drive replaces the previous recording on its first tick.
2. Choose **Your last drive**. The comparison holds the initial settings fixed, even if you moved a slider mid-drive. It starts each chassis from rest and replays up to 90 seconds of recorded simulation time. A pause adds no ticks.
3. Try **60%**, **100%**, **140%** or any whole percentage from 40 to 160. Use **Speed**, **Tyre use** and **Track** to scrub or replay at 0.5× to 4×. The plan view exaggerates lateral motion. A finished car stays at the finish while the others run.
4. Select a gate to see its crossing time, distance from centre, speed, tyre use and baseline result. The game checks the first tick at or beyond each gate. A struck number marks a miss. A grey gate was never reached. If the input ends early, the row shows DNF and the distance reached. A short trace can finish on a faster chassis while a slower one still has gates ahead.
5. Save **JSON** to keep the controls, setup and results locally. **Open JSON** validates the controls and recalculates all results. **CSV** exports every simulated tick for both the baseline and trial, including controls, speed, position, tyre use, saturation, barrier contact and gate outcomes. The capture stays in this tab until you save it or start a new drive. Reloading clears the capture.

## Method

The [reference trace](../site/src/test-track.js) contains 7,200 ticks at 120 Hz. One Jackal run supplied steering decisions every 15 ticks, rounded to hundredths. The pedal drops to 35% during 8–8.75 s and 65% during 14–14.5 s. Drift is held during 11–11.25 s. The remaining ticks use full throttle and steering returns to neutral after the last sample. The [fixture test](../tests/track.test.js) reconstructs the original recording. Replays index that fixed sequence by time without adjusting for speed or gate position.

The [Copper Run simulation](../site/src/sim.js) uses the same rules for the live drive and replay. The reference setup uses 100% power, 110% tyre grip and a 100% mass setting. Chassis mass factors are Jackal 1.15, Mako 1.00 and Rampart 1.48. At 100% lateral grip, comparison with [the previous simulation](https://github.com/QSOLKCB/3DLab/blob/485d12981eca964e67aab64094e8aa21f98f1cc8/site/src/sim.js) matched all 8,993 active ticks across the three cars for speed, progress, lateral velocity, offset, grip, gate count, score and finish state.

For lateral multiplier `r` and tyre force limit `L`, the [GameTricks kernel](../site/vendor/grip.js) receives `(Fx, Fy / r)`. It scales both components by the same factor when the request exceeds `L`. Multiplying the returned lateral component by `r` restores road units. The straight-line limit stays at `L` while the lateral limit becomes `r × L`. Cornering can still reduce the force available for acceleration or braking.

- **Tyre use** is the delivered percentage of the shared force budget. **Saturated** is the fraction of active ticks when the requested force reached or exceeded that budget.
- **Average speed** uses course progress capped at 1,000 m divided by elapsed simulation time. **Peak speed** uses the highest forward speed sampled after a step. Timing ends on the first finish tick or the last input. No idle frames after the finish enter the statistics.
- **Trace format** is `3dlab.track/1`. Each row is `[tickCount, pedal, steering, drift]` with two axes in [−1, 1] and a boolean drift flag. The browser accepts up to 1 MiB of JSON and at most 10,800 ticks. Saved measurements have no effect on the replay.

## Reproduce

```sh
bun tools/test-track.js
bun tools/test-track.js Copper-Run.json
bun test tests/track.test.js
uv run --offline --no-project python tools/standalone.py
python3 tests/track.py
```

The second command takes your own exported JSON. The Bun tests compare the nine runs against the checked-in CSV, exercise 1,000 combinations of lateral grip and input, and check partial laps, imports and per-tick exports. The [browser check](../tests/track.py) uses Playwright and Chromium. It compares the HTTP site and network-disabled single-file edition with WebGL 2 (SwiftShader) and Canvas 2D. The 60% trial and its baseline yielded 18,287 telemetry rows in every run.
