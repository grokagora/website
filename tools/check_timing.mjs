import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const results = new URL('../public/results/', import.meta.url);
const html = await readFile(new URL('index.html', results), 'utf8');
const section = html.split('id="early-grip"')[1].split('</section>')[0];
for (const id of ['timing-motion', 'timing-reading', 'timing-reset', 'timing-status', 'timing-outcomes', 'timing-models']) {
  assert.ok(section.includes('id="' + id + '"'), 'Missing ' + id);
}

// https://github.com/grokagora/.github/blob/09ad36b16e7d4622d5d54e6ffc81cae4279f8520/research/robotics/four-seconds/timing.csv
const csv = await readFile(new URL('timing.csv', results), 'utf8');
assert.equal(createHash('sha256').update(csv).digest('hex'),
  'dcc2722774e5e91b8b5ca1cf9daeadaa87dcd36ba3804f31210624f9322d4930');
const {parseTiming, compareTiming} = await import('../public/results/timing.js');
const rows = parseTiming(csv);
const [header, ...lines] = csv.trim().split(/\r?\n/);
const cells = lines.map(line => line.split(','));
assert.equal(rows.length, 16);

for (const motion of ['', 'vertical', 'advance']) {
  for (const under_mm of ['', '0', '5']) {
    const group = cells.filter(r => (!motion || motion === r[3]) && (!under_mm || under_mm === r[2]));
    const comparison = compareTiming(rows, {motion, under_mm});
    const sum = column => group.reduce((n, r) => n + Number(r[column]), 0);
    assert.deepEqual(comparison.cases, sum(4));
    assert.deepEqual(comparison.outcomes, {
      target: [sum(5), sum(8)],
      contact: [sum(6), 0],
      both: [sum(5) - sum(7), 0],
      clean: [sum(7), sum(8)]
    });
    for (const [key, counts] of Object.entries(comparison.models)) {
      const match = group.filter(r => r[0] + '/' + r[1] === key);
      assert.equal(match.length, group.length / 4);
      assert.deepEqual(counts, [7, 8].map(i => match.reduce((n, r) => n + Number(r[i]), 0)));
    }
    assert.equal(Object.keys(comparison.models).length, 4);
  }
}

const all = compareTiming(rows, {});
for (const [key, [before, after]] of Object.entries(all.outcomes)) {
  const row = section.split('data-outcome="' + key + '"')[1].split('</tr>')[0];
  assert.ok(row.includes('<td>' + before + '</td><td>' + after + '</td>'), key);
}
for (const [key, counts] of Object.entries(all.models)) {
  const row = section.split('data-model="' + key + '"')[1].split('</tr>')[0];
  assert.deepEqual([...row.matchAll(/<td[^>]*>(\d+)<\/td>/g)].map(m => Number(m[1])), counts);
}
assert.deepEqual(compareTiming(rows, {motion: 'advance', under_mm: '0'}).outcomes,
  {target: [190, 192], contact: [116, 0], both: [114, 0], clean: [76, 192]});
assert.deepEqual(compareTiming(rows, {motion: 'advance', under_mm: '5'}).outcomes,
  {target: [143, 192], contact: [192, 0], both: [143, 0], clean: [0, 192]});

assert.throws(() => parseTiming(csv.replace('baseline_contact', 'other')));
assert.throws(() => parseTiming(csv.replace(lines[0], lines[1])));
assert.throws(() => parseTiming([header, ...lines.slice(1)].join('\n')));
for (const [index, value] of [[0, 'other'], [1, '3'], [2, '9'], [3, 'diagonal'], [4, '0'],
  [5, ''], [5, '49'], [6, '-1'], [6, '0'], [7, '23.5'], [7, '24'], [8, '47'], [9, 'NaN']]) {
  const row = [...cells[0]];
  row[index] = value;
  assert.throws(() => parseTiming(csv.replace(lines[0], row.join(','))), index + ' = ' + value);
}
console.log('Verified all nine timing selections, four model and step pairs, and the static tables.');
