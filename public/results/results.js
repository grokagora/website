import { $, copy, icon, load } from './shared.js';

const player = $('video');
const play = $('#play-video');
player.controls = false;
play.hidden = false;
play.onclick = async () => {
  play.hidden = true;
  player.controls = true;
  try {
    await player.play();
  } catch {
    $('#notice').textContent = 'The replay could not start. Download the MP4 to watch it offline.';
  }
};
player.onended = () => {
  player.controls = false;
  play.hidden = false;
};
const limits = {
  holdout: 'We used different placements for practice and evaluation. These results measure transfer within this simulation only.',
  stress: 'We estimated the 3.25 cm clearance margin from earlier trials and tested it at new divider heights.',
  bypass: 'We tested six barrier configurations with the same eight seeds. After correcting for multiple comparisons, the difference in path length remains inconclusive.',
};
const suiteButtons = [...document.querySelectorAll('[data-suite]')];
const split = $('#split');
const pair = $('#comparison');
const table = $('#rankings');
let suites, studies, name;
const percent = n => (n * 100).toFixed(1) + '%';
const pValue = p => p === null ? 'no directional differences' : p < .001 ? 'p < 0.001' : 'p = ' + p.toFixed(3);

function renderRankings() {
  const view = suites[name].splits[Number(split.value)] || suites[name];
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

function renderTest() {
  const test = suites[name].comparisons[pair.selectedIndex];
  const change = test.delta_pp > 0 ? '+' : '';
  const travel = test.path_delta_cm === null ? 'No placement was clean for both strategies, so we cannot compare gripper travel.'
    : 'On the ' + test.both_clean + ' placements both strategies completed cleanly, the gripper traveled ' +
      Math.abs(test.path_delta_cm).toFixed(3) + ' cm ' + (test.path_delta_cm < 0 ? 'less' : 'more') + ' on average with the first strategy.';
  const difference = !test.gains && !test.losses ? 'Both strategies completed the same placements cleanly.' :
    'The first strategy gained ' + test.gains + ' clean placements and lost ' + test.losses +
    ' relative to the second. The difference in clean placement rates was ' + change + test.delta_pp.toFixed(1) + ' percentage points.';
  $('#paired').textContent = difference + ' ' + travel;
  $('#significance').textContent = 'We used two-sided sign tests by seed with a Holm correction. Clean placement rate · ' + pValue(test.clean_p_holm) +
    '. Gripper travel · ' + (test.path_delta_cm === null ? 'unavailable' : pValue(test.path_p_holm)) + '.';
}

function renderStudy(updateURL) {
  const data = suites[name];
  const story = studies[name];
  suiteButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.suite === name)));
  const labels = Object.fromEntries(data.methods.map(m => [m.id, m.label]));
  split.replaceChildren(new Option('All placements', '-1'), ...data.splits.map((s, i) => new Option(s.label, i)));
  pair.replaceChildren(...data.comparisons.map(t => new Option(labels[t.candidate] + ' vs ' + labels[t.reference])));
  if (name === 'holdout') pair.selectedIndex = data.comparisons.findIndex(t => t.reference === 'replay');
  $('#raw').href = '/results/' + data.file;
  $('#finding').textContent = story.heading;
  $('#interpretation').textContent = story.finding;
  $('#post-title').textContent = 'Share results · ' + story.title;
  const post = story.text;
  $('#limits').textContent = limits[name];
  $('#post').textContent = post;
  $('#copy-post').onclick = () => copy(post, 'Post copied. Attach the matching card when sharing.');
  const url = story.media;
  $('#card').src = story.preview;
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
  if (updateURL) history.replaceState(null, '', '?suite=' + name + '#leaderboard');
  renderRankings();
  renderTest();
}

try {
  const [data, posts] = await Promise.all([load('leaderboard.json'), load('posts.json')]);
  studies = posts.studies;
  $('#copy-replay').onclick = () => copy(posts.replay.text, 'Replay post copied. Attach the MP4 when sharing.');
  suites = data.suites;
  const params = new URLSearchParams(location.search);
  name = Object.hasOwn(studies, params.get('suite')) ? params.get('suite') : 'holdout';
  renderStudy(false);
  if (suites[name].splits[params.get('split')]?.methods) {
    split.value = params.get('split');
    renderRankings();
  }
  if (suites[name].comparisons[params.get('pair')]?.reference) {
    pair.selectedIndex = Number(params.get('pair'));
    renderTest();
  }
  $('#board').hidden = false;
  suiteButtons.forEach(button => {
    button.onclick = () => {
      name = button.dataset.suite;
      renderStudy(true);
    };
  });
  split.onchange = renderRankings;
  pair.onchange = renderTest;
} catch {
  $('#cases').textContent = 'The leaderboard could not load. Download the full rankings below to review the results.';
  $('#copy-replay').hidden = $('.switches').hidden = $('#share').hidden = $('#copy-link').hidden = true;
}
