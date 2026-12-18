import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { decode, fit, distance, sensitivity } from "../public/research/apollo/locate/fit.js";

const dir = new URL("../public/research/apollo/locate/", import.meta.url);
const json = async name => JSON.parse(await readFile(new URL(name, dir), "utf8"));
const packet = await readFile(new URL("times.bin", dir));
assert.equal(packet.length, 12);
const sky = await json("sky.json");
const actual = await json("sites.json");
const signals = await json("signals.json");

// Reference rows from the independent experiment's optical-fit.csv.
const reference = [
  ["12", 60, "", -0.9444, -24.6446, 72.73],
  ["12", 0, "", -1.4096, -22.5918, 54.7],
  ["12", 60, "1971-08-06", -1.0115, -24.6353, 70.84],
  ["12", 60, "1974-06-04", 1.0415, -24.9126, 130.87],
  ["12", 60, "1974-11-29", 0.2315, -24.4724, 103.29],
  ["12", 60, "1975-05-25", -2.7838, -24.4303, 31.21],
  ["12", 60, "1975-11-18", -2.2473, -24.8494, 48.96],
  ["15", 60, "", 23.6139, 3.4762, 76.54],
  ["15", 0, "", 23.427, 5.5487, 97.62],
  ["15", 60, "1971-08-06", 23.5213, 3.479, 79.34],
  ["15", 60, "1974-06-04", 24.8945, 3.3379, 38.43],
  ["15", 60, "1974-11-29", 20.8536, 3.0778, 160.86],
  ["15", 60, "1975-05-25", 22.5066, 3.6153, 110.0],
  ["15", 60, "1975-11-18", 26.83, 3.9526, 22.85],
];
for (const [site, shift, omit, lat, lon, km] of reference) {
  const offset = site === "12" ? 0 : 6;
  const rows = decode(sky, packet.subarray(offset, offset+6));
  assert.deepEqual(rows.filter(e => e.time === null).map(e => e.date), ["1972-01-30"]);
  for (const {date, time} of rows) {
    assert.equal(signals[site][date].length, 720);
    assert.ok(time === null || (time >= 0 && time < 86400));
  }
  const pos = fit(rows, shift, omit);
  assert.ok(distance(pos, [lat,lon]) < .05, "Mismatch against full geometry");
  assert.ok(Math.abs(distance(pos, actual[site]) - km) < .05, "Site distance changed");
}
const readings = {"12": decode(sky, packet.subarray(0,6)), "15": decode(sky, packet.subarray(6))};
const omissions = ["", "1971-08-06", "1974-06-04", "1974-11-29", "1975-05-25", "1975-11-18"];
for (const shift of [60, 0]) {
  const fits = sensitivity(readings, shift);
  assert.deepEqual([...fits.keys()], omissions);
  for (const [site, expected] of [
    ["12", shift ? [73,71,131,103,31,49] : [55,53,106,84,31,25]],
    ["15", shift ? [77,79,38,161,110,23] : [98,91,71,179,128,71]],
  ]) {
    const errors = [...fits.values()].map(row => Math.round(distance(row[site], actual[site])));
    assert.deepEqual(errors, expected, "Unexpected comparison for Apollo "+site+" with shift "+shift);
  }
}
assert.throws(() => decode(sky, packet), RangeError);
assert.throws(() => fit([], 60));
console.log("Verified the 12 timing bytes and all 14 optical solutions within 50 metres.");
console.log("Verified all 24 displayed distances across both correction settings.");
