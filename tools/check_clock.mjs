import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { runInNewContext } from "node:vm";

const data = process.argv[2] ?? ".";
const worker = await readFile(new URL("../public/research/clock/search.js", import.meta.url), "utf8");
const ranks = await readFile(join(data, "ranks.bin"));
const inputs = (await readFile(join(data, "patterns.txt"), "utf8")).trim().split(/\r?\n/);
const replay = (await readFile(join(data, "replay.csv"), "utf8")).trim().split(/\r?\n/);
const expected = replay.filter(line => line.startsWith("-1,")).map(line => line.split(",").map(Number));
assert.equal(inputs.length, 81);
assert.equal(expected.length, inputs.length);

let requests = 0;
const replies = [];
const self = { postMessage: value => replies.push(value) };
const sources = [ranks.subarray(1), Buffer.alloc(ranks.length), ranks];
async function fetch(url) {
  assert.equal(url, "./ranks.bin");
  const source = sources[requests++];
  assert.ok(source, "Unexpected repeated fetch");
  return { ok: true, arrayBuffer: async () => Uint8Array.from(source).buffer };
}
runInNewContext(worker, { self, fetch, crypto: webcrypto, Math });

async function ask(pattern) {
  await self.onmessage({ data: { pattern } });
  assert.equal(replies.length, 1);
  return replies.shift();
}

for (const invalid of ["", "0".repeat(708), "x" + "1".repeat(707), null, 1]) {
  const result = await ask(invalid);
  assert.deepEqual(Object.keys(result), ["error"]);
}
assert.equal(requests, 0);
assert.match((await ask(inputs[0])).error, /size/);
assert.match((await ask(inputs[0])).error, /integrity/);

const digest = createHash("sha256");
const duration = [];
for (const [i, pattern] of inputs.entries()) {
  const start = performance.now();
  const result = await ask(pattern);
  duration.push(performance.now() - start);
  assert.deepEqual(Object.keys(result).sort(), ["line", "recording", "score", "shift", "ties"]);
  const { recording, shift, score, ties, line } = result;
  assert.equal(expected[i][1], i);
  assert.equal(recording, expected[i][3], "Wrong recording for query " + i);
  assert.equal(shift, expected[i][4], "Wrong offset for query " + i);
  assert.ok(Number.isInteger(ties) && ties >= 1);
  assert.ok(Array.isArray(line) && line.length === 708);

  let hit = 0, control = 0, n = 0, free = 0;
  for (let j = 0; j < line.length; j++) {
    const index = recording * 708 + (j + shift) % 708;
    assert.equal(line[j], ranks.readUInt16LE(2 * index));
    if (pattern[j] === "1") {
      hit += line[j];
      n++;
    } else if (pattern[(j + 707) % 708] === "0" && pattern[(j + 1) % 708] === "0") {
      control += line[j];
      free++;
    }
  }
  assert.equal(n, expected[i][2]);
  assert.equal(score, hit * free - control * n);
  digest.update([i, recording, shift, score, ties].join(",") + "\n");
}
// Digest of all five integer fields computed independently by the Python FFT reference.
assert.equal(digest.digest("hex"), "a75202023cab30bc432154c4640a2256e1465a37e988030b03d99ff2b6348a0a");
const all = await ask("1".repeat(708));
assert.deepEqual([all.recording, all.shift, all.score, all.ties], [0, 0, 0, 1113 * 708]);
assert.equal(requests, 3);
duration.sort((a, b) => a - b);
console.log("Verified all 81 searches, returned ranks, tie counts, input checks and matrix caching.");
console.log("Node median", duration[40].toFixed(1), "ms, maximum", duration.at(-1).toFixed(1), "ms");
