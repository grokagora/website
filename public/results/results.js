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
    $('#notice').textContent = 'Playback failed. Download the MP4 to watch it offline.';
  }
};
player.onended = () => {
  player.controls = false;
  play.hidden = false;
};
const limits = {
  holdout: 'Practice used different placements. The comparison measures transfer in this simulation only.',
  stress: 'The 3.25 cm margin was fitted on earlier runs. This test checks it at other heights.',
  bypass: 'Only eight seeds repeat across six barriers. After adjustment, the small path difference is inconclusive.',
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
  const geometry = name === 'bypass' ? ' Heights × widths and offsets are in cm.' : '';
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
    cell.textContent = method.placed + ' placed within tolerance · ' + method.misses + ' missed · ' +
      method.contacts + ' had contact. A miss can also involve contact. The 95% interval for the clean rate across seeds is ' + bounds + '.';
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
  const travel = test.path_delta_cm === null ? 'No paired clean paths to compare.'
    : 'Across ' + test.both_clean + ' placements where both ran cleanly, the first method traveled ' +
      Math.abs(test.path_delta_cm).toFixed(3) + ' cm ' + (test.path_delta_cm < 0 ? 'less' : 'more') + ' on average.';
  const difference = !test.gains && !test.losses ? 'Both methods cleared the same placements.' :
    'The first method alone cleared ' + test.gains + ' placements. The second alone cleared ' +
    test.losses + '. The difference was ' + change + test.delta_pp.toFixed(1) + ' percentage points.';
  $('#paired').textContent = difference + ' ' + travel;
  $('#significance').textContent = 'Two-sided sign tests by seed, Holm adjusted. Clean rate ' + pValue(test.clean_p_holm) +
    '. Travel ' + (test.path_delta_cm === null ? 'unavailable' : pValue(test.path_p_holm)) + '.';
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
  $('#post-title').textContent = 'Share the full test · ' + story.title;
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
  $('#cases').textContent = 'The comparison could not load. Download all rankings below to check the data.';
  $('#copy-replay').hidden = $('.switches').hidden = $('#share').hidden = $('#copy-link').hidden = true;
}
