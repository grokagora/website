'use strict';

const inputHash = '45519a94b2a7d48fb3a5040711b77a9b0428462aa018971ecbc3e6ce4fe87906';
const scoreHash = '59d32fd1e33f05e75e681f1f85c6bee6569e529a36a161b24472ab651a7e4d6a';
const clips = 744 * 720;

async function sha256(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
}

function lookup() {
  const pop = new Uint8Array(1024);
  for (let i = 1; i < pop.length; i++) pop[i] = pop[i >>> 1] + (i & 1);
  // A 20-bit key contains ten positions and all their partners up to lag ten.
  const table = new Int8Array(1 << 20);
  const weights = [-1, 2, 2, -1, -2, -1, 1, 1, 0, -1];
  for (let key = 0; key < table.length; key++) {
    let value = 0;
    for (let j = 0; j < weights.length; j++) {
      const differences = ((key >>> 10) ^ (key >>> (9 - j))) & 1023;
      value += weights[j] * pop[differences];
    }
    table[key] = value;
  }
  return table;
}

function progress(stage, count = 0) {
  self.postMessage({type: 'progress', stage, clips: count});
}

function score(input) {
  const table = lookup();
  const values = new DataView(new ArrayBuffer(8 * clips));
  const parts = new Int8Array(47);
  for (let i = 0; i < clips; i++) {
    const start = 500 * i + 11;
    for (let j = 0; j < parts.length; j++) {
      const bit = start + j * 10;
      const word = input.getUint32(bit >>> 3, false);
      parts[j] = table[(word >>> (12 - (bit & 7))) & 0xfffff];
    }
    let sum = 0;
    for (let j = 0; j < 9; j++) sum += parts[j];
    let best = sum;
    let total = sum;
    for (let j = 9; j < parts.length; j++) {
      sum += parts[j] - parts[j - 9];
      best = Math.max(best, sum);
      total += sum;
    }
    // Sign-extend to the independent C program's little-endian 64-bit format.
    const value = best * 100000 + total;
    values.setInt32(8 * i, value, true);
    values.setInt32(8 * i + 4, value < 0 ? -1 : 0, true);
    if ((i + 1) % 43200 === 0) progress('score', i + 1);
  }
  return values.buffer;
}

async function run() {
  const begin = performance.now();
  if (typeof DecompressionStream !== 'function' || !self.crypto?.subtle) {
    throw new Error('This browser needs decompression and secure hashing to run the test.');
  }
  progress('download');
  const response = await fetch('pressure.dat?v=330ed1bc', {credentials: 'omit'});
  if (!response.ok) throw new Error('The index could not be downloaded. Please retry.');
  const raw = await response.arrayBuffer();
  if (raw.byteLength !== 4412181) throw new Error('The index download was incomplete.');
  progress('unpack');
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'));
  const packed = await new Response(stream).arrayBuffer();
  if (packed.byteLength !== clips * 500 / 8 || await sha256(packed) !== inputHash) {
    throw new Error('The unpacked index failed its integrity check.');
  }
  progress('score');
  const start = performance.now();
  const output = score(new DataView(packed));
  const ms = performance.now() - start;
  progress('verify', clips);
  const digest = await sha256(output);
  if (digest !== scoreHash) throw new Error('The scores differ from the reference results.');
  self.postMessage({type: 'done', clips, ms, totalMs: performance.now() - begin, digest});
}

self.onmessage = ({data}) => {
  if (data === 'run') run().catch(error => self.postMessage({type: 'error', message: error.message}));
};
