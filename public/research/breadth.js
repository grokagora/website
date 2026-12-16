(() => {
  const panel = document.querySelector('#casey-dates');
  const data = JSON.parse(panel.querySelector('#breadth-data').textContent);
  const observer = panel.querySelector('#date-observer');
  const model = panel.querySelector('#date-model');
  const input = panel.querySelector('#date-input');
  const totals = panel.querySelectorAll('#breadth-counts thead span');
  const counts = panel.querySelectorAll('#breadth-counts tbody tr');
  const means = panel.querySelectorAll('#breadth-random tbody tr');
  const format = new Intl.NumberFormat('en-US');

  function compare() {
    const report = data[observer.value];
    const sample = report[model.value][input.value];
    [report.marks, report.days, report.days].forEach((total, i) => {
      totals[i].textContent = format.format(total);
    });
    sample.counts.forEach((values, i) => {
      values.forEach((value, j) => {
        counts[i].cells[j + 1].textContent = format.format(value);
        means[i].cells[j + 1].textContent = report.random[i][j].toFixed(2);
      });
    });

    const gain = sample.counts[1][0] - sample.counts[0][0];
    let dates = 'It covered the same dates.';
    if (sample.added) {
      dates = 'It added ' + sample.added + (sample.added === 1 ? ' date' : ' dates') + ' and lost ' + sample.lost + '.';
    } else if (sample.lost) {
      dates = 'It lost ' + sample.lost + (sample.lost === 1 ? ' date.' : ' dates.');
    }
    panel.querySelector('output').value = 'Whole-recording review reached ' + gain +
      ' more marks than ten-minute quotas. ' + dates;
  }

  panel.querySelector('.filters').addEventListener('change', compare);
  compare();
  panel.querySelector('.filters').hidden = false;
  panel.querySelector('.default-view').hidden = true;
})();
