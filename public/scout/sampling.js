// Inclusive physics steps from research/scout-contact.csv at ccde5cc65d.
// Rows follow the four published pairs of methods, with four lifts per row.
const methods = [
  ['Raw reading', [[[1028,1075]], [], [], [[1056,1066],[1074,1113],[1117,1119],[1123],[1125],[1128,1129],[1134]]]],
  ['Calibrated reading', [[], [], [], []]],
  ['Fixed replay', [[], [], [], [[1058,1064],[1071,1111],[1119,1120],[1124],[1129],[1133]]]],
  ['Relative lift', [[], [], [], []]],
  ['Fixed (local test)', [[], [], [], []]],
  ['Local clearance', [[], [[1087,1089]], [[1065,1068],[1072,1073],[1076,1077],[1080,1081]], []]],
  ['Fixed (adaptive test)', [[], [], [], []]],
  ['Adaptive clearance', [[], [[1088,1089]], [[1061,1068]], [[1080,1097]]]]
];

export function sampleContacts(step) {
  return methods.map(([, trials]) => trials.map(ranges => ranges.some(([first, last = first]) => {
    // The first sample at or after the interval starts must still be in it.
    const command = Math.ceil((first - step) / 20);
    return command * 20 + step <= last;
  })));
}

export function showSampling(section) {
  const slider = section.querySelector('input');
  const chart = section.querySelector('.samples');
  const table = section.querySelector('table');
  const scores = methods.map(([name, trials], i) => {
    if (i % 2 === 0) table.createTBody();
    const row = table.tBodies[Math.floor(i / 2)].insertRow();
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = name;
    row.append(label);
    const sampled = row.insertCell();
    const full = trials.filter(ranges => !ranges.length).length;
    row.insertCell().textContent = full;
    return {sampled, full};
  });
  const samples = Array.from({length: 20}, (_, i) => sampleContacts(i + 1));
  const counts = samples.map(rows => rows.flat().filter(Boolean).length);
  const bars = counts.map(count => {
    const bar = document.createElement('span');
    bar.style.setProperty('--count', count);
    bar.textContent = count;
    chart.append(bar);
    return bar;
  });

  function update() {
    const time = slider.valueAsNumber;
    const index = time / 2 - 1;
    const hits = counts[index];
    slider.setAttribute('aria-valuetext', time + ' milliseconds into each command');
    section.querySelector('.instant').textContent = time + ' ms';
    section.querySelector('output').textContent = hits + ' of 8 detected · ' + (8 - hits) + ' missed';
    bars.forEach((bar, i) => bar.classList.toggle('selected', i === index));
    samples[index].forEach((row, i) => {
      const {sampled, full} = scores[i];
      const clean = row.filter(contact => !contact).length;
      sampled.textContent = clean;
      sampled.classList.toggle('changed', clean !== full);
    });
  }

  slider.oninput = update;
  chart.onclick = event => {
    const {left, width} = chart.getBoundingClientRect();
    const index = Math.floor((event.clientX - left) * bars.length / width);
    slider.value = (index + 1) * 2;
    slider.focus({preventScroll: true});
    update();
  };
  section.querySelector('button').onclick = () => {
    slider.value = 40;
    update();
  };
  update();
  section.hidden = false;
}
