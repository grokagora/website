const panel = document.querySelector('[data-reserve]');
const endpoint = 'https://grokagora-research.onrender.com/api/participate/reserve';
const symbol = document.querySelector('#reserve-symbol').textContent;
const date = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC'
});

function decimal(value) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,77})(\.\d{1,18})?$/.test(value);
}

function amount(value) {
  const [whole, fraction] = value.split('.');
  return BigInt(whole).toLocaleString('en-US') + (fraction ? '.' + fraction : '');
}

function snapshot({ chain, symbol: ticker, balance, bought, spent, count, block, timestamp }) {
  if (chain !== 4663 || '$' + ticker !== symbol || ![balance, bought, spent].every(decimal) ||
      ![count, block, timestamp].every(n => Number.isSafeInteger(n) && n > 0) ||
      timestamp * 1000 > Date.now() + 300000) {
    throw new Error('Unexpected reserve data');
  }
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
  row('Reserve balance', amount(balance) + ' ' + symbol);
  row('Total bought', amount(bought) + ' ' + symbol);
  row('Total spent', amount(spent) + ' ETH');
  row('Buybacks', count.toLocaleString('en-US'));
  row('As of', link, ' · ', time);
  return rows;
}

async function loadReserve() {
  try {
    const response = await fetch(endpoint, {
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Reserve unavailable');
    panel.replaceChildren(snapshot(await response.json()));
  } catch {
    panel.textContent = 'Latest totals unavailable. The figure above records the first buyback only.';
  }
}

loadReserve();
