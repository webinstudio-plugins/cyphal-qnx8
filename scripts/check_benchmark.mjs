import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function validate(report, compiler, sha, id) {
  assert.equal(report.schema, 'cyphalqnx.bench.v1');
  assert.equal(report.host, 'Linux x86_64');
  assert.equal(report.compiler, compiler);
  assert.equal(report.sanitizers, compiler === 'clang' ? 'ASan+UBSan' : 'none');
  assert.equal(report.iterations, 50000);
  assert.equal(report.warmup, 1000);
  assert.equal(report.unit, 'ns');
  assert.match(report.commit, /^[0-9a-f]{40}$/);
  assert.match(report.run_id, /^\d+$/);
  assert.match(report.attempt, /^\d+$/);
  if (sha) assert.equal(report.commit, sha);
  if (id) assert.equal(report.run_id, id);
  assert.deepEqual(report.histogram_upper_ns, [...Array.from({length: 12}, (_, i) => 16 << i), null]);
  const names = ['o1heap_allocate', 'o1heap_free', 'libcanard_loopback', 'yyjson_export', 'xxh3_4096'];
  assert.deepEqual(Object.keys(report.metrics), names);
  for (const [name, metric] of Object.entries(report.metrics)) {
    const {p50, p95, p99, max, histogram, sum_ns} = metric;
    assert(p50 > 0 && p50 <= p95 && p95 <= p99 && p99 <= max && max <= sum_ns, name);
    assert.equal(histogram.length, report.histogram_upper_ns.length);
    assert(histogram.every(i => Number.isSafeInteger(i) && i >= 0));
    assert.equal(histogram.reduce((a,b) => a + b), report.iterations);
    for (const [rank, value] of [[50,p50],[95,p95],[99,p99],[100,max]]) {
      const index = report.histogram_upper_ns.findIndex(v => v === null || v >= value);
      const before = histogram.slice(0,index).reduce((a,b) => a + b,0);
      const sample = Math.ceil(rank * report.iterations / 100);
      assert(before < sample && sample <= before + histogram[index], name + ' percentile inconsistent with bins');
    }
  }
  const hash = report.metrics.xxh3_4096;
  assert(Math.abs(hash.gb_per_s - 4096 * report.iterations / hash.sum_ns) < 0.000001);
  const s = report.diagnostic;
  assert.equal(s.schema, 'cyphalqnx.stats.v1');
  assert.equal(s.frames, 4 + 128 * 24 + 3 * (report.iterations + report.warmup));
  assert.equal(s.transfers, 4 + 128 * 8 + report.iterations + report.warmup);
  assert(s.invariants && !s.oom_count && !s.rx_errors && !s.checksum_errors);
  assert.equal(s.arena_bytes, 65536);
  assert(s.allocated <= s.peak_allocated && s.peak_allocated <= s.capacity && s.capacity < s.arena_bytes);
  assert.match(s.xxh3_64, /^[a-f0-9]{16}$/);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const report = JSON.parse(readFileSync(process.argv[2]));
  validate(report, process.argv[3], process.env.GITHUB_SHA, process.env.GITHUB_RUN_ID);
  console.log('Verified five distributions and C11 diagnostic for', report.compiler, report.commit);
}
