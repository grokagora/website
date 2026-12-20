import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseGrip, compare } from '../public/results/grip.js';

const csv = await readFile(new URL('../public/results/grip.csv', import.meta.url), 'utf8');
const rows = parseGrip(csv);
const fields = ['mass_kg', 'grip_mu', 'force_n', 'command_limit'];
const [header, ...lines] = csv.trim().split(/\r?\n/);
const keys = header.split(',');
assert.equal(lines.length, 54);

const groups = {};
for (const line of lines) {
  const values = line.split(',');
  const setting = Object.fromEntries(fields.map(k => [k, values[keys.indexOf(k)]]));
  const result = compare(rows, setting);
  assert.equal(result.settings, 1);
  assert.equal(result.pairs, 96);
  for (const key of ['both_clean', 'forward_only', 'vertical_only', 'both_failed', 'vertical_contacts', 'forward_contacts']) {
    assert.equal(result[key], Number(values[keys.indexOf(key)]), key);
  }
  assert.equal(result.vertical, result.both_clean + result.vertical_only);
  assert.equal(result.forward, result.both_clean + result.forward_only);
  const changes = [Math.sign(result.forward - result.vertical), Math.sign(result.forward_contacts - result.vertical_contacts)];
  groups[changes] = (groups[changes] || 0) + 1;
}
assert.deepEqual(groups, {'1,-1': 17, '-1,1': 2, '0,0': 24, '0,1': 11});
assert.deepEqual(compare(rows, {}), {
  settings: 54, pairs: 5184, both_clean: 1834, forward_only: 226, vertical_only: 29, both_failed: 3095,
  vertical: 1863, forward: 2060, vertical_contacts: 2356, forward_contacts: 2590
});
assert.deepEqual(compare(rows, {mass_kg: '1', grip_mu: '0.25', force_n: '0', command_limit: '0.85'}), {
  settings: 1, pairs: 96, both_clean: 33, forward_only: 6, vertical_only: 6, both_failed: 51,
  vertical: 39, forward: 39, vertical_contacts: 57, forward_contacts: 57
});
const uncapped = compare(rows, {force_n: '0', grip_mu: ''});
assert.equal(uncapped.settings, 18);
assert.equal(uncapped.forward, 1250);
assert.equal(uncapped.vertical, 1172);
assert.throws(() => parseGrip([header, ...lines.slice(1)].join('\n')));
assert.throws(() => parseGrip(csv.replace(lines[0], lines[1])));
assert.throws(() => parseGrip(csv.replace(',33,6,6,51,', ',33,6,6,52,')));
assert.throws(() => parseGrip(csv.replace(',33,6,6,51,', ',33,,6,51,')));
console.log('Verified all 54 grip settings, the split tie, uncapped subset and 5,184 pairs.');
