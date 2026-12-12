// SPDX-License-Identifier: MIT
// Run after deployment from a clean checkout of the published revision.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { digest } from './verify_upstreams.mjs';

const site = 'https://webinstudio-plugins.github.io/cyphal-qnx8/';
const files = execFileSync('git', ['ls-files','-z','docs'], {encoding:'utf8'}).split('\0')
  .filter(p => p && p !== 'docs/.nojekyll');
const git = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert(files.includes('docs/index.html'));
let bytes = 0;
async function compare(file) {
  const url = new URL(file === 'docs/index.html' ? '' : file.slice(5), site);
  if (file !== 'docs/index.html') url.searchParams.set('revision',git);
  const res = await fetch(url, {redirect:'error',signal:AbortSignal.timeout(25000)});
  assert.equal(res.status,200,file);
  const mime = (res.headers.get('content-type') || '').split(';')[0];
  if (/\.m?js$/.test(file)) assert.match(mime,/^(?:text|application)\/javascript$/,file);
  if (file.endsWith('.html')) assert.equal(mime,'text/html',file);
  if (file.endsWith('.json')) assert.equal(mime,'application/json',file);
  if (file.endsWith('.css')) assert.equal(mime,'text/css',file);
  const body = new Uint8Array(await res.arrayBuffer());
  assert.equal(digest(body),digest(readFileSync(file)),file + ' differs from the local checkout');
  bytes += body.length;
}
for (let start=0; start<files.length; start+=4) await Promise.all(files.slice(start,start+4).map(compare));
console.log('HTTP 200',site,files.length,'files,',bytes,'bytes. All SHA-256 checksums match',git);
