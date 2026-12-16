"use strict";

const BINS = 708;
const HALF = BINS / 2;
const RECORDINGS = 1113;
const SUM = BINS * BINS;
const BASE = 1 << 19;
const DIGEST = "c5e5f69df07cd304aab3f3ca1b6570b3807d5dbdb62eb76d58738333cfd8e781";
let matrix;

async function loadRanks() {
  const response = await fetch("./ranks.bin");
  if (!response.ok) throw new Error("Could not load the recording ranks.");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== RECORDINGS * BINS * 2) {
    throw new Error("Incorrect recording file size.");
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== DIGEST) {
    throw new Error("Recording file failed its integrity check.");
  }
  const view = new DataView(bytes);
  const ranks = new Uint16Array(RECORDINGS * BINS);
  for (let i = 0; i < ranks.length; i++) ranks[i] = view.getUint16(2 * i, true);
  return ranks;
}

function groups(pattern) {
  const marked = [];
  const reference = [];
  const adjacent = [];
  for (let i = 0; i < BINS; i++) {
    if (pattern[i] === "1") {
      marked.push(i);
    } else if (pattern[(i + 1) % BINS] === "1" || pattern[(i + BINS - 1) % BINS] === "1") {
      adjacent.push(i);
    } else {
      reference.push(i);
    }
  }
  return [
    { bins: marked, weight: reference.length },
    { bins: reference, weight: -marked.length },
    { bins: adjacent, weight: 0 },
  ].sort((a, b) => b.bins.length - a.bins.length);
}

function dot(row, bins, offset) {
  let total = 0;
  for (let i = 0; i < bins.length; i++) total += row[offset + bins[i]];
  return total;
}

function search(ranks, pattern) {
  // All rows sum to 708². Infer the largest group by subtraction.
  const [base, a, b] = groups(pattern);
  const initial = SUM * base.weight;
  const wa = a.weight - base.weight;
  const wb = b.weight - base.weight;
  const row = new Float64Array(BINS + HALF);
  const scores = new Int32Array(BINS);
  let recording = 0, shift = 0, ties = 0, score = -Infinity;

  for (let r = 0; r < RECORDINGS; r++) {
    const start = r * BINS;
    // Two offsets per sum. Each group sums to at most 501264, below 2^19,
    // so the two unsigned lanes never overlap and their sum stays exact.
    for (let i = 0; i < HALF; i++) {
      const x = ranks[start + i];
      const y = ranks[start + HALF + i];
      row[i] = row[i + BINS] = x + BASE * y;
      row[i + HALF] = y + BASE * x;
    }
    for (let s = 0; s < HALF; s++) {
      const x = dot(row, a.bins, s);
      const y = dot(row, b.bins, s);
      scores[s] = initial + wa * (x & (BASE - 1)) + wb * (y & (BASE - 1));
      scores[s + HALF] = initial + wa * Math.floor(x / BASE) + wb * Math.floor(y / BASE);
    }
    for (let s = 0; s < BINS; s++) {
      if (scores[s] > score) {
        recording = r;
        shift = s;
        ties = 1;
        score = scores[s];
      } else if (scores[s] === score) {
        ties++;
      }
    }
  }
  const line = Array.from({ length: BINS }, (_, i) => ranks[recording * BINS + (i + shift) % BINS]);
  return { recording, shift, score, ties, line };
}

self.onmessage = async ({ data }) => {
  try {
    const pattern = data?.pattern;
    if (typeof pattern !== "string" || pattern.length !== BINS || /[^01]/.test(pattern) || !pattern.includes("1")) {
      throw new Error("Expected 708 binary positions with at least one mark.");
    }
    if (!matrix) {
      matrix = loadRanks().catch(error => {
        matrix = undefined;
        throw error;
      });
    }
    self.postMessage(search(await matrix, pattern));
  } catch (error) {
    self.postMessage({ error: error.message || "Search failed." });
  }
};
