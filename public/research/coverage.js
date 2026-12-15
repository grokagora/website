(() => {
  const panel = document.querySelector('#coverage');
  const { current, symmetric } = JSON.parse(panel.querySelector('script').textContent);
  const slider = panel.querySelector('input');
  const diff = symmetric.map((count, i) => count - current[i]);
  const points = diff.map((value, i) => [5 * i, (6000 - value) / 40]);
  const format = new Intl.NumberFormat('en-US');
  const line = points.map(pair => pair.join(',')).join(' ');

  panel.querySelector('.curve').setAttribute('points', line);
  panel.querySelector('.area').setAttribute('points', '0,150 ' + line + ' 500,150');

  function update() {
    const i = slider.valueAsNumber;
    const label = i === 0 ? 'Any overlap' : i + '%';
    const [x, y] = points[i];
    slider.setAttribute('aria-valuetext', label);
    panel.querySelector('output').value = label;
    panel.querySelector('.cursor').setAttribute('transform', 'translate(' + x + ' 0)');
    panel.querySelector('circle').setAttribute('cy', y);
    panel.querySelector('#alone').textContent = format.format(current[i]);
    panel.querySelector('#adjacent').textContent = format.format(symmetric[i]);
    panel.querySelector('#change').textContent = (diff[i] < 0 ? '−' : '+') + format.format(Math.abs(diff[i]));
  }

  slider.addEventListener('input', update);
  update();
  panel.querySelector('.explorer').hidden = false;
  panel.querySelector('.snapshot').hidden = true;
})();
