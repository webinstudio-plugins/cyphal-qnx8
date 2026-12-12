import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Arena } from '../../docs/lib/arena.mjs';
import { BusTwin, presets } from '../../docs/lib/cyphal-sim.mjs';
import { messageId, segment, reassemble, crc16, frameChecksum, serviceId } from '../../docs/lib/can-fd.mjs';
import { xxh3 } from '../../docs/lib/xxh3.mjs';

const encode = s => new TextEncoder().encode(s);
const held = () => segment(messageId(88,4), 17, Uint8Array.from({length:187},(_,i) => i));
test('XXH3 known answers and offset views', () => {
  assert.equal(xxh3(encode('')), '2d06800538d394c2');
  assert.equal(xxh3(encode('___abc').subarray(3)), '78af5f94892f3950');
  assert.throws(() => xxh3(new Uint8Array(257)));
});
test('CRC-16/CCITT-FALSE check vector', () => assert.equal(crc16(encode('123456789')),0x29b1));
test('C11 actuator and service CAN identifiers', () => {
  assert.equal(messageId(88,4),0x1064b258);
  assert.equal(serviceId(true),0x0f151511);
  assert.equal(serviceId(false),0x0e1508aa);
  assert.throws(() => messageId(99,4));
  assert.throws(() => messageId(42,9));
});
test('all extents round trip with zero DLC padding only', () => {
  for (let n=0; n<=256; ++n) {
    const bytes = Uint8Array.from({length:n},(_,i) => i+1);
    const wire = segment(messageId(42,3), 31, bytes);
    const rx = reassemble(wire);
    assert.deepEqual(rx.subarray(0,n), bytes);
    assert(rx.subarray(n).every(x => !x));
    assert(wire.every(f => f.data.length <= 64 && (f.data.at(-1)&31) === 31));
  }
});
test('187 bytes serialize into exactly three legal frames with correct toggles', () => {
  assert.deepEqual(held().map(f => f.data[63]),[0xb1,0x11,0x71]);
});
test('corrupt data fails at the frame integrity check', () => {
  const wire=held();
  wire[1].data[0] ^= 1;
  assert.throws(() => reassemble(wire), /XXH3/);
});
test('recalculated frame checksum cannot conceal a broken transfer CRC', () => {
  const wire=held();
  const f=wire[1]; f.data[0] ^= 1;
  f.checksum=frameChecksum(f.id,f.data);
  assert.throws(() => reassemble(wire), /CRC/);
});
test('a mismatched TID with a fresh checksum is rejected', () => {
  const wire=held(), f=wire[1];
  f.data[63] ^= 1; f.checksum=frameChecksum(f.id,f.data);
  assert.throws(() => reassemble(wire), /Transfer ID/);
});
test('dropped and reordered fragments cannot be delivered', () => {
  assert.throws(() => reassemble(held().slice(1)), /Tail/);
  assert.throws(() => reassemble(held().reverse()), /Tail/);
});
test('invalid DLCs, 30-bit IDs and transfer IDs outside 0–31 are rejected', () => {
  assert.throws(() => frameChecksum(1,new Uint8Array(9)));
  assert.throws(() => frameChecksum(0x20000000,new Uint8Array(8)));
  assert.throws(() => segment(1,32,encode('a')));
});
test('modeled allocator accounts for the header, bins and LP64 metadata', () => {
  const a=new Arena();
  assert.equal(a.capacity,64960);
  const b=a.alloc(64);
  assert.equal(b.at,576);
  assert.equal(a.allocated,128);
  assert(a.valid());
  a.free(b);
  assert(a.valid());
  assert.throws(() => a.free(b));
});
test('releasing adjacent holes coalesces in either direction', () => {
  const a=new Arena();
  const blocks=Array.from({length:90},(_,i) => a.alloc(i+32));
  for(const i of [0,2,1]) for(let k=i;k<blocks.length;k+=3) {
    a.free(blocks[k]); assert(a.valid());
  }
  assert.equal(a.blocks.size,1);
  assert.equal(a.allocated,0);
});
test('failed allocation increments OOM without corrupting the map', () => {
  const a=new Arena();
  assert.equal(a.alloc(65536),null);
  assert.equal(a.oom,1);
  assert(a.valid());
});
test('the model detects a broken free-bin index', () => {
  const a=new Arena();
  a.bins.forEach(b => b.clear());
  assert.equal(a.valid(),false);
});
test('brake override wins arbitration ahead of lower-priority traffic', () => {
  const jobs=new BusTwin('brake').step();
  assert.deepEqual(jobs.map(m => m.src),[17,42,88]);
});
test('torque advances by exactly one virtual millisecond and pairs RPC IDs', () => {
  const b=new BusTwin('torque');
  const n=JSON.parse(b.devctl('EXPORT_JSON')).virtual_us;
  for(let i=0;i<8;i++) {
    const batch=b.step();
    if (batch.length > 1) {
      assert.equal(batch[1].tid,batch[2].tid);
      assert.equal(batch[1].mode,'request');
      assert.equal(batch[2].mode,'response');
    }
  }
  assert.equal(JSON.parse(b.devctl('EXPORT_JSON')).virtual_us-n,8000);
  assert.equal(b.requests,b.responses);
});
test('burst stress advances by eight transfers and twenty-four frames', () => {
  const b=new BusTwin('stress');
  const {frames,transfers}=b.snapshot();
  b.step();
  assert.equal(b.sequence-frames,24);
  assert.equal(b.transfers-transfers,8);
});
test('injection decodes source, destination and TID independently of metadata', () => {
  const b=new BusTwin('torque');
  const [f]=segment(messageId(88,4),19,encode('abc'));
  const result=b.devctl('INJECT_FRAME',{...f,source:17,destination:88,tid:0});
  assert(result.valid && result.delivered);
  assert.deepEqual(b.last,{source:88,destination:17,transfer_id:19,priority:4,payload_size:3,xxh3_64:'78af5f94892f3950'});
});
test('same TID is suppressed through the timeout boundary then admitted', () => {
  const b=new BusTwin('torque');
  const [f]=segment(messageId(88,4),19,encode('abc'));
  const before=b.transfers;
  assert(b.devctl('INJECT_FRAME',f).delivered);
  b.ticks+=2000;
  assert.equal(b.devctl('INJECT_FRAME',f).reason,'Duplicate TID');
  b.ticks++;
  assert(b.devctl('INJECT_FRAME',f).delivered);
  assert.equal(b.transfers,before+2);
});
test('injection retains a partial transfer in the arena and frees it on completion', () => {
  const b=new BusTwin('torque'), wire=held();
  const n=b.transfers;
  const head=b.devctl('INJECT_FRAME',wire[0]);
  const live=b.arena.allocated;
  assert(!head.delivered && b.partials.size===1);
  wire[0].data[0]^=1;
  assert(!b.devctl('INJECT_FRAME',wire[1]).delivered && b.transfers===n);
  assert(b.devctl('INJECT_FRAME',wire[2]).delivered);
  assert.equal(b.transfers,n+1);
  assert.equal(head.total,3);
  assert.equal(b.last.xxh3_64,xxh3(Uint8Array.from({length:187},(_,i)=>i)));
  assert(b.arena.valid() && b.arena.allocated<live && !b.partials.size);
});
test('injection catches transfer CRC errors even with fresh per-frame checksums', () => {
  const b=new BusTwin('torque'), wire=held(), n=b.transfers;
  wire[1].data[10]^=1;
  wire[1].checksum=frameChecksum(wire[1].id,wire[1].data);
  for (const f of wire) b.devctl('INJECT_FRAME',f);
  assert.equal(b.fault.reason,'Transfer CRC');
  assert.equal(b.errors,1);
  assert.equal(b.checksumErrors,0);
  assert.equal(b.transfers,n);
  assert(!b.partials.size && b.arena.valid() && b.pulses===1);
  b.recover();
  for (const f of held()) b.devctl('INJECT_FRAME',f);
  assert.equal(b.transfers,n+1);
});
test('a stale partial transfer is reclaimed and its continuation goes undelivered', () => {
  const b=new BusTwin('torque'), wire=held();
  b.devctl('INJECT_FRAME',wire[0]);
  const live=b.arena.allocated;
  b.ticks+=30001;
  assert.equal(b.devctl('INJECT_FRAME',wire[1]).reason,'No matching start');
  assert(!b.partials.size && b.arena.allocated<live && b.arena.valid());
});
test('interleaved priorities complete independent reassembly slots', () => {
  const b=new BusTwin('torque');
  const slow=segment(messageId(88,6),1,new Uint8Array(187));
  const fast=segment(messageId(88,1),2,new Uint8Array(124));
  b.devctl('INJECT_FRAME',slow[0]);
  b.devctl('INJECT_FRAME',fast[0]);
  assert.equal(b.partials.size,2);
  assert(b.devctl('INJECT_FRAME',fast[1]).delivered && b.last.priority===1);
  b.devctl('INJECT_FRAME',slow[1]);
  assert(b.devctl('INJECT_FRAME',slow[2]).delivered && b.last.priority===6);
  assert.equal(b.partials.size,0);
});
test('unsupported routes count wire frames without delivering to a node', () => {
  const b=new BusTwin('stress'), before=b.snapshot();
  const [f]=segment(0x1234,2,encode('xyz'));
  assert.equal(b.devctl('INJECT_FRAME',f).reason,'Unsubscribed');
  assert.equal(b.transfers,before.transfers);
  assert.equal(b.sequence,before.frames+1);
});
test('invalid tail toggle produces a transport fault and releases the RX slot', () => {
  const b=new BusTwin('brake'), wire=held();
  b.devctl('INJECT_FRAME',wire[0]);
  const f=wire[1];
  f.data[63]^=32;
  f.checksum=frameChecksum(f.id,f.data);
  const error=b.devctl('INJECT_FRAME',f);
  assert(!error.valid && error.reason==='Tail sequence');
  assert(!b.partials.size && b.arena.valid() && b.pulses===1);
});
test('peak reset leaves lifetime high-water statistics intact', () => {
  const b=new BusTwin('stress');
  const before=b.arena.peak;
  assert.equal(b.devctl('RESET_PEAK'),b.arena.allocated);
  assert.equal(b.arena.peak,before);
  assert.throws(() => b.devctl('INVALID'));
});
for(const {key} of presets) {
  test(key+' · sustained load, TID wrap and block ownership', () => {
    const b=new BusTwin(key);
    for(let i=0;i<512;i++) {
      b.step();
      assert(b.arena.valid() && !b.arena.oom);
    }
    assert.equal(b.arena.tiles().length,512);
    assert.equal(b.pending.length,b.preset.depth);
    assert.equal(b.frames.length,16);
    assert.equal(b.errors,0);
    assert(b.frames.every(f => f.tid >= 0 && f.tid < 32 && f.valid));
  });
  test(key+' · one bit rejected before delivery, one pulse, recover', () => {
    const b = new BusTwin(key);
    const accepted=b.snapshot();
    const fault=b.corrupt();
    assert(!fault.valid && fault.actual !== fault.checksum);
    assert.equal(b.frames[0].data[0] ^ b.frames[1].data[0],1);
    b.step(); b.corrupt();
    assert.equal(b.pulses,1);
    assert.equal(b.snapshot().transfers,accepted.transfers);
    b.recover(); b.step();
    assert(b.snapshot().transfers > accepted.transfers);
    assert.equal(b.snapshot().checksum_errors,1);
  });
}
