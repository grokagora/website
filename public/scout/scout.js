import { measurements } from '/measurements.js';
import icons from '/vendor/icons.js';

const $ = selector => document.querySelector(selector);
const team = [...document.querySelectorAll('[data-role]')];
const params = new URLSearchParams(location.search);
const showTrials = params.get('trials') === '1';
let role = !showTrials && team.some(b => b.dataset.role === params.get('role')) ? params.get('role') : 'tester';
let experiments = [], selected = location.hash.slice(1);
const date = value => new Date(value).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
const outcomes = {regressed:'Declined', improved:'Improved', matched:'Matched', mixed:'Mixed'};

function node(tag, value, className) {
  const el = document.createElement(tag);
  if (value != null) el.textContent = value;
  if (className) el.className = className;
  return el;
}

function showExperiment(showTrials = false) {
  if (showTrials || matchMedia('(max-width:740px)').matches) {
    $('#experiment').scrollIntoView();
    $('#title').focus({preventScroll:true});
  }
}

function selectLead(lead) {
  selected = lead.id;
  updateLink();
  render();
  showExperiment();
}

function updateLink() {
  history.replaceState(null, '', location.pathname + '?role=' + role + '#' + selected);
}

function switchRole(name) {
  role = name;
  updateLink();
  showRole();
  const bar = $('#team');
  if (bar.getBoundingClientRect().top < 0) bar.scrollIntoView();
}

for (const button of team) {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox','0 0 24 24');
  icon.setAttribute('aria-hidden','true');
  icon.innerHTML = icons[button.dataset.icon];
  button.prepend(icon);
  button.onclick = () => switchRole(button.dataset.role);
}

function showRole() {
  for (const button of team) button.setAttribute('aria-pressed', role === button.dataset.role);
  for (const section of document.querySelectorAll('[data-desk]')) section.hidden = role !== section.dataset.desk;
  const [next, label] = {
    scout:['researcher','View test plan'],
    researcher:['tester','View trial results'],
    tester:['reviewer','Review evidence'],
    reviewer:['marketer','How we publish'],
    marketer:['reviewer','Review evidence'],
  }[role];
  $('#next').textContent = label + ' →';
  $('#next').onclick = () => {
    switchRole(next);
    $('[data-role="'+next+'"]').focus({preventScroll:true});
  };
}

function showPlan(plan) {
  $('#question').textContent = plan.question;
  $('#design').textContent = plan.design;
  const fields = [['Baseline', plan.baseline],['Candidate', plan.candidate],['Criteria', plan.metric]];
  $('#plan').replaceChildren(...fields.flatMap(([k,v]) => [node('dt',k),node('dd',v)]));
}

function showAudit(audit) {
  $('#status').textContent = outcomes[audit.status] || audit.status;
  $('#headline').textContent = audit.headline;
  $('#findings').replaceChildren(...audit.findings.map(text => node('p',text)));
  $('#checks').replaceChildren(...audit.checks.map(check =>
    node('li', (check.passed ? '✓ ' : '× ') + check.label, check.passed ? 'pass' : 'fail')));
  $('#limits').textContent = audit.limitations.join(' ');
}

function render() {
  const filter = $('#filter').value;
  const leads = experiments.filter(lead => filter === 'all' || lead.report.verdict === filter);
  const current = leads.find(item => item.id === selected) || leads[0];
  $('#count').textContent = leads.length;
  $('#experiment').hidden = !current;
  if (!current) {
    $('#leads').replaceChildren(node('p', 'No reports match this filter. Choose another outcome.'));
    return;
  }
  const changed = current.id !== selected;
  selected = current.id;
  if (changed && location.hash) updateLink();
  $('#leads').replaceChildren(...leads.map(lead => {
    const button = node('button', null, 'lead');
    button.setAttribute('aria-pressed', lead.id === selected);
    button.onclick = () => selectLead(lead);
    const line = node('div', null, 'row');
    const verdict = lead.report.verdict;
    const label = node('span', outcomes[verdict]);
    label.dataset.verdict = verdict;
    line.append(node('time',date(lead.date)), label);
    button.append(node('strong', lead.title), line);
    return button;
  }));
  $('#origin').dateTime = current.date;
  $('#origin').textContent = date(current.date);
  for (const link of [$('#source'), $('#origin-link')]) {
    link.hidden = !current.source?.startsWith('https://');
    if (!link.hidden) link.href = current.source;
  }
  $('#title').textContent = current.title;
  $('#summary').textContent = current.summary;
  showPlan(current.team.plan);
  comparison(current.report);
  showAudit(current.team.audit);
  showRole();
}

function comparison(report) {
  $('#trials').textContent = (report.trials.length * 2) + ' trials';
  $('#protocol').textContent = report.title;
  $('#hypothesis').textContent = report.hypothesis;
  $('#method').textContent = report.method;
  $('#limit').textContent = report.limitation;
  $('#verdict').textContent = outcomes[report.verdict];
  $('#verdict').dataset.verdict = report.verdict;
  const chart = $('#chart');
  chart.replaceChildren();
  for (const key of ['baseline','candidate']) {
    const row = node('div', null, 'comparison');
    const bars = node('div', null, 'bars');
    bars.setAttribute('aria-hidden','true');
    for (const pair of report.trials) bars.append(node('i',null,pair[key].clean ? 'clean' : ''));
    row.append(node('span', report[key].name), bars, node('b', report[key].clean + ' / ' + report.count));
    chart.append(row);
  }
  const score = trial => trial.final_error_cm.toFixed(2) + (trial.clean ? ' ✓' : ' ×');
  $('tbody').replaceChildren(...report.trials.map(pair => {
    const row = node('tr');
    for (const cell of [pair.seed, pair.wall_cm+' cm', score(pair.baseline), score(pair.candidate)]) row.append(node('td',cell));
    return row;
  }));
}

$('#filter').onchange = render;
$('#back').onclick = () => {
  $('#workspace').scrollIntoView();
  ($('#filter-choice') || $('#filter')).focus({preventScroll:true});
};
window.addEventListener('hashchange', () => {
  const lead = experiments.find(item => item.id === location.hash.slice(1));
  if (!lead) return;
  $('#filter').value = 'all';
  $('#filter').dispatchEvent(new Event('input'));
  selectLead(lead);
});

try {
  experiments = await measurements('/api/research', '/scout/briefs.json');
  $('#filter').disabled = false;
  const requested = selected;
  render();
  if (requested && requested === selected) {
    $('#details').open = showTrials;
    await document.fonts.ready;
    showExperiment(showTrials || params.has('role'));
  }
} catch (error) {
  const message = node('p', error.message, 'error');
  message.setAttribute('role','alert');
  $('#leads').replaceChildren(message);
}
