import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setImmediate } from "node:timers/promises";
import { api } from "../public/participate/bounties.js";

const source = path => readFile(new URL("../public/" + path, import.meta.url), "utf8");
const version = createHash("sha256").update(await source("reserve.js")).digest("hex").slice(0, 8);
for (const path of ["index.html", "participate/index.html", "docs/index.html"]) {
  const page = await source(path);
  assert.ok(page.includes(`/reserve.js?v=${version}`), path);
  assert.ok(page.includes('href="/docs/#token-utility"'), path);
  assert.doesNotMatch(page, /holder rewards/i);
}

const total = {};
const panel = { dataset: {}, querySelector: key => key === "[data-bought]" ? total : null };
globalThis.window = new EventTarget();
globalThis.document = new EventTarget();
document.querySelector = key => key === "[data-reserve]" ? panel : { textContent: "$GRORA" };

let timer;
globalThis.setTimeout = (run, delay) => timer = { run, delay };
globalThis.clearTimeout = () => { timer = undefined; };

const purchase = {
  chain: 4663, symbol: "GRORA", block: 141159530, timestamp: 1797600944, count: 3,
  balance: "4", bought: "7500000", burned: "0", spent: "0.035"
};
let response = purchase;
const requests = [];
globalThis.fetch = async (url, options) => {
  requests.push([url, options.cache]);
  return { ok: !!response, json: async () => response };
};

await import("../public/reserve.js");
await setImmediate();
assert.deepEqual(requests, [[api + "/reserve", "no-store"]]);
assert.equal(total.textContent, "Total bought back · 7.5M tokens");
assert.equal(timer.delay, 300000);

for (response of [null, { ...purchase, block: 141159529 }, { ...purchase, chain: 1 },
                  { ...purchase, block: 141159531, count: 4, bought: "7000000" }]) {
  await timer.run();
  assert.match(total.textContent, /7\.5M tokens as of .*UTC/);
  assert.equal(timer.delay, 60000);
}

document.hidden = true;
document.dispatchEvent(new Event("visibilitychange"));
assert.equal(timer, undefined);
assert.equal(requests.length, 5);
response = { ...purchase, block: 141159532, count: 4, bought: "8125000" };
document.hidden = false;
document.dispatchEvent(new Event("visibilitychange"));
window.dispatchEvent(new Event("online"));
await setImmediate();
assert.equal(requests.length, 6);
assert.equal(total.textContent, "Total bought back · 8.13M tokens");
assert.equal(timer.delay, 300000);
console.log("Verified cumulative buybacks, retries, rollback protection and tab visibility.");
