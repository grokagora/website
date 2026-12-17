import {decode, label, match, select} from './match.js';

const byId = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('[data-group]')];
const minute = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n) + ' min';
const format = new Intl.NumberFormat('en-US');
const date = new Intl.DateTimeFormat('en-GB', {dateStyle: 'medium', timeZone: 'UTC'});
function day(id) {
  if (!/^\d{4}-\d{2}-\d{2}([+-]\d+h)?$/.test(id)) throw new Error('Invalid clip label');
  return date.format(new Date(id.slice(0,10))) + id.slice(10).replace('-', '−');
}
let clips, key, results, optimum, group = 2, generation = 0;
const cache = new Map();

function trace(data, offset, base, title, hue) {
  const values = data.slice(36 + offset, 108 + offset);
  const finite = values.filter(Number.isFinite);
  const lo = Math.min(...finite), span = Math.max(...finite) - lo;
  let path = '', area = '', start;
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) continue;
    const x = (20 + 500*i/71).toFixed(2);
    const y = (base - 92*(values[i]-lo)/span).toFixed(2);
    if (!Number.isFinite(values[i-1])) {
      start = x;
      path += 'M' + x + ' ' + y;
      area += 'M' + x + ' ' + base;
    } else {
      path += 'L' + x + ' ' + y;
    }
    area += 'L' + x + ' ' + y;
    if (!Number.isFinite(values[i+1])) area += 'L' + x + ' ' + base + 'L' + start + ' ' + base + 'Z';
  }
  return `<g fill="${hue}"><text x="20" y="${base-108}">${title}</text>
    <path d="${area}" opacity=".16"/>
    <path d="${path}" fill="none" stroke="${hue}" stroke-linejoin="round" stroke-width="2.2"/></g>`;
}

function plot(id, pair, lag) {
  const hero = id === 'hero';
  const base = hero ? 176 : 130;
  const title = hero ? `<text x="20" y="23">25 MAY 1975</text>
    <text x="520" y="23" text-anchor="end" fill="var(--brass)">+15 MIN</text>
    <path d="M20 39H520" stroke="var(--hairline)"/>` : '';
  const grid = Array.from({length:7}, (_,i) => {
    const x = 20 + i*500/6;
    return `<path d="M${x} ${base-94}v94m0 50v94" stroke="var(--hairline)" stroke-dasharray="2 4"/>
      <text x="${x}" y="${base+176}" text-anchor="middle">${i}h</text>`;
  }).join('');
  const a = hero ? 'APOLLO 14' : '14  /  ' + day(pair.left);
  const b = hero ? 'APOLLO 16' : '16  /  ' + day(pair.right) + '  /  ' + minute(lag);
  const svg = byId(id);
  svg.innerHTML = title + grid + trace(pair.a.bins, 0, base, a, 'var(--ink)') +
    trace(pair.b.bins, lag/5, base+144, b, 'var(--brass)');
  svg.setAttribute('aria-label', 'Apollo 14 on ' + day(pair.left) + ' and Apollo 16 on ' +
    day(pair.right) + ' at ' + minute(lag) + ', correlation ' + pair.score.toFixed(3));
}

function showPair(row, pair, lag) {
  for (const tr of byId('results').rows) {
    tr.querySelector('button').setAttribute('aria-pressed', tr === row);
  }
  plot('plot', pair, lag);
}

function show(lag) {
  const result = results[(lag+60)/5];
  const pairs = label(result, key);
  const hits = pairs.filter(p => p.hit).length;
  byId('lag').value = lag;
  byId('delay').value = minute(lag);
  byId('lag').setAttribute('aria-valuetext', minute(lag));
  byId('summary').textContent = hits + ' of 5 pairs correct · mean ' + result.mean.toFixed(3);
  const table = byId('results');
  table.replaceChildren();
  for (const pair of pairs) {
    const row = table.insertRow();
    const button = document.createElement('button');
    button.textContent = day(pair.left);
    button.setAttribute('aria-label', 'Plot ' + day(pair.left) + ' with ' + day(pair.right));
    row.insertCell().append(button);
    row.insertCell().textContent = day(pair.right);
    row.insertCell().textContent = pair.score.toFixed(3);
    row.insertCell().textContent = pair.hit ? 'Yes' : 'No';
    row.addEventListener('click', () => showPair(row, pair, lag));
  }
  showPair(table.rows[0], pairs[0], lag);
}

async function load(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error(file + ' is unavailable');
  return response;
}

async function run() {
  const token = ++generation;
  const remove = byId('remove').checked, screen = byId('screen').checked;
  const id = [group, screen, remove].join('/');
  for (const button of buttons) button.setAttribute('aria-pressed', Number(button.dataset.group) === group);
  byId('status').textContent = 'Comparing the recordings…';
  byId('play').setAttribute('aria-busy', 'true');
  if (!cache.has(id)) {
    const data = remove ? clips.map((site, i) =>
      site.filter(c => !key.targets.includes(key[i ? '16' : '14'][c.id]))) : clips;
    const selection = select(data, group, screen);
    const series = [];
    let last = performance.now();
    for (let lag = -60; lag <= 60; lag += 5) {
      if (performance.now() - last > 32) {
        await new Promise(requestAnimationFrame);
        if (token !== generation) return;
        last = performance.now();
      }
      series.push(match(selection, lag));
    }
    cache.set(id, series);
  }
  if (!key) key = await (await load('answers.json')).json();
  if (token !== generation) return;
  results = cache.get(id);
  optimum = results.reduce((a,b) => a.mean >= b.mean ? a : b);
  const count = results.reduce((n,r) => n + r.eligible, 0);
  byId('cost').textContent = format.format(count) + ' eligible comparisons across 25 shifts.' +
    (remove ? ' Five clips removed per site. Every returned pair is a false match.' : '');
  byId('best').textContent = 'Best shift · ' + minute(optimum.lag);
  byId('status').textContent = '';
  byId('play').setAttribute('aria-busy', 'false');
  show(optimum.lag);
}

function fail(error) {
  byId('play').hidden = true;
  byId('status').textContent = 'Replay unavailable. Reload the page or open the results below.';
  console.error(error);
}

async function start() {
  clips = decode(await (await load('clips.bin')).arrayBuffer());
  byId('screen').checked = true;
  byId('remove').checked = false;
  await run();
  plot('hero', label(optimum, key).find(p => p.left === '1975-05-25'), optimum.lag);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      group = Number(button.dataset.group);
      run().catch(fail);
    });
  }
  for (const id of ['screen','remove']) byId(id).addEventListener('change', () => run().catch(fail));
  byId('lag').addEventListener('input', e => show(Number(e.target.value)));
  byId('best').addEventListener('click', () => show(optimum.lag));
  byId('zero').addEventListener('click', () => show(0));
  byId('play').hidden = false;
}

start().catch(fail);
