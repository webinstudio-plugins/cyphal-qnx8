import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { xxh3 } from '../docs/lib/xxh3.mjs';
import { messageId, serviceId, segment, reassemble } from '../docs/lib/can-fd.mjs';

const lines = execFileSync(process.argv[2], [], {encoding:'utf8'}).trim().split(/\r?\n/);
const wire = f => [f.id.toString(16).padStart(8,'0'), Buffer.from(f.data).toString('hex'), f.checksum].join('/');
assert.equal(lines.length, 258);
let count = 0;
for (let n = 0; n <= 256; n++) {
  const payload = Uint8Array.from({length:n}, (_,i) => (i * 73 + n * 19) & 255);
  const tx = segment(messageId(88,4), n % 32, payload);
  const rx = reassemble(tx);
  const expected = [n, xxh3(payload), ...tx.map(wire), xxh3(rx)].join(' ');
  assert.equal(lines[n], expected, 'C ↔ browser parity failed at length ' + n);
  count += tx.length;
}
const pair = [true,false].map(req => wire(segment(serviceId(req), 0, new TextEncoder().encode('status?'))[0]));
assert.equal(lines.at(-1).trim(), pair.join(' '));
console.log('Native ↔ browser match: 257 lengths, ' + (count+2) + ' CAN FD frames, RPC, CRC, TID and XXH3.');
