import { measurements } from '/measurements.js';
import icons from '/vendor/icons.js';

const $ = selector => document.querySelector(selector);
const views = [...document.querySelectorAll('[data-view]')];
const team = [...document.querySelectorAll('[data-role]')];
const params = new URLSearchParams(location.search);
const showTrials = params.get('trials') === '1';
let role = !showTrials && team.some(b => b.dataset.role === params.get('role')) ? params.get('role') : 'tester';
const settings = $('#settings');
let local = false, data, selected = location.hash.slice(1), view, timer, version = 0;
const date = value => new Date(value).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
const time = value => new Date(value * 1000).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
const outcomes = {regressed:'Regressed', improved:'Improved', matched:'Matched', mixed:'Mixed'};
const latestVerdict = lead => (lead.validation || lead.report)?.verdict;
const actions = {scan:'Searching X…',test:'Running a local comparison…',book:'Validating eight fresh trials…',research:'Checking primary sources…'};

function node(tag, value, className) {
  const el = document.createElement(tag);
  if (value != null) el.textContent = value;
  if (className) el.className = className;
  return el;
}

async function api(path, body) {
  const res = await fetch(path, body ? {
    method:'POST', headers:{'Content-Type':'application/json','X-Reprise':'lab'}, body:JSON.stringify(body),
  } : {});
  const result = await res.json();
  if (!res.ok) throw Error(result.error || 'Could not load research.');
  return result;
}

function status() {
  const {activity, configured, interval, due, last, error, used, limit} = data;
  $('#state').textContent = !local ? 'Recorded comparisons' : activity ? actions[activity.op]
    : interval ? (data.auto_research ? 'Watching X + checking sources' : 'Watching X') + ' · Next scan at ' + time(due)
    : configured ? 'X Search configured' : 'X Search is off';
  $('#state').classList.toggle('on', !!(activity || configured));
  const history = last ? 'Last scan ' + time(last.started) + ' · ' +
    (last.error ? 'failed' : last.found == null ? 'unfinished' : last.found + ' new') + ' · ' : '';
  $('#usage').textContent = !local ? 'Explore four simulation experiments and compare the results for each method.'
    : history + used + '/' + limit + ' searches today (UTC)' + (configured ? ' · xAI charges apply' : ' · Local tests available');
  $('#message').hidden = !error;
  $('#message').textContent = error || '';
  $('#setup').hidden = local;
  $('#options').hidden = !local;
  $('#options').textContent = configured ? 'Search settings' : 'Connect xAI';
  $('#scan').hidden = !configured;
  $('#scan').disabled = !!activity || used >= limit;
  $('#context').textContent = local ? 'X summaries are unverified. Filters use the latest result for each lead.'
    : 'The four starter leads come from the linked papers and project. The results describe Grokagora’s own simulations.';
}

function showExperiment(showTrials = false) {
  if (showTrials || matchMedia('(max-width:740px)').matches) {
    $('#experiment').scrollIntoView();
    $('#title').focus({preventScroll:true});
  }
}

function selectLead(lead) {
  selected = lead.id;
  view = null;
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
  render();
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

function workbench(lead) {
  const {plan, research, audit, drafts, approved, revision} = lead.team;
  const activity = data.activity?.id === lead.id ? data.activity.op : null;
  const progress = {
    scout:lead.url ? 'From X' : 'Curated',
    researcher:activity === 'research' ? 'Searching' : research ? 'Sources cited' : plan.track === 'review' ? 'Needs plan' : 'Planned',
    tester:['test','book'].includes(activity) ? 'Running' : lead.validation ? '16 trials' : lead.report ? '8 trials' : 'Pending',
    reviewer:audit?.status || 'Waiting',
    marketer:approved ? 'Approved' : drafts ? '2 drafts' : !local ? 'Private' : 'Waiting',
  };
  for (const button of team) {
    button.setAttribute('aria-pressed', role === button.dataset.role);
    button.querySelector('span').textContent = progress[button.dataset.role];
  }
  for (const section of document.querySelectorAll('[data-desk]')) section.hidden = role !== section.dataset.desk;
  const next = {scout:'researcher',researcher:'tester',tester:'reviewer',reviewer:'marketer',marketer:'reviewer'}[role];
  $('#next').hidden = !lead.report && role === 'tester';
  $('#next').textContent = {researcher:'Read test plan',tester:'View experiment',reviewer:'Review evidence',marketer:local ? 'View drafts' : 'About private drafts'}[next] + ' →';
  $('#next').onclick = () => {
    switchRole(next);
    $('[data-role="'+next+'"]').focus({preventScroll:true});
  };
  $('#job').textContent = activity ? actions[activity] : data.error || '';
  $('#job').hidden = !$('#job').textContent;
  $('#pending').hidden = !!lead.report || plan.track === 'review';
  $('#pending').textContent = activity ? 'Waiting for trial results.' : 'The plan is ready for its first comparison.';
  if (role === 'scout') {
    $('#discovery').textContent = lead.url ? 'Found on X with Grok' : 'From the starter collection';
    $('#provenance').textContent = lead.url
      ? 'Grok identified a recent post about robotics. Check the original work before relying on its claims.'
      : 'Grokagora selected this source by hand and tested a related idea in a small simulation.';
    const url = lead.url || lead.source;
    $('#origin-link').hidden = !url?.startsWith('https://');
    $('#origin-link').href = $('#origin-link').hidden ? '' : url;
    $('#origin-link').textContent = lead.url ? 'Read the original post ↗' : 'Read the original work ↗';
    $('#manage').hidden = !local;
    $('#manage').textContent = $('#options').textContent;
  } else if (role === 'researcher') {
    showPlan(plan, research);
  } else if (role === 'reviewer') {
    $('#headline').textContent = audit?.headline || 'Waiting for simulation evidence.';
    $('#findings').replaceChildren(...(audit?.findings || []).map(text => node('p',text)));
    $('#checks').replaceChildren(...(audit?.checks || []).map(check =>
      node('li', (check.passed ? '✓ ' : '× ') + check.label, check.passed ? 'pass' : 'fail')));
    $('#limits').textContent = audit ? audit.limitations.join(' ') : 'The reviewer needs a completed comparison to check the numbers.';
  } else if (role === 'marketer') {
    $('#drafts').hidden = !drafts;
    $('#draft-setup').hidden = local;
    $('#draft-status').textContent = !local ? 'Drafts stay in the local lab.' : approved ? 'Approved for sharing'
      : drafts ? 'Ready for your review' : 'Drafts on hold';
    $('#policy').textContent = !local ? 'The Marketer writes an X post and a brief from the reviewed results. Open the local lab to read and approve them.'
      : !drafts ? 'The Marketer needs a completed comparison that passes the evidence checks.'
      : 'Approval is local. Nothing is posted automatically. New evidence or edits to the copy reset approval.';
    $('#copied').textContent = '';
    $('#post').textContent = drafts?.post || '';
    $('#brief').textContent = drafts?.brief || '';
    $('#approval').textContent = approved ? 'Revoke approval' : 'Approve drafts';
    $('#approval').disabled = !!data.activity;
    $('#approval').onclick = () => command({op:approved ? 'revoke' : 'approve', id:lead.id, revision});
  }
}

function showPlan(plan, research) {
  $('#question').textContent = plan.question;
  $('#design').textContent = plan.design;
  const fields = [['Baseline', plan.baseline],['Candidate', plan.candidate],['Decision', plan.metric]];
  $('#plan').replaceChildren(...fields.filter(([,v]) => v).flatMap(([k,v]) => [node('dt',k),node('dd',v)]));
  const output = $('#research');
  output.replaceChildren();
  if (research) {
    output.append(node('p',research.model + ' · ' + date(research.checked * 1000)));
    for (const [label, value] of [['Method',research.method],['Reported evidence',research.evidence],
      ['Uncertainty',research.uncertainty],['Suggested experiment',research.proposed_test]]) {
      output.append(node('b',label),node('p',value));
    }
    for (const url of research.sources) {
      if (!url.startsWith('https://')) continue;
      const link = node('a', url.slice(8) + ' ↗');
      link.href = url;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      output.append(link);
    }
  }
  $('#cost').textContent = local
    ? 'Ask Grok to check papers and repositories. Each request incurs xAI charges. Suggested experiments stay separate from the local test plan.'
    : 'Run locally with an xAI key to check this lead against papers and repositories. xAI charges apply.';
  $('#check-sources').textContent = data.configured ? 'Check sources' : 'Connect xAI';
  $('#check-sources').hidden = !local;
  $('#check-sources').disabled = !!data.activity || data.used >= data.limit;
}

function render() {
  status();
  const filter = $('#filter').value;
  const leads = data.leads.filter(lead => filter === 'all' || (filter === 'live' && lead.url)
    || (filter === 'review' && lead.track === 'review')
    || (filter === 'ready' && lead.ready) || latestVerdict(lead) === filter);
  const current = leads.find(item => item.id === selected) || leads[0];
  $('#count').textContent = leads.length;
  $('#experiment').hidden = !current;
  if (!current) {
    $('#leads').replaceChildren(node('p', 'No matching leads. Choose another filter.'));
    return;
  }
  if (!view || current.id !== selected) view = current.validation ? 'validation' : 'report';
  const changed = current.id !== selected;
  selected = current.id;
  if (changed && location.hash) updateLink();
  $('#leads').replaceChildren(...leads.map(lead => {
    const button = node('button', null, 'lead');
    button.setAttribute('aria-pressed', lead.id === selected);
    button.onclick = () => selectLead(lead);
    const line = node('div', null, 'row');
    const verdict = latestVerdict(lead);
    const label = node('span', lead.ready ? 'Skill ready' : lead.track === 'review' ? 'Needs review' : outcomes[verdict] || 'Needs test');
    label.dataset.verdict = verdict;
    line.append(node('time', (lead.url ? 'X · ' : '') + date(lead.date)), label);
    button.append(node('strong', lead.title), line);
    return button;
  }));
  $('#origin').textContent = (current.url ? 'X lead · Unverified' : 'Starter lead') + ' · ' + date(current.date);
  $('#links').replaceChildren();
  for (const [label, url] of [['Post on X ↗',current.url],['Source ↗',current.source]]) {
    if (!url || !url.startsWith('https://')) continue;
    const link = node('a',label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    $('#links').append(link);
  }
  $('#title').textContent = current.title;
  $('#summary').textContent = current.summary;
  workbench(current);
  $('#review').hidden = current.track !== 'review';
  $('#test').hidden = role !== 'tester' || !local || !!current.validation || current.track === 'review';
  $('#test').disabled = !!data.activity;
  $('#test').textContent = current.report ? 'Repeat comparison' : 'Run local comparison';
  $('#download').href = local ? '/api/scout/' + selected + '/report.json' : '/scout/briefs.json';
  $('#download').textContent = local ? 'Export evidence ↓' : 'Download four reports ↓';
  $('#results').hidden = !current.report;
  $('#booking').hidden = !current.report || !local;
  if (!current.report) return;
  $('#batches').hidden = !current.validation;
  if (!current.validation) view = 'report';
  for (const button of views) button.setAttribute('aria-pressed', button.dataset.view === view);
  comparison(current[view]);
  if (local) booking(current);
}

function comparison(report) {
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

function booking(lead) {
  const {receipt, ready} = lead;
  const root = '/api/scout/' + lead.id;
  $('#pass').textContent = 'Local emulator · ' + (data.balance == null ? '8 initial test RPRS' : data.balance + ' test RPRS left');
  $('#book').disabled = !!data.activity || data.balance === 0;
  $('#receipt').hidden = !receipt;
  $('#book').hidden = !!receipt;
  $('#open').hidden = $('#skill').hidden = !ready;
  if (!receipt) {
    $('#offer').textContent = 'Does it hold up on fresh cases?';
    $('#terms').textContent = data.balance === 0 ? 'This session has no test credits left. Restart the lab for a fresh emulator.'
      : 'Book eight more trials. A complete report automatically pays 0.85 and burns 0.15 test RPRS, even if the idea fails. No real funds are used.';
    return;
  }
  $('#offer').textContent = ready ? 'A tested motion is ready.' : 'No skill released.';
  $('#terms').textContent = ready ? 'Both batches improved on the baseline with four clean candidate placements. Review the final example in the simulator before saving it.'
    : 'A skill requires an improvement and four clean candidate placements in each batch. You can still inspect both reports.';
  $('#open').href = '/lab/?research=' + lead.id + '#skills';
  $('#skill').href = root + '/skill.json';
  $('#exact').href = root + '/validation.json';
  const fields = [['Local chain',receipt.chainId], ['Booking',receipt.booking],['Paid to operator',receipt.paid + ' test RPRS'],
    ['Burned',receipt.burned + ' test RPRS'], ['Contract',receipt.contract], ['Result hash',receipt.resultHash],
    ...receipt.txs.map(tx => [tx.action,tx.hash])];
  $('#receipt dl').replaceChildren(...fields.flatMap(([label,value]) => [node('dt',label),node('dd',value)]));
}

function alertUser(error) {
  const el = settings.open ? $('#form-error') : $('#message');
  el.hidden = false;
  el.textContent = error.message;
}

async function refresh() {
  clearTimeout(timer);
  const request = ++version;
  const next = local ? await api('/api/scout') : {leads:await measurements('/api/research', '/scout/briefs.json')};
  if (request !== version) return;
  if (data?.activity?.op === 'book' && next.leads.find(l => l.id === selected)?.validation) view = 'validation';
  const unchanged = data && JSON.stringify(data) === JSON.stringify(next);
  data = next;
  if (!unchanged) render();
  if (local) timer = setTimeout(() => refresh().catch(alertUser), data.activity ? 550 : 15000);
}

async function command(payload) {
  try {
    await api('/api/scout',payload);
    if (settings.open) settings.close();
    if (payload.op === 'book') view = 'validation';
    await refresh();
  } catch (error) {
    alertUser(error);
  }
}

$('#options').onclick = () => {
  $('#connect').hidden = data.configured;
  $('#schedule').hidden = !data.configured;
  $('#minutes').value = data.interval;
  $('#auto-research').checked = data.auto_research;
  $('#auto-research').disabled = !data.interval;
  $('#provider').textContent = data.model + ' · X and Web Search · ' + data.used + ' of ' + data.limit + ' searches used today';
  $('#form-error').textContent = '';
  settings.showModal();
};
$('#close').onclick = () => settings.close();
settings.onclose = () => { $('#key').value = ''; };
$('#connect').onsubmit = e => {
  e.preventDefault();
  command({op:'key',key:$('#key').value.trim()});
};
$('#disconnect').onclick = () => command({op:'disconnect'});
$('#minutes').onchange = () => {
  $('#auto-research').disabled = $('#minutes').value === '0';
};
$('#schedule').onsubmit = e => {
  e.preventDefault();
  command({op:'watch',minutes:Number($('#minutes').value),auto_research:$('#auto-research').checked});
};
$('#scan').onclick = () => command({op:'scan'});
$('#manage').onclick = () => $('#options').click();
$('#check-sources').onclick = () => data.configured ? command({op:'research',id:selected}) : $('#options').click();
for (const button of document.querySelectorAll('[data-copy]')) button.onclick = async () => {
  const text = $('#' + button.dataset.copy);
  try {
    await navigator.clipboard.writeText(text.textContent);
    $('#copied').textContent = button.dataset.copy === 'post' ? 'Post copied.' : 'Brief copied.';
  } catch {
    window.getSelection().selectAllChildren(text);
    $('#copied').textContent = 'Text selected. Use your device’s Copy command.';
  }
};
$('#test').onclick = () => command({op:'test',id:selected});
$('#book').onclick = () => command({op:'book',id:selected});
$('#filter').onchange = () => { view = null; render(); };
$('#back').onclick = () => {
  $('.controls').scrollIntoView();
  $('#filter').focus({preventScroll:true});
};
window.addEventListener('hashchange', () => {
  const lead = data?.leads.find(item => item.id === location.hash.slice(1));
  if (!lead) return;
  $('#filter').value = 'all';
  selectLead(lead);
});
for (const button of views) button.onclick = () => { view = button.dataset.view; render(); };

try {
  if (!document.documentElement.hasAttribute('data-static')) local = (await api('/api/health')).scout === true;
  if (!local) {
    for (const option of document.querySelectorAll('#filter option[data-local]')) option.remove();
  }
  const requested = selected;
  if (showTrials) view = 'report';
  await refresh();
  if (requested && requested === selected) {
    $('#details').open = showTrials;
    await document.fonts.ready;
    showExperiment(showTrials || params.has('role'));
  }
} catch (error) {
  alertUser(error);
}
