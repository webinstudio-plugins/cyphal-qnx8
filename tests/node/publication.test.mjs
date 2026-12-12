// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { digest } from '../../scripts/verify_upstreams.mjs';

const read = file => readFileSync(file,'utf8');
const tracked = execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const intro = read('README.md');
const shots = ['01_ports_pack_overview','02_cyphal_o1heap_bus_simulator','03_c11_ci_benchmarks_secpol','04_qnx_recipe_and_resmgr_audit'];
for (const stem of shots) test(stem + ' is a linked 1440×900 PNG', () => {
  const path = 'assets/' + stem + '.png';
  const image = readFileSync(path);
  assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(image.subarray(12,16).toString(),'IHDR');
  assert.equal(image.readUInt32BE(16),1440);
  assert.equal(image.readUInt32BE(20),900);
  assert.equal(image.subarray(-8,-4).toString(),'IEND');
  assert(intro.includes('(' + path + ')'));
});
test('screenshot views are four different captures',()=>{
  assert.equal(new Set(shots.map(name=>digest(readFileSync('assets/'+name+'.png')))).size,4);
});
test('no credentials, excluded media or compiler output tracked', () => {
  const forbidden = /(?:^|\/)(?:\.env(?:\.|$)|\.npmrc$|\.netrc$|id_rsa$|id_ed25519$|build(?:-[^/]*)?\/|node_modules\/|\.local\/|CMakeFiles\/)|\.(?:env|mp3|mp4|pem|pfx|p12|key|o|obj|a|so|exe|elf|ifs|bin|dll|dylib|pdb|zip)$/i;
  assert.deepEqual(tracked.filter(path=>forbidden.test(path)),[]);
});
test('git ignores developer secrets, media and local captures outside publication',()=>{
  const paths=['.env','.env.production','service.env','any/key.pem','tools/f.mp3','a/b/c.mp4',
    'build/cyphal_qnx_bench','stage/test','ports/o1heap/nto-aarch64-le/build/archive.a',
    '.local/evidence/ci.json','qnx8/secpol.bin','board.ifs','target.elf'];
  const ignored=execFileSync('git',['check-ignore','--no-index','--stdin'],{input:paths.join('\n')+'\n',encoding:'utf8'});
  assert.deepEqual(ignored.trim().split(/\r?\n/),paths);
});
test('all local links from both guides and each recipe resolve',()=>{
  const docs=['README.md','qnx8/README.md','THIRD_PARTY_LICENSES.md',...tracked.filter(p=>/^ports\/[^/]+\/README\.md$/.test(p))];
  for (const file of docs) {
    for (const link of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      const path = link[1].split('#')[0];
      if (!path || path.startsWith('https://')) continue;
      assert(existsSync(resolve(dirname(file),decodeURI(path))),file+' links to missing path '+path);
    }
  }
});
const reports = [
  ['GCC','ci_linux_x86_64_results.json','9d0ac1470c6d50a2a5bab6d37fc5cd1153e4a7e3a2f21097edbffc6b42783071'],
  ['Clang + sanitizers','ci_linux_x86_64_clang.json','ce1d745696904bd6881ba567b7560445f79afa7ef024bb2cfb08185fa6565cc3']
];
const labels = ['Allocate 64 B','Free 64 B','CAN FD Tx/Rx, 187 B','yyjson snapshot','XXH3, 4 KiB'];
for (const [name,path,sha] of reports) {
  const bytes = readFileSync('benchmarks/'+path);
  const result = JSON.parse(bytes);
  test(name+' archived report matches the downloaded artifact checksum',()=>{
    assert.equal(digest(bytes),sha);
    assert.equal(digest(readFileSync('docs/data/'+path)),sha);
    assert(intro.includes('/actions/runs/'+result.run_id));
    assert(intro.includes('/commit/'+result.commit));
    assert(intro.includes('benchmarks/'+path));
  });
  test(name+' README rows and throughput match the instrument output',()=>{
    for (const [i,metric] of Object.values(result.metrics).entries()) {
      const row=[labels[i],name,...['p50','p95','p99','max'].map(key=>metric[key].toLocaleString('en-US'))];
      assert(intro.includes('| '+row.join(' | ')+' |'),row.join(' '));
    }
    assert(intro.includes(result.metrics.xxh3_4096.gb_per_s+' GB/s'));
  });
}
test('the published numbers have explicit host and target scope',()=>{
  for (const token of ['Linux x86_64','Clang','GCC','structural checks only','QNX SDP 8.0','qcc','no physical actuation']) {
    assert(intro.includes(token), token);
  }
  for (const token of ['--self-test','--pulse-test','secpolcompile','mkifs','aarch64le','x86_64']) {
    assert(read('qnx8/README.md').includes(token), token);
  }
});
