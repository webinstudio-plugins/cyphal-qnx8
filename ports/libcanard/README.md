# libcanard · v5.0.0 · QNX SDP 8.0

Cyphal over CAN and CAN FD with explicit memory resources. [Pinned sources](../../third_party/libcanard) · [provenance and license](../../THIRD_PARTY_LICENSES.md).

This proposed port follows the cJSON and CANdb layouts in [qnx-ports/build-files](https://github.com/qnx-ports/build-files/tree/445c4026dfc3abe0b2314355bb974073829e0484/ports).
Linux CI builds the static library and runs CTest. The QNX makefiles and toolchains receive structural checks only. No target run is claimed.

## Cross-build on a licensed Linux host

From the repository root, load the environment and select the matching CPU. The default install writes into the SDP sysroot.

```sh
source ~/qnx800/qnxsdp-env.sh
cd ports/libcanard
make CPULIST=aarch64le install
make CPULIST=x86_64 install
```

For isolated staging, run this in the port directory. The architecture-specific leaf is also useful when the local recurse.mk filters by CPU instead of CPU variant.

```sh
STAGE="$PWD/stage"
make -C nto-aarch64-le check INSTALL_ROOT_nto="$STAGE" USE_INSTALL_ROOT=true
make -C nto-x86_64-o check INSTALL_ROOT_nto="$STAGE" USE_INSTALL_ROOT=true
```

The check target stages and lists tests. It never tries to execute a QNX binary on the build host. Headers go to `$STAGE/usr/local/include`. Libraries, `libcanard.pc` and tests go below `$STAGE/$ARCH/usr/local`. Set `QNX_PROJECT_ROOT` to use a different directory with the same upstream file layout.

## Run the staged test on QNX OS 8.0

Set TARGET_HOST to the device address. Repeat with ARCH=x86_64 on a matching machine.

```sh
ARCH=aarch64le
TARGET_HOST=qnxpi.local
scp -r "$STAGE/$ARCH/usr/local/bin/libcanard_tests" "qnxuser@$TARGET_HOST:/data/home/qnxuser/"
ssh "qnxuser@$TARGET_HOST" 'cd /data/home/qnxuser/libcanard_tests && chmod +x base_testsuite.sh libcanard_tests && ./base_testsuite.sh'
```

A zero exit code indicates success. The test uses static linkage for libcanard. For native development on Linux, run `cmake -S . -B build && cmake --build build && ctest --test-dir build --output-on-failure`.
