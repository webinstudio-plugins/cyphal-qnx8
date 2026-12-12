import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const manifest = JSON.parse(readFileSync('third_party/MANIFEST.json', 'utf8'));
export const fonts = JSON.parse(readFileSync('docs/fonts/manifest.json', 'utf8'));
export const digest = data => createHash('sha256').update(data).digest('hex');

export function verifyPackage(pkg) {
  assert.match(pkg.commit, /^[a-f0-9]{40}$/);
  assert.equal(pkg.repo.split('/')[1], pkg.name);
  assert.match(pkg.tag, /^v?\d+\.\d+\.\d+$/);
  const files = readdirSync('third_party/' + pkg.name).sort();
  assert.deepEqual(pkg.files.map(f => f.upstream.split('/').pop()).sort(), files);
  for (const { path, upstream, sha256 } of pkg.files) {
    assert.equal(path, 'third_party/' + pkg.name + '/' + upstream.split('/').pop());
    assert.equal(digest(readFileSync(path)), sha256, path + ' differs from the pinned release');
  }
}

export function notices() {
  let out = '# Third-party licenses and provenance\n\n';
  out += 'The original CyphalQNX code uses the [MIT license](LICENSE). The files below retain their own terms. ';
  out += 'SHA-256 values are deterministic integrity checksums of the unmodified upstream bytes. ';
  out += 'Run `node scripts/verify_upstreams.mjs --online` to compare them with the pinned GitHub sources.\n';
  for (const pkg of [...manifest.packages, ...fonts]) {
    const base = 'https://github.com/' + pkg.repo;
    out += '\n## ' + pkg.name + ' · ' + pkg.license + '\n\n';
    out += '[' + pkg.repo + ' ' + pkg.tag + '](' + base + '/releases/tag/' + pkg.tag + ') · ';
    out += '[`' + pkg.commit + '`](' + base + '/commit/' + pkg.commit + ')\n\n';
    out += '| Upstream path | Vendored file | SHA-256 |\n| --- | --- | --- |\n';
    for (const { path, upstream, sha256 } of pkg.files) {
      out += '| [' + upstream + '](' + base + '/blob/' + pkg.commit + '/' + encodeURI(upstream) + ') | [`' + path + '`](' + path + ') | `' + sha256 + '` |\n';
    }
    const license = readFileSync(pkg.files.find(f => ['LICENSE', 'OFL.txt'].includes(f.upstream)).path, 'utf8');
    out += '\n```text\n' + license + (license.endsWith('\n') ? '' : '\n') + '```\n';
    if (pkg.name === 'libcanard') {
      const header = readFileSync('third_party/libcanard/cavl2.h', 'utf8');
      const start = header.indexOf('/// Copyright');
      const end = header.indexOf('\n\n', start);
      assert(start >= 0 && end > start);
      out += '\n### Embedded cavl2.h notice (MIT)\n\nVendored as shipped in libcanard.\n\n```text\n' + header.slice(start, end) + '\n```\n';
    }
  }
  return out;
}

async function get(url) {
  const r = await fetch(url, {signal: AbortSignal.timeout(30000)});
  if (!r.ok) throw Error(url + ' HTTP ' + r.status);
  return r;
}

async function compareRemote(pkg) {
  const url = 'https://api.github.com/repos/' + pkg.repo;
  const revision = await (await get(url + '/commits/' + pkg.tag)).json();
  assert.equal(revision.sha, pkg.commit, pkg.name + ' tag has changed');
  for (const file of pkg.files) {
    const raw = 'https://raw.githubusercontent.com/' + pkg.repo + '/' + pkg.commit + '/' + encodeURI(file.upstream);
    assert.equal(digest(new Uint8Array(await (await get(raw)).arrayBuffer())), file.sha256, raw);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.deepEqual(manifest.packages.map(p => p.repo),
    ['pavel-kirienko/o1heap', 'OpenCyphal/libcanard', 'ibireme/yyjson', 'Cyan4973/xxHash']);
  for (const pkg of manifest.packages) {
    verifyPackage(pkg);
    if (process.argv.includes('--online')) await compareRemote(pkg);
    console.log(pkg.name, pkg.tag, pkg.commit, pkg.files.length + ' files OK');
  }
  for (const font of fonts) {
    for (const file of font.files) assert.equal(digest(readFileSync(file.path)), file.sha256, file.path);
    if (process.argv.includes('--online')) await compareRemote(font);
    console.log(font.name, font.tag, font.commit, font.files.length + ' files OK');
  }
  if (process.argv.includes('--write-licenses')) writeFileSync('THIRD_PARTY_LICENSES.md', notices());
  assert.equal(readFileSync('THIRD_PARTY_LICENSES.md', 'utf8'), notices(), 'Notices out of sync');
}
