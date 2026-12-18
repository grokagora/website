import { defaultEffect, distortion, saveArtPreferences } from './distortion.js';

const $ = q => document.querySelector(q);
const scenes = {
  'lift-wide': '/assets/stills/lift-wide.webp',
  'transfer-wide': '/assets/stills/transfer-wide.webp',
  'detour-wide': '/assets/stills/detour-wide.webp',
  'detour-right-wide': '/assets/stills/detour-right-wide.webp',
  crossing: '/assets/crossing.webp',
  forum: '/assets/forum.webp',
};
const captions = {
  mix: $('#description').textContent,
  tear: 'Narrow strips of the scene shift sideways, exposing pale green and copper edges.',
  cipher: 'Groups of hexadecimal characters appear across the illustration and follow your pointer.',
};
const buttons = [...document.querySelectorAll('[data-treatment]')];
const previews = [...document.querySelectorAll('.print')];
const params = new URLSearchParams(location.search);
const initial = params.get('mode');
let mode = Object.hasOwn(captions,initial) ? initial : defaultEffect.mode;
let seed = 872143;
let clean = false;
const layers = previews.map((el,i) => distortion(el.querySelector('canvas'),el.querySelector('img'),{
  mode:i ? buttons[i-1].dataset.treatment : mode, seed,
}));

function settings() {
  return {
    mode: clean ? 'clean' : mode,
    intensity: +$('#amount').value,
    pointerIntensity: +$('#pointer').value,
    motion: $('#pulse').checked,
  };
}
function refresh() {
  const values = settings();
  $('#level').value = values.intensity + '%';
  $('#pointerLevel').value = values.pointerIntensity + '%';
  $('#notice').textContent = values.motion && matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'Your device’s reduced motion setting pauses the animation.' : '';
  $('#original').setAttribute('aria-pressed',clean);
  $('#original').textContent = clean ? 'Enable effect' : 'Disable effect';
  layers[0].update({...values,seed});
  buttons.forEach((button,i) => {
    const current = button.dataset.treatment;
    layers[i+1].update({ ...values, mode:current, seed });
    button.setAttribute('aria-pressed',mode===current);
    if (mode===current) {
      $('#number').textContent = '0'+(i+1)+' / 0'+buttons.length;
      $('#name').textContent = button.querySelector('.label').lastChild.textContent;
      $('#description').textContent = captions[current];
    }
  });
}
function compare(on) {
  document.body.classList.toggle('compare',on);
  $('#compare').setAttribute('aria-pressed',on);
  $('#compare').textContent = on ? 'Edit effect' : 'Compare all';
}
function scene() {
  const key = $('#subject').value;
  document.body.style.setProperty('--ratio',['forum','crossing'].includes(key) ? 3 : 2);
  for (const preview of previews) {
    const img = preview.querySelector('img');
    img.dataset.art = key;
    img.src = scenes[key];
  }
  $('.main-print img').alt = $('#subject').selectedOptions[0].textContent;
}
buttons.forEach(button => button.onclick = () => {
  mode = button.dataset.treatment;
  clean = false;
  compare(false);
  refresh();
  if ($('.top').getBoundingClientRect().top < 0) $('.top').scrollIntoView();
});
$('#original').onclick = () => { clean=!clean; refresh(); };
$('#shuffle').onclick = () => { seed=Math.floor(Math.random()*4294967296); clean=false; refresh(); };
$('#subject').onchange = scene;
$('#amount').oninput = $('#pointer').oninput = () => { clean=false; refresh(); };
$('#pulse').onchange = refresh;
$('#compare').onclick = () => compare(!document.body.classList.contains('compare'));
function save() {
  try {
    saveArtPreferences(settings());
    $('#notice').textContent = 'Preferences saved in this browser.';
  } catch {
    $('#notice').textContent = 'Your browser can preview this effect, but it can’t save your preferences.';
  }
}
$('#apply').onclick = save;
$('#reset').onclick = () => {
  mode=defaultEffect.mode; clean=false;
  $('#amount').value = defaultEffect.intensity;
  $('#pointer').value = defaultEffect.pointerIntensity;
  $('#pulse').checked = defaultEffect.motion;
  compare(false);
  refresh();
  save();
};
if (Object.hasOwn(scenes,params.get('scene'))) $('#subject').value = params.get('scene');
scene();
compare(params.has('compare'));
refresh();
