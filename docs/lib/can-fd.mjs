// SPDX-License-Identifier: MIT
import { xxh3 } from './xxh3.mjs';

export const dlcLengths = [0,1,2,3,4,5,6,7,8,12,16,20,24,32,48,64];
export const priorities = ['Exceptional','Immediate','Fast','High','Nominal','Low','Slow','Optional'];
export const nodes = {42:'ActuatorController',17:'SafetyMonitor',88:'LidarTelemetry'};
export const subjects = {42:1200,17:1201,88:1202};

export function crc16(bytes) {
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = (crc << 1 ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc;
}

export function messageId(source, priority) {
  if (!Object.hasOwn(subjects, source) || !Number.isInteger(priority) || priority < 0 || priority > 7)
    throw new RangeError('Invalid node or priority');
  return priority << 26 | 3 << 21 | subjects[source] << 8 | Number(source);
}

export function serviceId(request) {
  const [source, destination] = request ? [17,42] : [42,17];
  return 3 << 26 | 1 << 25 | Number(request) << 24 | 84 << 14 | destination << 7 | source;
}

export function frameChecksum(id, bytes) {
  if (!Number.isInteger(id) || id < 0 || id > 0x1fffffff || !(bytes instanceof Uint8Array) ||
      !bytes.length || !dlcLengths.includes(bytes.length)) throw new RangeError('Invalid CAN FD frame');
  const canonical = new Uint8Array(5 + bytes.length);
  new DataView(canonical.buffer).setUint32(0, id, true);
  canonical[4] = bytes.length;
  canonical.set(bytes,5);
  return xxh3(canonical);
}

// Cyphal v1: 63 data bytes per full frame. Any DLC padding belongs before
// the big-endian transfer CRC, including when the CRC straddles frames.
export function segment(id, tid, payload) {
  if (!(payload instanceof Uint8Array) || payload.length > 256 || !Number.isInteger(tid) || tid < 0 || tid >= 32)
    throw new RangeError('Invalid transfer');
  const multi = payload.length >= 64;
  const n = payload.length + (multi ? 2 : 0);
  const count = Math.max(1, Math.ceil(n / 63));
  const remain = n - (count - 1)*63;
  const last = dlcLengths.find(size => size >= remain + 1) - 1;
  const body = new Uint8Array((count - 1)*63 + last);
  body.set(payload);
  if (multi) {
    const crc = crc16(body.subarray(0, -2));
    body.set([crc >> 8, crc & 255], body.length-2);
  }
  return Array.from({length:count}, (_, i) => {
    const end = i === count - 1;
    const data = new Uint8Array(end ? last + 1 : 64);
    data.set(body.subarray(i*63, (i+1)*63));
    data[data.length-1] = (i ? 0 : 128) | (end ? 64 : 0) | (i % 2 ? 0 : 32) | tid;
    return {id, data, checksum:frameChecksum(id,data), tid, part:i+1, total:count};
  });
}

export function reassemble(frames) {
  if (!frames.length || frames.length > 5) throw new Error('Frame count');
  const id = frames[0].id, tid = frames[0].data.at(-1) & 31;
  const payload = [];
  frames.forEach((frame, i) => {
    const {data} = frame;
    if (frameChecksum(frame.id,data) !== frame.checksum) throw new Error('XXH3 mismatch');
    const end = i === frames.length - 1;
    const tail = data.at(-1);
    if (frame.id !== id || (tail & 31) !== tid) throw new Error('Transfer ID');
    if (!!(tail & 128) !== (i===0) || !!(tail & 64) !== end || !!(tail & 32) !== (i%2===0))
      throw new Error('Tail sequence');
    if (!end && data.length !== 64) throw new Error('Truncated frame');
    payload.push(...data.subarray(0,-1));
  });
  if (frames.length > 1) {
    if (crc16(payload) !== 0) throw new Error('Transfer CRC');
    payload.length -= 2;
  }
  if (payload.length > 256) throw new Error('Extent exceeded');
  return Uint8Array.from(payload);
}
