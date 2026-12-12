#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "$(uname -m)" in
    aarch64le|aarch64|x86_64) ;;
    *) echo "Unsupported CPU for libcanard" >&2; exit 2 ;;
esac
./libcanard_tests
echo "PASS libcanard v5.0.0 on $(uname -s) $(uname -m)"
