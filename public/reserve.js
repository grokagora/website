import { api, openBounties } from '/participate/bounties.js?v=bc36a76b';

const panel = document.querySelector('[data-reserve]');
const symbol = document.querySelector('#reserve-symbol').textContent;
const date = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC'
});

// The funding receipt anchors the fallback to the post-allocation balance.
const recorded = {
  block: 140919165, timestamp: 1797574632, count: 2, burned: '0',
  balance: '215902.444863307406681791', bought: '6215902.444863307406681791',
  spent: '0.026331895310878282'
};

function decimal(value) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,77})(\.\d{1,18})?$/.test(value);
}

function amount(value) {
  const [whole, fraction] = value.split('.');
  return BigInt(whole).toLocaleString('en-US') + (fraction ? '.' + fraction : '');
}

function validate({ chain, symbol: ticker, balance, bought, burned, spent, count, block, timestamp }) {
  if (chain !== 4663 || '$' + ticker !== symbol || ![balance, bought, burned, spent].every(decimal) ||
      ![count, block, timestamp].every(n => Number.isSafeInteger(n) && n > 0) ||
      timestamp * 1000 > Date.now() + 300000) {
    throw new Error('Unexpected reserve data');
  }
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

async function read(url) {
  const response = await fetch(url, {
    cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Live data unavailable');
  return response.json();
}

function showBounties(calls) {
  const count = calls.length;
  const total = calls.reduce((sum, call) => sum + Number(call.amount), 0);
  panel.querySelector('.eyebrow').textContent = count === 1 ? '1 open research bounty' :
    count ? count + ' open research bounties' : 'No open research bounties';
  panel.querySelector('[data-awards]').textContent = compact.format(total);
  const terms = panel.querySelector('[data-terms]');
  if (!count) {
    terms.textContent = 'You can still submit an independent check for unpaid review.';
  } else {
    const uniform = calls.every(call => call.amount === calls[0].amount);
    const prize = uniform ? compact.format(calls[0].amount) : 'the listed award';
    terms.textContent = 'Confirm or refute a result. The first independent, reproducible entry for each study earns ' + prize + '.';
  }
}

async function loadBounties() {
  try {
    const result = await read(api);
    if ('$' + result.symbol !== symbol) throw new Error('Unexpected symbol');
    const calls = openBounties(result);
    showBounties(calls);
    if (calls.length) {
      const closes = Math.min(...calls.map(call => call.closes));
      setTimeout(loadBounties, Math.min(2147483647, closes * 1000 - Date.now()));
    }
  } catch {
    panel.querySelector('.eyebrow').textContent = 'Research bounties';
    panel.querySelector('[data-awards]').textContent = '—';
    panel.querySelector('[data-terms]').textContent = 'Live awards are unavailable. Check current calls before starting a replication.';
  }
}

function snapshot(data) {
  const { balance, bought, burned, spent, count, block, timestamp } = data;
  const rows = document.createElement('dl');
  function row(label, ...values) {
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.append(...values);
    rows.append(term, detail);
  }
  const link = document.createElement('a');
  link.href = 'https://robinhoodchain.blockscout.com/block/' + block;
  link.textContent = 'Robinhood Chain block ' + block.toLocaleString('en-US');
  const time = document.createElement('time');
  time.dateTime = new Date(timestamp * 1000).toISOString();
  time.textContent = date.format(timestamp * 1000) + ' UTC';
  row('Available reserve', amount(balance) + ' ' + symbol);
  row('Total bought', amount(bought) + ' ' + symbol);
  row('Burned from reserve', amount(burned) + ' ' + symbol);
  row('Total spent', amount(spent) + ' ETH');
  row('Buybacks', count.toLocaleString('en-US'));
  row(data === recorded ? 'Recorded at' : 'Finalized at', link, ' · ', time);
  return rows;
}

async function loadReserve() {
  const purchases = panel.querySelector('[data-bought]');
  if (!purchases) panel.replaceChildren(snapshot(recorded));
  try {
    const data = await read(api + '/reserve');
    validate(data);
    if (data.block < recorded.block) return;
    if (purchases) {
      purchases.textContent = 'Total bought back · ' + compact.format(data.bought) + ' tokens';
    } else {
      panel.replaceChildren(snapshot(data));
    }
  } catch {
    if (!purchases) panel.append('Latest totals unavailable. Showing the balance after the first six awards were funded.');
  }
}

if (panel.dataset.reserve === 'headline') loadBounties();
loadReserve();
