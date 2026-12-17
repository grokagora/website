const slots = 39504;
const streamSize = slots / 8;
const limit = Math.ceil(slots / (29.53059 * 48));

function unpack(bytes, start) {
  const values = new Uint8Array(slots);
  for (let i = 0; i < slots; i++) {
    values[i] = (bytes[start + (i >> 3)] >> (7 - (i & 7))) & 1;
  }
  return values;
}

function alarms(scores) {
  const work = scores.slice();
  const peaks = [];
  while (peaks.length < limit) {
    let best = 0;
    for (let i = 1; i < slots; i++) {
      if (work[i] > work[best]) best = i;
    }
    if (!Number.isFinite(work[best])) break;
    peaks.push(best);
    work.fill(-Infinity, Math.max(0, best - 143), best + 144);
  }
  return peaks;
}

export function read(bytes, rule, index) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 6 * streamSize) {
    throw new RangeError("Expected six packed bit streams");
  }
  if (!Number.isInteger(index) || index < 0 || index > 2) throw new RangeError("Invalid station index");
  const { mean, weight } = rule;
  const n = weight.length;
  if (!n || n !== mean.length || n > slots) throw new RangeError("Invalid template width");
  const start = index * 2 * streamSize;
  const bits = unpack(bytes, start);
  const mask = unpack(bytes, start + streamSize);
  const scores = new Float64Array(slots).fill(-Infinity);
  const minWeight = 0.75 * weight.reduce((a, b) => a + b, 0);
  const half = Math.floor(n / 2);

  for (let i = 0; i < slots; i++) {
    // Match NumPy's "same" correlation at slot boundaries, including partial windows.
    const left = i - half;
    const end = Math.min(n, slots - left);
    let valid = 0;
    let den = 0;
    let loss = 0;
    for (let j = Math.max(0, -left); j < end; j++) {
      const k = left + j;
      if (!mask[k]) continue;
      valid++;
      den += weight[j];
      const delta = bits[k] - mean[j];
      loss += weight[j] * delta * delta;
    }
    if (valid < 0.8 * n || den < minWeight || den <= 0) continue;
    const scaled = loss / den * 1e10;
    const lower = Math.floor(scaled);
    // NumPy rounds halfway cases to the even integer before ranking.
    scores[i] = -(scaled - lower === 0.5 ? lower + (lower % 2) : Math.round(scaled)) / 1e10;
  }
  return { peaks: alarms(scores), scores, bits, mask };
}
