import { $, copy, load } from '../shared.js?v=51c1ea73';

const storageKey = 'grokagora.replication.1';
const tasks = [...document.querySelectorAll('[data-task]')];
const completed = new Set();
const picker = $('#files');
const slider = $('#height');
let board, challenge, reference, recordHash, parentSkill;

for (const button of document.querySelectorAll('[data-copy]')) {
  button.onclick = () => copy(document.getElementById(button.dataset.copy).textContent, 'Commands copied.');
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function drawProfile(wall, sample) {
  const scale = 5.6;
  const y = 197 - scale * wall / 10;
  for (const id of ['#barrier', '#engrave']) {
    $(id).setAttribute('y', y);
    $(id).setAttribute('height', 197 - y);
  }
  $('#capital').setAttribute('transform', 'translate(0 ' + y + ')');
  $('#barrier-side').setAttribute('d', 'M206 ' + y + 'l-6 -5V192l6 5Z');
  for (const [level, row] of [['fixed', sample.frozen], ['adaptive', sample.adaptive]]) {
    const top = 197 - scale * row.carry_cm;
    $('#' + level + '-level').setAttribute('transform', 'translate(0 ' + top + ')');
  }
  $('#adaptive-value').textContent = sample.adaptive.carry_cm.toFixed(2);
}

function revealTrial(input) {
  // Leave the selected mark in view even if the screen is shorter than the results.
  const room = input.getBoundingClientRect().top - 8;
  const overflow = $('#trial-detail').getBoundingClientRect().bottom + 8 - innerHeight;
  if (room > 0 && overflow > 0) window.scrollBy(0, Math.min(room, overflow));
}

function trialMark(row, method, selected) {
  const trial = row[method];
  const lift = method === 'adaptive' ? 'Adjusted' : 'Fixed';
  const name = `Seed ${row.seed} · ${lift} ${trial.carry_cm} cm`;
  const error = trial.final_error_cm.toFixed(3) + ' cm final error';
  const target = !trial.success ? 'Target missed' : trial.contact_sample ? 'Target reached' : 'Clean placement';
  const contact = trial.contact_sample ? 'Divider contact detected' : 'No contact detected';
  const result = target + '. ' + contact + '.';

  const mark = element('label', '');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'trial';
  // WebKit can skip radio groups during Tab navigation without an explicit tab stop.
  input.tabIndex = 0;
  input.value = method + '-' + row.seed;
  input.checked = input.value === selected;
  mark.title = name + ' · ' + error + '. ' + result;
  input.setAttribute('aria-label', mark.title);
  const inspect = () => {
    $('#trial-detail').replaceChildren(element('span', name), element('strong', error), element('span', result));
  };
  input.onchange = inspect;
  input.onclick = () => requestAnimationFrame(() => revealTrial(input));
  input.onfocus = () => {
    if (input.matches(':focus-visible')) revealTrial(input);
  };
  if (input.checked) inspect();
  const symbol = !trial.success ? element('span', '×', 'miss') :
    trial.contact_sample ? element('span', '!', 'contact') : element('span', '✓');
  mark.append(input, symbol);
  return mark;
}

function renderHeight() {
  const wall = challenge.walls_mm[Number(slider.value)];
  const rows = challenge.trials.filter(row => row.wall_mm === wall);
  const height = wall / 10 + ' cm';
  $('#wall').textContent = height;
  slider.setAttribute('aria-valuetext', height);
  drawProfile(wall, rows[0]);
  const results = challenge.by_height[wall];
  const names = { frozen: 'Fixed 22.75 cm', adaptive: 'Height + 3.25 cm', control: 'Fixed 27 cm' };
  const output = $('#runs');
  const selected = output.querySelector(':checked')?.value ?? 'frozen-' + rows[0].seed;
  output.replaceChildren();
  for (const [id, label] of Object.entries(names)) {
    const data = results[id];
    const item = element('div', '', 'run');
    const heading = element('div', label, 'command');
    heading.append(element('span', data.clean + ' / ' + data.cases + ' clean'));
    const marks = element('div', '', 'marks');
    for (const row of rows) marks.append(trialMark(row, id, selected));
    item.append(heading, marks, element('small', data.contacts + ' with contact · ' + data.misses + ' missed'));
    output.append(item);
  }
  const finding = results.frozen.misses ? 'The 22.75 cm lift struck the divider and missed the target in all 12 trials.' :
    results.frozen.contacts ? 'The 22.75 cm lift reached the target in all 12 trials but struck the divider each time.' :
    'All three strategies made clean placements in all 12 trials.';
  $('#outcome').textContent = 'The adjusted lift is ' + rows[0].adaptive.carry_cm.toFixed(2) + ' cm. ' + finding;
}

function renderRegistry(skills) {
  for (const skill of skills) {
    const box = document.createElement('div');
    const title = 'V' + skill.version + ' · ' + skill.contributor + (skill.parent ? ' · Based on V' + skill.parent : ' · Original');
    const run = skill.evaluation;
    box.append(element('p', title, 'label'), element('h3', skill.carry_cm + ' cm lift'),
      element('p', skill.selection), element('p', run.error_cm + ' cm error · ' + run.travel_cm +
        ' cm travel · ' + (run.contact ? 'Divider contact' : 'No contact detected'), 'hint'));
    $('#registry').append(box);
  }
}

function renderScore() {
  let total = 0;
  for (const task of tasks) {
    const done = completed.has(task.dataset.task);
    task.classList.toggle('done', done);
    if (done) total += Number(task.querySelector('span').textContent);
  }
  $('#score').textContent = total + ' of 8 points';
}

function storageUnavailable() {
  $('#storage').textContent = 'Your browser cannot save progress after you leave this page. Points have no monetary value and do not qualify you for tokens.';
}

function save() {
  renderScore();
  try {
    if (completed.size) localStorage.setItem(storageKey, JSON.stringify([...completed]));
    else localStorage.removeItem(storageKey);
  } catch {
    storageUnavailable();
  }
}

function message(text, invalid = false) {
  $('#status').append(element('p', text, invalid ? 'invalid' : ''));
}

function clearReport() {
  $('#status').replaceChildren();
  $('#export').hidden = true;
  $('#export').onclick = null;
  $('#summary').hidden = true;
  $('#summary').onclick = null;
}

$('#reset').onclick = () => {
  completed.clear();
  clearReport();
  save();
  message('Progress cleared.');
};

async function sha256(data) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
}

function equal(data, expected) {
  if (data === expected) return true;
  if (!data || !expected || typeof expected !== 'object' || typeof data !== 'object') return false;
  if (Array.isArray(data) !== Array.isArray(expected)) return false;
  const keys = Object.keys(expected);
  return Object.keys(data).length === keys.length && keys.every(key => equal(data[key], expected[key]));
}

const clean = row => row.success === 1 && row.contact_sample === 0;
function validRun(row, seed, height) {
  return row?.seed === seed && row.carry_cm === height &&
    Number.isFinite(row.path_cm) && row.path_cm > 0 && Number.isFinite(row.lift_peak_cm) &&
    Number.isFinite(row.final_error_cm) && row.final_error_cm >= 0 &&
    [0, 1].includes(row.contact_sample) && [0, 1].includes(row.success) &&
    (row.final_error_cm === 5 || row.success === Number(row.final_error_cm < 5));
}

function comparison(rows) {
  const seeds = new Set();
  const height = rows[0]?.candidate?.carry_cm;
  const candidate = height !== undefined;
  if (candidate && (!Number.isFinite(height) || height < 8 || height > 34)) return null;
  for (const pair of rows) {
    const seed = pair?.seed;
    if (!Number.isInteger(seed) || seed < 100 || seed > 9999 || seed === 107 || seeds.has(seed)) return null;
    if (!validRun(pair.baseline, seed, reference.baseline.carry_cm) ||
        !validRun(pair.adapted, seed, reference.adapted.carry_cm) ||
        (candidate ? !validRun(pair.candidate, seed, height) : 'candidate' in pair)) return null;
    seeds.add(seed);
  }
  if (!candidate) return { text: rows.length + ' additional placements. The report includes no alternative lift.' };
  const paired = rows.filter(r => clean(r.candidate) && clean(r.adapted));
  const count = key => rows.filter(r => clean(r[key])).length + '/' + rows.length;
  const delta = paired.reduce((sum, r) => sum + r.candidate.path_cm - r.adapted.path_cm, 0) / paired.length;
  const paths = paired.length ? ' The average difference in gripper travel across ' + paired.length + ' placements both lifts completed cleanly was ' +
    delta.toFixed(2) + ' cm (proposed lift minus rehearsed lift).' : ' No placement was clean for both lifts.';
  const novel = rows.filter(r => (r.seed < 108 || r.seed > 115) && !challenge.seeds.includes(r.seed)).length;
  const losses = rows.filter(r => clean(r.adapted) && !clean(r.candidate));
  const review = losses.length ? 'Recheck seed ' + losses[0].seed + '. Only the rehearsed lift placed the cube cleanly.' :
    paired.length && delta < 0 ? 'Test the same lift with a taller divider to see whether it still reduces travel.' :
    'Test a lower lift on new placements and check whether both lifts clear the divider.';
  return {
    text: 'With a 19.5 cm divider, the proposed ' + height + ' cm lift made ' + count('candidate') +
      ' clean placements in simulation. The rehearsed lift made ' + count('adapted') + '.' + paths,
    review,
    credit: novel >= 8 && height !== reference.adapted.carry_cm && height !== reference.baseline.carry_cm,
    command: 'python replay.py --seeds ' + [...seeds].join(' ') + ' --carry-cm ' + height + ' --output comparison.json',
  };
}

function saveSkill(row, hash, summary) {
  const skill = {
    ...parentSkill, version: parentSkill.version + 1, parent: parentSkill.version,
    status: 'local-candidate', contributor: 'Local contributor', carry_cm: row.carry_cm,
    selection: 'The contributor chose a fixed lift height. The evaluation covers the first additional placement.',
    evaluation: {
      seed: row.seed, error_cm: row.final_error_cm, travel_cm: row.path_cm,
      placed: Boolean(row.success), contact: Boolean(row.contact_sample),
    },
    limits: [summary, 'The contributor supplied these results. They have not undergone independent review, hardware validation or testing at other divider heights.'],
    evidence: { file: 'comparison.json', sha256: hash, pointer: '/comparisons/0/candidate' },
    reuse: 'Local experiment. The contributor has not specified a reuse license.',
  };
  const link = document.createElement('a');
  const data = new Blob([JSON.stringify(skill, null, 2) + '\n'], { type: 'application/json' });
  link.href = URL.createObjectURL(data);
  link.download = skill.id + '-draft-' + hash.slice(0, 8) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

async function check(file) {
  if (file.size > 2000000) return message('Choose a file of 2 MB or less.', true);
  const raw = await file.arrayBuffer();
  const hash = await sha256(raw);
  for (const [name, suite] of Object.entries(board.suites)) {
    if (hash !== suite.sha256) continue;
    completed.add(name);
    return message(suite.file + ' matches the published SHA-256 digest.');
  }
  if (file.name.toLowerCase().endsWith('.csv')) return message('This CSV differs from all three published files. Check whether the line endings have changed.', true);
  let report;
  try {
    report = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return message('Choose a published CSV or a valid JSON report.', true);
  }
  if (report?.schema === challenge.schema) {
    if (!equal(report, challenge)) return message('This height report differs from the reference. Review the trials before sharing.', true);
    completed.add('heights');
    return message('All 216 trials and height summaries match the reference.');
  }
  if (report?.schema !== 'grokagora-replay-v1' || report.verified !== true ||
      report.record_sha256 !== recordHash || report.seed !== reference.request.seed ||
      report.wall_mm !== reference.request.wallMm || !Array.isArray(report.comparisons) ||
      !['baseline', 'adapted', 'winner', 'trials'].every(key => equal(report[key], reference[key]))) {
    return message('The replay differs from the reference. Compare the input hash, selected lift and ten measurements with rehearsal.json.', true);
  }
  const extra = comparison(report.comparisons);
  if (!extra) return message('The additional trials failed validation. Check the seeds, lift heights and measurements.', true);
  completed.add('reference');
  message('The ten recorded trials, selected lift and input hash match.');
  if (!report.comparisons.length) return;
  if (extra.credit) {
    completed.add('candidate');
    $('#export').hidden = false;
    $('#export').onclick = () => saveSkill(report.comparisons[0].candidate, hash, extra.text);
  }
  message(extra.text + ' Additional results are self-reported. The browser checks only their format and consistency.' + (extra.credit ? '' : ' To export a draft, test a new lift height on eight distinct seeds outside 107–115 and 8601–8612.'));
  if (extra.review) message(extra.review);
  if (extra.credit) message('The draft links to your first additional placement and the full comparison. Save the original report as comparison.json in the same folder as the draft.');
  if (extra.command) {
    $('#summary').hidden = false;
    $('#summary').onclick = () => copy('Self-reported MuJoCo comparison\n' + extra.text + '\n' +
      extra.command + '\nRecord SHA-256 ' + recordHash, 'Comparison copied.');
  }
}

picker.onchange = async () => {
  const files = Array.from(picker.files);
  picker.disabled = $('#reset').disabled = true;
  clearReport();
  try {
    for (const file of files) await check(file);
    save();
  } catch {
    message('Could not read the file. Choose a local copy and try again.', true);
  } finally {
    picker.value = '';
    picker.disabled = $('#reset').disabled = false;
  }
};

try {
  const previous = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(previous)) {
    for (const task of tasks) if (previous.includes(task.dataset.task)) completed.add(task.dataset.task);
  }
  renderScore();
} catch {
  storageUnavailable();
}

try {
  challenge = await load('replicate/challenge.json');
  renderHeight();
  slider.oninput = renderHeight;
  slider.disabled = false;
  const skills = await load('skills.json');
  renderRegistry(skills);
  parentSkill = skills.find(skill => skill.id === 'fetch-lift' && skill.version === 2);
  board = await load('leaderboard.json');
  const response = await fetch('/results/rehearsal.json');
  if (!response.ok) throw Error('Missing record');
  const bytes = await response.arrayBuffer();
  recordHash = await sha256(bytes);
  if (!parentSkill || !skills.every(skill => skill.evidence.sha256 === recordHash)) throw Error('Mismatched evidence');
  reference = JSON.parse(new TextDecoder().decode(bytes)).result;
  picker.disabled = false;
} catch {
  message('The online reference check is unavailable. Use the downloaded kit to verify the results offline.', true);
}
