# 3DL-R003 · The Physics Engine

**All three chassis cleared all ten gates at 100% lateral grip when steering was timed for that chassis.** Each missed at least two gates on either of the other recordings. Holding the inputs fixed gives a repeatable grip comparison. Changing the recording shows how much the choice of steering affects the result.

[27 laps CSV](physics.csv) · [Jackal control](TEST-TRACK.md) · [Mako inputs](../site/agents/Mako.json) · [Rampart inputs](../site/agents/Rampart.json)

## Replay a crossing

1. In the checkout or standalone edition, open **Copper Run → Handling → Test track**. Select **Jackal reference**, **140%**, then Rampart gate **3**.
2. Switch **Input trace** to **Rampart reference**. The panel keeps the gate, chassis and grip and seeks to the new crossing. The deltas compare with 100% grip on the newly selected trace.
3. Expand **Compare all 27 reference laps**. Select a chassis to see nine results. Choose an input name to inspect that row. With no gate selected, the replay selects the first miss or gate 1 for a clear lap. Use **27 laps CSV** for all three chassis. The top JSON and telemetry buttons still export the active experiment.
4. For a personal drive or an imported trace, the summary table below the chart uses that drive's setup. The expandable reference table always uses the fixed controls. Choosing a row there returns to the reference setup.

### Rampart at gate 3, 280 m, 140% grip

| Steering recorded on | Crossing tick | Offset from centre (m) | Speed (km/h) | Result |
| --- | ---: | ---: | ---: | --- |
| Jackal | 1323 | −2.825678 | 141.464 | Miss |
| Mako | 1323 | −3.190268 | 141.409 | Miss |
| Rampart | 1323 | −0.029325 | 141.478 | Hit |

The gate requires an absolute offset below 2.8 m on the first tick at or past 280 m. Negative is left. The [original miss](TEST-TRACK.md) survives to within rounding at 2.6 cm outside the gate. On this crossing the steering history changes the outcome even when arrival ticks agree.

| Jackal inputs | Rampart inputs |
| --- | --- |
| [![Rampart misses gate 3](physics-reference.png)](physics-reference.png) | [![Rampart clears gate 3](physics-rampart.png)](physics-rampart.png) |

## How much does the trace matter?

Each cell below gives **average km/h / percentage of active ticks saturated / misses** at 100% lateral grip. The [full CSV](physics.csv) also includes 60% and 140%, finish ticks, peak speed, barrier ticks and gate IDs.

| Input trace | Jackal | Mako | Rampart |
| --- | --- | --- | --- |
| Jackal | 147.84 / 17.28 / 0 | 156.92 / 32.22 / 3 | 130.20 / 6.30 / 4 |
| Mako | 147.49 / 16.01 / 2 | 156.69 / 30.47 / 0 | 130.32 / 4.68 / 5 |
| Rampart | 148.76 / 9.99 / 5 | 158.13 / 28.88 / 6 | 130.59 / 2.09 / 0 |

For example, Mako gained 1.44 km/h on Rampart's inputs compared with its own but missed six gates. Ranking by speed alone rewards missed turns. Three transferred laps also touched a barrier for one tick each. The comparisons include those impacts.

The [recorder](../tools/record-steering.js) runs the original Jackal policy once per chassis at stock settings. Every 15 simulation ticks it samples the next gate, clamps 0.65 times lateral error minus 0.22 times lateral velocity to ±1, then rounds to hundredths. All traces use the original pedal cuts and drift interval. The [frozen samples](../site/src/steering.js) return to neutral steering after their recording ends. The player consumes 7,200 ticks of scheduled input or stops at the finish. It never steers in response to the replay chassis. Each sweep varies only steering trace, chassis and lateral grip. The [comparison code](../site/src/track-sweep.js) retains summary data on first expansion and discards the inactive frame arrays.

## Independent numerical checks

The [physics probes](../tools/physics.js) run outside the game. They use the existing 120 Hz rules and local rigid body integrator. No friction constants, gate tolerances, collision responses or live time steps changed.

- **Braking from 100 km/h.** Apply full negative pedal and cancel lateral damping with steering. The longitudinal tyre limit binds for all three stock masses. For positive speed v in m/s, dv/dt = −a − bv² where a = 0.55 + min(16/mass, 9.81 × 1.1) and b = 0.003. Integrating to rest gives time atan(v√(b/a))/√(ab) and distance ln(1 + bv²/a)/(2b). All three stopped in 276 ticks (2.300 s) and 30.827 m against 2.300517 s and 30.957 m continuously. Updating velocity before position shortens the simulated stop by about 13 cm. Bounds are one tick of time and two ticks of initial travel.
- **Suspension probe.** A 300 kg sprung mass starts 50 mm from equilibrium at rest with stiffness 18,000 N/m and damping 1,800 N·s/m. With t in seconds and ω = √51 rad/s, the exact displacement is 0.05 exp(−3t) [cos(ωt) + 3 sin(ωt)/ω] metres. Peak absolute errors over two seconds were 2.860, 1.415 and 0.704 mm at 60, 120 and 240 Hz. This isolates integration error. Copper Run still has no wheel travel, load transfer or sprung chassis.
- **Collision and rotation.** The [tests](../tests/physics.test.js) compare both road barrier signs with a free step, including the 0.25 lateral rebound and 0.984 forward multiplier. A box travelling at 600 m/s sweeps against a 1 mm wall in one tick and retains tangential speed. Isotropic free spin follows the quaternion half-angle solution for one revolution.
- **Cloudbreak.** For 600 ticks of straight assisted flight, speed first increases by 52/120 m/s per tick. Once acceleration is uncapped, the gap to 28 m/s decays by a factor of 1 − 3.3/120 per tick. The check compares every step to this discrete solution. Turning flight and aerodynamic forces remain outside this check.

## Reproduce

From merged baseline `d2e708b964809f82dc5ca0381e7b796d04aab7ad`, the original nine laps matched the published CSV before the changes. The following commands exercise the expanded checkout.

```sh
bun tools/record-steering.js | cmp - site/src/steering.js
bun tools/test-track.js | cmp - docs/test-track.csv
bun tools/test-track.js --all | cmp - docs/physics.csv
bun tools/physics.js
bun test
cargo build --release --locked --manifest-path cli/Cargo.toml
uv run --no-project python tests/agents.py --offline --fuzz 1000
uv run --no-project python tools/standalone.py
uv run --no-project --with playwright python tests/track.py
```

The browser check needs Playwright Chromium. On Linux x86-64 with Chromium 161, the 27-row CSV agreed across HTTP and network-disabled standalone HTML in WebGL 2 via SwiftShader and Canvas 2D. The screenshots used a local `/3DLab/` path and a 1200 × 1480 viewport. Offline HTML grew from 10,346,647 to 10,355,060 bytes. The API, SDK and independent Rust implementation agree at the [published precision](AGENT-API.md). This checks deterministic rules on one host. Physical vehicle telemetry, real controllers, mobile hardware and other browsers remain unverified.
