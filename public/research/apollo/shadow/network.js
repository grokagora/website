import {scan} from './stations.js';

const $ = selector => document.querySelector(selector);
const launch = $('#bands-start');
const message = $('#bands-status');
const cutoff = $('#cutoff');
const choices = [...document.querySelectorAll('.network-controls button')];
const start = Date.UTC(1974, 0, 1);
const time = row => new Date(start + row.slot * 1800000);
const format = new Intl.DateTimeFormat('en-GB', {dateStyle: 'medium', timeZone: 'UTC'});
const eclipses = new Set(['1974-06-04', '1974-11-29', '1975-05-25', '1975-11-18']);
const inShadow = row => eclipses.has(time(row).toISOString().slice(0, 10));
const graph = $('#daily');
let results;
let minimum = 3;

function draw(days) {
  const width = Math.max(240, graph.clientWidth);
  const x = day => 38 + day * (width - 47) / days.length;
  const y = score => 160 - score * 500;
  graph.setAttribute('viewBox', '0 0 ' + width + ' 218');
  graph.replaceChildren();
  function add(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    graph.append(node);
    return node;
  }
  for (let i = 0; i < days.length; i++) {
    if (days[i]) continue;
    const left = x(i);
    while (i + 1 < days.length && !days[i + 1]) i++;
    add('rect', {x: left, y: 10, width: x(i + 1) - left, height: 180, fill: 'var(--hairline)'});
  }
  for (const score of [0, 0.1, 0.2, 0.3]) {
    add('path', {d: 'M38 ' + y(score) + 'H' + width, stroke: 'var(--hairline)'});
    add('text', {x: 0, y: y(score) + 4}).textContent = score.toFixed(1);
  }
  for (const year of [1974, 1975, 1976, 1977]) {
    const left = x((Date.UTC(year, 0, 1) - start) / 86400000);
    add('path', {d: 'M' + left + ' 10V190', stroke: 'var(--hairline)'});
    add('text', {x: left, y: 212}).textContent = year;
  }
  let path = '';
  for (const row of days) {
    if (!row || inShadow(row)) continue;
    path += 'M' + x(row.day).toFixed(2) + ' 160V' + y(row.score).toFixed(2);
  }
  add('path', {d: path, stroke: 'var(--brass)', opacity: 0.68});
  for (const row of days) {
    if (!row || !inShadow(row)) continue;
    const cx = x(row.day), cy = y(row.score);
    add('path', {d: 'M' + cx + ' 160V' + cy, stroke: 'var(--ink)', 'stroke-width': 2});
    add('circle', {cx, cy, r: 4, fill: 'var(--ink)'});
  }
  add('path', {d: 'M38 ' + y(cutoff.valueAsNumber) + 'H' + width, stroke: 'var(--ink)', 'stroke-dasharray': '5 4'});
}

function display() {
  const {days, ranked} = results[minimum - 2];
  const limit = cutoff.valueAsNumber;
  const hits = ranked.filter(row => row.score >= limit);
  $('#threshold').textContent = limit.toFixed(3);
  $('#band-count').textContent = ranked.length.toLocaleString('en-US') + ' days scored · ' +
    hits.length + ' above or at cutoff · ' + hits.filter(inShadow).length + ' of 4 target dates';
  for (const button of choices) button.setAttribute('aria-pressed', Number(button.value) === minimum);
  const table = $('#best-days');
  table.replaceChildren();
  for (const row of ranked.slice(0, 6)) {
    const stamp = time(row);
    const cells = [format.format(stamp), stamp.toISOString().slice(11, 16), row.score.toFixed(3),
      row.score >= limit ? 'Yes' : 'No'];
    const tr = table.insertRow();
    for (const value of cells) tr.insertCell().textContent = value;
  }
  draw(days);
}

launch.addEventListener('click', async () => {
  launch.disabled = true;
  message.textContent = 'Loading Apollo measurements…';
  try {
    const response = await fetch('bands.bin');
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.arrayBuffer();
    message.textContent = 'Scoring 12-hour windows…';
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    results = scan(data);
    $('#network').hidden = false;
    display();
    launch.hidden = true;
    message.textContent = '';
    new ResizeObserver(() => draw(results[minimum - 2].days)).observe(graph);
  } catch (error) {
    message.textContent = 'Could not replay the data. Try again or open the linked scores.';
    launch.disabled = false;
    console.error(error);
  }
});
for (const button of choices) button.addEventListener('click', () => {
  minimum = Number(button.value);
  display();
});
cutoff.addEventListener('input', display);
$('#restore').addEventListener('click', () => {
  minimum = 3;
  cutoff.value = '0.18';
  display();
});
