# CyphalQNX 8.0

Four proposed C library ports for QNX OS 8.0 and a Cyphal/CAN FD loopback workbench.

The SDK and qcc are unavailable in this workspace. QNX files receive structural review. Native builds and tests run on Linux x86_64 through [GitHub Actions](https://github.com/webinstudio-plugins/cyphal-qnx8/actions/workflows/ci.yml).

Browse the recipes for [o1heap](ports/o1heap), [libcanard](ports/libcanard), [yyjson](ports/yyjson) and [xxHash](ports/xxHash). See [the pinned sources and original notices](THIRD_PARTY_LICENSES.md).

Run `npm ci && npm test` with Node 24 and CMake, or `npm run verify:online` to compare all pinned inputs with GitHub.
