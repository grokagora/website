const api = 'https://grokagora-research.onrender.com/api/participate';
const token = '0x4fBA23FDd30f707C515Ea23630bE452616B7360B';
const explorer = 'https://robinhoodchain.blockscout.com';
const choices = { sensor: 'Introduce small sensor errors', heights: 'Try unfamiliar divider heights' };
const $ = selector => document.querySelector(selector);
const now = () => Math.floor(Date.now() / 1000);
const address = /^0x[0-9a-f]{40}$/i;
const txHash = /^0x[0-9a-f]{64}$/i;
const date = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'
});

let info;
let session;
let busy = false;
let loading = false;
let vote;
let closeTimer;

function el(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function status(node, text, error = false) {
  node.textContent = text;
  node.toggleAttribute('data-error', error);
}

function when(seconds) {
  return date.format(seconds * 1000) + ' UTC';
}

function amount(value) {
  const [whole, fraction] = String(value).split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? '.' + fraction : '') + ' ' + info.symbol;
}

async function request(path = '', body) {
  const options = { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30000) };
  if (body) Object.assign(options, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const response = await fetch(api + path, options);
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(result.error || 'The lab could not process this request.');
  return result;
}

function controls() {
  const open = info?.poll.open && info.poll.closes > now();
  $('#connect').disabled = busy;
  $('#close').disabled = busy;
  $('#reload-bounties').disabled = $('#reload').disabled = busy || loading;
  $('#refresh').disabled = busy || loading;
  for (const form of document.querySelectorAll('form')) {
    const locked = busy || loading || !info || (form.dataset.action === 'vote' && (!open || vote));
    form.querySelector('button[type="submit"]').disabled = Boolean(locked);
    for (const fields of form.querySelectorAll('fieldset, input[name="tx"]')) {
      fields.disabled = Boolean(locked);
    }
  }
  $('#poll-status').textContent = info ? (open ? 'Voting open' : 'Voting closed') : 'Advisory poll';
  $('#deadline').textContent = open ? 'Closes' : 'Closed';
}

function renderPoll() {
  const { poll } = info;
  $('#block').textContent = 'Block ' + poll.block.toLocaleString('en-US');
  $('#block').href = explorer + '/block/' + poll.block;
  for (const [id, seconds] of [['snapshot', poll.timestamp], ['closes', poll.closes]]) {
    $('#' + id).dateTime = new Date(seconds * 1000).toISOString();
    $('#' + id).textContent = when(seconds);
  }
  $('#poll-times').hidden = false;
  $('#voters').textContent = poll.voters + (poll.voters === 1 ? ' wallet' : ' wallets');
  const total = Number(poll.tallies.sensor) + Number(poll.tallies.heights);
  for (const option of document.querySelectorAll('#ballot .choice')) {
    const input = option.querySelector('input');
    const value = poll.tallies[input.value];
    const meter = option.querySelector('.meter');
    meter.hidden = !total;
    meter.firstElementChild.style.width = (total ? 100 * Number(value) / total : 0) + '%';
    option.querySelector('.tally').textContent = amount(value);
    if (vote) input.checked = vote.choice === input.value;
  }
}

function openBounties(result) {
  const calls = result.bounties === undefined ? [result.bounty].filter(Boolean) : result.bounties;
  if (!Array.isArray(calls)) throw new Error('Invalid bounty list.');
  const ids = new Set();
  for (const call of calls) {
    if (typeof call.id !== 'string' || !/^[0-9a-f]{24}$/.test(call.id) || ids.has(call.id) ||
        typeof call.title !== 'string' || call.title.trim().length < 3 || call.title.length > 120 ||
        typeof call.terms !== 'string' || !call.terms.trim() || !Number.isSafeInteger(call.closes) ||
        !/^\d+(\.\d{1,18})?$/.test(call.amount) || !(Number(call.amount) > 0)) {
      throw new Error('Invalid bounty terms.');
    }
    ids.add(call.id);
  }
  return calls.filter(call => call.closes > now());
}

function entryChanged() {
  const id = $('#review-options input:checked')?.value;
  const call = info?.bounties.find(item => item.id === id);
  const study = $('#replication input[name=study]');
  if (call) {
    if (!study.readOnly) study.dataset.draft = study.value;
    study.value = call.title;
  } else if (study.readOnly) {
    study.value = study.dataset.draft || '';
    delete study.dataset.draft;
  }
  study.readOnly = Boolean(call);
  status($('#entry-summary'), call ? 'Funded entry · ' + amount(call.amount) :
    id === '' ? 'Unpaid review · No award' : 'Choose a review option.');
}

function bountyTerms(call) {
  const details = el('details');
  const summary = el('summary', 'Terms');
  summary.append(el('span', ' for ' + call.title, 'sr'));
  const text = el('p');
  for (const part of call.terms.split(/(https:\/\/grokagora\.com\/[^\s]*)/g)) {
    if (!part.startsWith('https://grokagora.com/')) {
      text.append(part);
      continue;
    }
    const link = el('a', 'Open study ↗');
    link.title = part;
    link.href = part;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    text.append(link);
  }
  details.append(summary, text);
  return details;
}

function renderBounties(previous = []) {
  const options = $('#review-options');
  const selected = options.querySelector('input:checked')?.value;
  const expanded = new Set([...options.querySelectorAll('details[open]')].map(node =>
    node.parentElement.querySelector('input').value));
  options.replaceChildren();
  const calls = info.bounties;
  $('#bounty-status').textContent = calls.length ?
    calls.length + (calls.length === 1 ? ' open bounty' : ' open bounties') : 'No open bounties';

  for (const call of [...calls, null]) {
    const row = el('div', '', 'call');
    const label = el('label', '', 'choice');
    const input = document.createElement('input');
    const value = call?.id ?? '';
    Object.assign(input, { name: 'bounty', type: 'radio', value, required: true });
    const copy = el('span');
    label.append(input, copy);
    row.append(label);
    if (call) {
      const old = previous.find(item => item.id === value);
      const same = old && ['title', 'amount', 'terms', 'created', 'closes'].every(key => call[key] === old[key]);
      input.checked = value === selected && same;
      const closes = el('time', 'Closes ' + when(call.closes));
      closes.dateTime = new Date(call.closes * 1000).toISOString();
      copy.append(el('strong', call.title), el('span', amount(call.amount), 'reward'), closes);
      const details = bountyTerms(call);
      details.open = expanded.has(value);
      row.append(details);
    } else {
      input.checked = selected === '';
      copy.append(el('strong', 'Unpaid review'), el('span', 'Submit any study without applying for an award.'));
    }
    options.append(row);
  }
  entryChanged();
  if (selected && !options.querySelector('input:checked')) {
    status($('#entry-summary'), 'Your bounty closed or its terms changed. Choose a review option again.', true);
  }
}

function checkEntry(data) {
  if (data.bounty === '') return;
  const call = info?.bounties.find(item => item.id === data.bounty);
  if (!call || call.closes <= now() || call.title !== data.study ||
      $('#review-options input:checked')?.value !== call.id) {
    throw new Error('This bounty is unavailable or has changed. Check the terms and select a review option again.');
  }
}

function deadlines() {
  clearTimeout(closeTimer);
  const time = now();
  const expiry = [info?.poll.closes];
  if (info) {
    const previous = info.bounties;
    info.bounties = previous.filter(call => call.closes > time);
    if (previous.length !== info.bounties.length) renderBounties(previous);
    for (const call of info.bounties) expiry.push(call.closes);
  }
  for (const instructions of document.querySelectorAll('[data-expires]')) {
    const end = Number(instructions.dataset.expires);
    if (end > time) {
      expiry.push(end);
      continue;
    }
    instructions.textContent = 'This quote has expired. Do not send funds. If you paid before expiry, you can still submit proof.';
    delete instructions.dataset.expires;
  }
  controls();
  const next = Math.min(...expiry.filter(t => t > time));
  if (Number.isFinite(next)) closeTimer = setTimeout(deadlines, Math.min(2147483647, (next - time) * 1000));
}

async function refresh() {
  loading = true;
  controls();
  status($('#service'), 'Loading the poll and bounty terms…');
  try {
    const result = await request();
    if (result.chain !== 4663 || result.token?.toLowerCase() !== token.toLowerCase() ||
        !result.symbol || result.poll?.id !== 'divider-1') {
      throw new Error('Unexpected token or experiment.');
    }
    const previous = info?.bounties;
    result.bounties = openBounties(result);
    info = result;
    renderPoll();
    if (JSON.stringify(previous) !== JSON.stringify(info.bounties)) renderBounties(previous);
    status($('#service'), '');
    $('#refresh').hidden = true;
  } catch {
    info = null;
    $('#poll-times').hidden = true;
    $('#voters').textContent = '';
    document.querySelectorAll('.tally').forEach(node => node.textContent = '');
    document.querySelectorAll('.meter').forEach(node => node.hidden = true);
    $('#bounty-status').textContent = 'Bounty status unavailable';
    $('#review-options').replaceChildren();
    entryChanged();
    status($('#entry-summary'), 'Refresh calls to load the latest terms.', true);
    status($('#service'), 'Live data unavailable. Retry to load voting and submission details.', true);
    $('#refresh').hidden = false;
  } finally {
    loading = false;
    deadlines();
  }
}

function closeInbox() {
  $('#messages').replaceChildren();
  $('#close').hidden = true;
  $('[data-action="inbox"] button[type="submit"]').textContent = 'Sign to open inbox';
  status($('[data-action="inbox"] [role="status"]'), '');
}

function disconnect() {
  if (!session) return;
  for (const event of ['accountsChanged', 'disconnect']) session.provider.removeListener?.(event, disconnect);
  session = null;
  vote = null;
  closeInbox();
  for (const form of document.querySelectorAll('form')) {
    form.reset();
    status(form.querySelector('[role="status"]'), '');
  }
  $('#connect span').textContent = 'Connect wallet';
  status($('#session'), 'Wallet disconnected from this page.');
  controls();
}

async function connect() {
  if (session) return session;
  const provider = window.ethereum;
  if (!provider?.request) throw new Error('Open this page in a browser with an Ethereum wallet. You can still read the studies and poll.');
  const [account] = await provider.request({ method: 'eth_requestAccounts' });
  if (!address.test(account)) throw new Error('Select an account in your wallet and retry.');
  const wallet = account.toLowerCase();
  session = { wallet, provider };
  for (const event of ['accountsChanged', 'disconnect']) provider.on?.(event, disconnect);
  $('#connect span').textContent = 'Disconnect';
  status($('#session'), 'Connected · ' + wallet.slice(0, 8) + '…' + wallet.slice(-6));
  return session;
}

function messageOf(wallet, action, data, nonce, expires) {
  return ['grokagora.com', 'Research participation', 'Wallet: ' + wallet, 'Chain ID: 4663',
    'Action: ' + action, 'Data: ' + JSON.stringify(data, Object.keys(data).sort()),
    'Nonce: ' + nonce, 'Expires: ' + expires, 'This signature does not transfer tokens.'].join('\n');
}

async function signed(action, data, output) {
  const current = await connect();
  const { wallet, provider } = current;
  const payload = { wallet, action, data };
  const { message, nonce, expires } = await request('/challenge', payload);
  if (!/^[0-9a-f]{32}$/.test(nonce) || !Number.isSafeInteger(expires) || expires <= now() ||
      expires > now() + 360 || message !== messageOf(wallet, action, data, nonce, expires)) {
    throw new Error('The signature request did not match your submission or expired. Refresh and retry.');
  }
  if (current !== session) return;
  if (action === 'replicate') checkEntry(data);
  status(output, 'Check the action and details in your wallet, then sign the message.');
  const hex = Array.from(new TextEncoder().encode(message), byte => byte.toString(16).padStart(2, '0')).join('');
  const signature = await provider.request({ method: 'personal_sign', params: ['0x' + hex, wallet] });
  if (current !== session) return;
  if (expires <= now()) throw new Error('The signature expired. Sign again to submit.');
  if (action === 'replicate') checkEntry(data);
  status(output, 'Checking the signature with the lab…');
  const result = await request('/submit', { ...payload, nonce, expires, signature });
  if (current === session) return result;
}

function errorMessage(e) {
  if (e.code === 4001) return 'You cancelled the wallet prompt. Nothing was submitted.';
  if (e.code === -32002) return 'A wallet request is already open. Check your wallet.';
  if (e.name === 'TimeoutError' || e instanceof TypeError || e instanceof SyntaxError) {
    return 'Could not confirm the response. Check your inbox before resubmitting.';
  }
  return e.message || 'The request could not be completed.';
}

function payment(item) {
  const quote = item.quote;
  const panel = el('div', '', 'quote');
  panel.append(el('h3', 'Private quote'), el('p', quote.terms));
  const recipient = quote.recipient;
  if (!address.test(recipient) || BigInt(recipient) === 0n || !/^\d+(\.\d{1,18})?$/.test(quote.amount) ||
      !(Number(quote.amount) > 0) || !Number.isSafeInteger(quote.expires)) {
    panel.append(el('p', 'Incomplete payment details. Do not send funds.'));
    return panel;
  }
  const fields = el('dl');
  for (const [key, value] of [['Amount', amount(quote.amount)], ['Network', 'Robinhood Chain · 4663'],
    ['Token', token], ['Recipient', recipient], ['Expires', when(quote.expires)]]) {
    const field = el('dd');
    field.append(value.startsWith('0x') ? el('code', value) : value);
    fields.append(el('dt', key), field);
  }
  panel.append(fields);
  if (item.status !== 'quoted' || item.tx) return panel;
  const instructions = el('p');
  instructions.dataset.expires = quote.expires;
  instructions.textContent = 'If you accept the terms, use this same wallet to send the exact token amount directly to the quoted recipient before expiry. There is no escrow. Do not pay twice.';
  const form = el('form');
  form.dataset.action = 'payment';
  form.dataset.id = item.id;
  const label = el('label', 'Payment transaction hash');
  const tx = document.createElement('input');
  Object.assign(tx, { name: 'tx', pattern: '0x[0-9a-fA-F]{64}', required: true, maxLength: 66,
    placeholder: '0x…', autocomplete: 'off', spellcheck: false });
  label.append(tx);
  const button = el('button', 'Sign and submit proof', 'button');
  button.type = 'submit';
  const notice = el('p');
  notice.setAttribute('role', 'status');
  form.append(instructions, el('p', 'Wait for the payment to finalize. This can take about 20 minutes. Submit the transaction hash here, even if the quote has since expired.', 'hint'), label, button, notice);
  panel.append(form);
  return panel;
}

function message(item) {
  const card = el('article');
  const report = item.action === 'replicate';
  const details = el('details');
  const info = item.data;
  details.append(el('summary', 'Your submission'),
    el('p', report ? info.study : info.question), el('p', report ? info.summary : info.deliverables));
  if (report) details.append(el('p', info.evidence));
  card.append(el('p', when(item.created) + ' · ' + item.status, 'label'),
    el('h3', report ? 'Replication review' : 'Research commission'), el('p', 'Receipt ' + item.id, 'hint'), details);
  if (item.note) card.append(el('p', item.note));
  if (!report && item.quote) card.append(payment(item));
  for (const [key, value] of [['Payment', item.tx], ['Settlement', item.settlement]]) {
    if (!txHash.test(value)) continue;
    const link = el('a', key + ' on Robinhood Chain ↗');
    link.href = explorer + '/tx/' + value;
    const line = el('p');
    line.append(link);
    card.append(line);
  }
  return card;
}

function showInbox(result) {
  const messages = $('#messages');
  messages.replaceChildren();
  if (result.vote) {
    vote = result.vote;
    renderPoll();
    messages.append(el('p', 'Your vote · ' + choices[vote.choice] + ' · ' + amount(vote.weight)));
  }
  if (!result.items.length) messages.append(el('p', 'No evidence submissions or commissions yet.'));
  for (const item of result.items) messages.append(message(item));
  $('#close').hidden = false;
  $('[data-action="inbox"] button[type="submit"]').textContent = 'Sign to refresh';
  deadlines();
}

function submission(form) {
  const data = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  for (const field of form.querySelectorAll('[minlength]')) {
    if (data[field.name].length < field.minLength) {
      field.focus();
      throw new Error('Enter at least ' + field.minLength + ' characters, excluding surrounding spaces.');
    }
  }
  switch (form.dataset.action) {
    case 'vote':
      if (!info.poll.open || info.poll.closes <= now()) throw new Error('This poll has closed.');
      data.poll = info.poll.id;
      break;
    case 'replicate': {
      const url = new URL(data.evidence);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use an HTTPS link without credentials.');
      checkEntry(data);
      break;
    }
    case 'payment':
      data.id = form.dataset.id;
      break;
  }
  return data;
}

document.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const action = form.dataset.action;
  if (!info || busy || loading || !action) return;
  const output = form.querySelector('[role="status"]');
  try {
    const data = submission(form);
    busy = true;
    controls();
    form.setAttribute('aria-busy', 'true');
    status(output, session ? 'Preparing your message…' : 'Connect a wallet to continue.');
    if (action === 'replicate' && data.bounty) {
      await refresh();
      checkEntry(data);
    }
    const result = await signed(action, data, output);
    if (!result) return;
    if (action === 'inbox') {
      showInbox(result);
      status(output, 'Inbox opened for ' + session.wallet.slice(0, 8) + '…' + session.wallet.slice(-6));
    } else if (action === 'vote') {
      vote = result;
      status(output, 'Vote recorded · ' + choices[result.choice] + ' · ' + amount(result.weight));
      await refresh();
    } else if (action === 'payment') {
      status(output, 'Payment proof received. Sign to refresh your inbox for the latest status.');
      form.replaceWith(output);
    } else {
      form.reset();
      status(output, 'Received · ' + result.id + '. ');
      const link = el('a', 'Check your inbox');
      link.href = '#inbox';
      output.append(link, ' with the same wallet for a reply.');
    }
  } catch (e) {
    status(output, errorMessage(e), true);
  } finally {
    busy = false;
    form.removeAttribute('aria-busy');
    controls();
  }
});

$('#connect').onclick = async () => {
  if (session) return disconnect();
  busy = true;
  controls();
  try {
    await connect();
  } catch (e) {
    status($('#session'), errorMessage(e), true);
  } finally {
    busy = false;
    controls();
  }
};

$('#close').onclick = closeInbox;
$('#refresh').onclick = $('#reload').onclick = $('#reload-bounties').onclick = refresh;
$('#review-options').onchange = entryChanged;
$('#replication').onreset = () => {
  delete $('#replication input[name=study]').dataset.draft;
  queueMicrotask(entryChanged);
};
window.addEventListener('pagehide', disconnect);
window.addEventListener('pageshow', deadlines);
refresh();
