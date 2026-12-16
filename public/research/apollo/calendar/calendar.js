const byId = id => document.getElementById(id);
const windows = JSON.parse(byId('observations').textContent);
const grid = byId('grid');
const modes = document.querySelectorAll('.options button');
const date = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
const shortDate = day => date.format(new Date(day));
const dB = value => value.toFixed(2).replace('-', '−') + ' dB';
const contrast = record => record.peak4 - record.peak8;
const groups = [2,3].map(type => windows.filter(w => w.proposed === type));
const selectors = [byId('row'), byId('column')];
let mode = 'proposed';

function fits(a, b) {
  return a[mode] === 2 ? contrast(a) > contrast(b) : contrast(b) > contrast(a);
}

function showPair() {
  const [y, x] = selectors.map(select => select.selectedIndex);
  const a = groups[0][y], b = groups[1][x];
  grid.querySelector('.chosen')?.classList.remove('chosen');
  grid.children[y * groups[1].length + x].classList.add('chosen');
  byId('reading').textContent = [a,b].map(w => 'Type ' + w[mode] + ' · ' + shortDate(w.day) + ' · ' + dB(contrast(w))).join('\n');
  [a,b].forEach((w, index) => {
    const field = name => byId(name).cells[index + 1];
    const info = byId(index ? 'time-b' : 'time-a');
    info.firstElementChild.textContent = w.time + ' UTC';
    info.lastElementChild.textContent = 'Time row ' + w.window;
    for (const key of ['original','proposed']) {
      const cell = field(key);
      const original = key === 'original';
      cell.firstElementChild.textContent = 'Type ' + w[key] + ' · ' + (original ? w.window : w.label);
      cell.lastElementChild.textContent = shortDate(original ? w.nominal : w.day);
    }
    for (const [key, level] of [['four',w.peak4], ['eight',w.peak8]]) {
      const cell = field(key);
      cell.firstElementChild.textContent = dB(level);
      cell.querySelector('i').style.width = level / 50 * 100 + '%';
    }
    field('contrast').textContent = dB(contrast(w));
  });
  const result = fits(a,b) ? 'higher' : 'lower';
  const assignment = mode === 'proposed' ? 'Matching by date' : 'Using the original rows';
  byId('verdict').textContent = assignment + ', Type 2 has the ' + result + ' contrast in this pair.';
}

function score(key) {
  mode = key;
  for (const button of modes) {
    button.setAttribute('aria-pressed', button.dataset.mode === mode);
    byId(button.dataset.mode).classList.toggle('active', button.dataset.mode === mode);
  }
  let wins = 0, count = 0;
  for (const a of groups[0]) {
    for (const b of groups[1]) {
      const win = fits(a,b);
      grid.children[count++].classList.toggle('win', win);
      wins += Number(win);
    }
  }
  byId('rate').textContent = (100 * wins / count).toFixed(1) + '%';
  byId('count').textContent = wins + ' of ' + count + ' pairs in the expected order';
  showPair();
}

selectors.forEach((select, i) => {
  for (const w of groups[i]) select.add(new Option(shortDate(w.day), w.day));
  select.value = i ? '1976-01-27' : '1976-01-28';
  select.addEventListener('change', showPair);
});

for (let i = 0; i < groups[0].length * groups[1].length; i++) {
  const tile = document.createElement('span');
  tile.addEventListener('click', () => {
    selectors[0].selectedIndex = Math.floor(i / groups[1].length);
    selectors[1].selectedIndex = i % groups[1].length;
    showPair();
  });
  grid.append(tile);
}

for (const button of modes) button.addEventListener('click', () => score(button.dataset.mode));
score(mode);
byId('explore').hidden = false;
byId('inspector').hidden = false;
