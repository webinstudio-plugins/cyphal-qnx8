#!/bin/sh
# SPDX-License-Identifier: MIT
# Linux GNU make parser test only. No QNX mkfiles, compiler, or target.
# Supply only inert includes and the documented all dependency, then inspect
# the resulting dry-run commands without executing any build commands.
set -eu
root=$(pwd)
fixture="$root/build/make-syntax"
mkdir -p "$fixture"
: > "$fixture/qconfig.mk"
: > "$fixture/qmacros.mk"
printf '%s\n' 'all: $(ALL_DEPENDENCIES)' > "$fixture/qtargets.mk"

for port in o1heap libcanard yyjson xxHash
do
    for leaf in nto-aarch64-le nto-x86_64-o
    do
        case "$leaf" in
            nto-aarch64-le) cpu=aarch64 arch=aarch64le ;;
            nto-x86_64-o) cpu=x86_64 arch=x86_64 ;;
        esac
        plan=$(make --no-print-directory -n -C "$root/ports/$port/$leaf" \
            QCONFIG="$fixture/qconfig.mk" MKFILES_ROOT="$fixture" OS=nto \
            CPU="$cpu" CPUVARDIR="$arch" QNX_TARGET=/test/sysroot INSTALL_ROOT_nto=/test/stage \
            all install check clean)
        for token in \
            "-DCMAKE_TOOLCHAIN_FILE=\"$root/ports/$port/qnx.nto.toolchain.cmake\"" \
            "-DCMAKE_SYSTEM_PROCESSOR=$arch -DCPU=$cpu" \
            "-DCMAKE_STAGING_PREFIX=\"/test/stage/$arch/usr/local\"" \
            '-DCMAKE_INSTALL_INCLUDEDIR="/test/stage/usr/local/include"' \
            "-DUPSTREAM_DIR=\"$root/ports/$port/../../third_party/$port\"" \
            "-D_QNX_SOURCE" "-Wl,--build-id=md5" "cmake --build build" \
            "cmake --install build" "ctest -N" "cmake -E remove_directory build"
        do
            case "$plan" in
                *"$token"*) ;;
                *) printf '%s\n' "Missing $token in $port $leaf" "$plan" >&2; exit 1 ;;
            esac
        done
        printf '%s\n' "GNU make syntax and staging plan passed for $port $arch"
    done
done
