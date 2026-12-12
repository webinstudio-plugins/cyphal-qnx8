#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "$(uname -m)" in
    aarch64le|aarch64|x86_64) ;;
    *) echo "Unsupported CPU for o1heap" >&2; exit 2 ;;
esac
./o1heap_tests
echo "PASS o1heap 3.0.0 on $(uname -s) $(uname -m)"
