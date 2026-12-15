import { $, copy, load } from '../shared.js';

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
  output.replaceChildren();
  for (const [id, label] of Object.entries(names)) {
    const data = results[id];
    const item = element('div', '', 'run');
    const heading = element('div', label, 'command');
    heading.append(element('span', data.clean + ' / ' + data.cases + ' clean'));
    const marks = element('div', '', 'marks');
    marks.setAttribute('aria-hidden', 'true');
    for (const row of rows) {
      const trial = row[id];
      const mark = !trial.success ? element('span', '×', 'miss') :
        trial.contact_sample ? element('span', '!', 'contact') : element('span', '✓');
      mark.title = 'Seed ' + row.seed + ' · ' + trial.final_error_cm + ' cm error' + (trial.contact_sample ? ' · contact' : '');
      marks.append(mark);
    }
    item.append(heading, marks, element('small', data.contacts + ' with contact · ' + data.misses + ' missed'));
    output.append(item);
  }
  const finding = results.frozen.misses ? 'At this height the 22.75 cm lift missed the target on every start.' :
    results.frozen.contacts ? 'Every cube landed close enough. The fixed 22.75 cm lift still struck the divider on all 12 starts.' :
    'All three methods cleared this height on all 12 starts.';
  $('#outcome').textContent = 'The adjusted lift is ' + rows[0].adaptive.carry_cm.toFixed(2) + ' cm. ' + finding;
}

function renderRegistry(skills) {
  for (const skill of skills) {
    const box = document.createElement('div');
    const title = 'V' + skill.version + ' · ' + skill.contributor + (skill.parent ? ' · Based on V' + skill.parent : ' · Original');
    const run = skill.evaluation;
    box.append(element('p', title, 'label'), element('h3', skill.carry_cm + ' cm lift'),
      element('p', skill.selection), element('p', run.error_cm + ' cm error · ' + run.travel_cm +
        ' cm travel · ' + (run.contact ? 'Divider contact' : 'No sampled contact'), 'hint'));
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
  $('#storage').textContent = 'Local storage is unavailable. Progress lasts until you leave the page. Points have no monetary value or token eligibility.';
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
  if (!candidate) return { text: rows.length + ' extra placements. No candidate supplied.' };
  const paired = rows.filter(r => clean(r.candidate) && clean(r.adapted));
  const count = key => rows.filter(r => clean(r[key])).length + '/' + rows.length;
  const delta = paired.reduce((sum, r) => sum + r.candidate.path_cm - r.adapted.path_cm, 0) / paired.length;
  const paths = paired.length ? ' Mean travel difference on ' + paired.length + ' shared clean runs (candidate minus rehearsed) was ' +
    delta.toFixed(2) + ' cm.' : ' No shared clean runs.';
  const novel = rows.filter(r => (r.seed < 108 || r.seed > 115) && !challenge.seeds.includes(r.seed)).length;
  const losses = rows.filter(r => clean(r.adapted) && !clean(r.candidate));
  const review = losses.length ? 'Recheck seed ' + losses[0].seed + '. The rehearsed lift cleared it and the candidate did not.' :
    paired.length && delta < 0 ? 'Try the same command with a taller divider to test whether the saving survives.' :
    'Try a lower command on fresh starts and check that both lifts still clear the divider.';
  return {
    text: 'At a 19.5 cm divider, the ' + height + ' cm candidate cleared ' + count('candidate') +
      ' simulated starts. The rehearsed lift cleared ' + count('adapted') + '.' + paths,
    review,
    credit: novel >= 8 && height !== reference.adapted.carry_cm && height !== reference.baseline.carry_cm,
    command: 'python replay.py --seeds ' + [...seeds].join(' ') + ' --carry-cm ' + height + ' --output comparison.json',
  };
}

function saveSkill(row, hash, summary) {
  const skill = {
    ...parentSkill, version: parentSkill.version + 1, parent: parentSkill.version,
    status: 'local-candidate', contributor: 'Local contributor', carry_cm: row.carry_cm,
    selection: 'User-specified fixed lift. The evaluation shows the first extra placement.',
    evaluation: {
      seed: row.seed, error_cm: row.final_error_cm, travel_cm: row.path_cm,
      placed: Boolean(row.success), contact: Boolean(row.contact_sample),
    },
    limits: [summary, 'Self-reported sample. No independent review, hardware validation or cross-height test.'],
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
  if (file.size > 2000000) return message('Choose a file smaller than 2 MB.', true);
  const raw = await file.arrayBuffer();
  const hash = await sha256(raw);
  for (const [name, suite] of Object.entries(board.suites)) {
    if (hash !== suite.sha256) continue;
    completed.add(name);
    return message(suite.file + ' matches the published SHA-256 digest.');
  }
  if (file.name.toLowerCase().endsWith('.csv')) return message('CSV differs from all three published files. Check the original line endings.', true);
  let report;
  try {
    report = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return message('Expected a published CSV or a valid JSON report.', true);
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
    return message('Replay mismatch. Check the input hash, the winner and all ten measurements against rehearsal.json.', true);
  }
  const extra = comparison(report.comparisons);
  if (!extra) return message('Invalid extra runs. Check seeds, lift commands and measured outcomes.', true);
  completed.add('reference');
  message('The ten recorded trials, selected lift and input hash match.');
  if (!report.comparisons.length) return;
  if (extra.credit) {
    completed.add('candidate');
    $('#export').hidden = false;
    $('#export').onclick = () => saveSkill(report.comparisons[0].candidate, hash, extra.text);
  }
  message(extra.text + ' Extra runs are self-reported.' + (extra.credit ? '' : ' Try a different command on eight starts outside seeds 107–115 and 8601–8612.'));
  if (extra.review) message(extra.review);
  if (extra.credit) message('The draft cites your first extra placement and the full comparison. Save the original report as comparison.json beside the draft.');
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
