import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { digest, manifest } from './verify_upstreams.mjs';

const ref = JSON.parse(readFileSync('qnx8/ports-baseline.json'));
const tree = await fetch('https://api.github.com/repos/' + ref.repo + '/git/trees/' + ref.commit + '?recursive=1');
assert(tree.ok, tree.statusText);
const {truncated, tree: entries} = await tree.json();
assert.equal(truncated, false);
const names = entries.filter(e => e.type === 'tree' && /^ports\/[^/]+$/.test(e.path)).map(e => e.path.slice(6));
assert.deepEqual(names, ref.ports);
for (const {name} of manifest.packages) assert(!names.some(n => n.toLowerCase() === name.toLowerCase()));
for (const [path, sum] of Object.entries(ref.examples)) {
  const raw = await fetch('https://raw.githubusercontent.com/' + ref.repo + '/' + ref.commit + '/' + path);
  assert(raw.ok);
  assert.equal(digest(new Uint8Array(await raw.arrayBuffer())), sum, path);
}
console.log(ref.commit, names.length, 'port directories,', Object.keys(ref.examples).length, 'reference files verified.');
