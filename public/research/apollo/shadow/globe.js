const figure = document.getElementById('eclipse-globe');
const canvas = figure.querySelector('canvas');
const ctx = canvas.getContext('2d');
const paper = '#fff8eb';
const ink = '#103f3d';
const radius = 426;
const maskSize = 240;

function surface(w, h = w) {
  const node = document.createElement('canvas');
  node.width = w;
  node.height = h;
  return node.getContext('2d');
}

function sphere(basis, size, extend = false) {
  const points = new Float64Array(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    const u = (2 * (i % size) + 1) / size - 1;
    const v = 1 - (2 * Math.floor(i / size) + 1) / size;
    const z = 1 - u * u - v * v;
    if (z < 0 && !extend) continue;
    // Extend the mask past the limb to avoid a bilinear interpolation fringe.
    const norm = 1 / Math.sqrt(Math.max(1, u * u + v * v));
    const w = Math.sqrt(Math.max(0, z));
    for (let j = 0; j < 3; j++) {
      points[3 * i + j] = w * basis[0][j] + norm * (u * basis[1][j] + v * basis[2][j]);
    }
  }
  return points;
}

function map(image, basis) {
  const source = surface(image.width, image.height);
  source.drawImage(image, 0, 0);
  const texture = source.getImageData(0, 0, image.width, image.height).data;
  const size = 2 * radius;
  const xyz = sphere(basis, size);
  const lit = surface(size);
  const dim = surface(size);
  const day = lit.createImageData(size, size);
  const night = dim.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const x = xyz[3 * i], y = xyz[3 * i + 1], z = xyz[3 * i + 2];
    if (!x && !y && !z) continue;
    const row = Math.floor((0.5 - Math.asin(z) / Math.PI) * image.height);
    const col = Math.floor((0.5 + Math.atan2(y, x) / (2 * Math.PI)) * image.width);
    const p = 4 * (row * image.width + col);
    const value = (texture[p] + texture[p + 1] + texture[p + 2]) / 3;
    const light = Math.max(0, Math.min(1, (value - 42) / 154));
    day.data.set([22 + 232 * light, 65 + 175 * light, 60 + 144 * light, 255], i * 4);
    night.data.set([5 + 44 * light, 33 + 58 * light, 33 + 51 * light, 255], i * 4);
  }
  lit.putImageData(day, 0, 0);
  dim.putImageData(night, 0, 0);
  return [lit.canvas, dim.canvas];
}

function daylight(basis) {
  const pos = sphere(basis, maskSize, true).map(x => x * 1737.4);
  const mask = surface(maskSize);
  const pixels = mask.createImageData(maskSize, maskSize);
  return frame => {
    const [ex, ey, ez, sx, sy, sz, px, py, pz] = frame;
    for (let i = 0; i < maskSize * maskSize; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const a = ex - x, b = ey - y, c = ez - z;
      const d = sx - x, e = sy - y, f = sz - z;
      const de = Math.sqrt(a * a + b * b + c * c);
      const ds = Math.sqrt(d * d + e * e + f * f);
      const cos = Math.min(1, (a * d + b * e + c * f) / (de * ds));
      const angle = Math.acos(cos);
      // Earth's effective radius in the plane through the site, Earth and Sun.
      const tilt = ((d * px + e * py + f * pz) / ds - cos * (a * px + b * py + c * pz) / de)
        / Math.sqrt(1 - cos * cos);
      const earth = Math.asin(Math.sqrt(6378.1366 ** 2 + (6356.7519 ** 2 - 6378.1366 ** 2) * tilt * tilt) / de);
      const sun = Math.asin(695700 / ds);
      let visible = 0;
      if (angle >= earth + sun) {
        visible = 1;
      } else if (angle > earth - sun) {
        const u = (angle * angle + sun * sun - earth * earth) / (2 * angle * sun);
        const v = (angle - u * sun) / earth;
        visible = 1 - (Math.acos(u) + (earth / sun) ** 2 * Math.acos(v)
          - angle / sun * Math.sqrt(1 - u * u)) / Math.PI;
      }
      pixels.data[i * 4 + 3] = 255 * Math.max(0, visible) ** 0.4;
    }
    mask.putImageData(pixels, 0, 0);
    return mask.canvas;
  };
}

function label(site, [u, v]) {
  const [tx, ty] = { S14: [124, 586], S15: [950, 154], S16: [952, 642] }[site];
  const x = 540 + radius * u, y = 450 - radius * v;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tx, ty);
  for (const [width, color] of [[7, paper], [3, ink]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, 2 * Math.PI);
  ctx.fillStyle = '#ad5426';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = paper;
  ctx.stroke();
  ctx.fillStyle = paper;
  ctx.fillRect(tx - 116, ty - 34, 232, 68);
  ctx.fillStyle = ink;
  ctx.font = '500 37px "Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Apollo ' + site.slice(1), tx, ty + 2);
}

function player(data, image) {
  const [lit, dim] = map(image, data.basis);
  const light = daylight(data.basis);
  const start = Date.parse(data.start);
  const last = data.frames.length - 1;
  canvas.insertAdjacentHTML('afterend',
    '<div class="shadow-player">' +
      '<button type="button">Play</button>' +
      '<input type="range" min="0" step="1" aria-label="Eclipse time in UTC">' +
      '<time></time>' +
    '</div>' +
    '<div class="shadow-stations">Sun covered<span>14 <b></b></span><span>15 <b></b></span><span>16 <b></b></span></div>');
  const button = figure.querySelector('button');
  const range = figure.querySelector('input');
  const clock = figure.querySelector('time');
  const readings = figure.querySelectorAll('.shadow-stations b');
  const stations = Object.entries(data.stations);
  range.max = last;
  let minute;
  let frame;
  let started = false;

  function draw(index) {
    if (index === minute) return;
    minute = index;
    const values = data.frames[index];
    const date = new Date(start + 60000 * index);
    const utc = date.toISOString();
    const text = date.getUTCDate() + ' Jun\n' + utc.slice(11, 16) + ' UTC';
    range.value = index;
    clock.dateTime = utc;
    clock.textContent = text;
    const current = [];
    ctx.clearRect(0, 0, 1080, 900);
    ctx.drawImage(light(values), 114, 24, 852, 852);
    ctx.globalCompositeOperation = 'source-in';
    ctx.drawImage(lit, 114, 24);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(dim, 114, 24);
    ctx.globalCompositeOperation = 'source-over';
    stations.forEach(([site, coords], i) => {
      label(site, coords);
      const fraction = values[9 + i];
      const pct = Math.round(fraction * 100);
      const value = pct === 100 && fraction < 1 ? '>99%' : pct === 0 && fraction > 0 ? '<1%' : pct + '%';
      readings[i].textContent = value;
      current.push('Apollo ' + site.slice(1) + ' ' + value);
    });
    range.setAttribute('aria-valuetext', text + '. Sun covered at ' + current.join(', '));
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = undefined;
    button.textContent = 'Play';
    button.removeAttribute('data-running');
  }

  function play() {
    if (frame !== undefined) return pause();
    const initial = !started || minute === last ? 0 : minute;
    started = true;
    const then = performance.now();
    button.textContent = 'Pause';
    button.setAttribute('data-running', '');
    function tick(now) {
      draw(Math.min(last, initial + Math.max(0, Math.floor((now - then) / 50))));
      if (minute === last) pause();
      else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  draw(data.peak);
  button.addEventListener('click', play);
  range.addEventListener('input', () => {
    pause();
    started = true;
    draw(range.valueAsNumber);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
}

async function setup() {
  const image = new Image();
  image.src = new URL('../lroc_color_2k.jpg', import.meta.url);
  const [response] = await Promise.all([
    fetch(new URL('globe.json', import.meta.url)), image.decode(), document.fonts.load('500 37px "Plex Mono"'),
  ]);
  if (!response.ok) throw new Error('Eclipse data unavailable');
  player(await response.json(), image);
}

setup().catch(error => {
  console.error(error);
  canvas.replaceWith('Eclipse animation unavailable. See the station timings below.');
});
