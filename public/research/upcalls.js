(() => {
  const panel = document.querySelector('#upcalls');
  const select = panel.querySelector('select');
  const rows = panel.querySelectorAll('tbody tr');
  const groups = JSON.parse(panel.querySelector('script[type="application/json"]').textContent);
  const number = new Intl.NumberFormat('en-US');

  function compare() {
    const { references, slots, hits, candidates } = groups[select.value];
    const passes = [candidates, 0, slots * 2, candidates];
    rows.forEach((row, i) => {
      row.cells[1].textContent = number.format(hits[i]);
      row.cells[2].textContent = number.format(passes[i]);
      row.cells[2].style.setProperty('--share', (100 * passes[i] / candidates) + '%');
    });
    panel.querySelector('output').textContent =
      number.format(slots) + ' review slots · ' + number.format(references) + ' reference calls';
  }

  select.addEventListener('change', compare);
  compare();
  panel.querySelector('label').hidden = false;
})();
