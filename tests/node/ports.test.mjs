import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { digest, manifest, notices, verifyPackage } from '../../scripts/verify_upstreams.mjs';

const read = path => readFileSync(path, 'utf8');
// A local pip --target install makes the parser checks usable on Windows
// without changing PATH or installing compiler tooling system-wide.
const portable = resolve('.local/deps/cmake/data/bin/cmake.exe');
const cmake = process.env.CMAKE_COMMAND ||
  (process.platform === 'win32' && existsSync(portable) ? portable : 'cmake');
const baseline = JSON.parse(read('qnx8/ports-baseline.json'));
test('the pinned baseline inventories 153 distinct ports and both reference recipes', () => {
  assert.equal(new Set(baseline.ports).size, 153);
  assert.equal(Object.keys(baseline.examples).length, 13);
  for (const name of ['cJSON', 'CANdb']) assert(baseline.ports.includes(name));
});
test('the complete licensing ledger is byte-consistent with the manifest', () => {
  assert.equal(read('THIRD_PARTY_LICENSES.md'), notices());
  assert.match(read('LICENSE'), /MIT License/);
});
test('manifest has exactly the requested four upstream projects', () => {
  assert.deepEqual(manifest.packages.map(p => p.repo), ['pavel-kirienko/o1heap', 'OpenCyphal/libcanard', 'ibireme/yyjson', 'Cyan4973/xxHash']);
});
for (const pkg of manifest.packages) {
  const { name } = pkg;
  const dir = 'ports/' + name;
  const get = file => read(dir + '/' + file);
  const check = (what, fn) => test(name + ' · ' + what, fn);
  check('pinned Git revision, release and checksums', () => verifyPackage(pkg));
  check('absent by directory name at the reference revision', () => {
    assert(!baseline.ports.some(n => n.toLowerCase() === name.toLowerCase()));
  });
  check('top-level recursion matches cJSON byte for byte', () => {
    assert.equal(digest(get('Makefile')), baseline.examples['ports/cJSON/Makefile']);
  });
  check('qconfig precedes qmacros and qtargets', () => {
    assert.match(get('common.mk'), /QCONFIG=qconfig.mk[\s\S]+include \$\(QCONFIG\)[\s\S]+qmacros.mk[\s\S]+qtargets.mk/);
  });
  check('build, check, install and clean targets are explicit', () => {
    const mk = get('common.mk');
    assert.match(mk, /ALL_DEPENDENCIES = (\w+_all)\b[\s\S]+\n\1:/);
    for (const action of ['install:', 'check: install', 'clean iclean spotless:', 'ctest -N', 'cmake --install']) assert(mk.includes(action));
  });
  check('variant staging preserves host and target prefix separation', () => {
    const mk = get('common.mk');
    for (const token of ['$(INSTALL_ROOT_$(OS))', 'PREFIX ?= /usr/local', '-DCMAKE_STAGING_PREFIX="$(INSTALL_ROOT)/$(CPUVARDIR)$(PREFIX)"',
      'CMAKE_TOOLCHAIN_FILE', '-D_QNX_SOURCE', '-Wl,--build-id=md5']) assert(mk.includes(token), token);
  });
  for (const [leaf, variant, cpu] of [['nto-aarch64-le','aarch64le','aarch64'],['nto-x86_64-o','x86_64','x86_64']]) {
    check(variant + ' leaf delegates to the same recipe', () => {
      assert.equal(get(leaf + '/Makefile').trim(), 'include ../common.mk');
    });
    check(variant + ' toolchain evaluates in CMake script mode', () => {
      execFileSync(cmake, ['-DPORT=' + resolve(dir).replaceAll('\\','/'), '-DCMAKE_SYSTEM_PROCESSOR=' + variant,
        '-DEXPECT_CPU=' + cpu, '-P', 'tests/node/toolchain.cmake'], {stdio:'pipe'});
    });
  }
  check('toolchain refuses a missing SDK environment', () => {
    assert.throws(() => execFileSync(cmake, ['-P',dir + '/qnx.nto.toolchain.cmake'], {env:{...process.env,QNX_HOST:'',QNX_TARGET:''},stdio:'pipe'}), /QNX_HOST is unset/);
  });
  check('CMake installs library, headers, pkg-config and a CTest smoke test', () => {
    const cm = get('CMakeLists.txt');
    for (const token of ['add_library(', 'install(TARGETS', '.h"', 'configure_file(', '.pc @ONLY', 'add_test(', 'base_testsuite.sh', pkg.tag.replace(/^v/,'')]) assert(cm.includes(token), token);
  });
  check('target script propagates failures and requires the named executable', () => {
    const runner = get('base_testsuite.sh');
    assert.match(runner, /^#!\/bin\/sh\nset -eu/);
    assert.match(runner, /aarch64le.+x86_64/);
    assert(runner.includes('./' + name + '_tests\n'));
  });
  check('reproduction steps cover each target, staging and transfer', () => {
    const md = get('README.md');
    for (const step of ['source ~/qnx800/qnxsdp-env.sh', 'make CPULIST=aarch64le install', 'make CPULIST=x86_64 install', 'INSTALL_ROOT_nto', 'scp ', 'ssh ', './base_testsuite.sh']) assert(md.includes(step));
  });
}
