import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { read } from "../public/research/apollo/dawn/reader.js";

const dir = new URL("../public/research/apollo/dawn/", import.meta.url);
const bytes = await readFile(new URL("dawn.bin", dir));
const { stations } = JSON.parse(await readFile(new URL("data.json", dir), "utf8"));
assert.equal(stations.length, 3);

for (const [i, station] of stations.entries()) {
  const { peaks, scores, bits, mask } = read(bytes, station.rule, i);
  assert.ok(scores instanceof Float64Array && scores.length === 39504);
  assert.ok(bits instanceof Uint8Array && bits.length === scores.length);
  assert.ok(mask instanceof Uint8Array && mask.length === scores.length);
  assert.equal(peaks.length, 28);
  assert.deepEqual(peaks, station.peaks);
  for (const [rank, peak] of peaks.entries()) {
    assert.ok(Number.isFinite(scores[peak]));
    for (const prev of peaks.slice(0, rank)) {
      assert.ok(Math.abs(peak - prev) >= 144);
      assert.ok(scores[prev] > scores[peak] || (scores[prev] === scores[peak] && prev < peak));
    }
  }
}

const blank = new Uint8Array(bytes.length);
const rule = { mean: Array(48).fill(0), weight: Array(48).fill(1) };
assert.deepEqual(read(blank, rule, 0).peaks, []);
blank.fill(255, 4938, 9876);
const tied = read(blank, rule, 0);
assert.equal(tied.scores[14], -Infinity);
assert.deepEqual(tied.peaks, Array.from({ length: 28 }, (_, i) => 15 + i * 144));
blank[2 * 4938] = 0x81;
blank[3 * 4938] = 0xa0;
const probe = read(blank, rule, 1);
assert.deepEqual([...probe.bits.slice(0, 8)], [1, 0, 0, 0, 0, 0, 0, 1]);
assert.deepEqual([...probe.mask.slice(0, 8)], [1, 0, 1, 0, 0, 0, 0, 0]);
console.log("Verified all 84 alarms, packing, missing data and tie order.");
