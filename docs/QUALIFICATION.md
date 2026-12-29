# 3DL-R012 · The Final Qualification

**29 December 2026 · Pre-release tests.** These results cover the four games, offline build and exchange paths tested before [v2.0.0 — THE REFINERY](https://github.com/QSOLKCB/3DLab/releases/tag/v2.0.0). For the files published from `b4d3610`, use the [release downloads and checksums](../README.md#release-downloads). The Linux archive in the local results below was built on a different host.

Base after PR #15 was `3e183bb82b6f41aa110562dc246e6794f81f0428`. Qualification implementation through `a60cdd1dccb7666f292274e9a3bba73d06befe0f`. Linux x86-64, Ryzen 9 5950X, Bun 1.4.5, Rust 1.88.0, Blender 4.3.2 and Godot 4.8. No game, physics, renderer, asset, project format or SDK changes. The standalone HTML remained byte-identical to the base.

## Matched frames

[Browser results](qualification/browsers.json) · [Physical adapter](qualification/adapter.json) · [Test](../tests/qualification.py)

| Scene | RTX 5060 Ti, WebGL 2 | Chromium, software |
| --- | --- | --- |
| Copper Run | ![Copper Run on RTX](qualification/rtx/road.png) | ![Copper Run in software](qualification/software/road.png) |
| Cloudbreak | ![Cloudbreak on RTX](qualification/rtx/sky.png) | ![Cloudbreak in software](qualification/software/sky.png) |
| Sector 09 | ![Sector 09 on RTX](qualification/rtx/range.png) | ![Sector 09 in software](qualification/software/range.png) |
| Signal Rush | ![Signal Rush on RTX](qualification/rtx/flag.png) | ![Signal Rush in software](qualification/software/flag.png) |

Capture the canvas after one simulation step with no controls. Use a 1100 × 730 CSS viewport at device scale 1. Compare the same browser and backend over project-relative HTTP and from disk. Reject size changes, blank or repeated views, or more than 0.1% of pixels differing by over 8 levels in any RGB channel. Revisit the four scenes at 390 × 844 and restore the desktop viewport. The comparison omits DOM overlays. Both columns show the source edition. Software has visibly different water, clouds and shadows.

| Desktop engine | Renderer | Internal pixels | Largest HTTP vs file RGB delta across four games |
| --- | --- | --- | ---: |
| Chromium 161.0.8219.4 | RTX 5060 Ti, driver 595.112.07 | 748 × 453 | 0 |
| Chromium 161.0.8219.4 | SwiftShader WebGL 2 | 764 × 451 | 0 |
| Chromium 161.0.8219.4 | Software | 1031 × 609 | 0 |
| Firefox 153.0 | Software | 1031 × 609 | 0 |
| WebKit 26.5 | Software | 1031 × 609 | 0 |

The saved RTX and Chromium software baselines also matched a second run. These are the first baselines at these settings. Exact agreement across transports cannot detect a shared defect in the initial captures. Moving terrain has separate checks. The [R008 first-frame variation](INTERCHANGE.md) remains open.

The test copied both generated downloads into a temporary Pages tree, verified their served bytes and loaded the standalone edition in a separate browser context. The six-model Portable.zip passed through all five rows (RTX → Chromium software → Firefox → WebKit → SwiftShader), including an HTTP export and offline reimport and export in each. All ten exports retained the original bytes, selected morph and 61% weight. Chromium and Firefox ran with offline contexts for disk. WebKit's offline switch blocked file navigation itself. The retry blocked network requests by routing before navigation. Playwright WebKit on Linux is a separate target from Safari.

## Balance and replay

[Input generator](../tools/balance.js) · [33 recorded profiles](qualification/balance.json) · [Regression](../tests/balance.test.js)

The 120 Hz simulation repeated every result with 30, 60, 120 and 144 Hz display schedules. Times below are simulation ticks. These scripted controllers have exact state access. No player difficulty or response latency measurements were inferred.

- **Copper Run.** All three chassis passed all ten gates without a barrier tick at steering holds of 1, 12 and 36 ticks. With one-tick updates Mako finished in 2,698 ticks, Jackal in 2,863 and Rampart in 3,250.
- **Cloudbreak.** At 60%, 100% and 175% cruise speed, eight of nine profiles cleared ten rings. Holding the feedback control for 36 ticks (300 ms) at 175% cleared seven. Six are required. Retain the settings and focus human testing on fast flight with coarse controls.
- **Sector 09.** Fire every half second using target positions 0, 30 or 60 ticks old. At 180% movement and a 60-tick lag, six hits took seven shots. All other tested combinations took six. Each fitted the first magazine.
- **Signal Rush.** Walk and sprint at 60%, 100% and 160% walk speed through the 34-cell-step route and its reverse. Both relays, split and capture completed without collision stalls in all six cases. At 100% the runs took 5,789 and 3,598 ticks.

## Engineering audit

| Area | Evidence and boundary |
| --- | --- |
| Core | 103 Bun and 11 Rust tests passed, including the new schedules. All 55 pinned file checks passed. Rebuilt both embedded Rust kernels. |
| Terrain and lighting | RTX reference flights for seeds 1983, 42 and 2026 checked 43,050 pairs each. The Rust 100 km flight at seed 1983 checked 207,350 pairs with zero position, normal or colour mismatches. All 14 staged seam comparisons matched. Lighting input rebuild, fixed views and moving shadow tests passed. |
| Models and projects | 28 accepted and 105 rejected binary cases across CLI, API, SDK and offline Chromium. 1,000 ZIP mutations, boundary sizes, interrupted imports and the separate 19 accepted and 32 rejected release cases passed. World, material, animation and interchange tests passed on both backends. |
| Agent tools | Socket-blocked comparisons passed for 1,000 extra driving traces, 1,000 generated projects and 1,000 workbench inspections. The workbench accepted 704 and rejected 296. Mixed reports matched offline Chromium. |
| Native exchange | Blender reproduced the Kite's 4,436 oriented triangles, five materials and attributes. Four index views changed order. Godot matched 2,044 traces over 732,296 ticks, rejected 15 bad maps and detected altered relay and checkpoint ticks. Viewer and playable kit rebuild checks passed. |
| Devices | NVIDIA process and DRM evidence matched Chromium, including distinct previews. Browser context loss, software fallback, touch emulation and digital audio checks passed. Only one physical GPU was visible. Vulkan classified llvmpipe as a CPU implementation. |

[Raw timing runs](qualification/frames.json) follow the [R010 protocol](ACCELERATOR.md#browser-experiment). Median high-detail crossing times for 40 crossings per mode at 512 × 288 were 2.00 ms JS and 1.65 ms Rust on RTX WebGL, and 5.30 ms JS and 5.00 ms Rust in software. Viewport 1100 × 730, 4 km at seed 1983, order JS/Rust/Rust/JS, cold frames excluded. Wall time includes a WebGL readback. These are observations on one host, with no change to the JavaScript default.

## Release files

**Defect corrected.** Two consecutive Linux kit builds had identical member payloads but different archive hashes. The original tar recorded build time, local ownership and permissions. The [packager](../tools/agent-kit.sh) now orders entries and checksums consistently, normalises timestamps, owner, group and modes, and stages the completed archive before moving it into place. Builds under umasks 022 and 077 matched. The extracted executable regenerated the inspection and batch reports. This checks packaging with the same executable, dependencies and compression tools. Different compilers or host libraries can change the archive.

The first CI comparison exposed two extra licence files in the local kit. The packager had searched the whole Cargo cache for every locked package, including libc for other targets. It now reads the locked Linux x86-64 dependency graph and takes notices directly from each resolved source tree. Missing notices fail the build. Comparing extracted trees showed only the two unused libc files and the checksum list changed.

[CI](../.github/workflows/lab.yml) repeats packaging before uploading. The [file checker](../tools/qualify.py) compares the HTML with an in-memory rebuild, verifies the 105 local Linux kit checksums and key source files, checks both Godot ZIPs and resolves local inline Markdown links and headings. The [negative controls](../tests/qualification_files.py) reject modified, missing, additional and duplicate-checksum fixtures. The separate **3DLab-qualification** artifact records the actual checkout, tracked changes, byte counts and SHA-256 digests. A PR workflow can check out a synthetic merge commit. Use that run's manifest for its downloads.

| Local output | Bytes | SHA-256 |
| --- | ---: | --- |
| 3DLab.html | 11,066,153 | `06460195f456d8693e5f3bd5a61a9606de4ee998fd22a66acaa774eb25ef78ae` |
| lab3d-linux-x86_64.tar.gz | 2,499,813 | `d308915d28d2953c1d50440fa02a9bcb0dd1e88f8441169383735cca0303611e` |
| Portable.zip | 1,207,133 | `19c736b02f922b1a4353d7146bd34e08cac73e6b09cd278d9f6c74886190f908` |
| Kite.blend | 121,050 | `659afb1997c84261d20b6153aaa5b7f695a2b92367f39edb73f20bb420106cc0` |
| 3DLab-Godot.zip | 1,144,319 | `be6111603480b88c2c59719c6ff78456a6822a7ecac167f943f15e2129f3a224` |
| 3DLab-Game-Kit.zip | 60,017 | `5395cff68f34ee37ac73c56e1b19a8c1b4505d99a4501279269b2898f766ea7f` |

## Reproduce

Start in the checkout with the pinned Rust toolchain including wasm32-unknown-unknown, GNU tar, Bun and uv. Run the [original release matrix](RELEASE-CHECK.md#repeat-the-checks) plus the [workbench](AGENT-API.md#workbench-verification), [accelerator](ACCELERATOR.md#reproduction) and the individual [Refinery missions](../ROADMAP.md#v200--the-refinery) for the detailed subsystem checks.

```sh
set -e
export RUSTUP_TOOLCHAIN=1.88.0
bun test
cargo test --locked --workspace --manifest-path cli/Cargo.toml
cargo build --locked --release --manifest-path cli/Cargo.toml
(umask 022 && sh tools/agent-kit.sh)
cp build/lab3d-linux-x86_64.tar.gz build/first-kit.tar.gz
(umask 077 && sh tools/agent-kit.sh)
cmp build/first-kit.tar.gz build/lab3d-linux-x86_64.tar.gz
uv run --no-project python tools/standalone.py
uv run --no-project python tests/qualification_files.py
uv run --no-project python tools/qualify.py
```

Install the corresponding Playwright browsers and system libraries before running offline. Chromium used the current local Playwright. Firefox and WebKit used Playwright 1.62.0 with matching binaries. WebKit needed the matching local libevent runtime. The RTX command requires a graphical Linux session. Use the first default archive instead of the preceding export when running one row independently. Omit the optional baseline on a different window layout or device.

```sh
check_frames() {
  uv run --no-project --with playwright --with pillow python tests/qualification.py "$@"
}
check_engine() {
  uv run --no-project --with playwright==1.62.0 --with pillow python tests/qualification.py "$@"
}
LAB_GPU=1 check_frames --out build/q-rtx --golden docs/qualification/rtx
check_frames --software --out build/q-cpu --golden docs/qualification/software --archive build/q-rtx/offline/export.zip
check_engine --engine firefox --software --out build/q-firefox --archive build/q-cpu/offline/export.zip
check_engine --engine webkit --software --out build/q-webkit --archive build/q-firefox/offline/export.zip
check_frames --out build/q-swift --archive build/q-webkit/offline/export.zip
```

## Release checklist

1. Check the merged revision's workflow and download its manifest, Linux kit and standalone file. Compare the published Pages HTML and portable ZIP with those digests and rerun the extracted kit examples. Local staging only verifies the project-relative layout.
2. Repeat on integrated graphics, low-power CPUs and physical Android and iOS devices. Check browser-native desktop drops, speakers and headphones. No physical touch, audio listening or native desktop drag claims are made here.
3. Play all four games with real controls and review the open [engineering backlog](../ROADMAP.md#remaining-work-and-verification), especially rapid flight input, moving shadows and native interchange. Decide which checks may carry forward before approving a release.
