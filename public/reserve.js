const panel = document.querySelector('[data-reserve]');
const endpoint = 'https://grokagora-research.onrender.com/api/participate/reserve';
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

function headline({ balance, timestamp }) {
  const stamp = new Date(timestamp * 1000);
  const day = stamp.toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
  const value = Number(balance).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 });
  panel.querySelector('.eyebrow').textContent = 'Available reserve · ' + day;
  panel.querySelector('[data-balance]').textContent = value;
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
  const compact = panel.dataset.reserve === 'headline';
  if (!compact) panel.replaceChildren(snapshot(recorded));
  try {
    const response = await fetch(endpoint, {
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Reserve unavailable');
    const data = await response.json();
    validate(data);
    if (data.block < recorded.block) return;
    if (compact) {
      headline(data);
    } else {
      panel.replaceChildren(snapshot(data));
    }
  } catch {
    if (!compact) panel.append('Latest totals unavailable. Showing the balance after the first six awards were funded.');
  }
}

loadReserve();
