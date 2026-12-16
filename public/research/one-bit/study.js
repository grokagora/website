(() => {
  const count = new Intl.NumberFormat('en-US').format;
  const panel = document.querySelector('#comparison');
  const sites = JSON.parse(document.querySelector('#pair-data').textContent);
  const sensor = panel.querySelector('#sensor');
  const budget = panel.querySelector('#budget');
  const references = {
    power: 'normalized band power',
    energy: 'peak band energy',
    welch: 'a power ratio using Welch’s method'
  };

  function showComparison() {
    const row = sites[sensor.value][budget.value];
    const {bits, full, both} = row;
    const maximum = Math.max(bits, full);
    const percent = ratio => (100 * ratio).toFixed(1) + '%';
    panel.style.setProperty('--common', 100 * both / maximum + '%');
    panel.style.setProperty('--one', 100 * (bits - both) / maximum + '%');
    panel.style.setProperty('--full', 100 * (full - both) / maximum + '%');
    panel.querySelector('#one-total').textContent = count(bits);
    panel.querySelector('#full-total').textContent = count(full);
    panel.querySelector('#shared').textContent = count(both);
    panel.querySelector('#one-only').textContent = count(bits - both);
    panel.querySelector('#full-only').textContent = count(full - both);
    panel.querySelector('#pair-summary').value =
      'The index reached ' + percent(bits / full) + ' as many marks and kept ' +
      percent(both / full) + ' of the full signal’s matches.';
    panel.querySelector('#context').textContent = 'Each list has ' + count(row.selected) +
      ' clips. The strongest full-signal comparison here used ' + references[row.method] + '.';
  }
  panel.querySelector('.filters').addEventListener('change', showComparison);
  showComparison();
  panel.querySelector('.filters').hidden = false;
  panel.querySelector('#default-plot').hidden = true;

  const run = document.querySelector('#run');
  const result = document.querySelector('#result');
  const progress = document.querySelector('#progress');
  const stages = {
    download: 'Downloading the 4.41 MB index…',
    unpack: 'Unpacking and checking the index…',
    score: 'Scoring the clips…',
    verify: 'Checking the scores against the independent calculation…'
  };
  const time = ms => ms >= 1000 ? (ms / 1000).toFixed(2) + ' s' : ms.toFixed(1) + ' ms';

  function calculate() {
    run.disabled = true;
    run.textContent = 'Running';
    result.className = '';
    result.value = 'Starting calculation…';
    progress.hidden = false;
    progress.removeAttribute('value');
    let worker;

    function finish(ok, text) {
      worker?.terminate();
      progress.hidden = true;
      run.disabled = false;
      run.textContent = ok ? 'Run again' : 'Try again';
      result.className = ok ? 'verified' : 'error';
      result.value = text;
    }

    try {
      worker = new Worker('/research/one-bit/scan.js');
      worker.onerror = () => finish(false, 'The calculation stopped. Please retry or use the offline replay.');
      worker.onmessage = ({data}) => {
        if (data.type === 'error') {
          finish(false, data.message);
        } else if (data.type === 'progress') {
          if (data.stage === 'score' || data.stage === 'verify') progress.value = data.clips;
          result.value = data.stage === 'score' && data.clips
            ? count(data.clips) + ' of ' + count(progress.max) + ' clips scored'
            : stages[data.stage];
        } else if (data.type === 'done') {
          finish(true, count(data.clips) + ' scores verified\n' +
            time(data.ms) + ' scoring · ' + time(data.totalMs) + ' total');
        }
      };
      worker.postMessage('run');
    } catch {
      finish(false, 'This browser could not start the calculation. The offline replay is available below.');
    }
  }

  run.parentElement.hidden = false;
  if (typeof Worker === 'function' && typeof DecompressionStream === 'function' && window.crypto?.subtle) {
    run.addEventListener('click', calculate);
  } else {
    run.hidden = true;
    result.value = 'This browser lacks a feature needed for the score check. Try the offline replay below.';
  }
})();

(() => {
  const selector = document.querySelector('#transfer-budget');
  const summary = document.querySelector('#transfer-summary');
  const groups = document.querySelector('#site-results').tBodies;
  const number = cell => Number(cell.textContent.replaceAll(',', ''));

  for (const group of groups) {
    for (const heading of group.querySelectorAll('th[scope="row"]')) {
      const row = heading.parentElement;
      const marks = number(row.cells[1]);
      if (!marks) continue;
      for (const cell of [row.cells[2], row.cells[3]]) {
        cell.style.setProperty('--share', 100 * number(cell) / marks + '%');
      }
    }
  }

  function showSites() {
    for (const group of groups) {
      group.hidden = group.dataset.budget !== selector.value;
      if (!group.hidden) summary.value = group.dataset.summary;
    }
  }

  selector.addEventListener('change', showSites);
  showSites();
  selector.parentElement.hidden = false;
  summary.hidden = false;
})();

(() => {
  const panel = document.querySelector('#pacific');
  const controls = panel.querySelector('.filters');
  const stations = panel.querySelector('#station-set');
  const unit = panel.querySelector('#station-unit');
  function showStations() {
    const group = stations.value + '-' + unit.value;
    for (const rows of panel.querySelectorAll('tbody')) {
      rows.hidden = rows.dataset.group !== group;
    }
  }
  controls.addEventListener('change', showStations);
  showStations();
  controls.hidden = false;
})();
