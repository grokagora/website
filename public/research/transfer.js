(() => {
  const panel = document.querySelector('#california');
  const data = JSON.parse(panel.querySelector('#transfer-data').textContent);
  const review = panel.querySelector('#window');
  const budget = panel.querySelector('#budget');
  const metric = panel.querySelector('#metric');
  const rows = panel.querySelectorAll('.changes tbody tr');
  const totals = panel.querySelectorAll('.counts tbody tr');
  const change = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero' });
  const count = new Intl.NumberFormat('en-US');

  function compare() {
    const samples = data[review.value][budget.value][metric.value];
    samples.forEach((values, i) => {
      const row = rows[i];
      const linear = values[1] - values[0];
      const trees = values[3] - values[2];
      row.cells[1].textContent = change.format(linear).replace('-', '−');
      row.cells[3].textContent = change.format(trees);
      values.forEach((value, j) => {
        totals[i].cells[j + 1].textContent = count.format(value);
      });
      const plot = row.querySelector('.pair');
      const line = plot.querySelector('line');
      const x1 = (linear + 200) / 7 + '%';
      const x2 = (trees + 200) / 7 + '%';
      plot.style.setProperty('--linear', x1);
      plot.style.setProperty('--trees', x2);
      line.setAttribute('x1', x1);
      line.setAttribute('x2', x2);
    });

    const wins = samples.filter(([a, b]) => b > a).length;
    const losses = samples.filter(([a, b]) => b < a).length;
    const ties = samples.length - wins - losses;
    const results = [];
    if (wins) results.push('gained in ' + wins);
    if (losses) results.push('lost in ' + losses);
    if (ties) results.push('tied in ' + ties);
    const outcome = wins === 5
      ? 'Both models reached more marks in all five samples.'
      : losses === 5
        ? 'Boosted trees reached more marks and logistic regression reached fewer in all five samples.'
        : 'Boosted trees gained in all five samples. Logistic regression ' +
          new Intl.ListFormat('en-US').format(results) + '.';
    panel.querySelector('output').value = outcome;
  }

  panel.querySelector('.filters').addEventListener('change', compare);
  compare();
  panel.querySelector('.filters').hidden = false;
  panel.querySelector('.default-view').hidden = true;
  panel.querySelector('.changes').classList.add('plotted');
})();
