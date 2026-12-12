# CyphalQNX 8.0 verification report

[Live workbench](https://webinstudio-plugins.github.io/cyphal-qnx8/) · [Public repository](https://github.com/webinstudio-plugins/cyphal-qnx8) · [Current main CI](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/workflows/ci.yml?query=branch%3Amain)

**Source verification snapshot · 12 December 2026 UTC**

[Commit `959d8801`](https://github.com/webinstudio-plugins/cyphal-qnx8/commit/959d88019cb7f40f3121103b3b59b0c8941f3bde) passed [all three CI jobs](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/runs/48991203116) and [Pages deployment](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/runs/48991201462). The publication commit adds this report, a README link and the live captures.

| Scope | Verified result |
| --- | --- |
| Ports | 4 release tags, 13 unmodified library files, 8 CPU build plans, 4 staged consumers per compiler. All four names absent from the [153-directory reference](qnx8/ports-baseline.json). |
| Tests | **347 checks** across 138 C assertions, 134 Node tests and 75 Playwright tests. Each C assertion counted once. GCC and Clang each passed 8 CTest entries. No Clang ASan, leak or UBSan findings. |
| Transport | 1,024 fragmentation rounds, 8,192 stress transfers and 24,576 frames. Zero stress OOMs. Zero direct system-heap calls observed in the instrumented path. |
| Browser parity | 257 payload lengths, 659 wire frames including RPC, and 4,096 allocator steps checked against C. Intentional OOM probes ran separately. |
| Publication | GitHub Pages on `main` / `docs`. HTTP 200 and matching SHA-256 for 25 public files (342,515 bytes). Live Chromium passed 75 tests on 15 viewport sizes with zero console errors or uncaught exceptions. Four [1440×900 screenshots](assets/). |

## Measured Linux latency

[Run 48989534941](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/runs/48989534941) at [`ab1f219b`](https://github.com/webinstudio-plugins/cyphal-qnx8/commit/ab1f219b419b46dd3333a78213b3cdc08fc8ce55) supplies the fixed README and workbench data. GitHub Actions `ubuntu-latest` x86_64 recorded 50,000 samples per operation after 1,000 warm-ups. The two reports contain 500,000 timed observations in total. Both fresh reports downloaded from the source verification run matched every diagnostic field in the pinned pair.

| Build | Allocate p99 | Free p99 | 187 B Tx/Rx p99 | JSON p99 | XXH3 4 KiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| [GCC 15.2.0](benchmarks/ci_linux_x86_64_results.json) | 31 ns | 31 ns | 1,442 ns | 601 ns | 44.14 GB/s |
| [Clang 21.1.8 + ASan/UBSan](benchmarks/ci_linux_x86_64_clang.json) | 158 ns | 147 ns | 6,767 ns | 3,494 ns | 4.31 GB/s |

Both snapshots recorded 156,076 frames, 52,028 transfers, 17,920 B peak allocation in the 64 KiB arena, intact invariants and zero transport OOMs. The [README](README.md#measured-on-linux-x86_64) includes p50, p95, p99, maxima and reproduction steps. All timings are host observations. SHA-256 and XXH3 are deterministic integrity checksums.

**QNX boundary.** No SDP 8.0 or `qcc` was available. The `aarch64le` and `x86_64` recipes, `/dev/cyphal0` resource manager, pulse handling, security policy and IFS fragment received structural checks. QNX compilation, policy activation, image boot, hardware timing and physical CAN operation remain unverified. See the [target validation procedure](qnx8/README.md).
