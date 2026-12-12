// SPDX-License-Identifier: MIT
import { Arena } from './arena.mjs';
import { xxh3 } from './xxh3.mjs';
import { priorities, nodes, messageId, serviceId, segment, reassemble, frameChecksum } from './can-fd.mjs';

export const presets = [
  { key:'brake', name:'ADAS Brake-by-Wire Emergency Override', depth:10, cadence:5000 },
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

  accept(job) {
    const stream = job.mode === 'message' ? job.src : job.mode;
    if (this.lastSeen.get(stream) === job.tid) return false;
    const body = reassemble(job.wire);
    this.lastSeen.set(stream,job.tid);
    this.last = {source:job.src,destination:job.destination,priority:job.prio,transfer_id:job.tid,
      payload_size:body.length,xxh3_64:xxh3(body)};
    ++this.transfers;
    if (job.mode === 'request') ++this.requests;
    if (job.mode === 'response') ++this.responses;
    return true;
  }

  step() {
    if (this.fault) return [];
    if (this.preset.key === 'stress') this.fragment();
    const jobs = this.pending.shift();
    for (const job of jobs) {
      const route = job.mode === 'message' ? job.src : job.mode;
      if (!this.session.has(route)) this.session.set(route, this.reserve(192, 'rx'));
      const slot = job.wire.length > 1 && this.reserve(288, 'rx');
      try {
        this.accept(job);
        for (const frame of job.wire) {
          this.frames.unshift({...frame,seq:++this.sequence,source:job.src,destination:job.destination,
            name:nodes[job.src],priority:priorities[job.prio],mode:job.mode,valid:true});
        }
      } catch (e) {
        ++this.errors;
        throw e;
      } finally {
        if (slot) this.arena.free(slot);
        for (const b of job.blocks) this.arena.free(b);
      }
    }
    this.frames.length = Math.min(this.frames.length, 16);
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
      case 'INJECT_FRAME': {
        const actual = frameChecksum(frame.id,frame.data);
        if (actual === frame.checksum) return {valid:true};
        ++this.checksumErrors;
        ++this.pulses;
        this.fault = {...frame,actual,valid:false};
        this.frames.unshift(this.fault);
        this.frames.length = Math.min(this.frames.length,16);
        return this.fault;
      }
      default: throw new Error('Unknown devctl');
    }
  }
}
