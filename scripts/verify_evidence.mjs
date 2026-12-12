// SPDX-License-Identifier: MIT
// Read-only GitHub CLI checks. Unpack only into a new, ignored repository directory.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validate } from './check_benchmark.mjs';
import { digest } from './verify_upstreams.mjs';

const repo = 'webinstudio-plugins/cyphal-qnx8';
const source = 'ci_linux_x86_64_results.json';
const pinned = JSON.parse(readFileSync('benchmarks/' + source));
const requested = process.argv[2];
const run = requested ?? pinned.run_id;
assert.match(run,/^[0-9]+$/);
const gh = (...args) => execFileSync('gh', [...args, '--repo', repo],{encoding:'utf8',timeout:120000});
const metadata = JSON.parse(gh('run','view',run,'--json','headSha,workflowName,conclusion,attempt,url'));
assert.equal(metadata.workflowName,'CI');
assert.equal(metadata.conclusion,'success');
if (!requested) assert.equal(metadata.headSha,pinned.commit);
if (process.argv[3]) assert.equal(metadata.headSha,process.argv[3]);
mkdirSync('.local',{recursive:true});
const dir = mkdtempSync('.local/evidence-' + run + '-');
console.log(metadata.url,metadata.headSha);
const names = [['gcc','ci-benchmark-results',source],['clang','ci-benchmark-clang-sanitized','ci_linux_x86_64_clang.json']];
let gcc;
for (const [cc,artifact,path] of names) {
  const dest = join(dir,cc);
  gh('run','download',run,'--name',artifact,'--dir',dest);
  const bytes = readFileSync(join(dest,source));
  const result = JSON.parse(bytes);
  validate(result,cc,metadata.headSha,run);
  assert.equal(result.attempt,String(metadata.attempt));
  if (cc === 'gcc') gcc = result;
  assert.deepEqual(result.diagnostic,gcc.diagnostic);
  if (run === pinned.run_id) {
    assert.deepEqual(bytes,readFileSync('benchmarks/' + path));
    assert.deepEqual(bytes,readFileSync('docs/data/' + path));
  }
  console.log(artifact, digest(bytes), result.iterations, 'observations per operation');
}
console.log('Validated reports in',dir,run === pinned.run_id ? 'and both published copies.' : 'for the specified run.');
