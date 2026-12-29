# lab3d · Offline experiments and project validation

This command runs locally with no JavaScript runtime or browser. The prebuilt archive targets Linux x86-64. From the extracted directory, verify the kit and reproduce the packaged measurements.

```sh
sha256sum -c SHA256SUMS
./lab3d list
./lab3d validate Copper-Run.json
./lab3d replay --ticks 480 < Copper-Run.json
./lab3d sweep Copper-Run.json --csv my-laps.csv
cmp my-laps.csv test-track.csv
./lab3d terrain Terrain.json --csv my-flight.csv > my-flight.json
cmp my-flight.json flight.json
./lab3d lighting Lighting.json --csv my-shadows.csv > my-shadows.json
cmp my-shadows.json shadows.json
./lab3d validate Project.json
./lab3d inspect Project.json | cmp - inspection.json
./lab3d batch Workbench.json | cmp - workbench-report.json
./lab3d validate Surface.glb | cmp - surface-check.json
./lab3d validate Portable.zip > my-project.json
cmp my-project.json portable-check.json
./lab3d validate - < kite.glb > my-model.json
cmp my-model.json glb-check.json
```

Use a fresh filename for each CSV. Existing paths are protected. A replay uses the saved lateral grip unless you specify `--lateral 80`. A sweep defaults to 60%, 100% and 140%. Pass a comma-separated list such as `--lateral 70,100,130` for another comparison. Whole percentages from 40 to 160 are valid. All runs start from rest and stop on the finish tick or the last requested input.

Use a `3dlab.track/1` file from **Copper Run → Test track → JSON**. Omit the path or use `-` to read stdin. The CLI validates all controls before running. It ignores embedded results. The same rule applies to saved Terrain and Lighting results.

- **Terrain** accepts a browser survey or the three fields in `Terrain.json`. Set `seed` to any unsigned 32-bit integer and `metres` to 1000, 5000, 20000 or 100000. Each 40 m station includes seam checks and modelled costs for the 764 × 451 reference camera. Compare the matching seed columns in `terrain.csv`.
- **Lighting** accepts a browser capture or `Lighting.json`. Choose `chase`, `overhead` or `kerb`. Set `selectedSize` to 1024, 512, 256, 128 or 0. The executable includes the caster geometry and camera buffers. It computes five budget rows and four isolated cases locally. The CSV holds the five budget rows. The three reference reports are in `lighting-reference.json`.
- **Validate** accepts any experiment input or a `3dlab.project/1` JSON file. It checks every scene, sound recipe and map rule, including whether the exit is reachable with all relays active. It also accepts original 3D Lab portable ZIPs and standalone binary GLBs. The CLI reads the input in memory and never extracts archive entries or follows model links.

### Agent Workbench

Run `./lab3d inspect Project.json` to check the saved scene settings, terrain seed, placement counts and map. The stock route takes 34 grid steps from spawn to exit with both relays. This excludes the return trip.

Run `./lab3d batch Workbench.json` for a grip sweep, a 1 km flight and a lighting comparison. To check many projects, create a `3dlab.batch/1` object with a `jobs` array. Give each entry a unique `id`, a `command` of `validate` or `inspect` and the parsed project JSON as `input`. The limit is 32 jobs and 1 MiB overall. Binary validation stays separate.

**Check result.failed even on exit 0.** A completed batch may contain rejected inputs. Each failed row retains its ID and error code. A malformed plan exits 2 with no report. Keep the plan to repeat the experiment. See the [workbench contract](https://github.com/QSOLKCB/3DLab/blob/main/docs/AGENT-API.md#agent-workbench).

The kit includes a six-model `Portable.zip` with 25,628 triangles. On success, read `result.models` for sizes, hashes, poses and geometry. `result.selected` is zero-based. ZIPs may hold eight files of up to 32 MiB each, 64 MiB combined, with a maximum of 750,000 triangles per model and 1,500,000 overall. Keep the original ZIP layout. A re-zipped folder may have different headers or compression. The native checks cover geometry including Draco and Meshopt, animation, skeletons, morphs, all embedded PNG and JPEG pixels, transformed world bounds and material inputs. In each model’s `info`, inspect `images` for straight RGBA8 hashes, `bounds` for the imported pose before playback and `materials` for bindings and linear samples at UV (0.5, 0.5). The sample excludes lighting and display conversion. The test chart measures 3 × 2 × 0 metres.

A rejected ZIP reports `PORTABLE`, a rejected standalone model reports `GLB`, and an oversized input reports `SIZE`. A failure never emits a partial model list.

| Exit | stdout | stderr |
| --- | --- | --- |
| 0 | One `3dlab.agent/1` success object | Empty. The separate `--help` command prints usage here. |
| 2 | Empty | Structured input or usage error |
| 3 | Empty on input or export failure | Structured I/O error |

To compile from a source checkout with Rust 1.88 or newer, use `cargo build --release --locked --manifest-path cli/Cargo.toml`. The executable is `cli/target/release/lab3d`. The first build needs the locked crates. Add `--offline` once they are cached.

[Source, schemas and verification](https://github.com/QSOLKCB/3DLab/blob/main/docs/AGENT-API.md)
