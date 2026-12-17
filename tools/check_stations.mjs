import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { scan } from "../public/research/apollo/shadow/stations.js";

const bytes = await readFile(new URL("../public/research/apollo/shadow/bands.bin", import.meta.url));
const [two, three] = scan(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
assert.equal(two.centers, 64909);
assert.equal(three.centers, 57087);
assert.equal(two.ranked.length, 1369);
assert.equal(three.ranked.length, 1230);
assert.throws(() => scan(new ArrayBuffer(16)), RangeError);

function digest(result) {
  const lines = result.days.map(row => row ? row.slot + " " + row.score.toFixed(8) : "-");
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}

// Daily slots and scores from two_sites.csv and agreement.csv in the research repository.
assert.equal(digest(two), "f223069bec6903f762f3936ff1e29b5f0fa25f1cae9e3baa6c889e7c7511dc11");
assert.equal(digest(three), "006ff7b28d64ae3fe90071536a5a7349af0ba5a69e5f500bcb0c97578ef65617");
assert.equal(two.ranked.filter(row => row.score >= 0.18).length, 6);
assert.equal(three.ranked.filter(row => row.score >= 0.18).length, 4);
console.log("Verified both 1,369-day searches, including missing days.");
