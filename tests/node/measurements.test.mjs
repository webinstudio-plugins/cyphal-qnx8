import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { validate } from '../../scripts/check_benchmark.mjs';
import { digest,fonts } from '../../scripts/verify_upstreams.mjs';
import { xxh3 } from '../../docs/lib/xxh3.mjs';

const gcc = JSON.parse(readFileSync('benchmarks/ci_linux_x86_64_results.json'));
const clang = JSON.parse(readFileSync('benchmarks/ci_linux_x86_64_clang.json'));
test('GCC evidence has 250,000 bucketed measurements and consistent ranks', () => validate(gcc,'gcc'));
test('ASan/UBSan evidence has 250,000 bucketed measurements and consistent ranks', () => validate(clang,'clang'));
test('independent compiler runs agree on every non-timing diagnostic', () => {
  for (const field of ['commit','run_id','diagnostic']) assert.deepEqual(gcc[field],clang[field]);
});
test('regenerate the final CI payload and verify the exported XXH3 independently', () => {
  const data = Uint8Array.from({length:187}, (_,i) => i);
  data[0] = (gcc.iterations + gcc.warmup - 1) & 255;
  assert.equal(xxh3(data),gcc.diagnostic.xxh3_64);
});
test('changing a histogram count invalidates the evidence', () => {
  const r = structuredClone(gcc);
  r.metrics.o1heap_allocate.histogram[0]++;
  assert.throws(() => validate(r,'gcc'));
});
test('changing throughput invalidates the evidence', () => {
  const r = structuredClone(clang);
  r.metrics.xxh3_4096.gb_per_s++;
  assert.throws(() => validate(r,'clang'));
});
test('browser catalog, notices and downloadable measurements mirror Git files', () => {
  execFileSync(process.execPath,['scripts/package_workbench.mjs','--check']);
});
test('vendored fonts and OFL files have recorded hashes', () => {
  for (const font of fonts) {
    assert.equal(font.license,'OFL-1.1');
    for (const f of font.files) assert.equal(digest(readFileSync(f.path)), f.sha256);
  }
});
