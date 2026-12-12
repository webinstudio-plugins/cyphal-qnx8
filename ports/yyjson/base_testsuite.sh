#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "$(uname -m)" in
    aarch64le|aarch64|x86_64) ;;
    *) echo "Unsupported CPU for yyjson" >&2; exit 2 ;;
esac
./yyjson_tests
echo "PASS yyjson 0.13.0 on $(uname -s) $(uname -m)"
