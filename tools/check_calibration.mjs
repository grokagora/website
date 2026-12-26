import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const scout = new URL('../public/scout/', import.meta.url);
const html = await readFile(new URL('index.html', scout), 'utf8');
for (const bias of ['all', 'low', 'high']) {
  assert.ok(html.includes('data-bias="' + bias + '"'), 'Missing sensor filter: ' + bias);
}
const {calibrationPairs} = await import('../public/scout/calibration.js');
const studies = JSON.parse(await readFile(new URL('briefs.json', scout)));
const report = studies.find(study => study.id === 'twinwm').report;
const pairs = calibrationPairs(report);

// Reference calibration rows from the published research/trials.csv
assert.deepEqual(pairs.map(p => [p.seed, p.bias, p.reference, ...p.lifts.map(l =>
  [l.divider, l.error, l.contact, l.reached])]), [
  [8920, 'low', '18.0', ['8.8', '4.38', true, true], ['10.3', '5.24', false, true]],
  [8124, 'high', '21.0', ['15.0', '9.26', false, true], ['13.5', '9.02', false, true]],
  [8138, 'high', '21.0', ['17.6', '7.59', false, true], ['16.1', '7.24', false, true]],
  [8662, 'low', '18.0', ['20.2', '7.06', true, true], ['21.7', '12.65', false, true]]
]);

for (const study of studies.filter(study => study.id !== 'twinwm')) {
  assert.deepEqual(calibrationPairs(study.report), []);
}
for (const change of [
  rows => rows.pop(),
  rows => { rows[0].reference_reading_cm = null; },
  rows => { rows[0].reading_cm += 1; },
  rows => { rows[0].candidate.contact_sample = null; },
  rows => { rows[0].baseline.success = 0; },
  rows => { rows[0].baseline.contact_sample = 0; },
  rows => { rows[0].baseline.final_error_cm = 1; }
]) {
  const copy = structuredClone(report);
  change(copy.trials);
  assert.deepEqual(calibrationPairs(copy), []);
}
console.log('Verified four paired sensor readings and eight simulated placements.');
