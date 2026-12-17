import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { decode, label, match, select } from "../public/research/apollo/pairs/match.js";

const dir = new URL("../public/research/apollo/pairs/", import.meta.url);
const bytes = await readFile(new URL("clips.bin", dir));
const key = JSON.parse(await readFile(new URL("answers.json", dir), "utf8"));
const clips = decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
assert.throws(() => decode(new ArrayBuffer(17)), RangeError);
assert.equal(key.targets.length, 5);
for (const [i, site] of ["14", "16"].entries()) {
  assert.equal(clips[i].length, 524);
  assert.equal(key[site].length, 524);
  assert.equal(new Set(key[site]).size, 524);
  assert.deepEqual([0, 1, 2].map(g => clips[i].filter(c => c.group <= g).length), [68, 256, 524]);
}

// SHA-256 of the 25 energy rows per case from distractors.csv, shortlist.csv and all-pairs.csv.
const cases = [
  [0, false, "76aab61a84b465e835bf4efbe50a3afb6d0c582a0c0afda1317a0b705f42bb4f"],
  [1, false, "3eae9b9ff5a97c66221f41aa0cf05799cc3784ea1b9bc673c193686d965747fb"],
  [1, true, "fc4faed5850a270163975be84a9e25d58982f47110583a1c2363e4008a2d3f10"],
  [2, true, "c619a02787d76338050b89893617a967e9ab1857f014ede6bffd5b0b3e5def73"],
  [2, false, "6c496c5434b5a814c7acd6d47c41aab47daab5da188dce1cc1d18e6829ac3981"],
];

for (const [group, screen, expected] of cases) {
  const selected = select(clips, group, screen);
  if (screen) assert.deepEqual(selected.map(site => site.length), [10, 10]);
  const rows = [];
  for (let lag = -60; lag <= 60; lag += 5) {
    const result = match(selected, lag);
    const pairs = label(result, key);
    assert.equal(result.lag, lag);
    assert.equal(pairs.length, 5);
    assert.equal(new Set(pairs.map(p => p.left)).size, 5);
    assert.equal(new Set(pairs.map(p => p.right)).size, 5);
    const hits = pairs.filter(p => p.hit).length;
    pairs.sort((a, b) => a.left < b.left ? -1 : a.left > b.left ? 1 : 0);
    const ids = pairs.map(p => p.left + "/" + p.right).join(" ");
    rows.push([lag, result.mean.toFixed(8), result.eligible, hits, ids].join(","));
  }
  const digest = createHash("sha256").update(rows.join("\n")).digest("hex");
  assert.equal(digest, expected, `Apollo group ${group}, screened=${screen}`);
}
console.log("Verified five Apollo searches at all 25 delays, including scores, counts and pair identities.");

const background = clips.map((site, i) => site.filter(c => !key.targets.includes(key[i ? "16" : "14"][c.id])));
assert.deepEqual(background.map(site => site.length), [519, 519]);
const screened = select(background, 2, true);
const empty = Array.from({length: 25}, (_, i) => match(screened, 5*i - 60))
  .reduce((a, b) => a.mean >= b.mean ? a : b);
assert.equal(empty.lag, -10);
assert.equal(empty.mean.toFixed(8), "0.54765820");
assert.equal(label(empty, key).filter(p => p.hit).length, 0);
