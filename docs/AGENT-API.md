# 3DL-006 · Copper Run for AI agents

An agent can replay a saved drive, vary lateral grip and verify the answer without opening the game. The local API and JavaScript SDK call the same [experiment](../site/src/test-track.js) as the browser. The [Rust CLI](../cli/src/track.rs) independently implements the Copper Run equations and runs without a JavaScript engine.

[Browser export](../site/agents/Copper-Run.json) · [3DL-002 measurements](test-track.csv) · [Request schema](../site/agents/schemas/request.schema.json) · [Result schema](../site/agents/schemas/result.schema.json) · [Error schema](../site/agents/schemas/error.schema.json)

## Start with the nine laps

Run from the repository root. The first command prints the full sweep. The second shows the effect of moving from 100% to 140%. Neither installs packages or starts a server.

```sh
bun examples/copper-run.js
bun examples/copper-run.js site/agents/Copper-Run.json --compare
```

The Jackal finished 24 ticks earlier, the Mako 41 ticks earlier and the Rampart 11 ticks earlier. The Rampart also missed gate 3, which it cleared at 100%. The same steering inputs can produce a quicker finish and a worse score.

To supply a personal trace, open [Test track](https://qsolkcb.github.io/3DLab/?track=1), choose **Your last drive** and save **JSON**. Pass the downloaded file to the same commands. The browser's JSON includes results. All three interfaces discard those results before replay.

## Choose an interface

| Command | Local API and SDK | Native CLI |
| --- | --- | --- |
| `list` | Discover the experiment, setting limits, chassis and sweep | `lab3d list` |
| `validate` | Validate a track or a full project through the browser loaders | `lab3d validate FILE` checks a track |
| `replay` | Run all three chassis at one grip setting | `lab3d replay FILE --lateral 100 --ticks 1324` |
| `sweep` | Run the same inputs at multiple grip settings | `lab3d sweep FILE --lateral 60,100,140` |

### Local API

Send a single `3dlab.agent/1` request to stdin. The response is one JSON object on stdout, including for validation errors. Success exits 0 and an invalid request exits 2.

```sh
printf '%s\n' '{"format":"3dlab.agent/1","command":"list"}' | bun tools/agent-api.js

bun -e 'const input=await Bun.file("site/agents/Copper-Run.json").json();
console.log(JSON.stringify({format:"3dlab.agent/1",command:"sweep",input}))' |
  bun tools/agent-api.js
```

An in-process caller can pass the same object to `request(message)` in [api.js](../site/agents/api.js). To use local HTTP, start `bun tools/agent-api.js --serve 8176`. With no port the OS chooses one and the process prints the address on stderr. Send the same body to `POST /v1` with `Content-Type: application/json`. Stop with Ctrl+C.

```sh
curl --noproxy '*' -sS http://127.0.0.1:8176/v1 \
  -H 'Content-Type: application/json' \
  -d '{"format":"3dlab.agent/1","command":"list"}'
```

The optional listener binds to 127.0.0.1, checks the Host header and rejects browser Origin headers. It accepts inline data. There are no URL fetches, server filesystem options, script execution or persistent sessions. It has no authentication for local processes. Keep it on loopback. The [Pages site](https://qsolkcb.github.io/3DLab/) serves static modules and fixtures only.

### JavaScript SDK

The [SDK](../site/agents/sdk.js) and [TypeScript declarations](../site/agents/sdk.d.ts) ship together. No package install is needed. This example runs from a script at the repository root.

```js
import {validate, replay, sweep, compare} from './site/agents/sdk.js';

const track = await Bun.file('site/agents/Copper-Run.json').json();
const check = validate(track);
if (!check.ok) throw new Error(check.error.message);

const first = replay(track, {ticks: 480, lateral: 100});
const trial = sweep(track, {lateral: [60, 100, 140]});
if (!first.ok || !trial.ok) throw new Error('Invalid experiment');
console.log(first.result.runs);
console.log(compare(trial.result, 100, 140));
```

In the running site, import `./agents/sdk.js` from the page. The single-file edition maps the module to `lab/agents/sdk.js`. Pass an already parsed JSON object in browsers. [JavaScript](../examples/copper-run.js) and [TypeScript](../examples/replay.ts) examples run directly with Bun.

`compare(result, from, to)` subtracts the first setting from the second for each chassis. It requires both settings in the same sweep and raises `RangeError` for an absent setting. It returns a null finish delta when either run is unfinished. Added and recovered misses count only gates reached by both runs.

### Standalone Rust CLI

From a successful [GitHub Actions run](https://github.com/QSOLKCB/3DLab/actions/workflows/lab.yml), download the **lab3d-linux-x86_64** artifact. Extract its tarball and follow the [kit instructions](../cli/README.md). The kit contains the executable, input, original CSV, calculated JSON, schemas, licences and checksums.

For a source build, install Rust and Cargo. The first build fetches locked crates. Subsequent builds work with `--offline` once cached.

```sh
cargo build --locked --release --manifest-path cli/Cargo.toml
cli/target/release/lab3d validate site/agents/Copper-Run.json
cli/target/release/lab3d replay --ticks 1324 --lateral 100 < site/agents/Copper-Run.json
cli/target/release/lab3d sweep site/agents/Copper-Run.json --csv my-laps.csv
cmp my-laps.csv docs/test-track.csv
```

Omit the input path or pass `-` for stdin. A successful command prints one JSON object to stdout. Invalid options or data exit 2. File errors exit 3. For a failed validation or export, stdout stays empty and stderr contains the structured error. Choose a new destination for each CSV. The CLI writes a temporary file beside the destination and publishes it with an exclusive hard link. Filesystems without hard links can still use JSON output. CSV contains the summary rows at 3DL-002 precision. The browser's CSV contains per-tick telemetry.

## Contract and limits

The schemas describe JSON structure. The runtime also validates total duration, requested prefixes and project semantics. A minimal replay request is shown below.

```json
{
  "format": "3dlab.agent/1",
  "command": "replay",
  "ticks": 120,
  "input": {
    "format": "3dlab.track/1",
    "hz": 120,
    "lateral": 100,
    "setup": {"power": 100, "mass": 100, "grip": 110},
    "trace": [[240, 1, 0, false]]
  }
}
```

- Each trace row contains a positive tick count, pedal and steering in [−1, 1], and a boolean drift flag. The entire trace must be valid even when only a prefix will be used. Total duration is 1–10,800 ticks at 120 Hz.
- The input limit is 1 MiB. The CLI measures file bytes. The JavaScript API measures serialised input and permits an additional 4 KiB for the wire envelope. `validate` accepts `3dlab.project/1` through the JavaScript loader. Only `3dlab.track/1` can be replayed.
- The optional top-level `ticks` sets a positive prefix up to the trace duration. Each car stops at the earlier of its finish or the cap. Top-level `lateral` overrides the saved percentage for replay. For sweeps supply an ordered array of distinct integers from 40 to 160. The default is `[60,100,140]`.
- Branch on `ok`. On success read `result`. On failure inspect `error.code` and `error.message`. A failure has no partial result. The native CLI sends its error envelope to stderr.
- `result.ticks` is the input budget. Each row's `ticks` is active time. `finishSeconds` is null on DNF. `missedGates` contains one-based IDs. `unreached` counts later checkpoints separately. Distance and time use three decimal places, speeds and tyre saturation percentages use two. JSON numbers may omit trailing zeros.

## Verification

The fixture was downloaded from the offline 3DL-002 panel at 60%. It has 125 control rows and 7,200 input ticks. The [independent comparison](../tests/agents.py) parses all 13 columns of the original CSV. All nine rows matched across the API, SDK and Rust CLI. The native CSV matched byte for byte. The test repeated with socket creation and connection blocked for the child processes. Another 1,000 seeded traces matched between JavaScript and Rust across 3,000 chassis runs at the reported precision. These checks cover the sampled inputs and published precision. They do not establish bitwise identity of floating-point state on every platform.

| File | SHA-256 |
| --- | --- |
| `site/agents/Copper-Run.json` | `960b6cf6d74741d913b15d872c75d7fecf83441679aed88dd2ad22640e0b2e69` |
| `docs/test-track.csv` | `12406f62c8cda4302b41411875c48181b0c08d503b9da79076bb09ee6b93b247` |

Reproduce with Bun 1.3.6 and Rust 1.85.1. The default Python check uses the standard library. The optional `--offline` check uses Linux libseccomp. The optional `--schemas` check uses Python jsonschema with draft 2020-12 support.

```sh
bun test tests/agents.test.js tests/track.test.js
cargo test --locked --manifest-path cli/Cargo.toml
cargo build --release --locked --offline --manifest-path cli/Cargo.toml
python3 tests/agents.py --offline --schemas --fuzz 1000
```

The [browser check](../tests/track.py) additionally passes each fresh JSON download through the SDK on HTTP and in the network-disabled single-file build. Both WebGL 2 via SwiftShader and Canvas 2D matched the reference. The optional loopback HTTP test runs separately from socket-blocked replay.
