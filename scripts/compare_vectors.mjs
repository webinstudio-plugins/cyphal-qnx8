import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { xxh3 } from '../docs/lib/xxh3.mjs';
import { Arena } from '../docs/lib/arena.mjs';
import { BusTwin } from '../docs/lib/cyphal-sim.mjs';
import { messageId, serviceId, segment, reassemble } from '../docs/lib/can-fd.mjs';

const lines = execFileSync(process.argv[2], [], {encoding:'utf8'}).trim().split(/\r?\n/);
const wire = f => [f.id.toString(16).padStart(8,'0'), Buffer.from(f.data).toString('hex'), f.checksum].join('/');
assert.equal(lines.length, 258);
let count = 0;
const twin = new BusTwin('torque');
const start = twin.transfers;
for (let n = 0; n <= 256; n++) {
  const payload = Uint8Array.from({length:n}, (_,i) => (i * 73 + n * 19) & 255);
  const tx = segment(messageId(88,4), n % 32, payload);
  const rx = reassemble(tx);
  const expected = [n, xxh3(payload), ...tx.map(wire), xxh3(rx)].join(' ');
  assert.equal(lines[n], expected, 'C ↔ browser parity failed at length ' + n);
  for (const encoded of lines[n].split(' ').slice(2,-1)) {
    const [address,data,checksum] = encoded.split('/');
    const packet = {id:parseInt(address,16),data:Uint8Array.from(Buffer.from(data,'hex')),checksum};
    assert(twin.devctl('INJECT_FRAME',packet).valid);
  }
  assert.equal(twin.transfers,start+n+1);
  assert.equal(twin.last.xxh3_64,xxh3(rx));
  assert(twin.arena.valid() && !twin.partials.size);
  count += tx.length;
}
const pair = [true,false].map(req => wire(segment(serviceId(req), 0, new TextEncoder().encode('status?'))[0]));
assert.equal(lines.at(-1).trim(), pair.join(' '));
console.log('Native ↔ browser match: 257 lengths, ' + (count+2) + ' CAN FD frames, RPC, CRC, TID and XXH3.');

const trace = execFileSync(process.argv[2], ['--arena'], {encoding:'utf8'}).trim().split(/\r?\n/);
assert.equal(trace.length,4096);
const arena = new Arena();
const slots = Array(96).fill(null);
let state = 0x5a17ca11;
for (let i = 0; i < trace.length; ++i) {
  state = (Math.imul(state,1664525) + 1013904223) >>> 0;
  const index = (state >>> 8) % 96;
  if (slots[index]) {
    arena.free(slots[index]);
    slots[index] = null;
  } else {
    slots[index] = arena.alloc(i%257 === 0 ? 65536 : 1 + (state >>> 16)%800);
  }
  const offset = slots[index] ? slots[index].at + 16 : 0;
  const expected = [index,offset,arena.allocated,arena.peak,arena.oom].join(' ');
  assert.equal(trace[i],expected,'C ↔ browser arena mismatch at step ' + i);
  assert(arena.valid());
}
assert(arena.oom > 0, 'negative control never exercised');
for (const block of slots) if (block) arena.free(block);
assert(arena.valid() && !arena.allocated && arena.blocks.size === 1);
console.log('Native ↔ browser match: 4,096 o1heap offsets, live bytes, peaks and OOM counters.');
