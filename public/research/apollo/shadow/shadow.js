'use strict';

const $ = selector => document.querySelector(selector);
const methods = [...document.querySelectorAll('#methods button')];
const kinds = {T: 'Total eclipse', P: 'Partial eclipse', N: 'Penumbral eclipse', '': 'Other full moon'};
const labels = {T: 'total', P: 'partial', N: 'penumbral', '': 'other'};
const date = new Intl.DateTimeFormat('en-GB', {dateStyle: 'medium', timeZone: 'UTC'});
const clock = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short',
  hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC'});
const hour = 3600000;

function describe(record, method) {
  return '#' + record.scan[method].rank + ' · ' + date.format(Date.parse(record.day)) + ' · ' + kinds[record.kind];
}

function mark(tag, attributes) {
  const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
  $('#trace svg').append(shape);
}

function plot(record, method) {
  const {slot, scores} = record.scan[method];
  const origin = Date.parse(record.start + 'Z') + 6 * hour;
  const peak = origin + slot * hour / 2;
  const observed = Date.parse(record.maximum + 'Z');
  const svg = $('#trace svg');
  svg.replaceChildren();
  svg.setAttribute('aria-label', describe(record, method) + '. Match score by hour. Peak at ' + clock.format(peak) + ' UTC.');
  for (let i = 0; i <= 4; i++) {
    mark('path', {d: 'M' + (240 * i) + ' 0v208', stroke: 'var(--hairline)'});
  }
  mark('path', {d: 'M0 104h960', stroke: 'var(--sage-edge)', 'stroke-dasharray': '3 6'});
  let path = '';
  for (const [i, score] of scores.entries()) {
    if (score === null) continue;
    const move = i === 0 || scores[i - 1] === null;
    path += (move ? 'M' : 'L') + i * 8 + ' ' + (104 - score * 250);
  }
  mark('path', {d: path, stroke: 'var(--ink)', fill: 'none', 'stroke-width': 2.2, 'stroke-linejoin': 'round'});
  mark('path', {d: 'M' + slot * 8 + ' 0v208', stroke: 'var(--ink)', 'stroke-width': 1.5});
  if (record.maximum) {
    const x = (observed - origin) / hour * 16;
    mark('path', {d: 'M' + x + ' 0v208', stroke: 'var(--accent)', 'stroke-width': 2.5, 'stroke-dasharray': '7 4'});
    const delta = Math.round((peak - observed) / 1000);
    const secs = Math.abs(delta);
    $('#difference').textContent = Math.floor(secs / 60) + 'm ' + secs % 60 + 's ' + (delta < 0 ? 'early' : 'late');
    $('#reference').textContent = 'NASA maximum · ' + clock.format(observed);
  } else {
    $('#difference').textContent = 'No eclipse on this date';
    $('#reference').textContent = '';
  }
  mark('circle', {cx: slot * 8, cy: 104 - scores[slot] * 250, r: 6, fill: 'var(--ink)', stroke: 'var(--paper)', 'stroke-width': 2});
  $('#pick').textContent = 'Search peak · ' + clock.format(peak);
}

function explore(records) {
  let method = 'search';
  const select = $('#record');
  const strip = $('#strip');
  function choose(day) {
    select.value = day;
    for (const button of strip.children) button.setAttribute('aria-pressed', String(button.value === day));
    plot(records.find(r => r.day === day), method);
  }
  function rank(name, day) {
    method = name;
    for (const button of methods) button.setAttribute('aria-pressed', String(button.value === name));
    records.sort((a, b) => a.scan[name].rank - b.scan[name].rank);
    const needed = records.findLast(r => r.kind === 'T').scan[name].rank;
    $('#reviews').textContent = needed + ' of 47 to find all three totals';
    strip.replaceChildren();
    select.replaceChildren();
    for (const r of records) {
      const button = document.createElement('button');
      button.type = 'button';
      button.value = r.day;
      button.title = describe(r, method);
      button.setAttribute('aria-label', button.title);
      button.className = labels[r.kind];
      button.textContent = r.scan[name].rank;
      button.addEventListener('click', () => choose(r.day));
      strip.append(button);
      select.add(new Option(button.title, r.day));
    }
    choose(day || records[0].day);
  }
  select.addEventListener('change', () => choose(select.value));
  for (const button of methods) button.addEventListener('click', () => rank(button.value, select.value));
  $('#june').addEventListener('click', () => {
    rank('search', '1974-06-04');
    select.focus({preventScroll: true});
    $('#explorer').scrollIntoView({block: 'center'});
  });
  rank('search');
  $('#explorer').hidden = $('#june').hidden = false;
  $('#fallback').hidden = $('#inspect').hidden = true;
}

fetch('dates.json')
  .then(response => {
    if (!response.ok) throw new Error('Rankings unavailable');
    return response.json();
  })
  .then(explore)
  .catch(error => console.error(error));
