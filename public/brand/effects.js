import { defaultEffect, distortion, saveArtPreferences } from './distortion.js?v=c4e3f921';
import { cubeFinishes } from '/cube.js?v=46ba4168';
import { viewer } from '/viewer.js?v=5cf9777a';

const $ = q => document.querySelector(q);
const scenes = {
  'lift-wide': '/assets/stills/lift-wide.webp',
  'transfer-wide': '/assets/stills/transfer-wide.webp',
  'detour-wide': '/assets/stills/detour-wide.webp',
  'detour-right-wide': '/assets/stills/detour-right-wide.webp',
  crossing: '/assets/crossing.webp',
  forum: '/assets/forum.webp',
};
const layouts = {lift:'straight', transfer:'diagonal', detour:'bypass', 'detour-right':'bypass'};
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

const editor = $('#cube');
const color = $('#cube-color');
const shade = $('#cube-shade');
const detail = $('#cube-preview').getContext('2d');
const finishes = new Map();
const overlays = previews.map((el,i) => {
  const layer = document.createElement('canvas');
  layer.className = 'pose';
  layer.setAttribute('aria-hidden','true');
  layer.height = i ? 480 : 887;
  layer.width = layer.height * 2;
  el.querySelector('img').after(layer);
  return layer.getContext('2d');
});
let studio, motion, pose, subject;

async function openStudio() {
  // Keep the full painting's aspect ratio so the fingertip masks survive every crop.
  const source = document.createElement('div');
  source.className = 'cube-source';
  const height = Math.round(887 / Math.min(devicePixelRatio,2));
  source.style.width = 2 * height + 'px';
  source.style.height = height + 'px';
  document.body.append(source);
  motion = viewer(source);
  pose = source.querySelector('canvas');
  const [response] = await Promise.all([fetch('/results/motions.json'), motion.ready]);
  if (!response.ok) throw Error('Missing cube poses');
  return response.json();
}

function paintCube() {
  const adjustment = finishes.get(subject);
  const finish = adjustment ?? cubeFinishes[subject];
  motion.setCube(adjustment ?? null);
  for (const ctx of overlays) {
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(pose, 0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  detail.globalCompositeOperation = 'copy';
  detail.drawImage(motion.cubeTexture(),0,0);
  color.value = finish.color;
  shade.value = finish.shade;
  editor.style.setProperty('--finish',finish.color);
  $('#cube-hex').value = finish.color;
  $('#shade-value').value = (finish.shade > 0 ? '+' : '') + finish.shade;
  const mode = adjustment ? 'Adjusted' : 'Automatic';
  if ($('#cube-mode').textContent !== mode) $('#cube-mode').textContent = mode;
  $('#cube-reset').disabled = !adjustment;
}

color.oninput = shade.oninput = () => {
  finishes.set(subject,{color:color.value, shade:shade.valueAsNumber});
  paintCube();
};
$('#cube-reset').onclick = () => {
  finishes.delete(subject);
  paintCube();
};
$('#cube-download').onclick = () => {
  const link = document.createElement('a');
  link.download = 'Grokagora-' + subject + '-cube.png';
  link.href = detail.canvas.toDataURL('image/png');
  link.click();
};

function showScene(key, image = scenes[key]) {
  document.body.style.setProperty('--ratio',['forum','crossing'].includes(key) ? 3 : 2);
  previews.forEach((preview,i) => {
    const img = preview.querySelector('img');
    img.dataset.art = key;
    img.src = image;
    overlays[i].canvas.hidden = !subject;
  });
  $('.main-print img').alt = $('#subject').selectedOptions[0].textContent;
  editor.hidden = !subject;
  editor.inert = false;
}

async function scene() {
  const key = $('#subject').value;
  const name = key.replace(/-wide$/,'');
  $('#cube-error').textContent = '';
  if (!layouts[name]) {
    subject = null;
    return showScene(key);
  }
  editor.inert = true;
  const plate = new Image();
  plate.src = '/assets/motion/' + key + '.webp';
  try {
    studio ??= openStudio();
    const [runs] = await Promise.all([studio, plate.decode()]);
    if ($('#subject').value !== key) return;
    const layout = layouts[name];
    const {points,grips,target,wall} = runs.find(r => r.layout === layout);
    const metres = p => p.map(n => n / 100);
    const frames = points.map((p,i) => ({block:metres(p), grip:metres(grips[i]), target:metres(target)}));
    motion.load({frames,side:name === 'detour-right' ? 'right' : 'left'}, wall, {layout,poster:true});
    subject = name;
    paintCube();
    showScene(key,plate.src);
  } catch {
    if ($('#subject').value !== key) return;
    subject = null;
    showScene(key);
    $('#cube-error').textContent = 'Showing the original illustration. Cube controls could not load.';
  }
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
    $('#notice').textContent = 'Effect settings saved in this browser.';
  } catch {
    $('#notice').textContent = 'Your browser can preview this effect, but it can’t save your preferences.';
  }
}
$('#apply').onclick = save;
$('#reset').onclick = () => {
  mode=defaultEffect.mode; clean=false;
  finishes.clear();
  if (subject) paintCube();
  $('#amount').value = defaultEffect.intensity;
  $('#pointer').value = defaultEffect.pointerIntensity;
  $('#pulse').checked = defaultEffect.motion;
  compare(false);
  refresh();
  save();
};
if (Object.hasOwn(scenes,params.get('scene'))) {
  $('#subject').value = params.get('scene');
  $('#subject').dispatchEvent(new Event('input'));
}
scene().then(() => {
  if (location.hash === '#cube' && subject) editor.scrollIntoView({block:'center'});
});
compare(params.has('compare'));
refresh();
