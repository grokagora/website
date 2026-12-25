import { $, copy, icon, load } from './shared.js?v=51c1ea73';
import { compare, levels, parseGrip } from './grip.js?v=a7079891';
import { parseRecovery, compareRecovery } from './recovery.js?v=6bf83db4';

async function loadTiming() {
  const { parseTiming, compareTiming } = await import('./timing.js?v=537dee04');
  const response = await fetch($('#early-grip a[download]').href);
  if (!response.ok) throw new Error('Timing data unavailable');
  const rows = parseTiming(await response.text());
  const form = $('#timing-filters');
  const table = $('#timing-models');

  function update() {
    const {cases, models, outcomes} = compareTiming(rows, Object.fromEntries(new FormData(form)));
    $('#timing-status').textContent = cases + ' runs per schedule · 48 starts × ' + cases / 48 + ' conditions';
    for (const row of $('#timing-outcomes').tBodies[0].rows) {
      const [original, earlier] = outcomes[row.dataset.outcome];
      row.cells[1].textContent = original;
      row.cells[2].textContent = earlier;
    }
    table.caption.textContent = 'Clean placements out of ' + cases / 4 + ' per row';
    for (const row of table.tBodies[0].rows) {
      const [original, earlier] = models[row.dataset.model];
      row.cells[2].textContent = original;
      row.cells[2].style.setProperty('--share', 100 * original / earlier + '%');
      row.cells[3].textContent = earlier;
    }
    $('#timing-summary').textContent = 'With the original timing, ' + outcomes.both[0] + ' of ' +
      outcomes.target[0] + ' runs near the goal also recorded divider contact. Earlier closure cleared all ' + cases + ' cases.';
  }

  $('#timing-reset').onclick = () => {
    form.reset();
    for (const select of form.querySelectorAll('select')) select.dispatchEvent(new Event('input'));
    update();
  };
  form.onchange = update;
  update();
  table.closest('details').open = false;
  form.hidden = false;
}

loadTiming().catch(() => {
  $('#timing-status').textContent = 'All 768 runs per schedule · Filters unavailable';
});

async function loadRecovery() {
  const response = await fetch($('#recovery a[download]').href);
  if (!response.ok) throw new Error('Recovery data unavailable');
  const rows = parseRecovery(await response.text());
  const form = $('#recovery-filters');
  const table = $('#recovery table');
  const counts = $('#recovery-counts');
  const motion = $('#recovery-motion');
  const number = new Intl.NumberFormat('en-US');
  const mm = new Intl.NumberFormat('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});

  function update() {
    const result = compareRecovery(rows, Object.fromEntries(new FormData(form)));
    const distance = motion.getAttribute('aria-pressed') === 'true';
    const cases = result.ease.cases;
    $('#recovery-status').textContent = number.format(cases) + ' cases per method · 96 starts × ' + cases / 96 + ' conditions';
    table.caption.textContent = distance ? 'Minimum clearance and mean wrist travel in millimeters' : 'Clean and controlled placements';
    const headers = table.tHead.rows[0].cells;
    headers[1].textContent = distance ? 'Min. gap (mm)' : 'Clean';
    headers[2].textContent = distance ? 'Mean travel (mm)' : 'Controlled';
    for (const row of table.tBodies[0].rows) {
      const item = result[row.dataset.method];
      row.cells[1].textContent = distance ? mm.format(item.min_clearance_mm) : number.format(item.clean);
      row.cells[2].textContent = distance ? mm.format(item.mean_path_mm) : number.format(item.controlled);
    }
    const gain = result.ease.controlled - result.full.controlled;
    const extra = result.ease.mean_path_mm - result.two.mean_path_mm;
    const note = $('#recovery-note');
    if (distance) {
      const change = extra === 0 ? 'Mean travel matched the two-command correction.'
        : 'With grip eased, the wrist traveled ' + mm.format(extra) + ' mm farther on average than with two commands.';
      note.textContent = change + ' A negative gap means the projected shapes overlap. The simulator checks divider contact separately.';
    } else {
      const change = gain ? 'Easing the grip added ' + gain + ' controlled placements over continued closure.'
        : 'Both three-command methods had the same controlled placement count.';
      note.textContent = change + ' Each start uses two height readings per setting.';
    }
  }

  function preset(values) {
    for (const select of form.querySelectorAll('select')) {
      select.value = values[select.name] ?? '';
      select.dispatchEvent(new Event('input'));
    }
    update();
  }

  $('#recovery-all').onclick = () => preset({});
  $('#recovery-weak').onclick = () => preset({cone: 'pyramidal', mu: '0.5'});
  for (const button of [counts, motion]) {
    button.onclick = () => {
      counts.setAttribute('aria-pressed', String(button === counts));
      motion.setAttribute('aria-pressed', String(button === motion));
      update();
    };
  }
  form.onchange = update;
  update();
  form.hidden = false;
}

loadRecovery().catch(() => {
  $('#recovery-note').textContent = 'Showing all 1,536 cases per method. The filters could not load. Download the CSV to inspect individual settings.';
});

async function loadGrip() {
  const filters = $('#grip-filters');
  const response = await fetch($('#grip a[download]').href);
  if (!response.ok) throw new Error('Grip data unavailable');
  const rows = parseGrip(await response.text());
  const selects = filters.querySelectorAll('select');
  const numbers = new Intl.NumberFormat('en-US');
  const cells = $('#grip-outcomes').querySelectorAll('[data-count]');

  function update() {
    const result = compare(rows, Object.fromEntries(new FormData(filters)));
    const settings = result.settings === 1 ? '1 setting' : result.settings + ' settings';
    const splitCount = result.vertical_only + result.forward_only;
    $('#grip-status').textContent = settings + ' · ' + numbers.format(result.pairs) + ' pairs · ' +
      numbers.format(splitCount) + ' clean only one way';
    for (const cell of cells) {
      const count = result[cell.dataset.count];
      cell.textContent = numbers.format(count);
      cell.style.setProperty('--share', 100 * count / result.pairs + '%');
    }
  }

  for (const select of selects) {
    for (const value of levels[select.name]) {
      let label = value;
      if (select.name === 'mass_kg') label += ' kg';
      if (select.name === 'force_n') label = value === '0' ? 'No cap' : value + ' N';
      select.add(new Option(label, value));
    }
  }

  function show(values) {
    for (const select of selects) {
      select.value = values[select.name] ?? '';
      select.dispatchEvent(new Event('input'));
    }
    update();
  }

  const tie = {mass_kg: '1', grip_mu: '0.25', force_n: '0', command_limit: '0.85'};
  filters.onchange = update;
  $('#grip-all').onclick = () => show({});
  $('#grip-tie').onclick = () => show(tie);
  show(tie);
  filters.hidden = $('#grip-outcomes').hidden = false;
}

loadGrip().catch(() => {
  $('#grip-status').textContent = 'The comparison could not load. Download the data table to check the counts.';
});

const limits = {
  holdout: 'We used different placements for practice and evaluation. These results measure transfer within this simulation only.',
  stress: 'We estimated the 3.25 cm clearance margin from earlier trials and tested it at new divider heights.',
  bypass: 'We tested six barrier configurations with the same eight seeds. After correcting for multiple comparisons, the difference in path length remains inconclusive.',
};
const suiteButtons = [...document.querySelectorAll('[data-suite]')];
const cardRevision = $('#card-link').search;
const split = $('#split');
const pair = $('#comparison');
const table = $('#rankings');
let suites, studies, name;
const percent = n => (n * 100).toFixed(1) + '%';
const pValue = p => p === null ? 'no directional differences' : p < .001 ? 'p < 0.001' : 'p = ' + p.toFixed(3);

function selection() {
  return suites[name].splits[Number(split.value)] || suites[name];
}

function renderRankings() {
  const view = selection();
  const geometry = name === 'bypass' ? ' Layouts show height × width and lateral offset in centimeters.' : '';
  $('#cases').textContent = view.count + ' placements per strategy · ' + view.seeds + ' distinct seeds.' + geometry;
  table.replaceChildren();
  for (const method of view.methods) {
    const row = table.insertRow();
    const detail = table.insertRow();
    detail.className = 'detail';
    detail.hidden = true;
    detail.id = 'detail-' + method.id;
    const cell = detail.insertCell();
    cell.colSpan = 5;
    const bounds = method.clean_ci95.map(percent).join(' to ');
    cell.textContent = method.placed + ' within target range · ' + method.misses + ' outside target range · ' +
      method.contacts + ' with divider contact. A miss can also involve contact. The 95% confidence interval for the clean placement rate across seeds is ' + bounds + '.';
    row.insertCell().textContent = String(method.rank).padStart(2, '0');
    const title = document.createElement('th');
    title.scope = 'row';
    const button = document.createElement('button');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', detail.id);
    button.textContent = method.label;
    title.append(button);
    row.append(title);
    const clean = row.insertCell();
    const rate = method.clean / method.count;
    clean.innerHTML = '<div class="rate"><span class="meter"><span></span></span><span></span></div>';
    clean.querySelector('.meter span').style.width = percent(rate);
    clean.querySelector('.rate > span:last-child').textContent = method.clean + ' / ' + method.count;
    const path = row.insertCell();
    path.textContent = method.avg_clean_path_cm === null ? '—' : method.avg_clean_path_cm.toFixed(2) + ' cm';
    row.insertCell().innerHTML = icon('chevron-down');
    row.onclick = () => {
      detail.hidden = !detail.hidden;
      row.classList.toggle('open', !detail.hidden);
      button.setAttribute('aria-expanded', String(!detail.hidden));
    };
  }
}

function renderComparison() {
  const view = selection();
  const test = view.comparisons[pair.selectedIndex];
  const subject = name === 'bypass' ? 'The agent detour' : 'The learned lift';
  $('#pair-layout').textContent = view.label || 'All placements';
  const difference = test.gains || test.losses
    ? ' ' + subject + ' gained ' + test.gains + ' and lost ' + test.losses + ' clean placements (' +
      (test.delta_pp > 0 ? '+' : '') + test.delta_pp.toFixed(1) + ' percentage points).'
    : '';
  $('#outcomes').textContent = test.both_clean + ' of ' + test.count + ' placements were clean with both strategies.' + difference;

  const counts = $('#travel-counts');
  counts.hidden = test.both_clean === 0;
  counts.setAttribute('aria-label', subject + ' compared with the reference on shared clean placements');
  const delta = test.path_delta_cm;
  if (counts.hidden) {
    $('#distance').textContent = 'Travel cannot be compared because no placement was clean with both strategies.';
  } else {
    const values = [test.shorter, test.tied, test.longer];
    counts.querySelectorAll('dd').forEach((cell, i) => { cell.textContent = values[i]; });
    $('#distance').textContent = delta === 0 ? 'Mean travel was the same for both strategies.' :
      subject + ' traveled ' + Math.abs(delta).toFixed(3) + ' cm ' + (delta < 0 ? 'less' : 'farther') +
      ' on average across these clean pairs.';
  }
  $('#significance').textContent = view.label
    ? 'Select All placements to see the statistical tests for the full benchmark.'
    : 'Two-sided sign tests by seed, with Holm correction across 24 tests. Clean placement rate · ' +
      pValue(test.clean_p_holm) + '. Gripper travel · ' + (delta === null ? 'unavailable' : pValue(test.path_p_holm)) + '.';
}

function renderLayout() {
  renderRankings();
  renderComparison();
}

function renderStudy(params) {
  const data = suites[name];
  const story = studies[name];
  suiteButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.suite === name)));
  const labels = Object.fromEntries(data.methods.map(m => [m.id, m.label]));
  split.replaceChildren(new Option('All placements', '-1'), ...data.splits.map((s, i) => new Option(s.label, i)));
  pair.replaceChildren(...data.comparisons.map(t => new Option(labels[t.candidate] + ' vs ' + labels[t.reference])));
  if (name === 'holdout') pair.selectedIndex = data.comparisons.findIndex(t => t.reference === 'replay');
  if (params && data.splits[params.get('split')]?.methods) split.value = params.get('split');
  if (params && data.comparisons[params.get('pair')]?.reference) pair.selectedIndex = Number(params.get('pair'));
  $('#raw').href = '/results/' + data.file;
  $('#finding').textContent = story.heading;
  $('#interpretation').textContent = story.finding;
  $('#post-title').textContent = 'Share results · ' + story.title;
  const post = story.text;
  $('#limits').textContent = limits[name];
  $('#post').textContent = post;
  $('#copy-post').onclick = () => copy(post, 'Post copied. Attach the matching card when sharing.');
  const url = story.media + cardRevision;
  $('#card').src = story.preview + cardRevision;
  $('#card').alt = story.alt;
  $('#card-link').href = url;
  $('#save-card').href = url;
  $('#save-card').download = 'grokagora-' + name + '.jpg';
  $('#copy-alt').onclick = () => copy(story.alt, 'Alt text copied.');
  $('#copy-link').onclick = () => {
    const url = new URL(story.url);
    if (split.value !== '-1') url.searchParams.set('split', split.value);
    url.searchParams.set('pair', String(pair.selectedIndex));
    copy(url.href, 'Benchmark link copied.');
  };
  if (!params) history.replaceState(null, '', '?suite=' + name + '#leaderboard');
  renderLayout();
}

try {
  const [data, posts] = await Promise.all([load('leaderboard.json?v=df95c53e'), load('posts.json')]);
  studies = posts.studies;
  $('#copy-replay').onclick = () => copy(posts.replay.text, 'Replay post copied. Attach the MP4 when sharing.');
  suites = data.suites;
  const params = new URLSearchParams(location.search);
  name = Object.hasOwn(studies, params.get('suite')) ? params.get('suite') : 'holdout';
  renderStudy(params);
  $('#board').hidden = false;
  suiteButtons.forEach(button => {
    button.onclick = () => {
      name = button.dataset.suite;
      renderStudy();
    };
  });
  split.onchange = renderLayout;
  pair.onchange = renderComparison;
} catch {
  $('#cases').textContent = 'The leaderboard could not load. Download the full rankings below to review the results.';
  $('#copy-replay').hidden = $('.switches').hidden = $('#share').hidden = $('#copy-link').hidden = true;
}
