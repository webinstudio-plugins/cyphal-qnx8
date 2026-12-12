import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { digest, manifest } from './verify_upstreams.mjs';
import { validate } from './check_benchmark.mjs';
import { nativeCheck, policyCheck, imageCheck, read } from './audit_qnx.mjs';

const checking = process.argv.includes('--check');
function output(path, bytes) {
  if (checking) assert(digest(readFileSync(path)) === digest(bytes), path + ' stale. Run npm run sync.');
  else {
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,bytes);
  }
}
const baseline = JSON.parse(read('qnx8/ports-baseline.json'));
const catalog = {baseline:{commit:baseline.commit,count:baseline.ports.length},packages:manifest.packages,files:{}};
const add = path => {catalog.files[path] = read(path)};
for (const pkg of manifest.packages) {
  assert(!baseline.ports.some(n => n.toLowerCase() === pkg.name.toLowerCase()));
  for (const file of ['common.mk','qnx.nto.toolchain.cmake','CMakeLists.txt','base_testsuite.sh',
    'Makefile','nto-aarch64-le/Makefile','nto-x86_64-o/Makefile','README.md']) add('ports/' + pkg.name + '/' + file);
}
for (const file of ['src/qnx_resmgr/cyphal_resmgr.c','src/cyphal_bus_core.h','src/cyphal_bus_core.c',
  'qnx8/secpol/cyphal_resmgr.secpol','qnx8/buildfiles/cyphal-qnx8.build']) add(file);
nativeCheck(catalog.files['src/qnx_resmgr/cyphal_resmgr.c']);
policyCheck(catalog.files['qnx8/secpol/cyphal_resmgr.secpol']);
imageCheck(catalog.files['qnx8/buildfiles/cyphal-qnx8.build']);
output('docs/data/catalog.json',JSON.stringify(catalog,null,2)+'\n');
output('docs/licenses/xxHash.txt',readFileSync('third_party/xxHash/LICENSE'));

const reports = [];
for (const [cc,file] of [['gcc','ci_linux_x86_64_results.json'],['clang','ci_linux_x86_64_clang.json']]) {
  const bytes = readFileSync('benchmarks/' + file);
  const result = JSON.parse(bytes);
  validate(result,cc);
  reports.push(result);
  output('docs/data/' + file,bytes);
}
for (const field of ['commit','run_id','attempt','diagnostic']) assert.deepEqual(reports[0][field],reports[1][field]);
console.log(checking ? 'Current' : 'Packaged', Object.keys(catalog.files).length, 'source views and run',reports[0].run_id);
