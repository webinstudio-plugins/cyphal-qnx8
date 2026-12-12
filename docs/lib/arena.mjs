// SPDX-License-Identifier: MIT
// A state model of the LP64 o1heap 3.0 arena. JS execution time is unrelated
// to allocator latency. The 576-byte prefix matches the C11 CI diagnostics.
const ARENA_SIZE = 65536;
const PREFIX = 576;
const binOf = size => Math.floor(Math.log2(size/32));
const empty = (at,size) => ({at,size,role:'free'});

export class Arena {
  constructor() {
    this.capacity = ARENA_SIZE - PREFIX;
    this.bins = Array.from({length: 12}, () => new Set());
    this.blocks = new Map();
    this.ends = new Map();
    this.allocated = 0;
    this.peak = 0;
    this.windowPeak = 0;
    this.oom = 0;
    this.stamp = 0;
    this.insert(empty(PREFIX, this.capacity));
  }
  insert(block) {
    this.blocks.set(block.at,block);
    this.ends.set(block.at + block.size, block);
    if (block.role === 'free') this.bins[binOf(block.size)].add(block);
  }
  remove(block) {
    this.blocks.delete(block.at);
    this.ends.delete(block.at+block.size);
    if (block.role === 'free') this.bins[binOf(block.size)].delete(block);
  }
  alloc(bytes, role='tx') {
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || role === 'free') throw new RangeError('Invalid allocation');
    const size = Math.max(32, 2 ** Math.ceil(Math.log2(bytes+16)));
    let bin = binOf(size);
    while (bin < this.bins.length && !this.bins[bin].size) ++bin;
    if (bin >= this.bins.length) {
      ++this.oom;
      return null;
    }
    // Insertion order models the most recently freed block in a size class.
    const available = [...this.bins[bin]].at(-1);
    this.remove(available);
    const block = {at:available.at, size, role, id:++this.stamp};
    this.insert(block);
    if (available.size > size) this.insert(empty(block.at + size, available.size - size));
    this.allocated += size;
    this.peak = Math.max(this.peak, this.allocated);
    this.windowPeak = Math.max(this.windowPeak, this.allocated);
    return block;
  }
  free(block) {
    if (!block || block.role === 'free' || this.blocks.get(block.at) !== block) throw new Error('Invalid free');
    this.remove(block);
    this.allocated -= block.size;
    let {at,size} = block;
    const left = this.ends.get(at), right = this.blocks.get(at+size);
    if (left?.role === 'free') {
      this.remove(left);
      at = left.at;
      size += left.size;
    }
    if (right?.role === 'free') {
      this.remove(right);
      size += right.size;
    }
    this.insert(empty(at,size));
  }
  resetPeak() { this.windowPeak = this.allocated; }
  valid() {
    let used=0, at=PREFIX, lastFree=false, count=0, vacant=0;
    if (this.ends.size !== this.blocks.size) return false;
    while (at < ARENA_SIZE) {
      const b = this.blocks.get(at);
      if (!b || b.at !== at || b.size < 32 || b.size % 32 || this.ends.get(at+b.size) !== b) return false;
      if (b.role === 'free') {
        if (lastFree || !this.bins[binOf(b.size)]?.has(b)) return false;
        ++vacant;
      } else {
        if ((b.size & (b.size-1)) !== 0) return false;
        used += b.size;
      }
      lastFree = b.role === 'free';
      ++count;
      at += b.size;
    }
    return at === ARENA_SIZE && count === this.blocks.size && used === this.allocated &&
      vacant === this.bins.reduce((sum, bin) => sum + bin.size,0) &&
      used <= this.windowPeak && this.windowPeak <= this.peak && this.peak <= this.capacity;
  }
  // Each tile represents 128 bytes. Pick the owner covering the most bytes.
  tiles() {
    const weights = Array.from({length:512}, () => ({}));
    for (const b of [{at:0,size:PREFIX,role:'meta'}, ...this.blocks.values()]) {
      for (let i = b.at; i < b.at+b.size; i+=32) {
        const cell = weights[Math.floor(i/128)];
        cell[b.role] = (cell[b.role] || 0) + 32;
      }
    }
    return weights.map(cell => Object.keys(cell).reduce((a,b) => cell[a] >= cell[b] ? a : b));
  }
}
