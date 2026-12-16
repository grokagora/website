(() => {
  const panel = document.querySelector('#california');
  const data = JSON.parse(panel.querySelector('#transfer-data').textContent);
  const budget = panel.querySelector('#budget');
  const metric = panel.querySelector('#metric');
  const rows = panel.querySelectorAll('tbody tr');
  const format = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero' });

  function compare() {
    const pairs = data[budget.value][metric.value];
    pairs.forEach(([linear, trees], i) => {
      const row = rows[i];
      row.cells[1].textContent = format.format(linear).replace('-', '−');
      row.cells[3].textContent = format.format(trees);
      const plot = row.querySelector('.pair');
      plot.style.setProperty('--linear', (linear + 200) / 7 + '%');
      plot.style.setProperty('--trees', (trees + 200) / 7 + '%');
    });
    const wins = pairs.filter(([linear]) => linear > 0).length;
    const losses = pairs.filter(([linear]) => linear < 0).length;
    const outcome = losses === 5
      ? 'In all five samples, boosted trees reached more marks and logistic regression reached fewer.'
      : 'Boosted trees gained in all five samples. Logistic regression gained in ' + wins +
        ', lost in ' + losses + (wins + losses === 5 ? '.' : ' and tied in one.');
    panel.querySelector('output').value = outcome;
  }

  budget.addEventListener('change', compare);
  metric.addEventListener('change', compare);
  compare();
  panel.querySelector('.filters').hidden = false;
  panel.querySelector('.default-view').hidden = true;
  panel.querySelector('table').classList.add('plotted');
})();
