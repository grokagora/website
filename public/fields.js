const sliders = document.querySelectorAll('input[type=range]:is(#reuses,#height,#amount,#pointer)');

function fillSliders() {
  for (const slider of sliders) {
    const fraction = (slider.valueAsNumber - slider.min) / (slider.max - slider.min);
    slider.style.setProperty('--field-fill', fraction * 100 + '%');
  }
}

fillSliders();
for (const slider of sliders) slider.addEventListener('input', fillSliders);
window.addEventListener('pageshow', fillSliders);
document.querySelector('.effect-actions #reset')?.addEventListener('click', () => requestAnimationFrame(fillSliders));

const files = document.querySelector('input#files[type=file]');
if (files) {
  const box = document.createElement('div');
  box.className = 'local-files';
  box.innerHTML = `<span aria-hidden="true">
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M10 13V2m-5 5 5-5 5 5M3 12v5h14v-5"/>
    </svg>Choose files
  </span><output>or drop them here</output>`;
  files.before(box);
  box.append(files);
  files.addEventListener('dragenter', () => box.classList.add('dragging'));
  for (const event of ['dragleave','drop']) files.addEventListener(event, () => box.classList.remove('dragging'));
  const detail = box.querySelector('output');
  files.addEventListener('change', () => {
    const count = files.files.length;
    if (count) detail.textContent = count === 1 ? files.files[0].name : count + ' files';
  });
  document.querySelector('#reset').addEventListener('click', () => { detail.textContent = 'or drop them here'; });
}
