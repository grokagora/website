const sites = [
  [12, -3.0098, -23.4249, 215, 396],
  [14, -3.64419, -17.47768, 238, 672],
  [15, 26.13406, 3.62991, 430, 138],
  [16, -8.9759, 15.4986, 951, 700],
  [17, 20.1923, 30.7655, 996, 238],
];

const byId = id => document.getElementById(id);
const ink = '#103f3d';
const brass = '#946529';
const paper = '#fff8eb';
const globe = byId('moon').getContext('2d');

async function map() {
  const img = new Image();
  img.src = 'lroc_color_2k.jpg';
  await img.decode();
  const surface = document.createElement('canvas');
  surface.width = img.width;
  surface.height = img.height;
  const ctx = surface.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, img.width, img.height).data;
  const disc = globe.createImageData(900, 900);

  // Orthographic projection centred on 0° latitude, 0° longitude.
  for (let y = 0; y < 900; y++) {
    const v = (449.5 - y) / 450;
    const row = Math.floor((0.5 - Math.asin(v) / Math.PI) * img.height);
    for (let x = 0; x < 900; x++) {
      const u = (x - 449.5) / 450;
      if (u * u + v * v > 1) continue;
      const lon = Math.atan2(u, Math.sqrt(1 - u * u - v * v));
      const col = Math.floor((0.5 + lon / (2 * Math.PI)) * img.width);
      const idx = 4 * (row * img.width + col);
      const value = (pixels[idx] + pixels[idx + 1] + pixels[idx + 2]) / 3;
      const brightness = Math.min(1, Math.max(0, (value - 42) / 154));
      const offset = (y * 900 + x) * 4;
      disc.data[offset] = 16 + 231 * brightness;
      disc.data[offset + 1] = 63 + 179 * brightness;
      disc.data[offset + 2] = 61 + 159 * brightness;
      disc.data[offset + 3] = 255;
    }
  }
  globe.putImageData(disc, 150, 30);
}

async function labelMap() {
  try {
    await map();
  } catch {
    globe.fillStyle = '#d7e4dc';
    globe.beginPath();
    globe.arc(600, 480, 450, 0, Math.PI * 2);
    globe.fill();
  }
  await document.fonts.load('500 30px "Plex Mono"');
  globe.font = '500 30px "Plex Mono"';
  globe.textBaseline = 'middle';
  globe.textAlign = 'center';
  for (const [site, lat, lon, lx, ly] of sites) {
    const rad = Math.PI / 180;
    const x = 600 + 450 * Math.cos(lat * rad) * Math.sin(lon * rad);
    const y = 480 - 450 * Math.sin(lat * rad);
    globe.beginPath();
    globe.moveTo(x, y);
    globe.lineTo(lx, ly);
    for (const [width, color] of [[6, paper], [3, ink]]) {
      globe.lineWidth = width;
      globe.strokeStyle = color;
      globe.stroke();
    }
    globe.fillStyle = paper;
    globe.fillRect(lx - 103, ly - 29, 206, 58);
    globe.fillStyle = ink;
    globe.fillText('Apollo ' + site, lx, ly + 1);
    globe.beginPath();
    globe.arc(x, y, 13, 0, Math.PI * 2);
    globe.fillStyle = '#a45223';
    globe.fill();
    globe.strokeStyle = paper;
    globe.lineWidth = 5;
    globe.stroke();
  }
}

const tracks = [...document.querySelectorAll('.track button')];
let station;
let audio;
let playing;
let frame;

function draw(button, progress) {
  const canvas = button.nextElementSibling;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.width = Math.round(canvas.clientWidth * scale);
  const h = canvas.height = Math.round(canvas.clientHeight * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#15393326';
  for (let tick = 0; tick <= 4; tick++) ctx.fillRect(tick * (w - 1) / 4, 0, scale, h);
  ctx.fillRect(0, h / 2, w, scale);
  const values = station[button.dataset.trace];
  const extent = Math.max(...values.map(Math.abs), 4);
  ctx.strokeStyle = button.dataset.trace === 'candidate' ? ink : brass;
  ctx.lineWidth = Math.max(1, 0.8 * scale);
  ctx.beginPath();
  values.forEach((value, i) => ctx.lineTo(i * w / values.length, h / 2 - value * h / (2 * extent)));
  ctx.stroke();
  if (progress !== undefined) {
    ctx.fillStyle = '#d34c20';
    ctx.fillRect(progress * w, 0, 2 * scale, h);
  }
}

function stop() {
  if (!playing) return;
  cancelAnimationFrame(frame);
  playing.onended = null;
  playing.stop();
  playing = null;
  tracks.forEach(button => {
    button.classList.remove('playing');
    button.setAttribute('aria-pressed', 'false');
    draw(button);
  });
}

function sound(samples, rate) {
  const hz = rate * 120;
  const buffer = audio.createBuffer(1, Math.round(audio.sampleRate * samples.length / hz), audio.sampleRate);
  const output = buffer.getChannelData(0);
  const gain = 0.68 / Math.max(...samples.map(Math.abs));
  for (let i = 0; i < output.length; i++) {
    const offset = i * hz / audio.sampleRate;
    const j = Math.floor(offset);
    const t = offset - j;
    const fade = Math.min(i / 480, (output.length - 1 - i) / 480, 1);
    output[i] = gain * fade * ((1 - t) * samples[j] + t * (samples[j + 1] ?? 0));
  }
  return buffer;
}

async function play(button) {
  const wasPlaying = button.classList.contains('playing');
  stop();
  if (wasPlaying) return;
  audio ??= new AudioContext();
  const source = audio.createBufferSource();
  source.buffer = sound(station[button.dataset.trace], station.rate_hz);
  source.connect(audio.destination);
  source.onended = stop;
  playing = source;
  button.classList.add('playing');
  button.setAttribute('aria-pressed', 'true');
  const start = audio.currentTime;
  source.start();
  await audio.resume();
  function animate() {
    if (source !== playing) return;
    draw(button, (audio.currentTime - start) / source.buffer.duration);
    frame = requestAnimationFrame(animate);
  }
  animate();
}

function selectSite(item) {
  stop();
  station = item;
  for (const button of byId('sites').children) {
    button.setAttribute('aria-pressed', String(button.value === station.station));
  }
  const channels = { LSG: 'Surface gravimeter', MH1: 'Horizontal motion', MHZ: 'Long-period vertical', SHZ: 'Short-period vertical' };
  byId('instrument').textContent = channels[item.channel] + ' · ' + item.rate_hz + ' samples/s';
  byId('match').textContent = 'Eight-minute correlation ' + item.correlation.toFixed(3) +
    (item.lag_s ? ' · Alignment ' + (item.lag_s > 0 ? '+' : '') + item.lag_s + ' s' : ' · Fixed alignment');
  tracks.forEach(button => draw(button));
}

let recording;

async function selectDate(date) {
  stop();
  recording = date;
  for (const button of byId('dates').children) {
    button.setAttribute('aria-pressed', String(date === button));
  }
  byId('player').hidden = true;
  byId('status').textContent = 'Loading traces…';
  const response = await fetch(date.value);
  if (!response.ok) throw new Error('Missing traces');
  const { stations, anchor_utc } = await response.json();
  if (date !== recording) return;

  byId('sites').replaceChildren();
  for (const item of stations) {
    const button = document.createElement('button');
    button.value = item.station;
    button.textContent = 'Apollo ' + item.station.slice(1);
    button.onclick = () => selectSite(item);
    byId('sites').append(button);
  }
  byId('anchor').textContent = anchor_utc.replace('T', ' · ').replace('Z', ' UTC') + ' · Reference time';
  byId('download').href = date.value;
  for (const button of tracks) {
    const label = button.dataset.trace === 'candidate' ? date.dataset.month + ' signal' : date.dataset.family + ' reference';
    button.textContent = label;
    button.nextElementSibling.setAttribute('aria-label', label);
  }
  byId('status').textContent = '';
  byId('player').hidden = false;
  selectSite(stations.find(item => item.station === date.dataset.site));
}

for (const button of tracks) {
  button.setAttribute('aria-pressed', 'false');
  button.onclick = () => play(button).catch(() => {
    stop();
    byId('status').textContent = 'Playback unavailable. Download the data to inspect the traces.';
  });
}
for (const date of byId('dates').children) {
  date.onclick = () => selectDate(date).catch(() => {
    if (date === recording) byId('status').textContent = 'Could not load the traces. Select a date to retry.';
  });
}
const dates = byId('dates');
dates.hidden = false;
byId('hear-september').onclick = () => dates.lastElementChild.click();
new ResizeObserver(() => {
  if (station && !byId('player').hidden) tracks.forEach(button => draw(button));
}).observe(byId('player'));
window.addEventListener('pagehide', stop);
labelMap();
(location.hash === '#september' ? dates.lastElementChild : dates.firstElementChild).click();
