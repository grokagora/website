import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseRecovery, compareRecovery } from '../public/results/recovery.js';

const bytes = await readFile(new URL('../public/results/recovery.csv', import.meta.url));
// https://github.com/grokagora/.github/blob/46ae4c3d444f008715b1ed03b588af2b47778f14/research/robotics/four-seconds/recovery.csv
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  '5da51565c7a09772ec7fde0b765349a657c854b4ff6130efd444db9749c06bb3');
const csv = bytes.toString('utf8');
const rows = parseRecovery(csv);
const [header, ...lines] = csv.trim().split(/\r?\n/);
const cells = lines.map(line => line.split(','));
const methods = ['earlier', 'route', 'two', 'full', 'ease'];
assert.equal(rows.length, 40);

let selections = 0;
for (const cone of ['', 'elliptic', 'pyramidal']) {
  for (const mu of ['', '0.5', '1']) {
    for (const step_ms of ['', '1', '2']) {
      const filters = {cone, mu, step_ms};
      const result = compareRecovery(rows, filters);
      const subset = cells.filter(([c, m, s]) => (!cone || c === cone) && (!mu || m === mu) && (!step_ms || s === step_ms));
      assert.deepEqual(Object.keys(result).sort(), [...methods].sort());
      for (const method of methods) {
        const sample = subset.filter(row => row[3] === method);
        const label = [cone, mu, step_ms, method].join('/');
        const actual = result[method];
        const sum = column => sample.reduce((total, row) => total + Number(row[column]), 0);
        assert.equal(actual.cases, sum(4), label);
        assert.equal(actual.clean, sum(5), label);
        assert.equal(actual.controlled, sum(6), label);
        assert.equal(actual.min_clearance_mm, Math.min(...sample.map(row => Number(row[7]))), label);
        assert.ok(Math.abs(actual.mean_path_mm - sum(8) / sample.length) < 1e-9, label);
      }
      selections++;
    }
  }
}
assert.equal(selections, 27);

const all = compareRecovery(rows, {});
const html = await readFile(new URL('../public/results/index.html', import.meta.url), 'utf8');
for (const method of methods) {
  const {clean, controlled} = all[method];
  const row = html.split('data-method="' + method + '"')[1].split('</tr>')[0];
  assert.ok(row.includes('<td>' + clean.toLocaleString('en-US') + '</td><td>' + controlled.toLocaleString('en-US') + '</td>'), method);
}
const weak = compareRecovery(rows, {cone: 'pyramidal', mu: '0.5'});
assert.deepEqual(methods.map(m => all[m].controlled), [1104, 1529, 1536, 1506, 1536]);
assert.deepEqual(methods.map(m => weak[m].controlled), [0, 377, 384, 354, 384]);
assert.equal(weak.full.clean, 384);
assert.equal(weak.two.min_clearance_mm, 0.1493);
assert.equal(weak.ease.min_clearance_mm, 11.3163);
assert.equal((weak.ease.mean_path_mm - weak.two.mean_path_mm).toFixed(2), '14.21');
assert.equal((all.ease.mean_path_mm - all.two.mean_path_mm).toFixed(2), '3.55');

assert.throws(() => parseRecovery(csv.replace('controlled', 'other')));
assert.throws(() => parseRecovery([header, ...lines.slice(1)].join('\n')));
assert.throws(() => parseRecovery(csv.replace(lines[0], lines[1])));
assert.throws(() => parseRecovery(csv.replace(lines[0], lines[0] + ',0')));
for (const [field, value] of [
  ['cone', 'other'], ['mu', '0.75'], ['step_ms', '3'], ['method', 'other'],
  ['cases', '193'], ['clean', '193'], ['clean', '191'], ['controlled', '-1'],
  ['controlled', '1.5'], ['controlled', ''], ['min_clearance_mm', ''],
  ['min_clearance_mm', 'NaN'], ['mean_path_mm', 'Infinity'], ['mean_path_mm', '0']
]) {
  const row = [...cells[0]];
  row[header.split(',').indexOf(field)] = value;
  assert.throws(() => parseRecovery(csv.replace(lines[0], row.join(','))), field);
}
console.log('Verified all 27 recovery selections, five methods and 1,536 matched cases per method.');
