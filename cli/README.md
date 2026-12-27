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
```

Use a fresh filename for each CSV. Existing paths are protected. A replay uses the saved lateral grip unless you specify `--lateral 80`. A sweep defaults to 60%, 100% and 140%. Pass a comma-separated list such as `--lateral 70,100,130` for another comparison. Whole percentages from 40 to 160 are valid. All runs start from rest and stop on the finish tick or the last requested input.

Use a `3dlab.track/1` file from **Copper Run → Test track → JSON**. Omit the path or use `-` to read stdin. The CLI validates all controls before running. It ignores embedded results. The same rule applies to saved Terrain and Lighting results.

- **Terrain** accepts a browser survey or the three fields in `Terrain.json`. Set `seed` to any unsigned 32-bit integer and `metres` to 1000, 5000 or 20000. Each 40 m station includes seam checks and modelled costs for the 764 × 451 reference camera. Compare the matching seed columns in `terrain.csv`.
- **Lighting** accepts a browser capture or `Lighting.json`. Choose `chase`, `overhead` or `kerb`. Set `selectedSize` to 1024, 512, 256, 128 or 0. The executable includes the caster geometry and camera buffers. It computes five budget rows and four isolated cases locally. The CSV holds the five budget rows. The three reference reports are in `lighting-reference.json`.
- **Validate** accepts any experiment input or a `3dlab.project/1` JSON file. It checks every scene, sound recipe and map rule, including whether the exit is reachable with all relays active. It does not open portable ZIPs or follow file paths.

| Exit | stdout | stderr |
| --- | --- | --- |
| 0 | One `3dlab.agent/1` success object | Empty. The separate `--help` command prints usage here. |
| 2 | Empty | Structured input or usage error |
| 3 | Empty on input or export failure | Structured I/O error |

To compile from a source checkout, use `cargo build --release --locked --manifest-path cli/Cargo.toml`. The executable is `cli/target/release/lab3d`. The first build needs the locked crates. Add `--offline` once they are cached.

[Source, schemas and verification](https://github.com/QSOLKCB/3DLab/blob/main/docs/AGENT-API.md)
