# lab3d · Copper Run replay

This command runs locally with no JavaScript runtime or browser. The prebuilt archive targets Linux x86-64. From the extracted directory, verify the kit and reproduce the nine 3DL-002 laps.

```sh
sha256sum -c SHA256SUMS
./lab3d list
./lab3d validate Copper-Run.json
./lab3d replay --ticks 480 < Copper-Run.json
./lab3d sweep Copper-Run.json --csv my-laps.csv
cmp my-laps.csv test-track.csv
```

Use a fresh filename for each CSV. Existing paths are protected. A replay uses the saved lateral grip unless you specify `--lateral 80`. A sweep defaults to 60%, 100% and 140%. Pass a comma-separated list such as `--lateral 70,100,130` for another comparison. Whole percentages from 40 to 160 are valid. All runs start from rest and stop on the finish tick or the last requested input.

Use a `3dlab.track/1` file from **Copper Run → Test track → JSON**. Omit the path or use `-` to read stdin. The CLI validates all controls before running. It ignores embedded results. Full project validation is available through the JavaScript API and SDK.

| Exit | stdout | stderr |
| --- | --- | --- |
| 0 | One `3dlab.agent/1` success object | Empty. The separate `--help` command prints usage here. |
| 2 | Empty | Structured input or usage error |
| 3 | Empty on input or export failure | Structured I/O error |

To compile from a source checkout, use `cargo build --release --locked --manifest-path cli/Cargo.toml`. The executable is `cli/target/release/lab3d`. The first build needs the locked crates. Add `--offline` once they are cached.

[Source, schemas and verification](https://github.com/QSOLKCB/3DLab/blob/main/docs/AGENT-API.md)
