#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "$(uname -m)" in
    aarch64le|aarch64|x86_64) ;;
    *) echo "Unsupported CPU for xxHash" >&2; exit 2 ;;
esac
./xxHash_tests
echo "PASS xxHash v0.8.4 on $(uname -s) $(uname -m)"
