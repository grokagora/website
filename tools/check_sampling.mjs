import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleContacts } from '../public/scout/sampling.js';

const studies = JSON.parse(await readFile(new URL('../public/scout/briefs.json', import.meta.url)));
const steps = Array.from({length: 20}, (_, i) => i + 1);
const samples = steps.map(step => sampleContacts(step));

// Positions within a command that overlap the published scout-contact.csv ranges.
// Rows alternate baseline and candidate, with four trials in their original order.
for (const step of steps) {
  assert.deepEqual(samples[step - 1], [
    [true, false, false, true],
    [false, false, false, false],
    [false, false, false, true],
    [false, false, false, false],
    [false, false, false, false],
    [false, [7, 8, 9].includes(step), [1, 5, 6, 7, 8, 12, 13, 16, 17, 20].includes(step), false],
    [false, false, false, false],
    [false, [8, 9].includes(step), step <= 8, step <= 17 || step === 20]
  ], 'Sample position ' + step);
}

const ids = ['twinwm', 'robotskills', 'egoexowm', 'live-imitation'];
const rows = ids.flatMap(id => {
  const {report} = studies.find(study => study.id === id);
  assert.equal(report.contact_hz, 500);
  return ['baseline', 'candidate'].map(method => report.trials.map(pair => pair[method]));
});

// The original 40 ms flags in trials.csv include only the final step of each command.
assert.deepEqual(rows.flatMap((row, i) => row.filter((_, j) => samples[19][i][j]).map(t => t.seed)),
  [8920, 8662, 8029, 8328, 8900]);
const union = rows.map((row, i) => row.map((_, j) => samples.some(sample => sample[i][j])));
assert.deepEqual(union, rows.map(row => row.map(t => t.contact_sample === 1)));
assert.deepEqual(union, rows.map(row => row.map(t => !t.clean)));
console.log('Verified 20 sample positions across 32 lifts against the 25 Hz and 500 Hz reports.');
