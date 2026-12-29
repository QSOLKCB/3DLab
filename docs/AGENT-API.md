# 3DL-006 · Local experiments for AI agents

Replay Copper Run, survey Cloudbreak, compare shadow budgets or validate a project without opening the game. The local API and JavaScript SDK call the same [experiment](../site/src/test-track.js) as the browser. The [Rust CLI](../cli/src) independently implements the three experiments and project checks. It runs without a JavaScript engine.

[Browser export](../site/agents/Copper-Run.json) · [3DL-002 measurements](test-track.csv) · [Request schema](../site/agents/schemas/request.schema.json) · [Result schema](../site/agents/schemas/result.schema.json) · [Error schema](../site/agents/schemas/error.schema.json)

For [R003](PHYSICS.md), substitute [Mako.json](../site/agents/Mako.json) or [Rampart.json](../site/agents/Rampart.json) for Copper-Run.json in any sweep. Each input is a standard `3dlab.track/1` recording. The [combined CSV](physics.csv) prefixes the usual columns with the trace name. Each API, SDK or Rust sweep still uses one trace.

[Material Foundry](MATERIALS.md) exports ordinary GLBs. Pass a saved finish to `lab3d validate` or SDK binary validation to inspect texture hashes, transforms and the sampled material. The studio reflection environment is preview-only.

For `3dlab.game/1` Signal Rush trigger logs use the [local route replay tool](SCRIPTING.md#reproduce) or the exported Godot kit. R009 leaves the agent commands and project schemas unchanged.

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
| `inspect` | Check a saved scene and map | `lab3d inspect Project.json` |
| `batch` | Run an ordered [workbench plan](#agent-workbench) | `lab3d batch Workbench.json` |
| `list` | Discover all three experiments, accepted inputs and choices | `lab3d list` |
| `validate` | Check experiment or project JSON, portable ZIPs and GLBs | `lab3d validate FILE` |
| `replay` | Run all three chassis at one grip setting | `lab3d replay FILE --lateral 100 --ticks 1324` |
| `sweep` | Run the same inputs at multiple grip settings | `lab3d sweep FILE --lateral 60,100,140` |
| `terrain` | Compare tile borders and model draw costs | `lab3d terrain Terrain.json --csv flight.csv` |
| `lighting` | Recompute the shadow budget comparison | `lab3d lighting Lighting.json --csv shadows.csv` |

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

In the running site, import `./agents/sdk.js` from the page. The single-file edition maps the module to `lab/agents/sdk.js`. For JSON validation in browsers, pass an already parsed object. [JavaScript](../examples/copper-run.js) and [TypeScript](../examples/replay.ts) examples run directly with Bun.

`compare(result, from, to)` subtracts the first setting from the second for each chassis. It requires both settings in the same sweep and raises `RangeError` for an absent setting. It returns a null finish delta when either run is unfinished. Added and recovered misses count only gates reached by both runs.

## Agent Workbench

R011 adds two commands to `3dlab.agent/1`. Keep the [plan](../site/agents/Workbench.json) with the [expected report](workbench-report.json). The plan contains the input data, so another machine can reproduce the experiment without the original directory structure.

```sh
bun examples/workbench.js
bun examples/workbench.js site/agents/Workbench.json site/agents/Project.json
bun -e 'const input=await Bun.file("site/agents/Workbench.json").json();
console.log(JSON.stringify({format:"3dlab.agent/1",command:"batch",input}))' |
  bun tools/agent-api.js
cli/target/release/lab3d inspect site/agents/Project.json
cli/target/release/lab3d batch site/agents/Workbench.json
```

The first run compares three chassis at 60% and 140% lateral grip over 120 input ticks, checks 4,000 border pairs over 1 km at seed 1983 and reconstructs the chase lighting study. The second run appends a project inspection. The [Bun example](../examples/workbench.js) reads files on the caller's machine. It exits 1 for an unsuccessful request or a completed batch with failed jobs.

### Inspect a saved scene

Use `inspect(project)`, `lab3d inspect FILE` or a request with `command` set to `inspect` and the parsed project as `input`. The normal project validator checks every scene, map, sound recipe and placement. The `3dlab.inspection/1` result includes the active scene's saved time, haze, shadow, wireframe and resolution settings, Cloudbreak seed, terrain switch and detail, placement counts by brush and the compiled Signal Rush map statistics. Missing legacy sky settings use seed 1983, rings and reference detail. Absent brush keys mean zero placements.

Both implementations search the grid by cell and active relay mask. One step moves to a cardinal neighbour. Gates require their own relay. The exit requires every relay and ends that path. Count each reachable cell once across masks, including the exit. Subtract this count from all walkable cells to find isolated cells. A valid level can have isolated cells. The [stock project](../site/agents/Project.json) has a 15 × 11 grid, 91 reachable cells, none isolated and a shortest exit route of 34 steps. The return trip, player motion and trigger timing are separate [game kit measurements](SCRIPTING.md).

### Check a queue of projects

```js
import {batch} from './site/agents/sdk.js';

const paths = ['site/agents/Project.json', 'site/agents/Terrain.json'];
const jobs = [];
for (const [i, path] of paths.entries()) {
  jobs.push({id:'input-'+i, command:'validate', input:await Bun.file(path).json()});
}
const reply = await batch({format:'3dlab.batch/1', jobs});
if (!reply.ok) throw Error(reply.error.message);
for (const row of reply.result.jobs) console.log(row.id, row.ok ? row.result : row.code);
if (reply.result.failed) process.exitCode = 1;
```

**Check both levels of success.** The client receives a completed `3dlab.report/1` with `passed`, `failed` and one ordered row per job. HTTP 200, top-level `ok:true` and CLI exit 0 mean the batch completed. A rejected job has `ok:false` and an error `code` alongside its ID and command. Later jobs still run. A successful row holds the normal command result. For terrain it holds only seed, metres, number of stations and summary. Use the single command for detailed samples. A successful experiment can still record a missed gate or unfinished race. Apply your own acceptance criteria to the measurements.

- Supply 1–32 jobs under the existing 1 MiB JSON input limit. Each needs a unique case-sensitive ID of 1–48 ASCII letters, digits, underscores or hyphens, a command and inline JSON input. The SDK takes a JSON snapshot before awaiting the first job.
- Use `validate` and `inspect` for checks. Up to eight jobs may run experiments with `replay`, `sweep`, `terrain` or `lighting`. Replay and sweep also take the existing optional `ticks` and `lateral` fields. Each sweep allows up to eight grip settings in a batch. Valid terrain jobs may total at most 100,000 m.
- Preflight rejects duplicate IDs, unknown fields, recursive jobs and excessive work with `REQUEST` before running experiments. The request schema deliberately allows malformed job inputs for negative tests. Runtime checks enforce aggregate limits and input semantics. All jobs run sequentially. Job fields cannot open files, resolve URLs or write CSV. Use individual binary validation for ZIPs and GLBs.
- Compare parsed JSON objects across implementations. Number spelling and key order can differ. Reports omit elapsed time, machine names and timestamps. Preserve the source revision and the input plan alongside the output. Inspection covers saved settings and grid reachability. Rendering, GPU timing and interactive session state require separate browser tests.

### Workbench verification

Base `a3a7da3aebef33d6508a1af2a2f6b129d91bd067` after PR #14. Implementation `e4e9763baf3a01727d98bd1902bebad57e4f8ef6`. On Linux x86-64 with Bun 1.4.5 and Rust 1.88.0 the [cross-interface test](../tests/workbench.py) matched the example report and 1,000 seeded inspections (seed 11, 704 accepted and 296 rejected) with sockets blocked. For a nine-job plan, all three produced matching results with six successful jobs and three failures. Each reproduced its own bytes twice. Chromium 161.0.8219.4 matched that mixed report twice from disk while offline. [Bun regressions](../tests/workbench.test.js) exercise loopback, limits, isolation and mutation during execution. The extracted Linux kit matched all 107 checksum entries and regenerated both reports. Standalone HTML grew from 11,061,838 to 11,066,153 bytes (+4,315).

```sh
cargo build --locked --release --manifest-path cli/Cargo.toml
uv run --no-project python tools/standalone.py
bun test tests/workbench.test.js
uv run --no-project --with jsonschema --with playwright python tests/workbench.py --offline --schemas --browser --fuzz 1000
```

The optional offline subprocess check requires Linux libseccomp. The optional browser check needs Playwright Chromium installed. CI runs the network-blocked comparison without the optional schema and browser dependencies.

## Terrain, lighting and projects

Use the original JSON export from a panel or the compact input shown below. The agent commands read the controls and discard any saved measurements. `validate` checks the input and returns its normalised controls without running a simulation or loading a prepass. The [typed example](../examples/scenes.ts) runs with `bun examples/scenes.ts`.

```js
import {terrain, lighting, validate} from './site/agents/sdk.js';

const flight = terrain({format:'3dlab.terrain/1', seed:1983, metres:20000});
if (flight.ok) console.log(flight.result.summary);
const shadows = await lighting({
  format:'3dl-lighting/1', view:'chase', selectedSize:256, baked:true, contacts:true
});
if (shadows.ok) console.table(shadows.result.measurements);
const doc = await Bun.file('site/agents/Project.json').json();
console.log(validate(doc));
```

For the JSON API, use the same command names and pass the object as `input`. Each line below is a separate request.

```sh
printf '%s\n' '{"format":"3dlab.agent/1","command":"terrain","input":{"format":"3dlab.terrain/1","seed":42,"metres":1000}}' | bun tools/agent-api.js
printf '%s\n' '{"format":"3dlab.agent/1","command":"lighting","input":{"format":"3dl-lighting/1","view":"kerb"}}' | bun tools/agent-api.js
```

### 3DL-003 · Cloudbreak flight

[Terrain.json](../site/agents/Terrain.json) sets a 32-bit unsigned `seed` and a route of 1000, 5000, 20000 or 100000 metres. The simulation flies at 120 Hz and samples the first tick at or beyond each 40 m station, starting at zero. It independently generates each tile and compares the shared positions, normals and colours. Check `summary.firstFault`, `mismatches` and `verifiedMetres`. Station coordinates are rounded to six decimal places.

The 100 km seed 1983 fixture has 2,501 stations through tick 446,360. Coordinates are metres east, up and forward (negative scene Z). Compare six-decimal model positions with the browser within 0.00000051 m. Counts must match exactly. Shared samples require zero Euclidean position gap and zero maximum component error in the dimensionless normals and linear RGB colours. The agents replay the reference even when given a Living flight report.

The `3DL-003/764x451` model uses the reference camera aspect, terrain visibility, tree counts and fixed aircraft, horizon and sky costs. Each sample reports `softwareCalls`, `softwareTriangles`, `webgl2Calls` and `webgl2Triangles`. These are predictions for the reference view. The browser measures actual submissions and can produce different counts after resizing. No agent command measures GPU time. See [the experiment](TERRAIN.md) and [browser counters](terrain.csv).

### 3DL-004 · Copper Run lighting

The browser’s [moving shadow study](SHADOW-PAN.md) exports `3dl-shadow-pan/1`. The agent interfaces accept the stationary format below. They do not replay the pan or measure its timings.

[Lighting.json](../site/agents/Lighting.json) uses the panel’s exact `3dl-lighting/1` spelling. Choose `chase`, `overhead` or `kerb`. The scene is fixed at tick 480 and 960 × 540. Both `baked` and `contacts` default to true. Each run scores three cascades at 1024, 512, 256 and 128 texels per side, then repeats with cascades disabled (0). `selectedSize` defaults to 256 and chooses the isolated cascade measurement. The full reference always uses 1024 with both effects enabled.

The [prepasses](SOURCES.md#3dl-006--local-replay-data) contain camera transforms, receiver flags, depth and mesh data. JavaScript and Rust rasterise the light maps, build the ground bake, trace the contact rays and compare masks. `measurements` includes overlap, edge precision, recall and F1, shadow storage and the step budget. `isolated` separates cascades, bake, contacts and unshadowed output. `contactSamples` counts the rays’ depth samples for the reference calculation even when the selected budget disables contacts. [3DL-004](LIGHTING.md) provides the visual comparisons and PNG exports.

The browser SDK reads two same-origin inputs on demand. The [single-file edition](https://qsolkcb.github.io/3DLab/3DLab.html) and Rust executable embed them. Bun reads the local copies. SDK batch runs, lighting and binary validation return promises. Inspection, JSON validation, terrain, discovery and driving remain synchronous. Use `await request(message)` for generic in-process clients.

### Native project checks

Pass a [project JSON](../site/agents/Project.json) to `validate`. The independent [Rust validator](../cli/src/project.rs) and browser loader check all six scene configurations, optional sky settings, all six sound recipes and the map. The validator compiles `plan/1` or reads `le/1`, checks rooms and marks, then searches over position and collected relays. It verifies minimum path length, mandatory checkpoints and reachable optional rooms by repeating the search with each region excluded. Isolated floor cells alone are warnings in Level-Edit and do not fail validation.

An optional top-level `world` array in `3dlab.project/1` holds up to 256 unique interior cells as `[x,y,kind]` in placement order. Integers count from zero east and south, with a four-metre grid. The compiled tile must be `.` for `moss` or `slate`, and `#` for `crate`, `pine`, `amber` or `cyan`. Repeated coordinates, mismatches, unknown kinds and border placements are invalid. The same validation applies inside a portable ZIP. The [sample project](world/Signal-Grove.json) has ten placements.

Success returns the format and scene. Malformed projects return `PROJECT`. Invalid survey and light controls return `TERRAIN` and `LIGHTING`.

### Portable ZIP and GLB validation

Use [Portable.zip](https://qsolkcb.github.io/3DLab/agents/Portable.zip) or a ZIP downloaded from **Export → Portable project**. The sample includes six models, a selected morph target and three saved poses. It also ships in the Linux kit. From a checkout with the CLI built, these commands generate the same ZIP and compare the two reports by JSON value.

```sh
mkdir -p build
bun examples/portable.js > build/Portable.zip
cli/target/release/lab3d validate build/Portable.zip > build/native.json
bun tools/agent-api.js < build/Portable.zip > build/api.json
bun -e 'import {validate} from "./site/agents/sdk.js";
const sdk = await validate(Bun.file("build/Portable.zip"));
const native = await Bun.file("build/native.json").json();
const api = await Bun.file("build/api.json").json();
if (!sdk.ok || !Bun.deepEquals(sdk, native) || !Bun.deepEquals(sdk, api)) process.exit(1);
console.log(sdk.result.triangles, sdk.result.models.map(m => m.name));'
cli/target/release/lab3d validate - < site/media/kite.glb
```

Pass original bytes to the API. On stdin, a ZIP starts with `PK` and a GLB starts with `glTF`. A damaged signature may require an explicit file suffix or media type to classify the error. For loopback HTTP use the same `POST /v1` endpoint as JSON. The media type selects the validator. The body is the file itself.

```sh
curl --noproxy '*' -sS http://127.0.0.1:8176/v1 \
  -H 'Content-Type: application/zip' --data-binary @build/Portable.zip
curl --noproxy '*' -sS http://127.0.0.1:8176/v1 \
  -H 'Content-Type: model/gltf-binary' --data-binary @site/media/kite.glb
```

The SDK accepts a `Blob`, `File`, `Uint8Array` or `ArrayBuffer`. Use `await validate(input)` for detection or `await validateBinary(input, 'zip')` and `await validateBinary(input, 'glb')` to enforce the type. In-process API calls also accept these objects in `request({format:'3dlab.agent/1', command:'validate', input})`. The JSON request schema covers the JSON transport. Binary bodies never need base64 or a server-side path.

| Check | What a pass establishes |
| --- | --- |
| ZIP layout | Original 3D Lab stored entries, exact names and order, matching local headers, directory, CRCs and footer. No extraction, arbitrary paths, extra files or ZIP decompression. |
| Project | Both metadata files fit 256 KiB each. The project hash, settings, sound recipes, level rules, model list, selection and display names passed. |
| Model library | Up to eight GLBs, 32 MiB each and 64 MiB combined. Every model matches its declared path, byte length and SHA-256. The scene limits are 750,000 triangles per file and 1,500,000 combined. |
| Geometry | GLB 2 with a single embedded buffer payload and one scene. Local buffer ranges, strided and sparse values, topology, positions, indices, skin joints, morphs, animation times and saved poses are checked. Draco and Meshopt are decoded locally. External data references are rejected. |
| Textures | All embedded images are decoded, including unused images. Validation resolves texture references and reports materials and transformed bounds. |

A portable model pose can include `"blend":{"clip":1,"weight":0.5}`. Both clips must exist and have distinct zero-based indices. The finite secondary weight ranges from 0 to 1 inclusive. Omit the blend for a single clip or turntable. Validation reports the settings. The [studio pose samples](ANIMATION.md) come from browser playback. The native validator does not evaluate animation at a given time.

The response command is `validate`. A ZIP result has format `3dlab.portable/1`, the project SHA-256, active scene, zero-based selection (null for an empty library), display flag, aggregate geometry and ordered models. Each model includes its archived path, name, size, hash, pose and geometry report. A standalone `glb/2` result has `size`, `sha256` and `info`. Failure returns `PORTABLE` for a rejected archive including an invalid member, `GLB` for a rejected standalone model or `SIZE` for an over-limit input. The agent returns no partial library. Checksums establish consistency with the supplied manifest. They do not identify its author.

The [comparison suite](../tests/binary.py) fed the same bytes to Rust via path and stdin, the API, the SDK, and an offline [Chromium import](../tests/binary-browser.js) using the studio’s actual loader. All accepted 28 cases and rejected 105. Those cases include correctly rehashed bad geometry in the final model slot. All rejected a further 1,000 single-bit ZIP mutations. The native, API and SDK checks also cover the two maximum byte sizes and one byte above each. These are fixture results on Linux x86-64. A passing report does not guarantee a particular rendered appearance or acceptance of every possible glTF extension.

The [studio round trip](../tests/portable.py) creates a separate ZIP with a textured Kite, a custom level, edited sound and saved poses. Six models and 25,628 triangles matched across all four interfaces. The project reopened in a clean offline session with both Chromium SwiftShader and software rendering. A bad pose on the last model left the existing library intact.

| Reproducible sample | SHA-256 |
| --- | --- |
| `bun examples/portable.js` → `Portable.zip` | `19c736b02f922b1a4353d7146bd34e08cac73e6b09cd278d9f6c74886190f908` |

### Texture, bounds and material reports

Download [Surface.glb](https://qsolkcb.github.io/3DLab/agents/Surface.glb) or use the copy in the Linux kit. Run `./lab3d validate Surface.glb` and compare the result with `surface-check.json`. In the SDK, pass the same bytes to `await validate(file)`. The CLI, API and SDK return these fields under `result.info` for GLBs or `result.models[i].info` for ZIP members.

| Field | Meaning |
| --- | --- |
| `images` | One record per embedded image in source order. `rgbaSHA256` covers every decoded byte in row-major, straight RGBA8, starting at the top left. PNG palette entries and transparency are expanded. Sixteen-bit PNGs use the high byte. JPEGs have opaque alpha. ICC profiles, EXIF orientation, GPU compression and premultiplication do not enter this digest. |
| `bounds` | World-space minimum, maximum and size in metres computed from decoded positions. Includes nested matrices or TRS, instances of shared mesh data, morph defaults, joint transforms, normalised weights and inverse binds. This is the imported pose before playback, recentering or a saved pose override. Sizes use the unrounded extrema. Values are reported to six decimal places. |
| `materials` | Each declared material and its factors, alpha mode, cutoff, double-sided flag, unlit flag and texture bindings. A primitive without a material adds one default entry with a null index. Texture bindings report the image index, UV set, transform, wrap, filter and colour space. |
| `materials[i].sample` | A reproducible evaluation at UV (0.5, 0.5) on every UV set, using level zero and the magnification filter. Transform UVs, apply wrap modes, convert base colour and emissive texels from sRGB to linear light before filtering, then apply factors. `discard` tests MASK coverage. `lit` contains metallic (blue), roughness (green), occlusion (red), tangent-space normal and emissive output. Unlit materials return null for this group. |

The probe tests material inputs. Final frame colour also depends on vertex attributes, the camera, lights, shadows and display conversion. For the [sample chart](../tests/surfaces.py), the bounds run from (−2, −3, 3) to (1, −1, 3). The transformed colour lookup yields linear RGBA (0.6, 0, 0, 0.5), below the 0.55 alpha cutoff. The other maps sample the lower right texel.

The reader accepts up to three zero bytes at the end of a four-byte-aligned image view, as written by Three.js r169. Per GLB the reader allows 256 images, 8,192 pixels per axis, 16,777,216 pixels per image and 33,554,432 pixels combined. It accepts static PNG and JPEG, up to 1,024 declared materials and 33,554,432 accessor components. Limits apply before large output buffers are allocated. A bad texture in the final ZIP member rejects the import.

The scalar [Rust decoder](../cli/pixels/src/lib.rs) also runs as local WebAssembly in the JS interfaces. [Chromium checks](../tests/binary-browser.js) independently read Three.js image bitmaps into a canvas and inspect loaded material properties. On the opaque test charts the largest absolute channel difference was zero for PNG and progressive JPEG. The test allows JPEG differences of two levels across browser decoders. The browser uses precise Three.js scene bounds independently of the agent implementations. Neither the comparison nor the pixel digest asserts GPU frame identity.

## Standalone Rust CLI

From a successful [GitHub Actions run](https://github.com/QSOLKCB/3DLab/actions/workflows/lab.yml), download the **lab3d-linux-x86_64** artifact. Extract its tarball and follow the [kit instructions](../cli/README.md). The kit contains the executable, example inputs, browser references, calculated JSON, schemas, licences and checksums.

For a source build, install Rust and Cargo. The first build fetches locked crates. Subsequent builds work with `--offline` once cached.

```sh
cargo build --locked --release --manifest-path cli/Cargo.toml
cli/target/release/lab3d validate site/agents/Copper-Run.json
cli/target/release/lab3d replay --ticks 1324 --lateral 100 < site/agents/Copper-Run.json
cli/target/release/lab3d sweep site/agents/Copper-Run.json --csv my-laps.csv
cmp my-laps.csv docs/test-track.csv
cli/target/release/lab3d terrain site/agents/Terrain.json --csv flight.csv
cli/target/release/lab3d lighting site/agents/Lighting.json --csv shadows.csv
cli/target/release/lab3d validate site/agents/Project.json
```

Omit the input path or pass `-` for stdin. A successful command prints one JSON object to stdout. Invalid options or data exit 2. File errors exit 3. For a failed validation or export, stdout stays empty and stderr contains the structured error. Choose a new destination for each CSV. The CLI writes a temporary file beside the destination and publishes it with an exclusive hard link. Filesystems without hard links can still use JSON output. Copper Run exports lap summaries, Terrain exports one row per station and Lighting exports the five budget rows. JSON also retains the survey summary or isolated lighting scores.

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
- The JSON input limit is 1 MiB. The CLI measures file bytes. The JavaScript API measures serialised input and permits an additional 4 KiB for the wire envelope. Only Copper Run accepts the top-level `ticks` and `lateral` options.
- The optional top-level `ticks` sets a positive prefix up to the trace duration. Each car stops at the earlier of its finish or the cap. Top-level `lateral` overrides the saved percentage for replay. For sweeps supply an ordered array of distinct integers from 40 to 160. The default is `[60,100,140]`.
- Branch on `ok`. On success read `result`. On failure inspect `error.code` and `error.message`. A failure has no partial result. The native CLI sends its error envelope to stderr.
- `result.ticks` is the input budget. Each row's `ticks` is active time. `finishSeconds` is null on DNF. `missedGates` contains one-based IDs. `unreached` counts later checkpoints separately. Distance and time use three decimal places, speeds and tyre saturation percentages use two. JSON numbers may omit trailing zeros.

## Verification

The fixture was downloaded from the offline 3DL-002 panel at 60%. It has 125 control rows and 7,200 input ticks. The [independent comparison](../tests/agents.py) parses all 13 columns of the original CSV. All nine rows matched across the API, SDK and Rust CLI. The native CSV matched byte for byte. The test repeated with socket creation and connection blocked for the child processes. Another 1,000 seeded traces matched between JavaScript and Rust across 3,000 chassis runs at the reported precision. These checks cover the sampled inputs and published precision. They do not establish bitwise identity of floating-point state on every platform.

| File | SHA-256 |
| --- | --- |
| `site/agents/Copper-Run.json` | `960b6cf6d74741d913b15d872c75d7fecf83441679aed88dd2ad22640e0b2e69` |
| `docs/test-track.csv` | `12406f62c8cda4302b41411875c48181b0c08d503b9da79076bb09ee6b93b247` |

The same suite compares every seed-specific draw and triangle count for both renderers over **1,503 stations**. Each 20 km run checked **43,050 border pairs** with zero differences. All three [lighting reports](lighting.json) matched in full. Three further cases changed the layer switches. The 1,000 generated project maps produced **605 acceptances and 395 rejections** in both validators. Separate fixtures exercise malformed settings, sound limits, room names, gate order, plans and surveys. The checks run with network creation blocked on Linux x86-64.

Reproduce with Bun 1.3.6 and Rust 1.88.0. The default Python check uses the standard library. The optional `--offline` check uses Linux libseccomp. The optional `--schemas` check uses Python jsonschema with draft 2020-12 support.

```sh
bun test tests/agents.test.js tests/track.test.js
cargo test --locked --manifest-path cli/Cargo.toml
cargo build --release --locked --offline --manifest-path cli/Cargo.toml
python3 tests/agents.py --offline --schemas --fuzz 1000
python3 tests/binary.py --offline --schemas --mutations 1000 --limits
```

The [browser check](../tests/track.py) additionally passes each fresh JSON download through the SDK on HTTP and in the network-disabled single-file build. Both WebGL 2 via SwiftShader and Canvas 2D matched the reference. The optional loopback HTTP test runs separately from socket-blocked replay.

With Python Playwright and Chromium available, rebuild the single-file edition and check the frozen prepasses against the renderer. These browser tests also replay fresh panel exports through the SDK. Use `CHROMIUM` to point to a local Chromium executable if needed.

```sh
uv run --offline --no-project python tools/standalone.py
python3 tools/lighting-inputs.py --check
python3 tests/binary.py --browser --offline --mutations 1000
python3 tests/portable.py --agents
SOFTWARE=1 python3 tests/portable.py --agents
python3 tests/lighting.py
python3 tests/terrain.py
SOFTWARE=1 python3 tests/terrain.py
```

To intentionally refresh the inputs after changing the scene, run `python3 tools/lighting-inputs.py` after rebuilding the HTML. Review the raw changes and fresh browser measurements, update the hashes and rebuild the HTML and CLI before repeating the checks.
