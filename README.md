# CyphalQNX 8.0

[![Linux C11 and structural audit](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/workflows/ci.yml)
[**Open the workbench**](https://webinstudio-plugins.github.io/cyphal-qnx8/) · [**Watch 1080p Live Demo**](https://youtu.be/QrqFjXrEH5k) · [Verification report](VERIFICATION.md) · [QNX target guide](qnx8/README.md) · [Measured data](#measured-on-linux-x86_64) · [Source ledger](THIRD_PARTY_LICENSES.md)

Four proposed QNX OS 8.0 library ports support a three-node Cyphal/CAN FD bus. The C11 example sends a 187-byte transfer in three frames, reassembles it, checks its contents and exports allocator diagnostics. Every libcanard allocation comes from one **64 KiB static arena**.

**What ran.** GitHub Actions built and executed the C11 code on Linux x86_64 with GCC and Clang. Clang also ran AddressSanitizer and UndefinedBehaviorSanitizer with leak detection. The workbench pairs those measurements with an interactive browser model.

**What remains unverified.** QNX SDP 8.0 and `qcc` were unavailable. The `aarch64le` and `x86_64` recipes, native resource manager, security policy and IFS fragment received structural checks only. No QNX build, policy compilation, image boot, target latency or physical CAN traffic is claimed.

[![Port library and QNX recipe explorer](assets/01_ports_pack_overview.png)](https://webinstudio-plugins.github.io/cyphal-qnx8/)

## A one-minute review

1. [Choose a port](https://webinstudio-plugins.github.io/cyphal-qnx8/#ports). Open its provenance, switch between build files and copy the exact source.
2. [Run the bus](https://webinstudio-plugins.github.io/cyphal-qnx8/#bus). Switch to the burst test, pause and step once. Each burst sends eight transfers in 24 frames. Select a sequence number to inspect the CAN ID, tail bits and bytes.
3. Select **Corrupt 1 bit**. The browser recomputes XXH3, blocks the changed frame and models a fault pulse. Clear the fault to resume. **GET_STATS** and **EXPORT_JSON** expose the simulated state.
4. [Check the measurements](https://webinstudio-plugins.github.io/cyphal-qnx8/#benchmarks). Select GCC or instrumented Clang, open a row for its histogram and download the original report. The security panel links to the [native source audit](https://webinstudio-plugins.github.io/cyphal-qnx8/#audit).

[Bus screenshot](assets/02_cyphal_o1heap_bus_simulator.png) · [Benchmarks and security](assets/03_c11_ci_benchmarks_secpol.png) · [Recipe and resource manager audit](assets/04_qnx_recipe_and_resmgr_audit.png)

## Four independently installable ports

| Recipe | Pinned stable release | License | Library role | pkg-config |
| --- | --- | --- | --- | --- |
| [o1heap](ports/o1heap) | [3.0.0](https://github.com/pavel-kirienko/o1heap/releases/tag/3.0.0) | MIT | Constant-time allocation and release | `o1heap` |
| [libcanard](ports/libcanard) | [v5.0.0](https://github.com/OpenCyphal/libcanard/releases/tag/v5.0.0) | MIT | Cyphal publish, subscribe and RPC | `libcanard` |
| [yyjson](ports/yyjson) | [0.13.0](https://github.com/ibireme/yyjson/releases/tag/0.13.0) | MIT | Diagnostic serialization and parsing | `yyjson` |
| [xxHash](ports/xxHash) | [v0.8.4](https://github.com/Cyan4973/xxHash/releases/tag/v0.8.4) | BSD-2-Clause | XXH3 frame and payload checksums | `libxxhash` |

The [pinned qnx-ports inventory](qnx8/ports-baseline.json) contains **153** top-level port directories. None matched these four names, ignoring case, at [revision `445c4026`](https://github.com/qnx-ports/build-files/tree/445c4026dfc3abe0b2314355bb974073829e0484/ports). This comparison is limited to directory names at that revision. The proposed contributions are maintained here.

Each recipe follows the [cJSON](https://github.com/qnx-ports/build-files/tree/445c4026dfc3abe0b2314355bb974073829e0484/ports/cJSON) and [CANdb](https://github.com/qnx-ports/build-files/tree/445c4026dfc3abe0b2314355bb974073829e0484/ports/CANdb) conventions. Each includes both CPU leaves, an SDP toolchain file, CMake install rules, a pkg-config template, a CTest executable and a target runner. CI builds each port separately, stages it, executes the runner and compiles an independent consumer using the installed metadata.

## Measured on Linux x86_64

[GitHub Actions run 48989534941](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/runs/48989534941) · [source `ab1f219b419b46dd3333a78213b3cdc08fc8ce55`](https://github.com/webinstudio-plugins/cyphal-qnx8/commit/ab1f219b419b46dd3333a78213b3cdc08fc8ce55) · [GCC JSON](benchmarks/ci_linux_x86_64_results.json) · [Clang JSON](benchmarks/ci_linux_x86_64_clang.json)

The table and workbench preserve the same two downloaded reports. Every push measures again and retains its own artifacts. The table stays pinned so the source revision, screenshots and data remain reproducible.

| Operation | Build | p50 ns | p95 ns | p99 ns | Max ns |
| --- | --- | ---: | ---: | ---: | ---: |
| Allocate 64 B | GCC | 30 | 30 | 31 | 11,377 |
| Free 64 B | GCC | 30 | 30 | 31 | 10,406 |
| CAN FD Tx/Rx, 187 B | GCC | 1,201 | 1,241 | 1,442 | 20,070 |
| yyjson snapshot | GCC | 361 | 391 | 601 | 32,578 |
| XXH3, 4 KiB | GCC | 90 | 100 | 140 | 10,034 |
| Allocate 64 B | Clang + sanitizers | 73 | 77 | 158 | 15,967 |
| Free 64 B | Clang + sanitizers | 60 | 63 | 147 | 12,082 |
| CAN FD Tx/Rx, 187 B | Clang + sanitizers | 4,100 | 4,334 | 6,767 | 71,125 |
| yyjson snapshot | Clang + sanitizers | 2,140 | 2,219 | 3,494 | 77,761 |
| XXH3, 4 KiB | Clang + sanitizers | 927 | 952 | 1,640 | 15,327 |

[The benchmark](src/benchmark.c) runs on GitHub-hosted `ubuntu-latest` x86_64. Each compiler records **50,000 samples per operation** after 1,000 warm-ups. GCC 15.2.0 runs without instrumentation. Ubuntu Clang 21.1.8 runs with ASan and UBSan. The two jobs use different configurations, so these numbers cannot isolate compiler performance.

- The clock is `CLOCK_MONOTONIC`. Each interval includes timer overhead and any runner preemption. Percentiles use nearest rank. The 13 histogram bins have inclusive upper bounds, with `null` for the open-ended final bin.
- XXH3 processed a repeatedly updated 4 KiB buffer at **44.139796 GB/s** with GCC and **4.313489 GB/s** with instrumented Clang. Decimal GB/s equals total bytes divided by the sum of measured nanoseconds.
- Both reports record **156,076 frames**, **52,028 transfers**, **17,920 B peak allocation**, zero OOMs, zero receive errors and matching final payload checksum `465fc7da900d3b16`. The totals include setup, fragmentation and warm-up traffic. Teardown checks complete reclamation.
- The GCC allocation p99 was 31 ns, while one sample took 11,377 ns. These observations establish neither a worst-case execution time nor a deadline guarantee.

## Transport and device contract

| Publisher | Route | Receiver |
| --- | --- | --- |
| 42 · ActuatorController | Subject 1200, torque | 17 · SafetyMonitor |
| 17 · SafetyMonitor | Subject 1201, override | 42 · ActuatorController |
| 88 · LidarTelemetry | Subject 1202, range data | 17 · SafetyMonitor |
| 17 · SafetyMonitor | Service 84, request and matching echo | 42 · ActuatorController, then back to 17 |

The [C11 core](src/cyphal_bus_core.c) gives libcanard's TX transfers, TX frames, RX sessions, RX payloads and filters the same o1heap memory resource. The bounded mailbox retains frame references until polling returns. A separate 16 KiB pool holds yyjson working storage. The 64 KiB figure describes the arena alone. Linux linker interposition checks direct calls to `malloc`, `calloc`, `realloc` and `free` during stress, publish, RPC and export.

The [native resource manager](src/qnx_resmgr/cyphal_resmgr.c) targets `/dev/cyphal0`. A single dispatch thread owns the bus. Each open file has a stable read snapshot. Writes accept one [80-byte frame envelope](src/cyphal_bus_core.h). Its XXH3 checksum covers the little-endian ID, one length byte and active data including the Cyphal tail. Multi-frame reassembly also validates the transfer CRC. The final payload checksum includes received CAN FD padding.

| Command | Contract |
| --- | --- |
| `DCMD_CYPHAL_GET_STATS` | Read a 128-byte statistics record and acknowledge the native fault latch. |
| `DCMD_CYPHAL_INJECT_FRAME` | Validate envelope, DLC, reserved bytes and checksum before passing data to libcanard. |
| `DCMD_CYPHAL_RESET_PEAK` | Start a new observation window while keeping the allocator's lifetime peak intact. |
| `DCMD_CYPHAL_EXPORT_JSON` | Read a zero-filled 2 KiB buffer containing a NUL-terminated yyjson document. |

The [browser twin](docs/lib/cyphal-sim.mjs) models priority, fragmentation, memory ownership and pulses in virtual time. It displays 512 tiles of 128 bytes each. The 1 kHz scenario advances one virtual millisecond per step. CI compares browser output with **659 actual C-generated frames** spanning all payload lengths from 0 through 256 bytes and one RPC pair. The scenarios are synthetic loopbacks with no physical actuation or safety certification.

A separate [allocator comparison](scripts/compare_vectors.mjs) replays 4,096 operations in both implementations. It checks returned offsets, live bytes, lifetime peaks and OOM counters at each step, including intentional oversize requests. This tests allocation behavior for that trace. Browser queue depths and modeled object sizes remain illustrative.

## Reproduce on Linux

Use GCC, Clang, CMake 3.20+, pkg-config, GNU Make and Node.js 24. The build uses strict C11 with `-Wall -Wextra -Werror`. Run from the repository root.

```sh
export CUDA_VISIBLE_DEVICES=""
npm ci --ignore-scripts
node scripts/verify_upstreams.mjs
npm test
sh scripts/check_recipes.sh

CC=gcc cmake -S . -B build -DCMAKE_BUILD_TYPE=RelWithDebInfo
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --verbose
node scripts/compare_vectors.mjs ./build/cyphal_reference
./build/cyphal_qnx_bench --iterations 50000 --json build/local.json

export ASAN_OPTIONS=detect_leaks=1:halt_on_error=1
export UBSAN_OPTIONS=halt_on_error=1:print_stacktrace=1
CC=clang cmake -S . -B build/asan -DCMAKE_BUILD_TYPE=RelWithDebInfo -DCYPHAL_SANITIZERS=ON
cmake --build build/asan --parallel 2
ctest --test-dir build/asan --output-on-failure --verbose
./build/asan/cyphal_qnx_bench --iterations 50000 --json build/asan/local.json
```

The [workflow](.github/workflows/ci.yml) writes `benchmarks/ci_linux_x86_64_results.json` in each isolated checkout. GCC uploads `ci-benchmark-results`. Clang uploads `ci-benchmark-clang-sanitized`. Local examples use the ignored build directory to keep the pinned reports intact. The [integration suite](tests/c/test_cyphal_qnx.c) exercises 1,024 fragmentation rounds with 8,192 stress transfers and an independent negative OOM test.

### Workbench and audit commands

```sh
npx playwright install --only-shell chromium
npm run test:browser
npm run screenshots
npm start
```

The workbench serves fonts, scripts and data from [docs/](docs/). The tests use CPU-only headless Chromium across 15 viewport sizes, including 1440×900, 1280×800 and 390×844. After editing any mirrored recipe, native source or report, run `npm run sync` and `npm test`. The catalog contains exact source text with no build-time network dependencies.

On Windows, run the Node checks with `npm.cmd test` after installing CMake. The suite accepts a `CMAKE_COMMAND` override or a project-local CMake installed with `python -m pip install --target .local/deps cmake`.

| Command | Checks |
| --- | --- |
| `npm run audit:qnx` | Handler ordering, ability drop, approved policy rules and IFS dependencies |
| `npm run verify:online` | Pinned GitHub revisions, vendored checksums, reference inventory and 13 reference files |
| `npm run verify:evidence` | GitHub CLI downloads both archived CI artifacts and compares all four checked-in copies while artifacts are retained |
| `npm run verify:pages` | Public HTTP responses, module MIME types and SHA-256 equality against the deployed checkout |
| `CYPHAL_PAGES=1 npm run test:browser` | Playwright against the public Pages URL |

## Start a QNX cross-build

On a licensed Linux SDP host, this example stages one library in a private directory. See the [QNX integration guide](qnx8/README.md) for both architectures, the aggregate build, policy integration and the device and pulse clients.

```sh
source ~/qnx800/qnxsdp-env.sh
make -C ports/o1heap/nto-aarch64-le check INSTALL_ROOT_nto="$PWD/stage" USE_INSTALL_ROOT=true
```

## Licensing and provenance

Original code is [MIT licensed](LICENSE). The [release manifest](third_party/MANIFEST.json) records every vendored source and license, including libcanard's required `cavl2.h` and the standalone `xxhash.c`. [Third-party notices](THIRD_PARTY_LICENSES.md) preserve upstream license texts, revisions, individual SHA-256 values and the font licenses. SHA-256 and XXH3 are deterministic integrity checksums. Neither authenticates a sender.
