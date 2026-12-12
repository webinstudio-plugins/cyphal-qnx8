// SPDX-License-Identifier: MIT
import { Arena } from './arena.mjs';
import { xxh3 } from './xxh3.mjs';
import { priorities, nodes, messageId, serviceId, segment, reassemble, frameChecksum } from './can-fd.mjs';

export const presets = [
  { key:'brake', name:'ADAS Brake-by-Wire Emergency Override', depth:18, cadence:5000 },
  { key:'torque', name:'Surgical Robotics 1 kHz Torque Telemetry', depth:32, cadence:1000 },
  { key:'stress', name:'CAN-FD Fragmentation & Burst Stress Test', depth:2, cadence:2000 }
];

const roles = {17:'safety',42:'actuator',88:'lidar'};
const payload = (n, tick, src) => Uint8Array.from({length:n}, (_, i) => (i*73 + tick*19 + src) & 255);

export class BusTwin {
  constructor(key='brake') {
    this.preset = presets.find(p => p.key === key);
    if (!this.preset) throw new Error('Unknown scenario');
    this.arena = new Arena();
    this.tids = new Map();
    this.lastSeen = new Map();
    this.partials = new Map();
    this.frames = [];
    this.pending = [];
    this.fragments = Array(48).fill(null);
    this.session = new Map();
    this.ticks = 0;
    this.sequence = 0;
    this.transfers = 0;
    this.requests = 0;
    this.responses = 0;
    this.errors = 0;
    this.checksumErrors = 0;
    this.pulses = 0;
    this.fault = null;
    this.last = null;
    for (let i=0; i<this.preset.depth; i++) this.queue(i);
    while (this.frames.length < 8) this.step();
  }

  reserve(bytes,role) {
    const block = this.arena.alloc(bytes,role);
    if (!block) throw new Error('Arena exhausted');
    return block;
  }

  transfer(src, prio, size, tick, mode = 'message', echo = null) {
    const destination = src === 17 ? 42 : 17;
    const id = mode === 'message' ? messageId(src,prio) : serviceId(mode === 'request');
    const stream = mode === 'message' ? src : 'rpc';
    const tid = echo ? echo.tid : this.tids.get(stream) ?? 0;
    if (!echo) this.tids.set(stream, (tid+1) & 31);
    const body = echo?.body || payload(size,tick,src);
    const wire = segment(id,tid,body);
    // Explicit queue depth and LP64 object classes, not native memory addresses.
    const blocks = [this.reserve(192,roles[src]), ...wire.map(f => this.reserve(16+f.data.length,roles[src]))];
    return {src,destination,prio,mode,tid,id,wire,body,blocks};
  }

  queue(tick) {
    const jobs = [];
    if (this.preset.key === 'brake') {
      jobs.push(this.transfer(88, 4, 187, tick));
      if (tick % 2 === 0) jobs.push(this.transfer(42, 2, 15, tick));
      jobs.push(this.transfer(17, 0, 7, tick));
    } else if (this.preset.key === 'torque') {
      jobs.push(this.transfer(42, 2, 47, tick));
      if (tick % 8 === 0) {
        const request = this.transfer(17, 3, 7, tick, 'request');
        jobs.push(request,this.transfer(42, 3, 7, tick, 'response', request));
      }
    } else {
      for (let i=0; i<8; i++) jobs.push(this.transfer(88, 4, 187, tick*8+i));
    }
    // Within a release interval arbitrate by CAN ID, preserving request/response causality.
    this.pending.push(jobs.sort((a,b) => a.mode === 'response' ? 1 : b.mode === 'response' ? -1 : a.id - b.id));
  }

  fragment() {
    for (let i=0; i<this.fragments.length; i++) {
      if (!this.fragments[i]) this.fragments[i] = this.reserve(16 + ((this.ticks*43 + i*17) % 384),'fragment');
    }
    for (let i=this.ticks%2; i<this.fragments.length; i+=2) {
      this.arena.free(this.fragments[i]);
      this.fragments[i] = null;
    }
  }

  releasePartial(id) {
    const rx = this.partials.get(id);
    if (rx) {
      this.arena.free(rx.slot);
      this.partials.delete(id);
    }
  }

  record(frame) {
    this.frames.unshift(frame);
    this.frames.length = Math.min(this.frames.length,16);
    return frame;
  }

  // Both queued traffic and device injection take the same receive path.
  // Decode routes and the tail from the bytes, ignoring any display metadata.
  ingest(frame) {
    if (this.fault) return this.fault;
    const {id,checksum} = frame;
    const actual = frameChecksum(id,frame.data);
    const data = frame.data.slice();
    const now = this.ticks * this.preset.cadence;
    for (const [key,rx] of this.partials) if (now - rx.at > 30000000) this.releasePartial(key);
    const src = id & 127, prio = id >>> 26;
    const mode = id === serviceId(true) ? 'request' : id === serviceId(false) ? 'response' : 'message';
    const dest = src === 17 ? 42 : 17;
    const tail = data.at(-1), tid = tail & 31;
    const start = !!(tail & 128), end = !!(tail & 64);
    const entry = {id,data,checksum,tid,mode,source:src,destination:dest,name:nodes[src],
      priority:priorities[prio],part:1,total:end?1:'?',valid:true,delivered:false};
    const reject = reason => {
      ++this.pulses;
      if (actual !== checksum) ++this.checksumErrors;
      else { ++this.errors; this.releasePartial(id); }
      this.fault = this.record({...entry,actual,valid:false,reason});
      return this.fault;
    };
    if (actual !== checksum) {
      // Corruption replays a displayed packet. A rejected envelope does not
      // advance the frame counter and must not disturb any RX allocation.
      entry.seq = frame.seq ?? this.sequence;
      entry.part = frame.part ?? entry.part;
      entry.total = frame.total ?? entry.total;
      return reject('XXH3 mismatch');
    }
    entry.seq = ++this.sequence;
    if (!Object.hasOwn(nodes,src) || (mode === 'message' && id !== messageId(src,prio))) {
      return {...entry,reason:'Unsubscribed'};
    }
    const route = mode === 'message' ? src : mode;
    const seen = this.lastSeen.get(route);
    if (start && mode !== 'response' && seen?.tid === tid && now - seen.at <= 2000000) {
      return this.record({...entry,reason:'Duplicate TID'});
    }
    if (start) {
      this.releasePartial(id);
      if (!this.session.has(route)) this.session.set(route, this.reserve(192,'rx'));
      if (!end) this.partials.set(id,{at:now,tid,wire:[],slot:this.reserve(288,'rx')});
    }
    const rx = this.partials.get(id);
    if (!start && (!rx || rx.tid !== tid)) return this.record({...entry,reason:'No matching start'});
    const wire = rx?.wire ?? [];
    entry.part = wire.length+1;
    if (!!(tail & 32) !== (wire.length%2 === 0) || (!end && data.length !== 64) ||
        (!end && wire.length >= 4)) return reject('Tail sequence');
    wire.push(entry);
    if (!end) return this.record(entry);
    for (const part of wire) part.total = wire.length;
    let body;
    try { body = reassemble(wire); }
    catch (error) { return reject(error.message); }
    this.lastSeen.set(route,{tid,at:rx?.at ?? now});
    this.releasePartial(id);
    this.last = {source:src,destination:dest,priority:prio,transfer_id:tid,
      payload_size:body.length,xxh3_64:xxh3(body)};
    ++this.transfers;
    if (mode === 'request') ++this.requests;
    if (mode === 'response') ++this.responses;
    entry.delivered = true;
    return this.record(entry);
  }

  step() {
    if (this.fault) return [];
    if (this.preset.key === 'stress') this.fragment();
    const jobs = this.pending.shift();
    for (const job of jobs) {
      try {
        for (const frame of job.wire) {
          const result = this.ingest(frame);
          if (!result.valid) throw new Error(result.reason);
        }
      } finally {
        for (const b of job.blocks) this.arena.free(b);
      }
    }
    this.queue(this.ticks + this.preset.depth);
    ++this.ticks;
    return jobs;
  }

  corrupt() {
    if (this.fault) return this.fault;
    const original = this.frames[0];
    const data = original.data.slice();
    data[0] ^= 1;
    return this.devctl('INJECT_FRAME', {...original,data});
  }

  recover() {
    this.fault = null;
    this.frames = this.frames.filter(f => f.valid);
  }

  snapshot() {
    return {schema:'cyphalqnx.stats.v1',device:'/dev/cyphal0',arena_bytes:65536,capacity:this.arena.capacity,
      allocated:this.arena.allocated,peak_allocated:this.arena.peak,window_peak:this.arena.windowPeak,
      oom_count:this.arena.oom,invariants:this.arena.valid(),frames:this.sequence,transfers:this.transfers,
      requests:this.requests,responses:this.responses,rx_errors:this.errors,checksum_errors:this.checksumErrors,
      ...this.last};
  }

  devctl(command, frame) {
    switch (command) {
      case 'GET_STATS': return this.snapshot();
      case 'RESET_PEAK': this.arena.resetPeak(); return this.arena.windowPeak;
      case 'EXPORT_JSON': return JSON.stringify({origin:'Interactive Browser Twin',scenario:this.preset.name,
        virtual_us:this.ticks*this.preset.cadence,diagnostic:this.snapshot()},null,2);
      case 'INJECT_FRAME': return this.ingest(frame);
      default: throw new Error('Unknown devctl');
    }
  }
}
