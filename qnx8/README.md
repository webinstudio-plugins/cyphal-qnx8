# QNX OS 8.0 integration guide

**Status — proposed port, structural review only.** A licensed QNX SDP 8.0 environment and target were unavailable. All commands in the following host and target sections are a validation procedure for a maintainer with that environment. Only Linux x86_64 test runs supply the [published latency evidence](../README.md#measured-on-linux-x86_64).

## What the audits establish

| Layer | Evidence here | Still requires QNX |
| --- | --- | --- |
| Port convention | [153-directory baseline](ports-baseline.json), 13 reference files, recursion and CPU leaves | Actual SDP `recurse.mk` traversal and installation |
| Make and CMake | [GNU Make dry runs](../scripts/check_recipes.sh) with inert includes and [CMake script tests](../tests/node/toolchain.cmake) for eight selections | Real `qconfig.mk`, `qmacros.mk`, `qtargets.mk`, `qcc`, archiver, target ABI and linkage |
| Device | Portable C dispatcher, Linux transport tests and [native source checks](../scripts/audit_qnx.mjs) | QNX headers, resource manager attachment, access controls, reads, writes, events and ability state |
| Security and boot | Restricted grammar checks, negative mutations, matching path, startup order and image entries | Board policy review, `secpolcompile`, `mkifs`, boot, runtime type and ability inspection |

The reference recipes are [cJSON](https://github.com/qnx-ports/build-files/tree/445c4026dfc3abe0b2314355bb974073829e0484/ports/cJSON) and [CANdb](https://github.com/qnx-ports/build-files/tree/445c4026dfc3abe0b2314355bb974073829e0484/ports/CANdb). The top-level Makefile matches cJSON byte for byte. The local CMake projects use the vendored release files and install static archives, public headers, licenses, pkg-config metadata and smoke tests.

## 1. Stage the four ports on an SDP host

Use a Linux host with SDP 8.0, GNU Make and CMake 3.20 or newer. Run from the repository root. Keep the two variants in distinct leaves. Both toolchains select the SDP compiler under `QNX_HOST` and restrict library and include discovery to target roots.

```sh
source ~/qnx800/qnxsdp-env.sh
command -v qcc
command -v q++
qcc -V
STAGE="$PWD/stage"
for port in o1heap libcanard yyjson xxHash
do
    for leaf in nto-aarch64-le nto-x86_64-o
    do
        make -C "ports/$port/$leaf" check INSTALL_ROOT_nto="$STAGE" USE_INSTALL_ROOT=true || exit 1
    done
done
```

| CPU variant | Leaf | C compiler selection | Archive tool |
| --- | --- | --- | --- |
| `aarch64le` | `nto-aarch64-le` | `qcc -Vgcc_ntoaarch64le` | `ntoaarch64-ar` |
| `x86_64` | `nto-x86_64-o` | `qcc -Vgcc_ntox86_64` | `ntox86_64-ar` |

The target prefix defaults to `/usr/local`. With this staging layout, shared headers land under `$STAGE/usr/local/include` and CPU-specific archives, tests and metadata land below `$STAGE/$ARCH/usr/local`. The check target enumerates cross tests with `ctest -N`. Run the binaries on a matching target. For the recursive `make CPULIST=aarch64le install` and `make CPULIST=x86_64 install` paths, consult each [port README](../ports/). Default SDP installation may write into the configured sysroot.

## 2. Cross-build the integrated service and portable tests

Reuse the same toolchain for all four local CMake subprojects. These commands use a separate staging prefix for the integrated image.

```sh
for ARCH in aarch64le x86_64
do
    CPU=${ARCH%le}
    BUILD="$PWD/build/qnx-$ARCH"
    cmake -S . -B "$BUILD" \
        -DCMAKE_TOOLCHAIN_FILE="$PWD/ports/o1heap/qnx.nto.toolchain.cmake" \
        -DCMAKE_SYSTEM_PROCESSOR="$ARCH" -DCPU="$CPU" \
        -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON \
        -DCMAKE_INSTALL_PREFIX=/usr/local \
        -DCMAKE_STAGING_PREFIX="$PWD/stage/integrated/$ARCH/usr/local" || exit 1
    cmake --build "$BUILD" --parallel 4 || exit 1
    cmake --install "$BUILD" || exit 1
    ctest --test-dir "$BUILD" -N || exit 1
done
```

The native executable links `libslog2`. Keep the BSP's libc, loader, service dependencies and runtime paths. Use the SDP's target inspection tools to confirm ELF architecture and dependency closure before copying anything to a board.

## 3. Merge the policy and IFS fragments

1. Keep the board's approved base policy and startup sequence. Review the sample service UID/GID `120:120`, client `121:120`, logger identity and the board's launch permissions. Define the referenced `slogger2_t` in the base policy and ensure the appropriate launcher can assign the service and client types. The base policy also owns ordinary runtime access, including logging dependencies.
2. Merge [cyphal_resmgr.secpol](secpol/cyphal_resmgr.secpol) with that policy. The fragment grants two adjustable startup abilities, an attachment to exactly `/dev/cyphal0`, and explicit channel connections. The service uses mode `0660`. Review both the process types and Unix permissions. QNX's [security policy language](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.security.system/topic/manual/secpol_language.html) describes `nonroot`, `unlock` and the attachment rules.
3. Compile the combined policy. In the example, `BOARD_POLICY` names the board's complete base policy. Avoid redeclaring types already defined there. Resolve any compiler diagnostics and review the resulting grants before constructing an image. See [secpolcompile](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/s/secpolcompile.html).

```sh
mkdir -p build/ifs
secpolcompile -o build/ifs/secpol.bin "${BOARD_POLICY:?set the base policy path}" qnx8/secpol/cyphal_resmgr.secpol
```

4. Incorporate [cyphal-qnx8.build](buildfiles/cyphal-qnx8.build) into a copy of the board buildfile. Retain the BSP's real bootstrap, CPU, startup, drivers and loader. The commented `[virtual=aarch64le,raw]` illustrates the BSP-owned line. Supply the matching staged service and combined policy in the image search path. Install the latter at `/proc/boot/secpol.bin`. Keep only one policy activation and one logger launch. The fragment includes `io-sock` for optional diagnostics. The in-memory loopback needs no network service.
5. Generate the image with the BSP's normal [mkifs](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/m/mkifs.html) configuration. Review the [QNX security type startup example](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.security.system/topic/manual/setup_security_types.html) and [secpolpush](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.utilities/topic/s/secpolpush.html) before using the image in an isolated test system. No complete BSP or compiled policy ships here.

## 4. Run target acceptance checks

On the host, set the architecture and SSH destination for the matching board. Copy the smoke tests and portable suite. Adjust the example target home to match your account.

```sh
ARCH=aarch64le
TARGET=qnxuser@qnxpi.local
REMOTE=/data/home/qnxuser
for port in o1heap libcanard yyjson xxHash
do
    scp -r "stage/$ARCH/usr/local/bin/${port}_tests" "$TARGET:$REMOTE/" || exit 1
    ssh "$TARGET" "cd '$REMOTE/${port}_tests' && sh ./base_testsuite.sh" || exit 1
done
scp "build/qnx-$ARCH/test_cyphal_qnx" "$TARGET:$REMOTE/"
ssh "$TARGET" "cd '$REMOTE' && chmod +x test_cyphal_qnx && ./test_cyphal_qnx"
```

Repeat with `ARCH=x86_64` on the corresponding target. Check executable permissions on the transferred binaries. A minimal IFS may require a shell, `uname`, `dirname` and transfer tools from the board image. SSH is only a convenient copying mechanism.

On the target, use an authorized launcher for the sample identities. With the service already started and otherwise idle, perform the following checks. Substitute the board's approved IDs where appropriate.

```sh
ls -l /dev/cyphal0
on -T cyphal_client_t -u 121:120 /proc/boot/cyphal_resmgr --self-test
on -T cyphal_client_t -u 121:120 /proc/boot/cyphal_resmgr --pulse-test
slog2info
```

The two client modes intentionally change diagnostic counters. They require the native binary and a running service. Both return nonzero on a failed check.

| Check | Acceptance criterion on a future target run |
| --- | --- |
| Attach and capability transition | One node owned by the intended user and group. Inspect the process type and confirm both PATHSPACE and PUBLIC_CHANNEL are denied and locked after attach. A failed ability drop stops startup. |
| `--self-test` | A checked `write()` and a checked injection increase the frame count by two. The payload reaches node 42. Reset sets the window peak to current usage. Reads of up to 17 bytes reproduce the exported document through EOF. |
| `--pulse-test` | A registered client event delivers the configured pulse within the two-second receive timeout. A one-bit change yields `EBADMSG`, exactly one new checksum error and no newly admitted frame. |
| Isolation | A client outside the permitted type or group cannot access the device. A read-only descriptor cannot inject or reset. Review logger output and inspect the active policy for unexpected grants. |
| Repeatability | Record SDP build, BSP, processor, revision, policy review, command output, logs and test exit codes for each architecture separately. |

## Native design notes

The [service](../src/qnx_resmgr/cyphal_resmgr.c) keeps a static dispatch table and one thread. [DISPATCH_FLAG_NOLOCK](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/d/dispatch_create_channel.html) depends on that table remaining unchanged. The 16-entry open-control-block pool bounds per-open JSON snapshots. A short read cannot splice multiple generations of telemetry. The separate transport arena covers libcanard memory only.

The [I/O handler definitions](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_io_funcs_t.html) rely on including `sys/iofunc.h` before `sys/resmgr.h`. Custom device commands use [resmgr_msggetsize()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_msggetsize.html) for received data. Replies start at the beginning of the dispatch buffer and must fit both that buffer and the client's reply space. See the QNX [message validation guidance](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.security.system/topic/manual/write_resource_manager.html).

After binding, [procmgr_ability()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_ability.html) requests denial and locking in both root and non-root domains. Native input supplies monotonic microseconds to libcanard. The service polls on input to reclaim stale receive state. Fault logging converts the elapsed `ClockCycles()` count with the system page's cycle frequency. That interval ends before event delivery.

The client uses [MsgRegisterEvent()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgregisterevent.html) with its device descriptor. The server verifies the handle and uses [MsgDeliverEvent()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgdeliverevent.html) once per armed open on a critical fault. The separate `io_notify` path handles standard input, output and out-of-band readiness. Reading statistics acknowledges the shared fault latch. The POSIX harness exercises only the portable dispatcher.
