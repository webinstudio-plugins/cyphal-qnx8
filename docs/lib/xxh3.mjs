// SPDX-License-Identifier: BSD-2-Clause
// Independent BigInt implementation of the seed-zero XXH3_64bits checksum for
// the 256-byte bus extent. Constants and algorithm from xxHash v0.8.4,
// Copyright (c) 2012-2021 Yann Collet. See ../licenses/xxHash.txt.
const table = Uint8Array.from((
  'b8fe6c3923a44bbe7c01812cf721ad1cded46de9839097db7240a4a4b7b3671f' +
  'cb79e64eccc0e578825ad07dccff7221b8084674f743248ee03590e6813a264c' +
  '3c2852bb91c300cb88d0658b1b532ea371644897a20df94e3819ef46a9deacd8' +
  'a8fa763fe39c343ff9dcbbc7c70b4f1d8a51e04bcdb45931c89f7ec9d9787364' +
  'eac5ac8334d3ebc3c581a0fffa1363eb170ddd51b7f0da49d316552629d4689e' +
  '2b16be587d47a1fc8ff8b8d17ad031ce45cb3a8f95160428afd7fbcabb4b407e'
).match(/../g), x => parseInt(x,16));
const secret = new DataView(table.buffer);
const key = i => secret.getBigUint64(i, true);
const u64 = x => BigInt.asUintN(64,x);
const p1 = 0x9e3779b185ebca87n, p2 = 0xc2b2ae3d27d4eb4fn, p3 = 0x165667b19e3779f9n;
const rotate = (x,n) => u64(x << n) | (x >> (64n - n));
const fold = (a,b) => { const w = a*b; return u64(w) ^ (w >> 64n); };

function avalanche(value) {
  let x = u64(value);
  x = u64((x ^ (x >> 37n)) * 0x165667919e3779f9n);
  return x ^ (x >> 32n);
}

function hash(bytes) {
  const n = bytes.length, len = BigInt(n);
  const view = new DataView(bytes.buffer, bytes.byteOffset, n);
  const read = i => view.getBigUint64(i, true);
  if (n <= 3) {
    let x = key(56) ^ key(64);
    if (n) {
      const packed = bytes[0] << 16 | bytes[n >> 1] << 24 | n << 8 | bytes[n - 1];
      x = BigInt((packed ^ secret.getUint32(0,true) ^ secret.getUint32(4,true)) >>> 0);
    }
    x = u64((x ^ (x >> 33n)) * p2);
    x = u64((x ^ (x >> 29n)) * p3);
    return x ^ (x >> 32n);
  }
  if (n <= 8) {
    const prime = 0x9fb21c651e98df25n;
    let x = (BigInt(view.getUint32(0,true)) << 32n | BigInt(view.getUint32(n-4,true))) ^ key(8) ^ key(16);
    x = u64((x ^ rotate(x,49n) ^ rotate(x,24n)) * prime);
    x = u64((x ^ ((x >> 35n) + len)) * prime);
    return x ^ (x >> 28n);
  }
  if (n <= 16) {
    const a = read(0) ^ key(24) ^ key(32), b = read(n - 8) ^ key(40) ^ key(48);
    let reversed = 0n;
    for (let shift = 0n; shift < 64n; shift += 8n) reversed = reversed << 8n | ((a >> shift) & 255n);
    return avalanche(len + reversed + b + fold(a,b));
  }
  const mix = (i,k) => fold(read(i) ^ key(k), read(i+8) ^ key(k+8));
  let sum = len * p1;
  if (n <= 128) {
    for (let i = 0; i*32 < n; i++) sum += mix(16*i,32*i) + mix(n-16-16*i,32*i+16);
  } else if (n <= 240) {
    for (let i = 0; i < 128; i += 16) sum += mix(i,i);
    sum = avalanche(sum) + mix(n-16,119);
    for (let i = 128; i + 16 <= n; i += 16) sum += mix(i,i-125);
  } else {
    // One partial block. No accumulator scramble is needed within this extent.
    const lanes = [0xc2b2ae3dn,p1,p2,p3,0x85ebca77c2b2ae63n,0x85ebca77n,0x27d4eb2f165667c5n,0x9e3779b1n];
    function stripe(start, offset) {
      for (let i=0; i<8; i++) {
        const data = read(start + 8*i), v = data ^ key(offset + 8*i);
        lanes[i^1] = u64(lanes[i^1] + data);
        lanes[i] = u64(lanes[i] + (v >> 32n) * (v & 0xffffffffn));
      }
    }
    for (let i=0; i+64<n; i+=64) stripe(i,i/8);
    stripe(n-64,121);
    for (let j=0; j<8; j+=2) sum += fold(lanes[j]^key(11+8*j), lanes[j+1]^key(19+8*j));
  }
  return avalanche(sum);
}

export function xxh3(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length > 256) throw new RangeError('Expected 0–256 bytes');
  return hash(bytes).toString(16).padStart(16, '0');
}
